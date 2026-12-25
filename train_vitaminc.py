"""Train a fact-verification head on published VitaminC data."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
from time import sleep

import numpy as np
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.neural_network import MLPClassifier
from train_head import ENCODER, features, predict

ROOT = Path(__file__).resolve().parent
DATASET = "tals/vitaminc"
LABELS = ["NOT ENOUGH INFO", "REFUTES", "SUPPORTS"]
OFFSETS = {
    "train": (0, 1000, 2500, 5000, 8000, 12000, 18000, 24000, 31000, 43000, 56000, 72000),
    "validation": (0, 1700, 3500, 6300),
}


def fetch_page(job):
    split, offset = job
    query = urlencode(dict(dataset=DATASET, config="default", split=split, offset=offset, length=100))
    for attempt in range(3):
        try:
            with urlopen("https://datasets-server.huggingface.co/rows?" + query, timeout=25) as response:
                rows = json.load(response)["rows"]
            return [
                dict(split=split, row_index=item["row_idx"], unique_id=row["unique_id"],
                     page=row["page"], claim=row["claim"], source=row["evidence"], label=row["label"])
                for item in rows for row in [item["row"]]
                if row["claim"] and row["evidence"] and row["page"] and row["label"] in LABELS
            ]
        except OSError:
            if attempt == 2:
                raise
            sleep(attempt + 1)


def main():
    os.environ.setdefault("USE_TF", "0")
    os.environ.setdefault("USE_TORCH", "1")
    from sentence_transformers import SentenceTransformer
    import torch

    torch.set_num_threads(4)
    jobs = [(split, offset) for split, offsets in OFFSETS.items() for offset in offsets]
    cache = ROOT / "vitaminc_rows.cache"
    if cache.exists():
        rows = json.loads(cache.read_text(encoding="utf-8"))
    else:
        with ThreadPoolExecutor(max_workers=6) as pool:
            rows = [row for batch in pool.map(fetch_page, jobs) for row in batch]
        cache.write_text(json.dumps(rows), encoding="utf-8")
    train = [r for r in rows if r["split"] == "train"]
    train_pages = {r["page"].casefold().replace("_", " ") for r in train}
    train_claims = {r["claim"].strip().casefold() for r in train}
    test = [r for r in rows if r["split"] == "validation"
            and r["page"].casefold().replace("_", " ") not in train_pages
            and r["claim"].strip().casefold() not in train_claims]
    if set(r["label"] for r in train) != set(LABELS) or set(r["label"] for r in test) != set(LABELS):
        raise ValueError("Every label must occur in both splits.")
    print(f"Downloaded {len(train)} training and {len(test)} held-out pairs.", flush=True)
    encoder = SentenceTransformer(ENCODER)
    x_train = features(encoder, [r["claim"] for r in train], [r["source"] for r in train])
    x_test = features(encoder, [r["claim"] for r in test], [r["source"] for r in test])
    y_train = [r["label"] for r in train]
    y_test = [r["label"] for r in test]
    model = MLPClassifier(hidden_layer_sizes=(64, 24), max_iter=45, random_state=41, alpha=0.02)
    counts = Counter(y_train)
    weights = [len(y_train) / (len(LABELS) * counts[label]) for label in y_train]
    model.fit(x_train, [LABELS.index(label) for label in y_train], sample_weight=weights)
    predicted = [LABELS[int(index)] for index in model.predict(x_test)]
    artifact = {"dataset": DATASET, "encoder": ENCODER, "labels": [LABELS[int(index)] for index in model.classes_],
                "weights": [x.tolist() for x in model.coefs_],
                "biases": [x.tolist() for x in model.intercepts_]}
    report = classification_report(y_test, predicted, labels=LABELS, output_dict=True, zero_division=0)
    majority = Counter(y_train).most_common(1)[0][0]
    report.update(dataset=DATASET, offsets=OFFSETS, train_count=len(train), test_count=len(test),
                  train_distribution=Counter(y_train), test_distribution=Counter(y_test),
                  majority_baseline_accuracy=sum(y == majority for y in y_test) / len(test),
                  matrix_labels=LABELS, confusion_matrix=confusion_matrix(y_test, predicted, labels=LABELS).tolist(),
                  held_out_predictions=[{"unique_id": r["unique_id"], "row_index": r["row_index"],
                                         "expected": r["label"], "predicted": p}
                                        for r, p in zip(test, predicted, strict=True)])
    for filename, value in [("trained_head.json", artifact), ("vitaminc_report.json", report),
                            ("vitaminc_manifest.json", [{k:v for k,v in r.items() if k not in {"claim","source"}}
                                                        for r in train + test])]:
        (ROOT / filename).write_text(json.dumps(value, indent=2), encoding="utf-8")
    saved = json.loads((ROOT / "trained_head.json").read_text(encoding="utf-8"))
    assert predict(saved, encoder, test[0]["claim"], test[0]["source"]) == predicted[0]
    print(f"Accuracy {report['accuracy']:.1%}; macro F1 {report['macro avg']['f1-score']:.3f}; majority {report['majority_baseline_accuracy']:.1%}", flush=True)


if __name__ == "__main__":
    main()
