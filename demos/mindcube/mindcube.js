// Mindcube demo: keyword and semantic search over public CDC dataset records,
// with a 3D map of the catalog. Everything runs in the browser.
import { startTheme, firstPaint, el, cssVar, calm } from '../shared/demo.js';
import { bm25Scores, decodeVectors, cosine, words } from '../shared/search.js';
import { createEmbedder, DOWNLOAD_MB } from '../shared/embedder.js';

const $ = (id) => document.getElementById(id);
const TOP = 12;

await firstPaint;
// The 3D map code (three.js) loads alongside the catalog, after the page has painted.
const [catalog, { createMap }] = await Promise.all([
  fetch('catalog.json').then((r) => r.json()),
  import('./map.js'),
]);
const records = catalog.records;
const vectors = decodeVectors(catalog.vectors, catalog.model.dim);
const suggestedVectors = decodeVectors(catalog.suggested_vectors, catalog.model.dim);
const texts = records.map((r) => `${r.name}. ${r.text} ${r.tags.join(' ')}`);
const topicName = new Map(catalog.topics.map((t) => [t.id, t.label]));

const state = { embedder: null, loading: false, results: [], picked: -1, last: null };

$('sourceNote').textContent = `A small public sample of the capstone: ${records.length} dataset records from data.cdc.gov. The full project covered more than 1,300 CDC and SAMHSA datasets.`;

// ---------- Map ----------

const map = createMap({ holder: $('map'), records, topics: catalog.topics, onPick: pick, cssVar, calm });
if (!map) {
  $('map').replaceChildren(el('p', { class: 'map-fallback', text: 'The 3D map needs WebGL, which this browser does not offer. Search and results still work.' }));
} else {
  $('zoomIn').addEventListener('click', () => map.zoom(-0.9));
  $('zoomOut').addEventListener('click', () => map.zoom(0.9));
  $('spin').addEventListener('click', () => {
    map.spin(!map.isSpinning());
    $('spin').setAttribute('aria-pressed', String(map.isSpinning()));
    $('spin').textContent = map.isSpinning() ? 'Turning' : 'Still';
  });
  $('spin').setAttribute('aria-pressed', String(map.isSpinning()));
  $('spin').textContent = map.isSpinning() ? 'Turning' : 'Still';
}

// ---------- Search ----------

function rankOf(scores) {
  return { order: scores.map((s, i) => i).sort((a, b) => scores[b] - scores[a]) };
}

async function search(text, vector = null) {
  const query = text.trim();
  if (!query) return;
  let mode = document.querySelector('input[name="mode"]:checked').value;
  const status = $('searchStatus');
  status.classList.remove('is-error');

  if (mode !== 'keyword' && !vector) {
    if (state.embedder) vector = await state.embedder.embed(query);
    else mode = 'keyword-only';
  }
  let chosen;
  if (mode === 'meaning') {
    const semantic = vectors.map((v) => cosine(vector, v));
    chosen = rankOf(semantic).order.slice(0, TOP).map((i) => ({ i, why: 'meaning' }));
  } else {
    const keyword = [...bm25Scores(query, texts)];
    chosen = rankOf(keyword).order.filter((i) => keyword[i] > 0).slice(0, TOP).map((i) => ({ i, why: 'keywords' }));
  }
  state.results = chosen;
  state.last = { query, hadVector: Boolean(vector) };
  const how = mode === 'meaning' ? 'by meaning' : 'by keywords';
  status.textContent = chosen.length
    ? `${chosen.length} best matches for "${query}", searched ${how}.${mode === 'keyword-only' ? ' Load the model below to search your own words by meaning.' : ''}`
    : `No record contains those words.${mode === 'keyword-only' ? ' Load the model below to search by meaning instead.' : ''}`;
  drawResults(query);
  if (chosen.length) pick(chosen[0].i, false); else { state.picked = -1; map?.setStates([], -1); }
}

function snippet(record, query) {
  const terms = new Set(words(query));
  const text = record.text.length > 220 ? `${record.text.slice(0, 220)}...` : record.text;
  const parts = text.split(/(\s+)/).map((token) => (terms.size && words(token).some((w) => terms.has(w)) ? el('mark', { text: token }) : token));
  return el('span', { class: 'snip' }, parts);
}

function drawResults(query) {
  const list = $('results');
  if (!state.results.length) { list.replaceChildren(el('li', { class: 'hint', text: 'Nothing matched. Try other words, or search by meaning.' })); return; }
  list.replaceChildren(...state.results.map(({ i, why }, k) => {
    const r = records[i];
    const button = el('button', { type: 'button', class: 'result', 'aria-pressed': String(state.picked === i), 'data-index': i }, [
      el('strong', { text: `${k + 1}. ${r.name}` }),
      el('small', { text: `${topicName.get(r.topic)}. Updated ${r.updated || 'date not given'}. Found by ${why}.` }),
      snippet(r, query),
    ]);
    button.addEventListener('click', () => pick(i, false));
    return el('li', {}, button);
  }));
}

function pick(i, fromMap = true) {
  state.picked = i;
  const r = records[i];
  map?.setStates(state.results.map((x) => x.i), i);
  document.querySelectorAll('#results .result').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.index) === i)));
  if (fromMap) document.querySelector(`#results .result[data-index="${i}"]`)?.scrollIntoView({ block: 'nearest' });
  $('detail').replaceChildren(el('div', { class: 'detail' }, [
    el('h3', { text: r.name }),
    el('p', { class: 'meta', text: `${topicName.get(r.topic)}. Category on data.cdc.gov: ${r.category}. Updated ${r.updated || 'date not given'}.` }),
    el('p', { class: 'text', tabindex: '0', text: r.text }),
    r.tags.length ? el('ul', { class: 'chips' }, r.tags.map((t) => el('li', { text: t }))) : null,
    el('a', { class: 'text-link', href: r.url, target: '_blank', rel: 'noopener' }, ['Open on data.cdc.gov', (() => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('class', 'icon'); s.setAttribute('aria-hidden', 'true'); const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', '#i-external'); s.append(u); return s; })()]),
  ]));
}

// ---------- Model ----------

async function loadModel() {
  if (state.embedder || state.loading) return;
  state.loading = true;
  const button = $('loadModel');
  const bar = $('modelProgress');
  button.disabled = true;
  bar.hidden = false;
  $('modelStatus').classList.remove('is-error');
  $('modelStatus').textContent = `Downloading ${DOWNLOAD_MB} MB...`;
  try {
    state.embedder = await createEmbedder({ base: '../../', onProgress: (share) => { bar.firstElementChild.style.width = `${Math.round(share * 100)}%`; } });
    await state.embedder.embed('warm up');
    bar.hidden = true;
    button.hidden = true;
    $('modelStatus').textContent = 'Model loaded. It runs on your device, and your searches are not sent anywhere.';
    if (state.last && !state.last.hadVector) search(state.last.query);
  } catch (error) {
    console.warn(error);
    bar.hidden = true;
    button.disabled = false;
    $('modelStatus').classList.add('is-error');
    $('modelStatus').textContent = 'The model could not be loaded in this browser. Keyword search still works.';
  } finally {
    state.loading = false;
  }
}

// ---------- Start ----------

startTheme(() => map?.setTheme());
$('loadModel').textContent = `Load the model to search your own words by meaning (${DOWNLOAD_MB} MB)`;
$('suggestions').append(...catalog.suggested.map((s, k) => {
  const chip = el('button', { type: 'button', 'aria-pressed': 'false', text: s.q });
  chip.addEventListener('click', () => {
    $('query').value = s.q;
    $('suggestions').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === chip)));
    search(s.q, suggestedVectors[k]);
  });
  return chip;
}));
$('searchForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const text = $('query').value;
  const known = catalog.suggested.findIndex((s) => s.q === text.trim());
  $('suggestions').querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', String(k === known)));
  search(text, known >= 0 ? suggestedVectors[known] : null);
});
document.querySelectorAll('input[name="mode"]').forEach((radio) => radio.addEventListener('change', () => {
  if (!state.last) return;
  const known = catalog.suggested.findIndex((s) => s.q === state.last.query);
  search(state.last.query, known >= 0 ? suggestedVectors[known] : null);
}));
$('loadModel').addEventListener('click', loadModel);
window.mindcubeDemo = { state, catalog, map, search };
