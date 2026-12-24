"""BERT WordPiece tokenizer in plain Python.

It mirrors web/embedder.js line for line, so the browser and this pipeline
split text into exactly the same tokens.
"""
from __future__ import annotations

import unicodedata
from pathlib import Path


def is_punctuation(ch: str) -> bool:
    cp = ord(ch)
    if 33 <= cp <= 47 or 58 <= cp <= 64 or 91 <= cp <= 96 or 123 <= cp <= 126:
        return True
    return unicodedata.category(ch).startswith("P")


class WordPiece:
    def __init__(self, vocab_path: str | Path, max_tokens: int = 128):
        lines = Path(vocab_path).read_text(encoding="utf-8").split("\n")
        self.vocab = {token: i for i, token in enumerate(lines) if token}
        self.max_tokens = max_tokens
        self.cls, self.sep, self.unk = self.vocab["[CLS]"], self.vocab["[SEP]"], self.vocab["[UNK]"]

    def split(self, text: str) -> list[str]:
        text = unicodedata.normalize("NFD", text.lower())
        text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
        words, current = [], ""
        for ch in text:
            if ch.isspace():
                if current:
                    words.append(current)
                current = ""
            elif is_punctuation(ch):
                if current:
                    words.append(current)
                words.append(ch)
                current = ""
            else:
                current += ch
        if current:
            words.append(current)
        return words

    def pieces(self, word: str) -> list[int]:
        if len(word) > 100:
            return [self.unk]
        out, start = [], 0
        while start < len(word):
            end = len(word)
            found = None
            while start < end:
                piece = ("##" if start else "") + word[start:end]
                if piece in self.vocab:
                    found = self.vocab[piece]
                    break
                end -= 1
            if found is None:
                return [self.unk]
            out.append(found)
            start = end
        return out

    def encode(self, text: str) -> list[int]:
        ids = [i for word in self.split(text) for i in self.pieces(word)]
        return [self.cls, *ids[: self.max_tokens - 2], self.sep]
