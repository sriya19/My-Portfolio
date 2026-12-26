// Copies pinned third-party files from node_modules into /vendor so the site
// never depends on a CDN. Run with: npm run vendor
import { build } from 'esbuild';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ver = (name) => require(`../node_modules/${name}/package.json`).version;

await mkdir('vendor/fonts', { recursive: true });
await mkdir('vendor/sqljs', { recursive: true });

// Three.js: one minified ES module that holds only what the scene imports.
await build({
  entryPoints: ['scripts/three-entry.mjs'],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2020',
  legalComments: 'none',
  banner: { js: `/* three.js ${ver('three')} (MIT). Subset built by scripts/vendor.mjs */` },
  outfile: 'vendor/three.min.js',
});

// sql.js (SQLite compiled to WebAssembly), loaded only when the SQL box is used.
await copyFile('node_modules/sql.js/dist/sql-wasm.js', 'vendor/sqljs/sql-wasm.js');
await copyFile('node_modules/sql.js/dist/sql-wasm.wasm', 'vendor/sqljs/sql-wasm.wasm');

// ONNX Runtime Web (WebAssembly build), loaded only when a visitor turns on
// semantic search in a demo.
await mkdir('vendor/ort', { recursive: true });
for (const file of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  await copyFile(`node_modules/onnxruntime-web/dist/${file}`, `vendor/ort/${file}`);
}

// Fonts: Latin subsets of the two variable fonts.
await copyFile('node_modules/@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2', 'vendor/fonts/fraunces-latin.woff2');
await copyFile('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', 'vendor/fonts/inter-latin.woff2');

const versions = {
  three: ver('three'),
  'sql.js': ver('sql.js'),
  'onnxruntime-web': ver('onnxruntime-web'),
  '@fontsource-variable/fraunces': ver('@fontsource-variable/fraunces'),
  '@fontsource-variable/inter': ver('@fontsource-variable/inter'),
};
await writeFile('vendor/VERSIONS.json', JSON.stringify(versions, null, 2) + '\n');
console.log('vendor ready', versions);
