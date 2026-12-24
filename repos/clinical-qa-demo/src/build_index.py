"""Embed every sentence of the notes, build a FAISS index and export the browser bundle.

Usage:
    python src/build_index.py [--model-dir models/gte-small]
"""
from __future__ import annotations

import argparse
import base64
import json
from pathlib import Path

import faiss
import numpy as np

from embed import DEFAULT_MODEL_DIR, Embedder
from retrieve import quantize

ROOT = Path(__file__).resolve().parent.parent


def flatten(notes: list[dict]) -> list[dict]:
    """One row per sentence, with the note title and section heading kept as context."""
    rows, passage = [], -1
    for note in notes:
        for section in note["sections"]:
            passage += 1
            for text in section["sentences"]:
                rows.append(dict(id=len(rows), patient_id=note["patient_id"], note_id=note["id"], passage=passage, text=text,
                                 context=f"{note['title']}. {section['heading']}."))
    return rows


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--model-dir", default=str(DEFAULT_MODEL_DIR))
    args = parser.parse_args()

    corpus = json.loads((ROOT / "data" / "notes.json").read_text())
    questions = json.loads((ROOT / "data" / "questions.json").read_text())
    sentences = flatten(corpus["notes"])
    embedder = Embedder(args.model_dir)
    # Each sentence is embedded together with its note title and section heading.
    # A line such as "Return if fever comes back" only reads as discharge advice with that context.
    vectors = embedder.embed([f"{s['context']} {s['text']}" for s in sentences])
    question_vectors = embedder.embed([q["question"] for q in questions])

    # FAISS index over the full-precision vectors, as in the original project.
    index = faiss.IndexFlatIP(vectors.shape[1])
    index.add(vectors)
    (ROOT / "index").mkdir(exist_ok=True)
    faiss.write_index(index, str(ROOT / "index" / "sentences.faiss"))
    np.save(ROOT / "index" / "sentences.npy", vectors)
    np.save(ROOT / "index" / "questions.npy", question_vectors)
    (ROOT / "index" / "sentences.json").write_text(json.dumps(sentences, indent=1) + "\n")

    # The browser gets 8-bit vectors: one byte per dimension instead of four.
    scale = float(127 / max(np.abs(vectors).max(), np.abs(question_vectors).max()))
    lookup = {(s["note_id"], s["text"]): s["id"] for s in sentences}
    bundle = dict(
        notice=corpus["notice"],
        model=dict(name=embedder.name, dim=int(vectors.shape[1]), scale=scale),
        patients=corpus["patients"],
        notes=[dict(id=n["id"], patient_id=n["patient_id"], title=n["title"], date=n["date"],
                    sections=[dict(heading=sec["heading"], sentences=[lookup[(n["id"], t)] for t in sec["sentences"]]) for sec in n["sections"]])
               for n in corpus["notes"]],
        sentences=[dict(p=s["patient_id"], n=s["note_id"], g=s["passage"], t=s["text"], c=s["context"]) for s in sentences],
        sentence_vectors=base64.b64encode(quantize(vectors, scale).tobytes()).decode(),
        questions=[dict(id=q["id"], p=q["patient_id"], q=q["question"], style=q["style"],
                        accepted=[lookup[(a["note_id"], a["sentence"])] for a in q["accepted"]]) for q in questions],
        question_vectors=base64.b64encode(quantize(question_vectors, scale).tobytes()).decode(),
    )
    (ROOT / "export").mkdir(exist_ok=True)
    (ROOT / "export" / "corpus.json").write_text(json.dumps(bundle, separators=(",", ":")) + "\n")
    size = (ROOT / "export" / "corpus.json").stat().st_size / 1024
    print(f"{len(sentences)} sentences and {len(questions)} questions embedded with {embedder.name} ({vectors.shape[1]} dimensions). "
          f"FAISS index written. Browser bundle: {size:.0f} KB.")


if __name__ == "__main__":
    main()
