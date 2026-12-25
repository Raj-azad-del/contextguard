"""English-language claim fidelity analysis for ContextGuard."""
import argparse
from dataclasses import asdict, dataclass
from decimal import Decimal
import json
import os
from pathlib import Path
import re
from urllib.parse import urlsplit

LABELS = ("Preserved", "Omitted", "Exaggerated", "Contradicted",
          "Numerical Distortion", "Unverified")
# Provisional severity by category. Calibrate on held-out, human-labelled examples.
SEVERITY = dict(zip(LABELS, (0, 45, 65, 90, 85, None)))
PERCENT = re.compile(r"(?<![\w.])(-?\d+(?:\.\d+)?)\s*(%|percent\b|per cent\b)", re.I)
ASSOCIATION = re.compile(r"\b(?:(?:(?:is|are|was|were)\s+)?(?:associated with|linked to)|correlat\w* with)\b", re.I)
CAUSATION = re.compile(r"\b(?:causes?|caused by|leads? to)\b", re.I)
LIMIT = re.compile(r"\b(?:only|limited to|restricted to)\s+(?:in\s+|to\s+)?([^.,;!?]+)", re.I)
UNIVERSAL = re.compile(r"\b(?:all|everywhere|every|nationwide)\b", re.I)
WORDS = re.compile(r"\b\w+\b")


@dataclass(frozen=True)
class Passage:
    id: str
    source_url: str
    text: str
    provenance: str  # "verified" must come from a trusted upstream reviewer/service


class TransformerModels:
    def __init__(self):
        os.environ.setdefault("USE_TF", "0")
        os.environ.setdefault("USE_TORCH", "1")

        import torch
        from sentence_transformers import SentenceTransformer
        from transformers import AutoModelForSequenceClassification, AutoTokenizer

        self.torch = torch
        self.embedder = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
        name = "cross-encoder/nli-deberta-v3-small"
        self.tokenizer = AutoTokenizer.from_pretrained(name)
        self.nli = AutoModelForSequenceClassification.from_pretrained(name).eval()
        self.labels = [self.nli.config.id2label[i].lower()
                       for i in range(self.nli.config.num_labels)]
        if set(self.labels) != {"contradiction", "entailment", "neutral"}:
            raise ValueError(f"Unexpected NLI labels: {self.labels}")

    def encode(self, texts):
        return self.embedder.encode(texts, normalize_embeddings=True)

    def infer(self, premises, claim):
        batch = self.tokenizer(premises, [claim] * len(premises), padding=True,
                               truncation=False, return_tensors="pt")
        if batch["input_ids"].shape[1] > 512:
            raise ValueError("Evidence and claim exceed the NLI context window. Use shorter passages.")
        with self.torch.inference_mode():
            probabilities = self.nli(**batch).logits.softmax(dim=-1).tolist()
        return [dict(zip(self.labels, row)) for row in probabilities]


def normalize(text):
    return " ".join(WORDS.findall(text.casefold()))


def percentage_signature(text):
    wording = normalize(PERCENT.sub("PERCENT", text))
    decrease = re.fullmatch(
        r"there was (?:a|an) percent decrease in (.+)", wording
    )
    if decrease:
        return f"{decrease.group(1)} fell by percent"
    return wording


def exact_text_match(claim, evidence):
    """Match the whole claim while retaining internal punctuation and numbers."""
    def canonical(text):
        text = " ".join(text.casefold().split())
        return re.sub(r"\s+([.,!?])", r"\1", text)

    claim_text = canonical(claim).rstrip(".!?")
    evidence_text = canonical(evidence)
    if not claim_text:
        return False
    if claim_text == evidence_text.rstrip(".!?"):
        return True
    escaped = re.escape(claim_text)
    return bool(re.search(r"(?:^|[.!?] )" + escaped + r"(?:[.!?](?= |$)|$)", evidence_text))


def classify_pair(claim, evidence, nli):
    if exact_text_match(claim, evidence):
        return "Preserved", "Exact source wording matched."
    claim_percent = list(PERCENT.finditer(claim))
    source_percent = list(PERCENT.finditer(evidence))
    if len(claim_percent) == len(source_percent) == 1:
        submitted, original = claim_percent[0], source_percent[0]
        claim_signature = percentage_signature(claim)
        source_signature = percentage_signature(evidence)
        claim_metric = re.fullmatch(r"(.+) fell by percent", claim_signature)
        source_metric = re.fullmatch(r"(.+) fell by percent", source_signature)
        if claim_metric and source_metric and claim_metric[1] != source_metric[1]:
            return "Unverified", (
                f"The claim measures '{claim_metric[1]}', "
                f"while the source measures '{source_metric[1]}'."
            )
        # Match the rest of the wording to avoid comparing percentages for different groups.
        if claim_signature == source_signature and Decimal(submitted[1]) != Decimal(original[1]):
            return "Numerical Distortion", f"The claim gives {submitted[0]}. The source gives {original[0]}."

    count_pattern = (
        r"(.+?\b(?:carried|contained|held|served|counted|admitted|hired))\s+"
        r"(\d+(?:,\d{3})*)\s+([a-z]+(?:\s+[a-z]+)*)"
    )
    claim_count = re.fullmatch(count_pattern, claim.strip().rstrip(".!?"), re.I)
    source_count = re.fullmatch(count_pattern, evidence.strip().rstrip(".!?"), re.I)
    if claim_count and source_count:
        claim_context = normalize(f"{claim_count[1]} {claim_count[3]}")
        source_context = normalize(f"{source_count[1]} {source_count[3]}")
        if (claim_context == source_context and
                int(claim_count[2].replace(",", "")) != int(source_count[2].replace(",", ""))):
            return "Numerical Distortion", (
                f"The claim gives {claim_count[2]}. The source gives {source_count[2]}."
            )

    weekend_claim = re.fullmatch(r"(.+) on (?:the )?weekends?", normalize(claim))
    weekend_source = re.fullmatch(r"(.+) on (saturdays?|sundays?) only", normalize(evidence))
    if weekend_claim and weekend_source and weekend_claim[1] == weekend_source[1]:
        return "Contradicted", (
            f"The claim covers the whole weekend. The source says {weekend_source[2]} only."
        )

    scope = LIMIT.search(evidence)
    if scope:
        base = normalize(evidence[:scope.start()])
        scope_text = normalize(scope[1])
        # Match a reported reduction to its passive paraphrase when the trial is named in both.
        reported_reduction = re.fullmatch(r"the (\w+) found an? (\d+(?:\.\d+)?\s*% reduction)", claim.strip().lower().rstrip("."))
        observed_reduction = re.fullmatch(r"the (\d+(?:\.\d+)?\s*% reduction) was observed", evidence[:scope.start()].strip().lower())
        if (reported_reduction and observed_reduction
                and reported_reduction[2] == observed_reduction[1]
                and scope_text.endswith(f" during the {reported_reduction[1]}")):
            qualifier = scope[0].rsplit(" during the ", 1)[0]
            return "Omitted", f"The claim leaves out the restriction: {qualifier}."
        if base and normalize(claim) == base:
            return "Omitted", f"The claim leaves out the restriction: {scope[0]}."
        if (base and UNIVERSAL.search(claim) and
                normalize(UNIVERSAL.sub("", claim)) == base and
                scope_text not in normalize(claim)):
            return "Contradicted", f"The claim generalizes beyond the source restriction: {scope[0]}."

    association = ASSOCIATION.search(evidence)
    causal = CAUSATION.search(claim)
    if association and causal and not CAUSATION.search(evidence):
        source_comparison = normalize(ASSOCIATION.sub("RELATION", evidence))
        claim_comparison = normalize(CAUSATION.sub("RELATION", claim))
        if source_comparison == claim_comparison:
            return "Exaggerated", f"The source says '{association[0]}'. The claim says '{causal[0]}'."

    if nli["contradiction"] >= 0.8:
        return "Contradicted", "The NLI model detected a conflict between the claim and the passage."
    if nli["entailment"] >= 0.8:
        return "Preserved", "The NLI model found that the passage supports the claim."
    return "Unverified", "The passage does not provide clear support or contradiction."


class ContextGuard:
    def __init__(self, passages, models, *, allow_user_source=False):
        import faiss
        import numpy as np

        accepted = {"verified", "User-provided source"} if allow_user_source else {"verified"}
        self.passages = [p for p in passages if p.provenance in accepted and p.text.strip()]
        self.models = models
        self.np = np
        self.index = None
        if self.passages:
            vectors = np.asarray(models.encode([p.text for p in self.passages]), dtype="float32")
            self.index = faiss.IndexFlatIP(vectors.shape[1])
            self.index.add(vectors)

    def analyze(self, claim, top_k=5, min_similarity=0.40, nli_conflict_similarity=0.0, per_publisher=None, source_priority=None):
        claim = claim.strip()
        if not claim or top_k < 1:
            raise ValueError("Provide a claim and a positive top_k.")

        candidates = []
        best_similarity = None
        if self.index is not None:
            vector = self.np.asarray(self.models.encode([claim]), dtype="float32")
            limit = len(self.passages) if per_publisher else min(top_k, len(self.passages))
            scores, ids = self.index.search(vector, limit)
            best_similarity = float(scores[0][0])
            by_host = {}
            ranked = list(zip(scores[0], ids[0], strict=True))
            if source_priority:
                qualified = [pair for pair in ranked if pair[0] >= min_similarity]
                preferred = [pair for pair in qualified if source_priority(self.passages[pair[1]].source_url)]
                reserved = preferred[:min(2, top_k)]
                reserved_ids = {index for _, index in reserved}
                ranked = reserved + [pair for pair in qualified if pair[1] not in reserved_ids]
            for score, index in ranked:
                if score < min_similarity or len(candidates) == top_k:
                    break
                passage = self.passages[index]
                host = (urlsplit(passage.source_url).hostname or "").removeprefix("www.")
                if per_publisher and by_host.get(host, 0) >= per_publisher:
                    continue
                by_host[host] = by_host.get(host, 0) + 1
                candidates.append((passage, float(score)))

        def result(label, reason, evidence, decisive_id=None):
            response = self._result(label, reason, evidence, decisive_id)
            response["analysis_metrics"] = {
                "available_passages": len(self.passages),
                "evaluated_passages": len(evidence),
                "best_similarity": best_similarity,
                "similarity_cutoff": min_similarity,
            }
            return response

        if not candidates:
            return result("Unverified", "No sufficiently relevant verified passage was found.", [])

        probabilities = self.models.infer([p.text for p, _ in candidates], claim)
        # Sentence-level inference can recover support when the full paragraph
        # confuses NLI. Every sentence must be supported by the same passage.
        sentences = re.split(r"(?<=[.!?])\s+(?=[A-Z])", claim)
        check_sentences = 2 <= len(sentences) <= 5 and all(
            len(normalize(sentence).split()) >= 4 for sentence in sentences
        )
        unresolved = [index for index, ((passage, _), scores) in enumerate(
            zip(candidates, probabilities, strict=True)
        ) if check_sentences and classify_pair(claim, passage.text, scores)[0] == "Unverified"]
        sentence_scores = {index: [] for index in unresolved}
        if unresolved:
            premises = [candidates[index][0].text for index in unresolved]
            for sentence in sentences:
                scores = self.models.infer(premises, sentence)
                for index, score in zip(unresolved, scores, strict=True):
                    sentence_scores[index].append(score)
        evidence = []
        for index, ((passage, similarity), nli) in enumerate(zip(candidates, probabilities, strict=True)):
            label, reason = classify_pair(claim, passage.text, nli)
            if (label == "Contradicted" and reason.startswith("The NLI model")
                    and similarity < nli_conflict_similarity):
                label = "Unverified"
                reason = "This passage may describe a different event. Its model score alone cannot resolve the claim."
            parts = sentence_scores.get(index, [])
            part_results = [
                {"text": sentence, "nli": score, "label": classify_pair(sentence, passage.text, score)[0]}
                for sentence, score in zip(sentences, parts, strict=True)
            ] if parts else []
            if part_results and all(part["label"] == "Preserved" for part in part_results):
                label = "Preserved"
                reason = "The passage supports each sentence of the claim."
            evidence.append({**asdict(passage), "similarity": similarity, "nli": nli,
                             "label": label, "reason": reason,
                             "sentence_support": part_results,
                             "exact_text_match": reason == "Exact source wording matched."})

        decisive = [item for item in evidence if item["label"] != "Unverified"]
        if len({item["label"] for item in decisive}) > 1:
            return result("Unverified", "Retrieved passages yield different verdicts.", evidence)
        if decisive:
            best = decisive[0]
            return result(best["label"], best["reason"], evidence, best["id"])

        if source_priority and check_sentences:
            by_article = {}
            for item in evidence:
                if source_priority(item["source_url"]) and item["sentence_support"]:
                    by_article.setdefault(item["source_url"], []).append(item)
            for items in by_article.values():
                coverage = [
                    [item for item in items if item["sentence_support"][index]["label"] == "Preserved"]
                    for index in range(len(sentences))
                ]
                conflicting = {"Contradicted", "Numerical Distortion", "Omitted", "Exaggerated"}
                if all(coverage) and not any(
                    part["label"] in conflicting for item in items for part in item["sentence_support"]
                ):
                    cited_ids = list(dict.fromkeys(matches[0]["id"] for matches in coverage))
                    response = result("Preserved", "Passages from the same authority article support every sentence.", evidence, cited_ids[0])
                    response["combined_evidence_ids"] = cited_ids
                    return response

        if len(evidence) == 1:
            return result("Unverified", evidence[0]["reason"], evidence)

        return result("Unverified", "The retrieved passages do not resolve the claim.", evidence)

    @staticmethod
    def _result(label, reason, evidence, decisive_id=None):
        return {"label": label, "context_collapse_score": SEVERITY[label],
                "confidence": None, "decisive_evidence_id": decisive_id,
                "explanation": reason, "evidence": evidence}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("claim", help="One English claim to compare with the evidence.")
    parser.add_argument("corpus", type=Path, help="JSON array of evidence passages.")
    args = parser.parse_args()
    passages = [Passage(**row) for row in json.loads(args.corpus.read_text(encoding="utf-8"))]
    result = ContextGuard(passages, TransformerModels()).analyze(args.claim)
    print(json.dumps(result, indent=2, ensure_ascii=True))


if __name__ == "__main__":
    main()
