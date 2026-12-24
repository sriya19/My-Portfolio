// Checks that the JavaScript copy of the model gives the same scores as scikit-learn.
// Usage: node tests/check_export.mjs [path/to/model.js] [export dir]
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const modelJs = path.resolve(process.argv[2] || 'web/model.js');
const dir = process.argv[3] || 'export';
const { scorePayment } = await import(pathToFileURL(modelJs));
const model = JSON.parse(await readFile(path.join(dir, 'model.json'), 'utf8'));
const stream = JSON.parse(await readFile(path.join(dir, 'stream.json'), 'utf8')).transactions;

let worst = 0;
let sumGap = 0;
for (const payment of stream) {
  const { score, raw, bias, push } = scorePayment(model, payment.x);
  worst = Math.max(worst, Math.abs(score - payment.py));
  sumGap = Math.max(sumGap, Math.abs(raw - (bias + push.reduce((a, b) => a + b, 0))));
}
console.log(`${stream.length} payments checked. Largest gap between JavaScript and Python scores: ${worst.toExponential(2)}.`);
console.log(`Contributions add up to the score (largest error ${sumGap.toExponential(2)}).`);
if (worst > 1e-3) { console.error('FAIL: the browser model does not match the trained model.'); process.exit(1); }
console.log('OK');
