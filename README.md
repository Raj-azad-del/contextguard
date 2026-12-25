# ContextGuard with a classifier trained on VitaminC

VitaminC is a published fact-verification benchmark built around Wikipedia
revisions. This release trains the neural classification head on an identified
sample of its published training split and evaluates on a sample from its
official validation split. Shared page names and exact claims are excluded from
evaluation. The manifest records the original row indices and identifiers.
The original benchmark labels are SUPPORTS, REFUTES, and NOT ENOUGH INFO.

Dataset: https://huggingface.co/datasets/tals/vitaminc
Paper: https://aclanthology.org/2021.naacl-main.52/
Dataset license: CC BY-SA 3.0.

## Run
Install requirements if needed, then run python app.py and open
http://127.0.0.1:8765. The app loads trained_head.json and shows the benchmark
classifier's prediction alongside the ContextGuard verdict. Its built-in
browser examples are illustrative. For a reviewed corpus, run
python app.py --corpus path/to/corpus.json.

## Reproduce
Run python train_vitaminc.py. It fetches the original examples and fits the
head on frozen MiniLM embeddings. The validation split was used to iterate on the model. The report includes per-class metrics,
majority baseline and confusion matrix. Model weights and row IDs are included.
The original benchmark labels do not annotate omission, exaggeration, or
numerical distortion. Those categories remain rule-based in ContextGuard.


## Screenshot and article input
Upload a PNG, JPEG or WebP screenshot up to 4 MB for local English OCR,
or enter a public article URL to extract its headline. Review and edit the
imported text before running analysis. A link or screenshot supplies a claim
rather than a verified evidence passage. Pages that block automated access
can be handled by pasting their claim.

## Live evidence search
The live mode discovers public pages through Google News RSS, DuckDuckGo
and Bing. The search services receive the edited claim text. The app reads
the original result pages and shows links to the publishers. The publisher
allowlist is used as a provenance signal during adjudication only.
A decisive result from other domains requires corroborating publisher hosts.

For full Google organic web results, obtain a Serper API key from
https://serper.dev/ and set SERPER_API_KEY in the VS Code terminal before
running the app. Keep the key outside the code and ZIP. The UI lists the
search providers that responded. Without a key, the public providers
are available, subject to rate limits and publisher access restrictions.

Run python app.py --port 8771, then open http://127.0.0.1:8771.
