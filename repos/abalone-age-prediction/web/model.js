// Runs the exported gradient boosting regressor in plain JavaScript.
// Used by the demo page and by the Node check in the code repository.

export function predictRings(model, x) {
  let total = 0;
  for (const tree of model.trees) {
    let node = 0;
    // Math.fround: scikit-learn compares 32-bit feature values, so the browser must too.
    while (tree.f[node] >= 0) node = Math.fround(x[tree.f[node]]) <= tree.t[node] ? tree.l[node] : tree.r[node];
    total += tree.v[node];
  }
  return model.start + model.learning_rate * total;
}

// Turn slider values (millimetres, grams, sex) into the model's feature row.
export function toFeatures(model, values) {
  return model.features.map((name) => {
    if (name.startsWith('sex_')) return values.sex === name.slice(4) ? 1 : 0;
    return values[name] / model.unit_scale;
  });
}

// Typical diameter, height and weights for a given length, from the data.
export function typicalFor(model, length) {
  const rows = model.typical_by_length;
  if (length <= rows[0].length) return rows[0];
  if (length >= rows[rows.length - 1].length) return rows[rows.length - 1];
  const hi = rows.findIndex((row) => row.length >= length);
  const a = rows[hi - 1];
  const b = rows[hi];
  const t = (length - a.length) / (b.length - a.length || 1);
  const out = { length };
  for (const key of Object.keys(a)) if (key !== 'length') out[key] = a[key] + (b[key] - a[key]) * t;
  return out;
}
