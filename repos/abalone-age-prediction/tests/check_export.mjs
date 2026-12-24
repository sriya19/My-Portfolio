// Checks that the JavaScript copy of the model gives the same predictions as scikit-learn.
// Usage: node tests/check_export.mjs [path/to/model.js] [export dir]
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const { predictRings } = await import(pathToFileURL(path.resolve(process.argv[2] || 'web/model.js')));
const model = JSON.parse(await readFile(path.join(process.argv[3] || 'export', 'model.json'), 'utf8'));
const worst = Math.max(...model.checks.map((c) => Math.abs(predictRings(model, c.x) - c.rings)));
console.log(`${model.checks.length} held-out shells checked. Largest gap between JavaScript and Python: ${worst.toExponential(2)} rings.`);
if (worst > 1e-3) { console.error('FAIL: the browser model does not match the trained model.'); process.exit(1); }
console.log('OK');
