// Runs the exported gradient boosting model in plain JavaScript.
// The same file is used by the page and by the Node check in the code repo.

const sigmoid = (z) => 1 / (1 + Math.exp(-z));

// Returns the risk score and how far each feature moved it.
// The contribution of a feature is the change in a tree's value at every split
// on that feature along the path the payment takes, added up over all trees.
export function scorePayment(model, x) {
  const push = new Float64Array(model.features.length);
  let bias = model.init;
  for (const tree of model.trees) {
    let node = 0;
    bias += model.learning_rate * tree.v[0];
    while (tree.f[node] >= 0) {
      // Math.fround: scikit-learn compares 32-bit feature values, so the browser must too.
      const next = Math.fround(x[tree.f[node]]) <= tree.t[node] ? tree.l[node] : tree.r[node];
      push[tree.f[node]] += model.learning_rate * (tree.v[next] - tree.v[node]);
      node = next;
    }
  }
  let raw = bias;
  for (const value of push) raw += value;
  return { score: sigmoid(raw), raw, bias, push };
}

// Plain-English reading of one feature value.
export function describe(name, value, payment) {
  const n = Math.round(value);
  const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
  switch (name) {
    case 'log_amount': return `Payment of $${payment.amount.toFixed(2)}`;
    case 'amount_vs_usual': return value >= 1.15 ? `${value.toFixed(1)} times this customer's usual amount`
      : value <= 0.85 ? `About ${Math.round(value * 100)}% of this customer's usual amount` : 'Close to this customer\'s usual amount';
    case 'amount_z': return value > 2 ? 'Well above this customer\'s normal range' : value < -1 ? 'Below this customer\'s normal range' : 'Inside this customer\'s normal range';
    case 'hour': return `Made at ${String(n).padStart(2, '0')}:00`;
    case 'is_night': return n ? 'Made at night, between midnight and 6 am' : 'Made during the day';
    case 'txn_1h': return n ? `${plural(n, 'other payment')} in the last hour` : 'No other payments in the last hour';
    case 'txn_24h': return n ? `${plural(n, 'other payment')} in the last 24 hours` : 'No other payments in the last 24 hours';
    case 'log_amount_24h': return `$${Math.expm1(value).toFixed(0)} spent in the last 24 hours`;
    case 'tiny_1h': return n ? `${plural(n, 'payment')} under $5 in the last hour` : 'No tiny test payments in the last hour';
    case 'hours_since_prev': return value >= 48 ? `${Math.round(value / 24)} days since the previous payment`
      : value >= 1 ? `${value.toFixed(1)} hours since the previous payment` : `${Math.max(1, Math.round(value * 60))} minutes since the previous payment`;
    case 'new_merchant': return n ? 'First time at this merchant' : 'Has paid this merchant before';
    case 'new_category': return n ? `First purchase in ${payment.category.replace('_', ' ')}` : 'Has bought in this category before';
    case 'zip_mismatch': return n ? 'Merchant is outside the home area' : 'Merchant is in the home area';
    case 'away_share_prior': return `${Math.round(value * 100)}% of past payments were away from home`;
    case 'cust_txn_prior': return `${plural(n, 'earlier payment')} on record`;
    case 'category_risk': return `Category: ${payment.category.replace('_', ' ')}`;
    default: return `${name}: ${value}`;
  }
}
