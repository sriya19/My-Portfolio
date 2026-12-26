// Clinical QA demo: ranks the passages of one made-up patient's notes for a
// question and quotes the best sentence. Everything runs in the browser.
import { startTheme, firstPaint, el, percent } from '../shared/demo.js';
import { bm25Scores, decodeVectors, cosine, rankPassages } from '../shared/search.js';
import { createEmbedder, DOWNLOAD_MB } from '../shared/embedder.js';

const $ = (id) => document.getElementById(id);

await firstPaint;
const [corpus, comparison] = await Promise.all([
  fetch('corpus.json').then((r) => r.json()),
  fetch('model_comparison.json').then((r) => r.json()).catch(() => null),
]);
const dim = corpus.model.dim;
const sentenceVectors = decodeVectors(corpus.sentence_vectors, dim);
const questionVectors = decodeVectors(corpus.question_vectors, dim);
const threshold = corpus.not_found_threshold;
const notesById = new Map(corpus.notes.map((n) => [n.id, n]));

const state = { patient: corpus.patients[0].id, embedder: null, loading: false, asked: null };

// ---------- Patient and notes ----------

function poolFor(patientId) {
  const ids = [];
  corpus.sentences.forEach((s, i) => { if (s.p === patientId) ids.push(i); });
  return ids;
}

function drawPatient() {
  const patient = corpus.patients.find((p) => p.id === state.patient);
  $('patientSummary').textContent = `${patient.name}, ${patient.summary}. Four notes, all invented.`;
  $('notes').replaceChildren(...corpus.notes.filter((n) => n.patient_id === state.patient).map((note) => el('details', { id: `note-${note.id}` }, [
    el('summary', {}, [note.title, el('span', { text: note.date })]),
    ...note.sections.flatMap((section) => [
      el('h3', { text: section.heading }),
      el('p', {}, section.sentences.flatMap((id) => [el('span', { 'data-sentence': id, text: corpus.sentences[id].t }), ' '])),
    ]),
  ])));

  const mine = corpus.questions.map((q, i) => ({ ...q, index: i })).filter((q) => q.p === state.patient);
  const want = ['allergy-direct', 'imaging-direct', 'treatment-direct', 'smoking-direct', 'followup-paraphrase', 'discharge_meds-paraphrase', 'dx-paraphrase'];
  const picks = [...want.map((key) => mine.find((q) => q.id === `${state.patient}-${key}`)), ...mine.filter((q) => q.style === 'unanswerable').slice(0, 2)].filter(Boolean);
  $('suggestions').replaceChildren(...picks.map((q) => {
    const chip = el('button', { type: 'button', 'aria-pressed': 'false', text: q.q });
    chip.addEventListener('click', () => {
      $('question').value = q.q;
      ask(q.q, q);
      $('suggestions').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === chip)));
    });
    return chip;
  }));
  $('answer').replaceChildren(el('p', { class: 'hint', text: 'Pick a suggested question or type your own.' }));
  $('passages').replaceChildren();
}

// ---------- Asking ----------

async function ask(text, known = null) {
  const question = text.trim();
  if (!question) return;
  const ids = poolFor(state.patient);
  const pool = ids.map((i) => corpus.sentences[i]);
  let mode = 'keyword';
  let scores;
  if (known || state.embedder) {
    const vector = known ? questionVectors[known.index] : await state.embedder.embed(question);
    scores = ids.map((i) => cosine(vector, sentenceVectors[i]));
    mode = 'semantic';
  } else {
    scores = [...bm25Scores(question, pool.map((s) => `${s.c} ${s.t}`))];
  }
  const ranked = rankPassages(scores, pool.map((s) => s.g));
  const top = ranked[0];
  const found = mode === 'semantic' ? top.score >= threshold : top.score > 0;
  state.asked = { question, mode, found };
  drawAnswer({ ids, pool, ranked, found, mode, known });
}

function sourceOf(sentence) {
  const note = notesById.get(sentence.n);
  const heading = sentence.c.replace(`${note.title}. `, '').replace(/\.$/, '');
  return { note, heading };
}

function drawAnswer({ ids, pool, ranked, found, mode, known }) {
  const top = ranked[0];
  const best = pool[top.sentence];
  const { note, heading } = sourceOf(best);
  const modeText = mode === 'semantic' ? 'Searched by meaning' : 'Searched by keywords';
  const parts = [];
  if (found) {
    parts.push(el('p', { class: 'answer__text', text: best.t }));
    parts.push(el('p', { class: 'answer__source', text: `From the ${note.title.toLowerCase()} of ${note.date}, under "${heading}". ${modeText}.` }));
  } else {
    parts.push(el('p', { class: 'answer__text', text: 'Not found in the notes.' }));
    parts.push(el('p', { class: 'answer__source', text: mode === 'semantic'
      ? `${modeText}. The closest passage scored ${top.score.toFixed(2)}, under the ${threshold.toFixed(2)} needed to give an answer.`
      : `${modeText}. None of the words in the question appear in this patient's notes.` }));
  }

  if (known) {
    const accepted = new Set(known.accepted);
    const goldPassages = new Set(known.accepted.map((id) => corpus.sentences[id].g));
    const place = ranked.findIndex((r) => goldPassages.has(r.passage)) + 1;
    let check;
    if (!accepted.size) check = found ? 'Check: the notes do not contain this, so giving an answer here is a mistake.' : 'Check: the notes do not contain this, so "not found" is right.';
    else if (!found) check = 'Check: the notes do contain an answer, so this refusal is a miss.';
    else if (place === 1) check = accepted.has(ids[top.sentence]) ? 'Check: this matches the answer key.' : 'Check: right passage. The answer key points to a neighbouring sentence.';
    else if (place <= 3) check = `Check: not quite. The answer key points to passage ${place} below.`;
    else check = 'Check: a miss. The right passage is not in the top three.';
    parts.push(el('p', { class: 'answer__check' }, el('span', { class: `pill ${check.includes('matches') || check.includes('is right') || check.includes('right passage.') ? 'pill--warm' : 'pill--alert'}`, text: check })));
  }
  const box = $('answer');
  box.className = found ? '' : 'answer--none';
  box.replaceChildren(...parts);

  // Ranked passages, best sentence highlighted.
  const scale = mode === 'semantic' ? (s) => Math.max(0, Math.min(1, (s - 0.72) / 0.22)) : (s) => (top.score ? s / top.score : 0);
  $('passages').replaceChildren(...ranked.slice(0, 3).map((item, i) => {
    const sentences = pool.map((s, k) => ({ s, k })).filter((x) => x.s.g === item.passage);
    const src = sourceOf(sentences[0].s);
    return el('li', { class: !found || (mode === 'keyword' && item.score === 0) ? 'is-weak' : '' }, [
      el('div', { class: 'passage__head' }, [
        el('strong', { text: `${i + 1}. ${src.note.title}: ${src.heading}` }),
        el('span', { class: 'passage__score' }, [el('i', {}, el('b', { style: `width:${(scale(item.score) * 100).toFixed(0)}%` })), `${mode === 'semantic' ? 'match' : 'keyword score'} ${item.score.toFixed(2)}`]),
      ]),
      el('p', {}, sentences.flatMap((x) => [x.k === item.sentence ? el('mark', { text: x.s.t }) : x.s.t, ' '])),
    ]);
  }));

  // Show the quoted sentence in the notes panel too.
  document.querySelectorAll('#notes .is-answer').forEach((n) => n.classList.remove('is-answer'));
  if (found) {
    const span = document.querySelector(`#notes [data-sentence="${ids[top.sentence]}"]`);
    if (span) { span.classList.add('is-answer'); span.closest('details').open = true; }
  }
}

// ---------- Model loading ----------

function drawMode() {
  $('modeNote').textContent = state.embedder
    ? 'The model is loaded, so questions you type are searched by meaning.'
    : 'Questions you type use keyword search until you load the model on the right. Suggested questions already search by meaning.';
}

async function loadModel() {
  if (state.embedder || state.loading) return;
  state.loading = true;
  const button = $('loadModel');
  const bar = $('modelProgress');
  button.disabled = true;
  bar.hidden = false;
  $('modelStatus').classList.remove('is-error');
  $('modelStatus').textContent = 'Downloading the model...';
  try {
    state.embedder = await createEmbedder({ base: '../../', onProgress: (share) => { bar.firstElementChild.style.width = `${Math.round(share * 100)}%`; } });
    await state.embedder.embed('warm up');
    bar.hidden = true;
    button.hidden = true;
    $('modelStatus').textContent = 'Model loaded. It runs on your device, and your questions are not sent anywhere.';
    drawMode();
    if (state.asked && state.asked.mode === 'keyword') ask(state.asked.question);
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

// ---------- Results ----------

function drawResults() {
  const e = corpus.evaluation;
  const names = { keyword: 'Keyword search (BM25)', semantic: 'Search by meaning (gte-small)' };
  $('resultsNote').textContent = `Measured on ${e.questions.answerable} questions with a known answer across ${corpus.patients.length} patients. ${e.scope}`;
  $('resultsTable').append(
    el('thead', {}, el('tr', {}, ['Method', 'Right passage first', 'Right passage in top 3', 'Exact sentence first'].map((h, i) => el('th', { scope: 'col', class: i ? 'num' : '', text: h })))),
    el('tbody', {}, Object.keys(names).map((key) => el('tr', {}, [
      el('th', { scope: 'row', text: names[key] }),
      el('td', { class: 'num', text: percent(e.retrieval_all[key].hit_at_1) }),
      el('td', { class: 'num', text: percent(e.retrieval_all[key].hit_at_3) }),
      el('td', { class: 'num', text: percent(e.retrieval_all[key].exact_sentence) }),
    ]))),
  );
  const n = e.not_found;
  const original = comparison?.['all-MiniLM-L6-v2'];
  $('refuseNote').textContent = `The "not found" rule was tuned on six patients and tested on the other six. Of ${n.answerable_questions} questions with an answer, it showed the right passage for ${n.answered_with_right_passage}, a wrong passage for ${n.answered_with_wrong_passage} and refused ${n.wrongly_refused}. Of ${n.unanswerable_questions} questions with no answer in the notes, it refused ${n.correctly_refused} and wrongly answered ${n.answered_when_it_should_refuse}.`
    + (original ? ` With the original project's embedding model, all-MiniLM-L6-v2, the right passage came first ${percent(original.hit_at_1)} of the time.` : '');
  $('modelHint').textContent = `Suggested questions already search by meaning, using vectors made in advance. To do the same for questions you type, load the embedding model. It is a ${DOWNLOAD_MB} MB download and runs on your device.`;
}

// ---------- Start ----------

startTheme();
$('patient').append(...corpus.patients.map((p) => el('option', { value: p.id, text: `${p.name}, ${p.summary}` })));
$('patient').addEventListener('change', (event) => { state.patient = event.target.value; state.asked = null; $('question').value = ''; drawPatient(); });
$('askForm').addEventListener('submit', (event) => {
  event.preventDefault();
  $('suggestions').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  ask($('question').value);
});
$('loadModel').addEventListener('click', loadModel);
drawPatient();
drawMode();
drawResults();
window.clinicalDemo = { state, corpus, ask, loadModel, questionVectors };
