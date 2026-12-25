"""Run the local ContextGuard application and JSON API."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from threading import Lock
from urllib.parse import urlsplit

from contextguard_ml import ContextGuard, Passage, TransformerModels
from train_head import predict
from web_evidence import approved, search_evidence
from input_extract import MAX_IMAGE_BYTES, screenshot_claim, screenshot_text, url_passage, url_text

ROOT = Path(__file__).resolve().parent
MAX_REQUEST = 128 * 1024
MAX_UPLOAD_REQUEST = 4 * ((MAX_IMAGE_BYTES + 2) // 3) + 4096
PAGES = {"/", "/analyze", "/results", "/results-preview", "/how-it-works",
         "/categories", "/about", "/history"}
ASSETS = {"/contextguard.css": "text/css", "/contextguard.js": "text/javascript"}


def make_handler(engine, trained_head=None):
    inference_lock = Lock()
    ocr_lock = Lock()
    offline = os.environ.get("CONTEXTGUARD_OFFLINE") == "1"

    class Handler(BaseHTTPRequestHandler):
        def send_payload(self, status, payload, content_type):
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(payload)))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(payload)

        def send_json(self, status, value):
            self.send_payload(status, json.dumps(value).encode(), "application/json; charset=utf-8")

        def do_GET(self):
            path = urlsplit(self.path).path
            if path in ASSETS:
                self.send_payload(200, (ROOT / path[1:]).read_bytes(), ASSETS[path] + "; charset=utf-8")
            elif path == "/api/health":
                self.send_json(200, {
                    "status": "ready", "verified_passages": len(engine.passages),
                    "live_search": "disabled" if offline else "enabled",
                })
            elif path.startswith("/api/"):
                self.send_json(404, {"error": "Page not found."})
            else:
                known = path.rstrip("/") in PAGES or path == "/" or path.startswith(("/admin", "/results/"))
                self.send_payload(200 if known else 404, (ROOT / "index.html").read_bytes(), "text/html; charset=utf-8")

        def do_POST(self):
            path = urlsplit(self.path).path
            if path not in ("/api/analyze", "/api/extract"):
                self.send_json(404, {"error": "Endpoint not found."})
                return
            try:
                length = int(self.headers.get("Content-Length", "0"))
                request_limit = MAX_UPLOAD_REQUEST if path == "/api/extract" else MAX_REQUEST
                if not 0 < length <= request_limit:
                    raise ValueError("Request body is missing or too large.")
                body = json.loads(self.rfile.read(length))
                if not isinstance(body, dict):
                    raise ValueError("Expected a JSON object.")
                if path == "/api/extract":
                    if body.get("kind") == "image":
                        with ocr_lock:
                            text = screenshot_text(body.get("value"))
                    elif body.get("kind") == "url":
                        if offline:
                            raise ValueError("Article extraction is unavailable in this session. Paste the headline or claim instead.")
                        text = url_text(body.get("value"))
                    else:
                        raise ValueError("Choose a screenshot or article link.")
                    self.send_json(200, {"text": text, "suggested_claim": screenshot_claim(text) if body.get("kind") == "image" else None})
                    return
                mode = body.get("mode", "web")
                if mode not in ("web", "corpus", "source"):
                    raise ValueError("Choose web search, the local corpus, or an original source.")
                claim = body.get("claim")
                if not isinstance(claim, str) or not 0 < len(claim.strip()) <= 4000:
                    raise ValueError("Enter one claim between 1 and 4,000 characters.")
                if mode == "source":
                    source = body.get("source_passage", "")
                    url = body.get("source_url", "")
                    if not isinstance(source, str) or not isinstance(url, str) or len(source) > 6000 or len(url) > 4000:
                        raise ValueError("The source passage or URL is invalid or too long.")
                    source, url = source.strip(), url.strip()
                    parsed = urlsplit(url)
                    if url and (parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username or parsed.password):
                        raise ValueError("Enter a valid original source URL.")
                    if not source and not url:
                        raise ValueError("Enter a source passage or a source URL.")
                    if not source:
                        if offline:
                            raise ValueError("Source URL fetching is unavailable in this session. Paste the original source passage.")
                        source = url_passage(url)
            except ImportError:
                self.send_json(503, {"error": "Install the extraction packages from requirements.txt."})
                return
            except (ValueError, UnicodeError) as error:
                self.send_json(400, {"error": str(error)})
                return
            if mode == "web" and offline:
                self.send_json(200, {
                    "label": "Unverified", "evidence": [],
                    "explanation": "Live search is unavailable in this session. Provide an original source passage to compare with your claim.",
                })
                return
            passages, search = search_evidence(claim) if mode == "web" else ([], None)
            try:
                with inference_lock:
                    if mode == "web":
                        live_engine = ContextGuard(passages, engine.models)
                        result = live_engine.analyze(
                            claim, top_k=8, min_similarity=0.58, nli_conflict_similarity=0.82, per_publisher=3, source_priority=approved
                        )
                        result["web_search"] = search
                        label = result["label"]
                        matching_sources = [item["source_url"] for item in result["evidence"]
                                            if item["label"] == label or item["id"] in result.get("combined_evidence_ids", [])]
                        publishers = {
                            (urlsplit(url).hostname or "").removeprefix("www.")
                            for url in matching_sources
                        }
                        if label != "Unverified" and len(publishers) < 2 and not any(
                                approved(url) for url in matching_sources):
                            result["provisional_assessment"] = {
                                "label": label,
                                "severity": result["context_collapse_score"],
                                "publisher_count": len(publishers),
                            }
                            result.update(
                                label="Unverified", context_collapse_score=None, decisive_evidence_id=None,
                                explanation="One publisher supports this assessment. Independent corroboration is still needed.",
                            )
                        if not result["evidence"]:
                            if search["status"] == "unavailable":
                                result["explanation"] = "Web search was unavailable. Try again shortly."
                            elif search.get("candidate_pages"):
                                result["explanation"] = "Web results were found, but their readable passages did not resolve the claim."
                            else:
                                result["explanation"] = "The search providers returned no usable article links for this claim."
                    elif mode == "source":
                        source_engine = ContextGuard(
                            [Passage("passage-1", url, source, "User-provided source")],
                            engine.models, allow_user_source=True,
                        )
                        result = source_engine.analyze(claim, min_similarity=-1)
                        result["source_mode"] = True
                    else:
                        result = engine.analyze(claim)
                    evidence_id = result["decisive_evidence_id"]
                    evidence = result["evidence"]
                    if trained_head is not None and evidence:
                        passage = next((item for item in evidence if item["id"] == evidence_id), evidence[0])
                        result["trained_model_evidence_id"] = passage["id"]
                        result["trained_model_prediction"] = predict(
                            trained_head, engine.models.embedder, claim, passage["text"]
                        )
            except ValueError as error:
                self.send_json(422, {"error": str(error)})
                return
            self.send_json(200, result)

    return Handler


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--corpus", type=Path, default=ROOT / "web_demo_corpus.json")
    args = parser.parse_args()
    rows = json.loads(args.corpus.read_text(encoding="utf-8-sig"))
    passages = [Passage(**row) for row in rows]
    print("Loading ContextGuard models and evidence…", flush=True)
    engine = ContextGuard(passages, TransformerModels())
    checkpoint = ROOT / "trained_head.json"
    trained_head = json.loads(checkpoint.read_text(encoding="utf-8")) if checkpoint.exists() else None
    with ThreadingHTTPServer(("127.0.0.1", args.port), make_handler(engine, trained_head)) as server:
        print(f"ContextGuard is ready at http://127.0.0.1:{args.port}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
