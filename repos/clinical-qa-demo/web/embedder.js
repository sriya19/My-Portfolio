// Sentence embeddings in the browser: a WordPiece tokenizer plus the quantized
// gte-small model on ONNX Runtime Web. Nothing here is downloaded until
// createEmbedder() is called, and nothing leaves the visitor's device.
// The tokenizer mirrors src/wordpiece.py in the clinical-qa-demo repository.

const isPunctuation = (ch) => {
  const cp = ch.codePointAt(0);
  if ((cp >= 33 && cp <= 47) || (cp >= 58 && cp <= 64) || (cp >= 91 && cp <= 96) || (cp >= 123 && cp <= 126)) return true;
  return /\p{P}/u.test(ch);
};

export class WordPiece {
  constructor(vocabText, maxTokens = 128) {
    this.vocab = new Map();
    vocabText.split('\n').forEach((token, i) => { if (token) this.vocab.set(token, i); });
    this.maxTokens = maxTokens;
    this.cls = this.vocab.get('[CLS]');
    this.sep = this.vocab.get('[SEP]');
    this.unk = this.vocab.get('[UNK]');
  }

  split(text) {
    const clean = text.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '');
    const out = [];
    let current = '';
    for (const ch of clean) {
      if (/\s/.test(ch)) { if (current) out.push(current); current = ''; }
      else if (isPunctuation(ch)) { if (current) out.push(current); out.push(ch); current = ''; }
      else current += ch;
    }
    if (current) out.push(current);
    return out;
  }

  pieces(word) {
    const chars = [...word];
    if (chars.length > 100) return [this.unk];
    const out = [];
    let start = 0;
    while (start < chars.length) {
      let end = chars.length;
      let found = null;
      while (start < end) {
        const piece = (start ? '##' : '') + chars.slice(start, end).join('');
        if (this.vocab.has(piece)) { found = this.vocab.get(piece); break; }
        end--;
      }
      if (found === null) return [this.unk];
      out.push(found);
      start = end;
    }
    return out;
  }

  encode(text) {
    const ids = this.split(text).flatMap((word) => this.pieces(word));
    return [this.cls, ...ids.slice(0, this.maxTokens - 2), this.sep];
  }
}

async function download(url, onProgress, done, total) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not download ${url}`);
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done: finished, value } = await reader.read();
    if (finished) break;
    chunks.push(value);
    received += value.length;
    onProgress?.((done + received) / total);
  }
  const out = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.length; }
  return out;
}

// Sizes in bytes, used only to draw the progress bar.
export const MODEL_BYTES = 34014426;
export const RUNTIME_BYTES = 14848852;
export const DOWNLOAD_MB = Math.round((MODEL_BYTES + RUNTIME_BYTES) / 1e6);

export async function createEmbedder({ base, onProgress }) {
  const total = MODEL_BYTES + RUNTIME_BYTES;
  const ort = await import(`${base}vendor/ort/ort.wasm.min.mjs`);
  ort.env.wasm.numThreads = 1;                    // no cross-origin isolation on static hosting
  const [vocabText, wasmBinary] = await Promise.all([
    fetch(`${base}demos/shared/models/gte-small/vocab.txt`).then((r) => r.text()),
    download(`${base}vendor/ort/ort-wasm-simd-threaded.wasm`, onProgress, 0, total),
  ]);
  ort.env.wasm.wasmBinary = wasmBinary.buffer;
  ort.env.wasm.wasmPaths = `${base}vendor/ort/`;
  const model = await download(`${base}demos/shared/models/gte-small/model_quantized.onnx`, onProgress, RUNTIME_BYTES, total);
  const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  const tokenizer = new WordPiece(vocabText);
  const needsTypes = session.inputNames.includes('token_type_ids');

  async function embed(text) {
    const ids = tokenizer.encode(text);
    const n = ids.length;
    const feeds = {
      input_ids: new ort.Tensor('int64', BigInt64Array.from(ids, (v) => BigInt(v)), [1, n]),
      attention_mask: new ort.Tensor('int64', new BigInt64Array(n).fill(1n), [1, n]),
    };
    if (needsTypes) feeds.token_type_ids = new ort.Tensor('int64', new BigInt64Array(n), [1, n]);
    const output = await session.run(feeds);
    const hidden = output[session.outputNames[0]];
    const dim = hidden.dims[2];
    const vector = new Float32Array(dim);
    for (let t = 0; t < n; t++) for (let d = 0; d < dim; d++) vector[d] += hidden.data[t * dim + d];
    let norm = 0;
    for (let d = 0; d < dim; d++) { vector[d] /= n; norm += vector[d] * vector[d]; }
    norm = Math.sqrt(norm) || 1;
    for (let d = 0; d < dim; d++) vector[d] /= norm;
    return vector;
  }

  return { embed, tokenizer };
}
