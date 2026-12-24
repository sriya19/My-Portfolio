"""Sentence embeddings from a small BERT-style model, run through ONNX Runtime.

The same quantized ONNX file and the same tokenizer logic are used here and in
the browser demo, so a question embedded in the browser lands in the same
space as the notes embedded here.

The default model is gte-small. The original course project used
all-MiniLM-L6-v2; src/compare_models.py measures both on this question set.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import onnxruntime as ort

from wordpiece import WordPiece

DEFAULT_MODEL_DIR = Path(__file__).resolve().parent.parent / "models" / "gte-small"


class Embedder:
    def __init__(self, model_dir: str | Path = DEFAULT_MODEL_DIR, max_tokens: int = 128):
        model_dir = Path(model_dir)
        if not (model_dir / "model_quantized.onnx").exists():
            raise FileNotFoundError(f"No model in {model_dir}. Run scripts/fetch_model.sh first.")
        self.name = model_dir.name
        self.tokenizer = WordPiece(model_dir / "vocab.txt", max_tokens)
        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        self.session = ort.InferenceSession(str(model_dir / "model_quantized.onnx"), options, providers=["CPUExecutionProvider"])
        self.inputs = {i.name for i in self.session.get_inputs()}

    def embed(self, texts: list[str], batch_size: int = 32) -> np.ndarray:
        out = []
        for start in range(0, len(texts), batch_size):
            encoded = [self.tokenizer.encode(t) for t in texts[start:start + batch_size]]
            width = max(len(e) for e in encoded)
            ids = np.zeros((len(encoded), width), dtype=np.int64)
            mask = np.zeros((len(encoded), width), dtype=np.int64)
            for row, e in enumerate(encoded):
                ids[row, :len(e)] = e
                mask[row, :len(e)] = 1
            feed = {"input_ids": ids, "attention_mask": mask}
            if "token_type_ids" in self.inputs:
                feed["token_type_ids"] = np.zeros_like(ids)
            hidden = self.session.run(None, feed)[0]
            weights = mask[:, :, None].astype(np.float32)
            pooled = (hidden * weights).sum(axis=1) / weights.sum(axis=1)          # mean over real tokens
            out.append(pooled / np.linalg.norm(pooled, axis=1, keepdims=True))     # unit length
        return np.vstack(out).astype(np.float32)
