// Run one query through the reference WASM module + reference JS adapter.
// usage: node ref_wasm_query.mjs --csv <csv> --dims <dims.json> --query <query.json>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const require = createRequire(import.meta.url);

function arg(name) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1 || i + 1 >= process.argv.length) throw new Error('missing --' + name);
  return process.argv[i + 1];
}

function exitCode(payload) {
  const kind = payload && payload.error;
  if (kind === 'bad_query') return 3;
  if (kind === 'bad_dims') return 4;
  if (kind === 'io') return 5;
  return 2;
}

const csvPath = arg('csv');
const dimsPath = arg('dims');
const queryPath = arg('query');
const wasmDir = process.env.REF_WASM_NODE || path.join(root, 'build', 'wasm-ref-node');
const wasm = require(path.join(wasmDir, 'pivot_wasm.js'));
const { createEngine } = await import(pathToFileURL(path.join(root, 'solution', 'web', 'src', 'engine', 'pivot.js')).href);
const engine = await createEngine(wasm);

function fail(e) {
  const payload = (e && e.payload) || { contract: 'qimu-error/v1', error: 'internal', message: String(e) };
  process.stdout.write(JSON.stringify(payload) + '\n');
  process.exit(exitCode(payload));
}

try {
  engine.loadDims(fs.readFileSync(dimsPath, 'utf8'));
  engine.loadCsv(fs.readFileSync(csvPath));
  const out = engine.query(fs.readFileSync(queryPath, 'utf8'));
  process.stdout.write(out + '\n');
} catch (e) {
  fail(e);
}
