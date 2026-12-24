"""Ranking functions shared by the index builder and the evaluation.

Two ways to rank the sentences of one patient's notes for a question:
  keyword   BM25 on word overlap. Instant, needs no model.
  semantic  cosine similarity of sentence embeddings.

A passage is one section of a note. Its score is the score of its best
sentence, and that sentence is the one the demo highlights.
The browser demo implements the same functions in JavaScript.
"""
from __future__ import annotations

import math
import re

import numpy as np

STOP = set("a an the is are was were be been do does did has have had of in on at to for with by from and or as it its "
           "this that these those he she his her him they them their there what which who whom when where why how patient".split())


def words(text: str) -> list[str]:
    out = []
    for w in re.findall(r"[a-z0-9]+", text.lower()):
        if w in STOP:
            continue
        if len(w) > 3 and w.endswith("s") and not w.endswith("ss"):
            w = w[:-1]
        out.append(w)
    return out


def bm25_scores(question: str, sentences: list[str], k1: float = 1.4, b: float = 0.6) -> np.ndarray:
    docs = [words(s) for s in sentences]
    n = len(docs)
    avg = sum(len(d) for d in docs) / max(1, n)
    scores = np.zeros(n, dtype=np.float32)
    for term in set(words(question)):
        df = sum(term in d for d in docs)
        if not df:
            continue
        idf = math.log(1 + (n - df + 0.5) / (df + 0.5))
        for i, d in enumerate(docs):
            tf = d.count(term)
            if tf:
                scores[i] += idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * len(d) / avg))
    return scores


def quantize(vectors: np.ndarray, scale: float) -> np.ndarray:
    return np.clip(np.round(vectors * scale), -127, 127).astype(np.int8)


def semantic_scores(query: np.ndarray, sentence_int8: np.ndarray, scale: float) -> np.ndarray:
    """Cosine similarity against the 8-bit sentence vectors the browser uses."""
    vectors = sentence_int8.astype(np.float32) / scale
    vectors /= np.linalg.norm(vectors, axis=1, keepdims=True)
    return vectors @ query


def rank_passages(scores: np.ndarray, passage_of: list[int]) -> list[tuple[int, int, float]]:
    """Passages from best to worst as (passage, best sentence, score)."""
    best: dict[int, tuple[int, float]] = {}
    for i, (score, passage) in enumerate(zip(scores, passage_of)):
        if passage not in best or score > best[passage][1]:
            best[passage] = (i, float(score))
    return sorted(((p, i, s) for p, (i, s) in best.items()), key=lambda item: -item[2])
