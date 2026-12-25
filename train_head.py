"""Features and inference for the trained MiniLM classification head."""
import re

import numpy as np

ENCODER = "sentence-transformers/all-MiniLM-L6-v2"


def features(encoder, claims, sources):
    a = encoder.encode(claims, normalize_embeddings=True)
    b = encoder.encode(sources, normalize_embeddings=True)
    numeric = [[float(bool(x and y and x != y))]
               for claim, source in zip(claims, sources, strict=True)
               for x, y in [(re.findall(r"\d+", claim), re.findall(r"\d+", source))]]
    overlaps = []
    for claim, source in zip(claims, sources, strict=True):
        claim_words = set(re.findall(r"\w+", claim.lower()))
        source_words = set(re.findall(r"\w+", source.lower()))
        overlaps.append(len(claim_words & source_words) / max(1, len(claim_words)))
    return np.column_stack((a, b, abs(a - b), numeric, 5 * np.sum(a * b, axis=1), overlaps))


def predict(artifact, encoder, claim, source):
    vector = features(encoder, [claim], [source])
    for index, (weights, biases) in enumerate(zip(artifact["weights"], artifact["biases"], strict=True)):
        vector = vector @ np.asarray(weights) + np.asarray(biases)
        if index < len(artifact["weights"]) - 1:
            vector = np.maximum(vector, 0)
    return artifact["labels"][int(vector.argmax())]

