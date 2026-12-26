// Abalone demo: sliders feed a gradient boosting model that runs in the
// browser, and a 3D shell follows the measurements and the predicted rings.
import { startTheme, firstPaint, el, cssVar, calm } from '../shared/demo.js';
import { predictRings, toFeatures, typicalFor } from './model.js';

const $ = (id) => document.getElementById(id);
await firstPaint;
// The 3D shell code (three.js) loads alongside the model, after the page has painted.
const [model, { createShell }] = await Promise.all([
  fetch('model.json').then((r) => r.json()),
  import('./shell.js'),
]);

const FIELDS = [
  { key: 'length', label: 'Length', unit: 'mm', step: 1 },
  { key: 'diameter', label: 'Diameter', unit: 'mm', step: 1 },
  { key: 'height', label: 'Height', unit: 'mm', step: 1 },
  { key: 'whole_weight', label: 'Whole weight', unit: 'g', step: 1 },
  { key: 'shucked_weight', label: 'Meat weight (shucked)', unit: 'g', step: 1 },
  { key: 'viscera_weight', label: 'Gut weight (viscera)', unit: 'g', step: 0.5 },
  { key: 'shell_weight', label: 'Shell weight', unit: 'g', step: 0.5 },
];
const values = { sex: 'M' };
const inputs = {};

// The browser model must agree with scikit-learn before anything is shown.
const worst = Math.max(...model.checks.map((c) => Math.abs(predictRings(model, c.x) - c.rings)));
if (worst > 0.01) console.error(`Model check failed: off by ${worst}`);

// ---------- Sliders ----------

$('sliders').append(...FIELDS.map((field) => {
  const range = model.ranges[field.key];
  const input = el('input', { type: 'range', id: `in-${field.key}`, min: range.min, max: range.max, step: field.step, value: range.median });
  const output = el('output', { for: `in-${field.key}` });
  inputs[field.key] = { input, output, field };
  input.addEventListener('input', () => {
    values[field.key] = Number(input.value);
    if (field.key === 'length' && $('linked').checked) followLength();
    draw();
  });
  return el('div', { class: 'slider' }, [el('label', { for: `in-${field.key}`, text: field.label }), output, input]);
}));

function setValue(key, value) {
  const { input } = inputs[key];
  const clamped = Math.min(Number(input.max), Math.max(Number(input.min), value));
  values[key] = clamped;
  input.value = String(clamped);
}

function followLength() {
  const typical = typicalFor(model, values.length);
  for (const field of FIELDS) if (field.key !== 'length') setValue(field.key, typical[field.key]);
}

function reset() {
  setValue('length', model.ranges.length.median);
  followLength();
  $('sex').value = 'M';
  values.sex = 'M';
  draw();
}

// ---------- Output ----------

const shell = createShell({ holder: $('shell'), cssVar, calm });
if (!shell) {
  $('shell').replaceChildren(el('p', { class: 'shell-fallback', text: 'The 3D shell needs WebGL, which this browser does not offer. The prediction still works.' }));
} else {
  const label = () => { $('spin').setAttribute('aria-pressed', String(shell.isSpinning())); $('spin').textContent = shell.isSpinning() ? 'Turning' : 'Still'; };
  $('spin').addEventListener('click', () => { shell.spin(!shell.isSpinning()); label(); });
  label();
}

const SCALE = { min: 2, max: 25 };
const place = (age) => `${Math.max(0, Math.min(100, ((age - SCALE.min) / (SCALE.max - SCALE.min)) * 100))}%`;
document.querySelectorAll('.age-scale__ticks span').forEach((tick) => { tick.style.left = place(parseFloat(tick.textContent)); });

function draw() {
  for (const { input, output, field } of Object.values(inputs)) {
    output.textContent = `${Number(input.value).toFixed(field.step < 1 ? 1 : 0)} ${field.unit}`;
    input.setAttribute('aria-valuetext', output.textContent);
  }
  const rings = predictRings(model, toFeatures(model, values));
  const age = rings + model.age_offset;
  const band = model.metrics.error_by_predicted_age.find((b) => age >= b.from && age < b.to) || model.metrics.error_by_predicted_age.at(-1);
  const error = band.typical_error_years;
  $('ageValue').textContent = age.toFixed(1);
  $('ageDetail').textContent = `About ${rings.toFixed(1)} rings, plus 1.5. For shells predicted at ${band.label}, the model is typically off by ${error.toFixed(1)} years.`;
  $('ageDot').style.left = place(age);
  $('ageRange').style.left = place(age - error);
  $('ageRange').style.width = `calc(${place(age + error)} - ${place(age - error)})`;
  $('ageScale').setAttribute('aria-label', `Predicted age ${age.toFixed(1)} years, typically within ${error.toFixed(1)} years either way, on a scale from 2 to 25 years`);
  shell?.update({ length: values.length, diameter: values.diameter, height: values.height, rings });

  const parts = values.shucked_weight + values.viscera_weight + values.shell_weight;
  let warning = '';
  if (parts > values.whole_weight * 1.08) warning = 'These weights do not add up: the meat, gut and shell weigh more than the whole animal. The model has not seen shells like this, so treat the age with care.';
  else if (values.diameter > values.length) warning = 'The diameter is larger than the length, which does not happen in the data. Treat the age with care.';
  $('warning').textContent = warning;
}

// ---------- Results ----------

function drawResults() {
  const m = model.metrics;
  const names = { linear_regression: 'Linear regression', support_vector_machine: 'Support vector machine', random_forest: 'Random forest', gradient_boosting: 'Gradient boosting (runs on this page)' };
  $('resultsNote').textContent = `${m.data.rows_used.toLocaleString('en-US')} shells after removing ${m.data.rows_removed} with an impossible height. ${m.data.train_rows.toLocaleString('en-US')} were used for training and ${m.data.test_rows} were held out. The numbers below are for the held-out shells.`;
  $('resultsTable').append(
    el('thead', {}, el('tr', {}, ['Model', 'R²', 'Typical error (MAE)', 'RMSE', 'R² in cross-validation'].map((h, i) => el('th', { scope: 'col', class: i ? 'num' : '', text: h })))),
    el('tbody', {}, Object.entries(m.models).map(([key, r]) => el('tr', {}, [
      el('th', { scope: 'row', text: names[key] }),
      el('td', { class: 'num', text: r.test_r2.toFixed(2) }),
      el('td', { class: 'num', text: `${r.test_mae_years.toFixed(2)} years` }),
      el('td', { class: 'num', text: `${r.test_rmse_years.toFixed(2)} years` }),
      el('td', { class: 'num', text: r.cv_r2.toFixed(2) }),
    ]))),
  );
  $('leakNote').textContent = `For comparison: a random forest scored on shells it was trained on shows an R² of ${m.leakage_check.random_forest_scored_on_its_training_rows_r2.toFixed(2)}. That is what leakage looks like, and it is not a result.`;
  $('bandTable').append(
    el('thead', {}, el('tr', {}, ['Predicted age', 'Held-out shells', 'Typical error'].map((h, i) => el('th', { scope: 'col', class: i ? 'num' : '', text: h })))),
    el('tbody', {}, m.error_by_predicted_age.map((b) => el('tr', {}, [
      el('th', { scope: 'row', text: b.label[0].toUpperCase() + b.label.slice(1) }),
      el('td', { class: 'num', text: b.shells }),
      el('td', { class: 'num', text: `${b.typical_error_years.toFixed(1)} years` }),
    ]))),
  );
}

// ---------- Start ----------

startTheme(() => shell?.setTheme());
$('sex').addEventListener('change', (event) => { values.sex = event.target.value; draw(); });
$('linked').addEventListener('change', () => { if ($('linked').checked) { followLength(); draw(); } });
$('reset').addEventListener('click', reset);
drawResults();
reset();
window.abaloneDemo = { model, values, shell, worst };
