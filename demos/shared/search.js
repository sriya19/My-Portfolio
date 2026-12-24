// Keyword (BM25) and semantic ranking, shared by the search demos.
// These functions mirror src/retrieve.py in the clinical-qa-demo repository.

const STOP = new Set(('a an the is are was were be been do does did has have had of in on at to for with by from and or as it its ' +
  'this that these those he she his her him they them their there what which who whom when where why how patient').split(' '));

export function words(text) {
  const out = [];
  for (let w of text.toLowerCase().match(/[a-z0-9]+/g) || []) {
    if (STOP.has(w)) continue;
    if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
    out.push(w);
  }
  return out;
}

export function bm25Scores(question, texts, k1 = 1.4, b = 0.6) {
  const docs = texts.map(words);
  const n = docs.length;
  const avg = docs.reduce((sum, d) => sum + d.length, 0) / Math.max(1, n);
  const scores = new Float32Array(n);
  for (const term of new Set(words(question))) {
    const df = docs.filter((d) => d.includes(term)).length;
    if (!df) continue;
    const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
    docs.forEach((d, i) => {
      const tf = d.filter((w) => w === term).length;
      if (tf) scores[i] += idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * d.length / avg));
    });
  }
  return scores;
}

// Vectors are shipped as one signed byte per dimension, base64 encoded.
export function decodeVectors(base64, dim) {
  const raw = atob(base64);
  const bytes = new Int8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const count = bytes.length / dim;
  const rows = [];
  for (let r = 0; r < count; r++) {
    const row = new Float32Array(dim);
    let norm = 0;
    for (let d = 0; d < dim; d++) { row[d] = bytes[r * dim + d]; norm += row[d] * row[d]; }
    norm = Math.sqrt(norm) || 1;
    for (let d = 0; d < dim; d++) row[d] /= norm;
    rows.push(row);
  }
  return rows;
}

export function cosine(a, b) {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

// Passages from best to worst. A passage scores as its best sentence.
export function rankPassages(scores, passageOf) {
  const best = new Map();
  scores.forEach((score, i) => {
    const current = best.get(passageOf[i]);
    if (!current || score > current.score) best.set(passageOf[i], { passage: passageOf[i], sentence: i, score });
  });
  return [...best.values()].sort((x, y) => y.score - x.score);
}
