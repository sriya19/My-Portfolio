# Embedding model used by the search demos

`gte-small/model_quantized.onnx` and `gte-small/vocab.txt` are the quantized
ONNX export of **gte-small** by Alibaba DAMO Academy (`thenlper/gte-small`),
taken from the `Xenova/gte-small` repository on Hugging Face. The model is
released under the MIT licence.

The files are served from this site so the demos do not depend on another
host. They are downloaded only when a visitor chooses to load the model.
