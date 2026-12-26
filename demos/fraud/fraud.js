// Fraud demo: replays held-out payments, scores each one in the browser and
// explains the score. The trade-off numbers use the whole test period.
import { startTheme, firstPaint, calm, money, percent, el, svg } from '../shared/demo.js';
import { scorePayment, describe } from './model.js';

const $ = (id) => document.getElementById(id);
const MAX_ROWS = 12;

await firstPaint;
const [model, streamFile] = await Promise.all([
  fetch('model.json').then((r) => r.json()),
  fetch('stream.json').then((r) => r.json()),
]);
const payments = streamFile.transactions.map((p) => ({ ...p, result: scorePayment(model, p.x) }));
const table = model.threshold_table;
const testRows = model.metrics.data.test_rows;
const testFraud = model.metrics.data.test_fraud;

const state = { threshold: model.default_threshold, next: 0, shown: [], selected: null, playing: !calm(), held: false, timer: 0 };

// ---------- Threshold and trade-off ----------

const rowFor = (t) => table.reduce((best, row) => (Math.abs(row.t - t) < Math.abs(best.t - t) ? row : best), table[0]);

function drawTradeoff() {
  const row = rowFor(state.threshold);
  const recall = row.tp / (row.tp + row.fn);
  const flagged = row.tp + row.fp;
  const precision = flagged ? row.tp / flagged : 0;
  $('thresholdValue').textContent = state.threshold.toFixed(2);
  $('recallValue').textContent = percent(recall);
  $('recallNote').textContent = `${row.tp} of ${row.tp + row.fn} fraud payments in the test period`;
  $('fpValue').textContent = String(row.fp);
  $('fpNote').textContent = `honest payments flagged, out of ${(row.fp + row.tn).toLocaleString('en-US')}`;
  $('precisionValue').textContent = flagged ? percent(precision) : 'none';
  $('precisionNote').textContent = flagged ? `${row.tp} of ${flagged} flags` : 'nothing is flagged at this threshold';
  drawCurve(row);
}

const W = 420, H = 236, M = { l: 60, r: 14, t: 12, b: 38 };
const sx = (recall) => M.l + recall * (W - M.l - M.r);
const sy = (precision) => H - M.b - precision * (H - M.t - M.b);
const curvePoints = table.map((row) => ({
  t: row.t,
  recall: row.tp / (row.tp + row.fn),
  precision: row.tp + row.fp ? row.tp / (row.tp + row.fp) : 1,
}));
let curveDot = null;
let curveTip = null;

function buildCurve() {
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
  for (const v of [0, 0.25, 0.5, 0.75, 1]) {
    root.append(svg('line', { class: 'gridline', x1: M.l, x2: W - M.r, y1: sy(v), y2: sy(v) }));
    root.append(Object.assign(svg('text', { x: M.l - 8, y: sy(v) + 4, 'text-anchor': 'end' }), { textContent: percent(v) }));
    root.append(Object.assign(svg('text', { x: sx(v), y: H - M.b + 16, 'text-anchor': 'middle' }), { textContent: percent(v) }));
  }
  root.append(svg('line', { class: 'axis', x1: M.l, x2: W - M.r, y1: sy(0), y2: sy(0) }));
  root.append(Object.assign(svg('text', { x: (M.l + W - M.r) / 2, y: H - 4, 'text-anchor': 'middle' }), { textContent: 'Fraud caught (recall)' }));
  root.append(Object.assign(svg('text', { x: 12, y: (M.t + H - M.b) / 2, 'text-anchor': 'middle', transform: `rotate(-90 12 ${(M.t + H - M.b) / 2})` }), { textContent: 'Flags that are real (precision)' }));
  root.append(svg('path', { class: 'line', d: curvePoints.map((p, i) => `${i ? 'L' : 'M'}${sx(p.recall).toFixed(1)},${sy(p.precision).toFixed(1)}` ).join(' ') }));
  const cross = svg('line', { class: 'cross', y1: M.t, y2: H - M.b, x1: 0, x2: 0, visibility: 'hidden' });
  curveDot = svg('circle', { class: 'dot', r: 6 });
  root.append(cross, curveDot);
  curveTip = el('div', { class: 'chart-tip', hidden: true });
  $('curve').append(root, curveTip);

  // Hover: show the nearest point on the curve.
  const hit = svg('rect', { x: M.l, y: M.t, width: W - M.l - M.r, height: H - M.t - M.b, fill: 'transparent' });
  root.append(hit);
  hit.addEventListener('pointermove', (event) => {
    const box = root.getBoundingClientRect();
    const recall = ((event.clientX - box.left) / box.width * W - M.l) / (W - M.l - M.r);
    const p = curvePoints.reduce((a, b) => (Math.abs(b.recall - recall) < Math.abs(a.recall - recall) ? b : a));
    cross.setAttribute('x1', sx(p.recall)); cross.setAttribute('x2', sx(p.recall)); cross.setAttribute('visibility', 'visible');
    curveTip.textContent = `Threshold ${p.t.toFixed(2)}: catches ${percent(p.recall)}, ${percent(p.precision)} of flags are real`;
    curveTip.hidden = false;
    const left = Math.min(box.width - curveTip.offsetWidth - 4, Math.max(4, sx(p.recall) / W * box.width - curveTip.offsetWidth / 2));
    curveTip.style.left = `${left}px`;
    curveTip.style.top = `${Math.max(0, sy(p.precision) / H * box.height - 44)}px`;
  });
  hit.addEventListener('pointerleave', () => { curveTip.hidden = true; cross.setAttribute('visibility', 'hidden'); });
  hit.addEventListener('click', (event) => {
    const box = root.getBoundingClientRect();
    const recall = ((event.clientX - box.left) / box.width * W - M.l) / (W - M.l - M.r);
    const p = curvePoints.reduce((a, b) => (Math.abs(b.recall - recall) < Math.abs(a.recall - recall) ? b : a));
    setThreshold(p.t);
  });

  const rows = table.filter((row) => Math.round(row.t * 100) % 10 === 0);
  $('curveTable').append(
    el('thead', {}, el('tr', {}, ['Threshold', 'Fraud caught', 'Fraud missed', 'Honest payments flagged', 'Recall', 'Precision'].map((h, i) => el('th', { scope: 'col', class: i ? 'num' : '', text: h })))),
    el('tbody', {}, rows.map((row) => el('tr', {}, [
      el('td', { text: row.t.toFixed(2) }), el('td', { class: 'num', text: row.tp }), el('td', { class: 'num', text: row.fn }), el('td', { class: 'num', text: row.fp }),
      el('td', { class: 'num', text: percent(row.tp / (row.tp + row.fn)) }), el('td', { class: 'num', text: row.tp + row.fp ? percent(row.tp / (row.tp + row.fp)) : 'n/a' }),
    ]))),
  );
}

function drawCurve(row) {
  const recall = row.tp / (row.tp + row.fn);
  const precision = row.tp + row.fp ? row.tp / (row.tp + row.fp) : 1;
  curveDot.setAttribute('cx', sx(recall));
  curveDot.setAttribute('cy', sy(precision));
}

function setThreshold(value) {
  state.threshold = Math.min(0.98, Math.max(0.01, Math.round(Number(value) * 100) / 100));
  $('threshold').value = String(state.threshold);
  $('threshold').setAttribute('aria-valuetext', `${state.threshold.toFixed(2)}`);
  drawTradeoff();
  drawStream();
  if (state.selected) drawWhy(state.selected);
}

// ---------- Stream ----------

const outcome = (p) => {
  const flagged = p.result.score >= state.threshold;
  if (flagged && p.fraud) return { text: 'Fraud caught', icon: 'check', cls: 'pill--warm' };
  if (flagged && !p.fraud) return { text: 'False alarm', icon: 'alert', cls: 'pill--alert' };
  if (!flagged && p.fraud) return { text: 'Fraud missed', icon: 'alert', cls: 'pill--alert' };
  return null;
};
const showTruth = () => $('truth').checked;
const icon = (name) => { const s = svg('svg', { class: 'icon', 'aria-hidden': 'true' }); s.append(svg('use', { href: `#i-${name}` })); return s; };

function rowFor2(p, isNew) {
  const flagged = p.result.score >= state.threshold;
  const result = outcome(p);
  const selected = state.selected === p;
  const choose = () => { state.selected = p; drawStream(); drawWhy(p); $('streamBody').querySelector('.is-selected .row-btn')?.focus({ preventScroll: true }); };
  const category = p.category.replace('_', ' ');
  const pick = el('button', { type: 'button', class: 'row-btn', 'data-id': payments.indexOf(p), 'aria-pressed': String(selected), 'aria-label': `Explain the ${money(p.amount)} ${category} payment`, text: category });
  pick.addEventListener('click', (event) => { event.stopPropagation(); choose(); });
  const cell = (props, children) => el('td', { role: 'cell', ...props }, children);
  const tr = el('tr', { role: 'row', class: `${isNew ? 'is-new ' : ''}${selected ? 'is-selected' : ''}` }, [
    cell({ class: 'when', text: p.ts.slice(5) }),
    cell({ class: 'cat' }, pick),
    cell({ class: 'num', text: money(p.amount) }),
    cell({ class: 'risk' }, el('div', { class: 'score' }, [
      el('div', { class: 'score__track' }, [
        el('span', { class: `score__fill${flagged ? ' is-flagged' : ''}`, style: `width:${Math.max(2, p.result.score * 100).toFixed(0)}%` }),
        el('span', { class: 'score__mark', style: `left:${(state.threshold * 100).toFixed(0)}%` }),
      ]),
      el('span', { class: 'score__num', text: p.result.score.toFixed(2) }),
    ])),
    cell({ class: 'verdict' }, showTruth() && result
      ? el('span', { class: `pill ${result.cls}` }, [icon(result.icon), result.text])
      : flagged ? el('span', { class: 'pill pill--warm' }, [icon('flag'), 'Flagged']) : el('span', { class: 'pill pill--ok', text: 'Passed' })),
  ]);
  tr.addEventListener('click', choose);
  return tr;
}

function drawStream(newest = null) {
  // Rows are rebuilt on every change, so keyboard focus is put back on the same payment.
  const body = $('streamBody');
  const focused = body.contains(document.activeElement) ? document.activeElement.dataset.id : null;
  body.replaceChildren(...state.shown.map((p) => rowFor2(p, p === newest)));
  if (focused != null) body.querySelector(`.row-btn[data-id="${focused}"]`)?.focus({ preventScroll: true });
  drawCount();
}

function drawCount() {
  const seen = payments.slice(0, state.next);
  const count = (fn) => seen.filter(fn).length;
  const caught = count((p) => p.fraud && p.result.score >= state.threshold);
  const missed = count((p) => p.fraud && p.result.score < state.threshold);
  const alarms = count((p) => !p.fraud && p.result.score >= state.threshold);
  $('streamCount').textContent = `${seen.length} of ${payments.length} payments so far: ${caught} fraud caught, ${missed} missed, ${alarms} false alarm${alarms === 1 ? '' : 's'}.`;
}

// The stream waits while the mouse is over it or the keyboard is inside it,
// so a payment never moves away from under the visitor.
function hold(on) {
  if (state.held === on) return;
  state.held = on;
  showHold();
}
const showHold = () => $('streamWrap').closest('.card').classList.toggle('is-held', state.held && state.playing);
{
  const wrap = $('streamWrap');
  let keyboard = false; // was the last thing the visitor used a key?
  window.addEventListener('keydown', () => { keyboard = true; }, true);
  window.addEventListener('pointerdown', () => { keyboard = false; }, true);
  const focusInside = () => keyboard && wrap.contains(document.activeElement);
  wrap.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') hold(true); });
  wrap.addEventListener('pointerleave', () => { if (!focusInside()) hold(false); });
  wrap.addEventListener('focusin', () => { if (keyboard) hold(true); });
  wrap.addEventListener('focusout', (event) => { if (!wrap.contains(event.relatedTarget) && !wrap.matches(':hover')) hold(false); });
}

function step() {
  if (state.next >= payments.length) { state.next = 0; state.shown = []; }
  const p = payments[state.next++];
  state.shown.unshift(p);
  if (state.shown.length > MAX_ROWS) state.shown.pop();
  drawStream(p);
  if (!state.selected && p.result.score >= state.threshold) { state.selected = p; drawStream(); drawWhy(p); }
}

function schedule() {
  clearTimeout(state.timer);
  if (!state.playing) return;
  state.timer = setTimeout(() => { if (!state.held) step(); schedule(); }, Number($('speed').value));
}

function setPlaying(on) {
  state.playing = on;
  $('playButton').textContent = on ? 'Pause' : 'Play';
  showHold();
  schedule();
}

// ---------- Why ----------

function drawWhy(p) {
  const { score, push, bias } = p.result;
  const flagged = score >= state.threshold;
  const order = [...push.keys()].sort((a, b) => Math.abs(push[b]) - Math.abs(push[a])).slice(0, 7);
  const biggest = Math.max(...order.map((i) => Math.abs(push[i])), 0.001);
  const rows = order.map((i) => {
    const feature = model.features[i];
    const value = push[i];
    const width = `${(Math.abs(value) / biggest * 50).toFixed(1)}%`;
    return el('div', { class: 'why__row' }, [
      el('div', {}, [describe(feature.name, p.x[i], p), el('small', { text: feature.label })]),
      el('div', { class: 'why__bar', title: `${value > 0 ? 'Raises' : 'Lowers'} the score by ${Math.abs(value).toFixed(2)} log-odds` }, el('span', { class: value > 0 ? 'up' : 'down', style: `width:${width}` })),
      el('div', { class: 'why__num', text: `${value > 0 ? '+' : '-'}${Math.abs(value).toFixed(2)}` }),
    ]);
  });
  const truth = $('truth').checked ? (p.fraud ? 'This payment really was fraud.' : 'This payment was honest.') : '';
  $('why').replaceChildren(
    el('div', { class: 'why__head' }, [
      el('strong', { text: `Risk score ${score.toFixed(2)}` }),
      flagged ? el('span', { class: 'pill pill--warm' }, [icon('flag'), 'Flagged']) : el('span', { class: 'pill pill--ok', text: 'Passed' }),
    ]),
    el('p', { class: 'why__meta', text: `${money(p.amount)} at a ${p.category.replace('_', ' ')} merchant, ${p.ts}. Threshold ${state.threshold.toFixed(2)}. ${truth}` }),
    el('p', { class: 'why__legend' }, [
      el('span', {}, [el('i', { style: 'background:var(--chart-warm)' }), 'Raises the score']),
      el('span', {}, [el('i', { style: 'background:var(--chart-cool)' }), 'Lowers the score']),
      el('span', { text: `Numbers are log-odds. Starting point ${bias.toFixed(2)}, the seven largest effects are shown.` }),
    ]),
    el('div', { class: 'why__list' }, rows),
  );
}

// ---------- Results table ----------

function drawResults() {
  const names = { logistic_regression: 'Logistic regression', random_forest: 'Random forest', gradient_boosting: 'Gradient boosting (runs on this page)' };
  $('resultsNote').textContent = `Measured on the last 15% of days: ${testRows.toLocaleString('en-US')} payments, ${testFraud} of them fraud. Each threshold was chosen on the validation period, then applied here.`;
  $('resultsTable').append(
    el('thead', {}, el('tr', {}, ['Model', 'Precision', 'Recall', 'PR-AUC', 'Flags per 1,000 payments'].map((h, i) => el('th', { scope: 'col', class: i ? 'num' : '', text: h })))),
    el('tbody', {}, Object.entries(model.metrics.models).map(([key, value]) => el('tr', {}, [
      el('th', { scope: 'row', text: names[key] }),
      el('td', { class: 'num', text: value.test.precision.toFixed(2) }),
      el('td', { class: 'num', text: value.test.recall.toFixed(2) }),
      el('td', { class: 'num', text: value.test.pr_auc.toFixed(2) }),
      el('td', { class: 'num', text: value.test.alerts_per_1000.toFixed(1) }),
    ]))),
  );
  $('resultsTable').after(el('p', { class: 'hint', style: 'margin-top:10px', text: 'Accuracy is left out on purpose. A model that flags nothing would be about 99% accurate here and catch no fraud.' }));
}

// ---------- Start ----------

startTheme();
buildCurve();
drawResults();
$('threshold').addEventListener('input', (event) => setThreshold(event.target.value));
$('playButton').addEventListener('click', () => setPlaying(!state.playing));
$('stepButton').addEventListener('click', () => { step(); schedule(); });
$('speed').addEventListener('change', schedule);
$('truth').addEventListener('change', () => {
  drawStream();
  if (state.selected) drawWhy(state.selected);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(state.timer); else schedule(); });

setThreshold(model.default_threshold);
for (let i = 0; i < 6; i++) step();
setPlaying(state.playing);
window.fraudDemo = { state, payments, model };
