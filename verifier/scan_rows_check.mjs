#!/usr/bin/env node
// Legacy-export regression check: scan_rows_csv must stay correct (contract section 6).
// Runs the reference WASM build against the fixed fixtures; for each valid fixture the
// callbacks must deliver every valid row in file order as JSON objects, and for bad
// fixtures the Err payload must be qimu-error/v1 with zero callbacks.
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

const FIELDS = ['order_id', 'store_code', 'region', 'category_code', 'channel', 'month', 'net_minor', 'quantity'];
const fix = path.join(root, 'verifier', 'fixtures', 'csv');
const GOOD = ['f01_basic_lf', 'f02_bom_crlf', 'f04_refunds_dupes', 'f07_ties'];
const BAD = ['f03_quoted_newlines', 'f05_bad_rows_mixed', 'f06_bad_header'];
const EXPECT_BAD = {
  f03_quoted_newlines: 'bad_rows',
  f05_bad_rows_mixed: 'bad_rows',
  f06_bad_header: 'bad_header',
};
const EXPECT_COUNT = { f01_basic_lf: 160, f02_bom_crlf: 62, f04_refunds_dupes: 17, f07_ties: 16 };

let failed = 0;
let checks = 0;
function ok(msg) { checks += 1; console.log('SCAN_OK ' + msg); }
function fail(msg) { failed += 1; console.log('SCAN_FAIL ' + msg); }

wasm.load_dims(dims);
for (const label of GOOD) {
  const bytes = fs.readFileSync(path.join(fix, label + '.csv'));
  const rows = [];
  let err = null;
  try { wasm.scan_rows_csv(bytes, (s) => rows.push(s)); } catch (e) { err = e; }
  if (err) { fail(label + ' unexpected error ' + String(err).slice(0, 120)); continue; }
  if (rows.length !== EXPECT_COUNT[label]) { fail(label + ' callback count ' + rows.length + ' != ' + EXPECT_COUNT[label]); continue; }
  let shapeOk = true;
  for (const s of rows) {
    let o;
    try { o = JSON.parse(s); } catch { shapeOk = false; break; }
    for (const k of FIELDS) if (!(k in o)) { shapeOk = false; break; }
    if (!shapeOk) break;
    if (typeof o.net_minor !== 'number' || typeof o.quantity !== 'number') { shapeOk = false; break; }
  }
  if (!shapeOk) { fail(label + ' callback JSON shape'); continue; }
  ok(label + ' callbacks=' + rows.length + ' first=' + JSON.parse(rows[0]).order_id + ' last=' + JSON.parse(rows[rows.length - 1]).order_id);
}
for (const label of BAD) {
  const bytes = fs.readFileSync(path.join(fix, label + '.csv'));
  const rows = [];
  let err = null;
  try { wasm.scan_rows_csv(bytes, (s) => rows.push(s)); } catch (e) { err = e; }
  if (!err) { fail(label + ' expected Err payload, got success'); continue; }
  if (rows.length !== 0) { fail(label + ' must not call callbacks on bad data (got ' + rows.length + ')'); continue; }
  let payload = null;
  try { payload = JSON.parse(String(err)); } catch { payload = null; }
  if (!payload || payload.contract !== 'qimu-error/v1' || payload.error !== EXPECT_BAD[label]) { fail(label + ' wrong error payload ' + String(err).slice(0, 160)); continue; }
  if (EXPECT_BAD[label] === 'bad_rows' && (!Array.isArray(payload.bad_rows) || payload.bad_rows.length === 0)) { fail(label + ' bad_rows missing'); continue; }
  ok(label + ' rejected: ' + payload.error + (payload.bad_rows ? ' rows=' + payload.bad_rows.length : ''));
}
// reset() must clear loaded state and scan must still work after re-load_dims.
wasm.reset();
wasm.load_dims(dims);
let after = 0;
try { wasm.scan_rows_csv(fs.readFileSync(path.join(fix, 'f07_ties.csv')), () => { after += 1; }); } catch (e) { fail('post-reset scan threw ' + String(e).slice(0, 120)); }
if (after !== EXPECT_COUNT.f07_ties) fail('post-reset scan count ' + after); else ok('post-reset scan works count=' + after);

console.log('SCAN_ROWS_' + (failed === 0 ? 'OK' : 'FAIL') + ' checks=' + checks + ' failed=' + failed);
process.exit(failed === 0 ? 0 : 1);
