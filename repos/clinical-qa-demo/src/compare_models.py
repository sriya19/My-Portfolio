"""Compare embedding models on the same notes and questions.

The original course project used all-MiniLM-L6-v2. This script shows how other
small models of similar size do on this question set, which is why the demo
uses gte-small.

Usage:
    python src/compare_models.py models/all-MiniLM-L6-v2 models/gte-small [more model folders]
"""
from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path

from build_index import flatten
from embed import Embedder
from retrieve import rank_passages

ROOT = Path(__file__).resolve().parent.parent


def main(model_dirs: list[str]) -> None:
    corpus = json.loads((ROOT / "data" / "notes.json").read_text())
    questions = [q for q in json.loads((ROOT / "data" / "questions.json").read_text()) if q["answerable"]]
    sentences = flatten(corpus["notes"])
    by_patient = defaultdict(list)
    for s in sentences:
        by_patient[s["patient_id"]].append(s)

    table = {}
    for model_dir in model_dirs:
        embedder = Embedder(model_dir)
        vectors = embedder.embed([f"{s['context']} {s['text']}" for s in sentences])
        queries = embedder.embed([q["question"] for q in questions])
        ranks = []
        for q, vector in zip(questions, queries):
            pool = by_patient[q["patient_id"]]
            accepted = {(a["note_id"], a["sentence"]) for a in q["accepted"]}
            gold = {s["passage"] for s in pool if (s["note_id"], s["text"]) in accepted}
            ranked = rank_passages(vectors[[s["id"] for s in pool]] @ vector, [s["passage"] for s in pool])
            ranks.append(next(k + 1 for k, item in enumerate(ranked) if item[0] in gold))
        table[embedder.name] = dict(
            questions=len(ranks),
            hit_at_1=round(sum(k == 1 for k in ranks) / len(ranks), 4),
            hit_at_3=round(sum(k <= 3 for k in ranks) / len(ranks), 4),
            model_megabytes=round((Path(model_dir) / "model_quantized.onnx").stat().st_size / 1e6, 1),
        )
        print(f"{embedder.name:28s} hit@1 {table[embedder.name]['hit_at_1']:.3f}  hit@3 {table[embedder.name]['hit_at_3']:.3f}  "
              f"({table[embedder.name]['model_megabytes']} MB)")
    (ROOT / "results").mkdir(exist_ok=True)
    (ROOT / "results" / "model_comparison.json").write_text(json.dumps(table, indent=2) + "\n")


if __name__ == "__main__":
    main(sys.argv[1:] or [str(ROOT / "models" / "gte-small")])
