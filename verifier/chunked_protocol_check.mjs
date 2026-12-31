#!/usr/bin/env node
// Chunked-query protocol check (contract section 6): query_begin / query_step / query_cancel.
// - a query run in chunks must equal the one-shot query()
// - cached queries finish in one query_step and report cached=true
// - query_cancel discards the active run and leaks no report
// - a fresh query_begin supersedes an unfinished run without an error
// - reset() clears loaded data
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const require = createRequire(import.meta.url);
const wasmDir = process.env.REF_WASM_NODE || path.join(root, 'build', 'wasm-ref-node');
const wasm = require(path.join(wasmDir, 'pivot_wasm.js'));
const dims = fs.readFileSync(path.join(root, 'workspace', 'data', 'dims.json'), 'utf8');
const csv = fs.readFileSync(path.join(root, 'verifier', 'fixtures', 'csv', 'f01_basic_lf.csv'));
const qChunk = JSON.stringify({ group_by: ['store', 'region', 'category', 'channel', 'month'] });
const qCached = JSON.stringify({ group_by: ['region', 'category'], top_n: 3, order_by: 'net_minor', direction: 'desc' });
const qCancel = JSON.stringify({ group_by: ['region', 'category'], top_n: 3, order_by: 'quantity', direction: 'asc', filters: { channel: ['app'] } });
const qSup = JSON.stringify({ group_by: ['month'], order_by: 'orders', direction: 'desc', filters: { region: ['华东'] } });
const qSup2 = JSON.stringify({ group_by: ['category'], order_by: 'net_minor', direction: 'asc', filters: { channel: ['mini'] } });

let failed = 0;
let checks = 0;
function ok(msg) { checks += 1; console.log('PROTO_OK ' + msg); }
function fail(msg) { failed += 1; console.log('PROTO_FAIL ' + msg); }
function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  return JSON.stringify(v);
}
function runChunked(qjson, maxRows) {
  const begin = JSON.parse(wasm.query_begin(qjson));
  let steps = 0;
  let done = null;
  for (;;) {
    const s = JSON.parse(wasm.query_step(maxRows));
    steps += 1;
    if (typeof s.done !== 'boolean' || typeof s.scanned !== 'number' || typeof s.total_rows !== 'number') { fail('query_step shape ' + canon(s)); return { begin, steps, done: null }; }
    if (s.done) { done = s; break; }
    if (steps > 2000) { fail('chunked query did not finish'); break; }
  }
  return { begin, steps, done };
}

wasm.load_dims(dims);
wasm.load_csv(new Uint8Array(csv));
const version = wasm.contract_version();
if (version !== 'qimu-pivot-wasm/v1') fail('contract_version ' + version); else ok('contract_version=' + version);

// 1) genuinely chunked execution (query not in cache): 160 rows, step size 37 -> 5 steps
const r1 = runChunked(qChunk, 37);
if (r1.begin.cached !== false) fail('first chunked begin should be cached=false, got ' + r1.begin.cached);
else if (!r1.done) fail('chunked run did not finish');
else {
  if (r1.steps >= 2) ok('chunked execution advances in chunks steps=' + r1.steps + ' scanned=' + r1.done.scanned + '/' + r1.done.total_rows);
  else fail('chunked run finished in one step (not chunked)');
  const oneShot = JSON.parse(wasm.query(qChunk));
  if (canon(r1.done.report) === canon(oneShot)) ok('chunked report == one-shot report');
  else fail('chunked report differs from one-shot');
}

// 2) cached path: run the query once with query() so it enters the result cache,
//    then query_begin must report cached=true and finish in a single step.
const oneCached = JSON.parse(wasm.query(qCached));
const r2 = runChunked(qCached, 10);
if (r2.begin.cached !== true) fail('query executed earlier via query() should be cached; got cached=' + r2.begin.cached);
else ok('cached begin returns cached=true');
if (r2.done && canon(r2.done.report) === canon(oneCached)) ok('cached chunked report == query() report steps=' + r2.steps);
else fail('cached chunked report mismatch');

// 3) cancel: unfinished run is discarded, no report may leak
const b3 = JSON.parse(wasm.query_begin(qCancel));
if (b3.cached !== false) fail('qCancel should not be cached yet, got cached=' + b3.cached);
const s3 = JSON.parse(wasm.query_step(1));
if (s3.done !== false) fail('expected unfinished step, got ' + canon(s3));
else ok('cancel test run is in progress after one step scanned=' + s3.scanned);
wasm.query_cancel();
let after;
let threw = false;
try { after = JSON.parse(wasm.query_step(0)); } catch { threw = true; }
if (threw) ok('query_step after cancel errors (no active query)');
else if (after.done === true && after.report) fail('query_step after cancel returned a report');
else ok('query_step after cancel returns ' + canon(after));

// 4) a fresh query_begin supersedes an unfinished chunked run without an error
const b4 = JSON.parse(wasm.query_begin(qSup));
if (b4.cached !== false) fail('qSup should not be cached yet');
JSON.parse(wasm.query_step(1));
const b5 = JSON.parse(wasm.query_begin(qSup2));
if (!('total_rows' in b5) || typeof b5.cached !== 'boolean') fail('fresh begin after unfinished run failed: ' + canon(b5));
else {
  let d5 = null;
  for (let i = 0; i < 2000; i++) { const s = JSON.parse(wasm.query_step(10)); if (s.done) { d5 = s; break; } }
  const want = JSON.parse(wasm.query(qSup2));
  if (d5 && canon(d5.report) === canon(want)) ok('fresh begin supersedes unfinished run');
  else fail('superseding begin did not produce the right report');
}

// 5) reset clears rows; query after reset must fail cleanly, not return a stale report
wasm.reset();
let resetErr = null;
try { wasm.query(qChunk); } catch (e) { resetErr = String(e); }
if (resetErr) ok('query after reset errors: ' + resetErr.slice(0, 60));
else fail('query after reset returned a report');

console.log('PROTO_' + (failed === 0 ? 'OK' : 'FAIL') + ' checks=' + checks + ' failed=' + failed);
process.exit(failed === 0 ? 0 : 1);
