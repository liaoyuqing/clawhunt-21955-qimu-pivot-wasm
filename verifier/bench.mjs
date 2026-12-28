#!/usr/bin/env node
// Performance contract harness: interleaved baseline vs reference on 360k rows.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const build = process.env.PIVOT_BUILD || path.join(root, 'build');
const require = createRequire(import.meta.url);
const perf = JSON.parse(fs.readFileSync(path.join(here, 'perf-contract.json'), 'utf8'));
const baselineDir = path.join(here, 'baseline');

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}
function die(msg) {
  console.log('PERF_FAIL ' + msg);
  process.exit(1);
}

// --- guards: locked baseline + locked thresholds ---
for (const line of fs.readFileSync(path.join(baselineDir, 'SHA256SUMS'), 'utf8').trim().split(/\r?\n/)) {
  const parts = line.trim().split(/\s+/);
  if (parts.length !== 2) die('bad SHA256SUMS line');
  if (sha256File(path.join(baselineDir, parts[1])) !== parts[0]) die('baseline hash mismatch: ' + parts[1]);
}
if (sha256File(path.join(baselineDir, 'pivot_wasm_bg.wasm')) !== perf.baseline_wasm_sha256) die('perf contract baseline hash mismatch');
if (perf.first_query_speedup_min !== 8 || perf.switch_query_speedup_min !== 15 || perf.iterations !== 7 || perf.warmup !== 1) die('perf thresholds/locked parameters were modified');

const dimsText = fs.readFileSync(path.join(root, 'workspace', 'data', 'dims.json'), 'utf8');
const csvPath = process.env.PIVOT_BENCH_CSV || path.join(build, 'data', 'sales_360k.csv');
if (!fs.existsSync(csvPath)) die('missing benchmark data ' + csvPath);
const csv = fs.readFileSync(csvPath);
const queries = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'queries.json'), 'utf8')).queries;
const firstJson = JSON.stringify(queries[perf.first_query]);
const switchJson = JSON.stringify(queries[perf.switch_query]);

const baseWasm = require(path.join(baselineDir, 'pivot_wasm.js'));
const refWasm = require(path.join(build, 'wasm-ref-node', 'pivot_wasm.js'));
const { createEngine: createBase } = await import(pathToFileURL(path.join(root, 'workspace', 'web', 'src', 'engine', 'aggregate.js')).href);
const { createEngine: createRef } = await import(pathToFileURL(path.join(root, 'solution', 'web', 'src', 'engine', 'pivot.js')).href);

function ms(fn) {
  const t0 = process.hrtime.bigint();
  fn();
  return Number(process.hrtime.bigint() - t0) / 1e6;
}
function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  return JSON.stringify(v);
}
function median(arr) {
  const s = arr.slice().sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

async function runOnce(kind) {
  const engine = kind === 'base' ? await createBase(baseWasm) : await createRef(refWasm);
  engine.loadDims(dimsText);
  let loadMs = 0;
  if (kind === 'base') engine.loadCsv(csv);
  else loadMs = ms(() => engine.loadCsv(csv));
  let firstReport = null;
  let switchReport = null;
  const firstMs = ms(() => { firstReport = JSON.parse(engine.query(firstJson)); });
  const switchMs = ms(() => { switchReport = JSON.parse(engine.query(switchJson)); });
  return { loadMs, firstMs, switchMs, firstReport, switchReport };
}

const rows = perf.dataset_rows;
const csvRows = csv.toString('utf8').split('\n').length - 2;
if (csvRows !== rows) die('benchmark data has ' + csvRows + ' rows, expected ' + rows);

// warmup
for (const kind of ['base', 'ref']) await runOnce(kind);

const samples = { baseFirst: [], baseSwitch: [], refFirst: [], refSwitch: [], refLoad: [] };
let expectedFirst = null;
let expectedSwitch = null;
for (let i = 0; i < perf.iterations; i++) {
  const order = i % 2 === 0 ? ['base', 'ref'] : ['ref', 'base'];
  for (const kind of order) {
    const r = await runOnce(kind);
    if (expectedFirst === null) {
      expectedFirst = { first: canon(r.firstReport), switch: canon(r.switchReport) };
    } else if (canon(r.firstReport) !== expectedFirst.first || canon(r.switchReport) !== expectedFirst.switch) {
      die(kind + ' report differs between engines/iterations at iteration ' + i);
    }
    if (kind === 'base') { samples.baseFirst.push(r.firstMs); samples.baseSwitch.push(r.switchMs); }
    else { samples.refFirst.push(r.firstMs); samples.refSwitch.push(r.switchMs); samples.refLoad.push(r.loadMs); }
  }
}

const bf = median(samples.baseFirst); const rf = median(samples.refFirst);
const bs = median(samples.baseSwitch); const rs = median(samples.refSwitch);
const rl = median(samples.refLoad);
const firstRatio = bf / rf; const switchRatio = bs / rs;
console.log('BENCH rows=' + rows + ' iterations=' + perf.iterations + ' warmup=' + perf.warmup);
console.log('BENCH first:  baseline_median_ms=' + bf.toFixed(2) + ' reference_median_ms=' + rf.toFixed(2) + ' speedup=' + firstRatio.toFixed(2));
console.log('BENCH switch: baseline_median_ms=' + bs.toFixed(2) + ' reference_median_ms=' + rs.toFixed(2) + ' speedup=' + switchRatio.toFixed(2));
console.log('BENCH reference load_csv median_ms=' + rl.toFixed(2) + ' (budget ' + perf.max_load_ms + ')');
const ok = firstRatio >= perf.first_query_speedup_min && switchRatio >= perf.switch_query_speedup_min && rl <= perf.max_load_ms;
if (!ok) die('threshold not met');
console.log('PERF_OK first_speedup=' + firstRatio.toFixed(2) + ' switch_speedup=' + switchRatio.toFixed(2));
