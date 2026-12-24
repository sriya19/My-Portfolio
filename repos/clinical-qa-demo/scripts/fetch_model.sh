#!/usr/bin/env bash
# Downloads the quantized gte-small embedding model (MIT licence) from Hugging Face.
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)/models/gte-small"
mkdir -p "$DIR"
BASE="https://huggingface.co/Xenova/gte-small/resolve/main"
curl -fL -o "$DIR/model_quantized.onnx" "$BASE/onnx/model_quantized.onnx"
curl -fL -o "$DIR/vocab.txt" "$BASE/vocab.txt"
echo "Model saved to $DIR"
