"""Measure how often retrieval finds the passage that answers each question.

- Retrieval is scoped to one patient's notes, the same as in the demo.
- A passage is one section of a note. A hit means the passage that holds the
  known answer is ranked first (hit@1) or in the first three (hit@3).
- The "not found" threshold is chosen on patients P01 to P06. Every number
  that depends on it is reported on patients P07 to P12, which it never saw.

Usage:
    python src/evaluate.py          # after build_index.py
"""
from __future__ import annotations

import json
from collections import defaultdict
from pathlib import Path

import numpy as np

from retrieve import bm25_scores, quantize, rank_passages, semantic_scores

ROOT = Path(__file__).resolve().parent.parent
METHODS = ("keyword", "semantic")


def rouge_l(candidate: str, reference: str) -> float:
    a, b = candidate.lower().split(), reference.lower().split()
    table = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i, x in enumerate(a):
        for j, y in enumerate(b):
            table[i + 1][j + 1] = table[i][j] + 1 if x == y else max(table[i][j + 1], table[i + 1][j])
    lcs = table[-1][-1]
    if not lcs:
        return 0.0
    precision, recall = lcs / len(a), lcs / len(b)
    return 2 * precision * recall / (precision + recall)


def rank_questions(questions, question_vectors, sentences, sentence_int8, scale):
    by_patient = defaultdict(list)
    for s in sentences:
        by_patient[s["patient_id"]].append(s)
    rows = []
    for q, vector in zip(questions, question_vectors):
        pool = by_patient[q["patient_id"]]
        ids = [s["id"] for s in pool]
        passage_of = [s["passage"] for s in pool]
        accepted = {(a["note_id"], a["sentence"]) for a in q["accepted"]}
        gold_passages = {s["passage"] for s in pool if (s["note_id"], s["text"]) in accepted}
        gold_sentences = {i for i, s in enumerate(pool) if (s["note_id"], s["text"]) in accepted}
        scores = dict(
            keyword=bm25_scores(q["question"], [f"{s['context']} {s['text']}" for s in pool]),
            semantic=semantic_scores(vector, sentence_int8[ids], scale),
        )
        row = dict(q=q, top={}, passage_rank={}, sentence_hit={}, best={})
        for name, values in scores.items():
            ranked = rank_passages(values, passage_of)
            row["top"][name] = ranked[0][2]
            row["best"][name] = pool[ranked[0][1]]["text"]
            row["passage_rank"][name] = next((k + 1 for k, item in enumerate(ranked) if item[0] in gold_passages), None)
            row["sentence_hit"][name] = ranked[0][1] in gold_sentences
        rows.append(row)
    return rows, round(len(sentences) / len(by_patient)), round(len({s["passage"] for s in sentences}) / len(by_patient))


def retrieval(subset):
    out = {}
    for name in METHODS:
        ranks = [r["passage_rank"][name] for r in subset]
        out[name] = dict(
            questions=len(subset),
            hit_at_1=round(float(np.mean([k == 1 for k in ranks])), 4),
            hit_at_3=round(float(np.mean([k <= 3 for k in ranks])), 4),
            mrr=round(float(np.mean([1 / k for k in ranks])), 4),
            exact_sentence=round(float(np.mean([r["sentence_hit"][name] for r in subset])), 4),
            rouge_l=round(float(np.mean([rouge_l(r["best"][name], r["q"]["answer"]) for r in subset])), 4),
        )
    return out


def main() -> None:
    bundle = json.loads((ROOT / "export" / "corpus.json").read_text())
    scale = bundle["model"]["scale"]
    sentences = json.loads((ROOT / "index" / "sentences.json").read_text())
    questions = json.loads((ROOT / "data" / "questions.json").read_text())
    question_vectors = quantize(np.load(ROOT / "index" / "questions.npy"), scale).astype(np.float32)
    question_vectors /= np.linalg.norm(question_vectors, axis=1, keepdims=True)
    rows, per_patient, passages = rank_questions(questions, question_vectors, sentences, quantize(np.load(ROOT / "index" / "sentences.npy"), scale), scale)

    answerable = [r for r in rows if r["q"]["answerable"]]
    results = dict(
        model=bundle["model"]["name"],
        scope=f"Each question is ranked against that patient's four notes: about {passages} passages and {per_patient} sentences.",
        questions=dict(total=len(rows), answerable=len(answerable), unanswerable=len(rows) - len(answerable)),
        retrieval_all=retrieval(answerable),
        retrieval_direct=retrieval([r for r in answerable if r["q"]["style"] == "direct"]),
        retrieval_paraphrase=retrieval([r for r in answerable if r["q"]["style"] == "paraphrase"]),
    )

    # "Not found" rule: refuse when the best semantic score is under a threshold.
    dev = [r for r in rows if r["q"]["patient_id"] <= "P06"]
    test = [r for r in rows if r["q"]["patient_id"] > "P06"]

    def balanced(subset, threshold):
        yes = [r["top"]["semantic"] >= threshold for r in subset if r["q"]["answerable"]]
        no = [r["top"]["semantic"] < threshold for r in subset if not r["q"]["answerable"]]
        return (np.mean(yes) + np.mean(no)) / 2

    candidates = np.round(np.arange(0.50, 0.95, 0.005), 3)
    threshold = float(max(candidates, key=lambda t: (balanced(dev, t), -t)))
    test_yes = [r for r in test if r["q"]["answerable"]]
    test_no = [r for r in test if not r["q"]["answerable"]]
    shown = [r for r in test_yes if r["top"]["semantic"] >= threshold]
    results["not_found"] = dict(
        threshold=threshold, chosen_on="patients P01 to P06", reported_on="patients P07 to P12",
        answerable_questions=len(test_yes),
        answered_with_right_passage=int(sum(r["passage_rank"]["semantic"] == 1 for r in shown)),
        answered_with_wrong_passage=int(sum(r["passage_rank"]["semantic"] != 1 for r in shown)),
        wrongly_refused=len(test_yes) - len(shown),
        unanswerable_questions=len(test_no),
        correctly_refused=int(sum(r["top"]["semantic"] < threshold for r in test_no)),
        answered_when_it_should_refuse=int(sum(r["top"]["semantic"] >= threshold for r in test_no)),
    )
    (ROOT / "results").mkdir(exist_ok=True)
    (ROOT / "results" / "evaluation.json").write_text(json.dumps(results, indent=2) + "\n")

    # The demo needs the threshold and shows the headline numbers.
    bundle["not_found_threshold"] = threshold
    bundle["evaluation"] = results
    (ROOT / "export" / "corpus.json").write_text(json.dumps(bundle, separators=(",", ":")) + "\n")

    print(results["scope"])
    print(f"{'method':9s} {'hit@1':>6s} {'hit@3':>6s} {'MRR':>6s} {'exact sentence':>15s}   direct hit@1  paraphrase hit@1")
    for name in METHODS:
        a, d, p = (results[k][name] for k in ("retrieval_all", "retrieval_direct", "retrieval_paraphrase"))
        print(f"{name:9s} {a['hit_at_1']:6.3f} {a['hit_at_3']:6.3f} {a['mrr']:6.3f} {a['exact_sentence']:15.3f}   {d['hit_at_1']:11.3f}  {p['hit_at_1']:15.3f}")
    print("not found rule:", json.dumps(results["not_found"]))


if __name__ == "__main__":
    main()
