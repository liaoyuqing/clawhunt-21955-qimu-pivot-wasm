#!/usr/bin/env node
// N1 follow-up: end-to-end CLI exit codes and error envelopes (contract sections 4-5).
// Covers the paths not exercised by the 17-query golden matrix: bad_query -> 3,
// bad_dims -> 4, io -> 5, --version -> report/v1, and a valid query -> 0.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const CLI = process.env.PIVOT_CLI || (fs.existsSync(path.join(root, 'build', 'bin', 'pivot-cli.exe')) ? path.join(root, 'build', 'bin', 'pivot-cli.exe') : path.join(root, 'build', 'bin', 'pivot-cli'));
const DIMS = path.join(root, 'workspace', 'data', 'dims.json');
const CSV = path.join(root, 'verifier', 'fixtures', 'csv', 'f01_basic_lf.csv');
const QDIR = path.join(root, 'verifier', 'fixtures', 'queries');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qimu-cli-'));

let failed = 0;
let checks = 0;
function ok(msg) { checks += 1; console.log('CLI_OK ' + msg); }
function fail(msg) { failed += 1; console.log('CLI_FAIL ' + msg); }
function run(args) {
  try {
    const out = execFileSync(CLI, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { code: 0, stdout: out };
  } catch (e) {
    return { code: e.status === null || e.status === undefined ? -1 : e.status, stdout: String(e.stdout || '') };
  }
}
function errorKind(stdout) {
  const lines = String(stdout).trim().split(/\r?\n/).filter(Boolean);
  if (lines.length !== 1) return { lines: lines.length };
  try { const o = JSON.parse(lines[0]); return { contract: o.contract, error: o.error, lines: 1 }; } catch { return { lines: 1, parse: false }; }
}

// 1) --version -> report/v1, exit 0
const v = run(['--version']);
if (v.code === 0 && v.stdout.trim() === 'report/v1') ok('--version -> report/v1 exit 0'); else fail('--version got exit=' + v.code + ' out=' + JSON.stringify(v.stdout.trim()));

// 2) valid query -> exit 0, report/v1
const okRun = run(['--csv', CSV, '--dims', DIMS, '--query', path.join(QDIR, 'q01.json')]);
if (okRun.code === 0 && JSON.parse(okRun.stdout.trim().split(/\r?\n/).pop()).contract === 'qimu-report/v1') ok('valid query exit 0 report/v1'); else fail('valid query exit=' + okRun.code);

// 3) bad_query: unknown group_by dimension -> exit 3, qimu-error/v1 single line
const bq = run(['--csv', CSV, '--dims', DIMS, '--query-json', JSON.stringify({ group_by: ['bogus'] })]);
const bqk = errorKind(bq.stdout);
if (bq.code === 3 && bqk.contract === 'qimu-error/v1' && bqk.error === 'bad_query' && bqk.lines === 1) ok('bad_query -> exit 3 qimu-error/v1 one line'); else fail('bad_query exit=' + bq.code + ' ' + JSON.stringify(bqk));

// 4) bad_query: empty group_by / top_n without order_by / bad direction -> exit 3
for (const [name, q] of [['empty_group', { group_by: [] }], ['topn_no_order', { group_by: ['region'], top_n: 3 }], ['bad_direction', { group_by: ['region'], order_by: 'net_minor', direction: 'up' }]]) {
  const r = run(['--csv', CSV, '--dims', DIMS, '--query-json', JSON.stringify(q)]);
  const k = errorKind(r.stdout);
  if (r.code === 3 && k.error === 'bad_query') ok(name + ' -> exit 3 bad_query'); else fail(name + ' exit=' + r.code + ' ' + JSON.stringify(k));
}

// 5) bad_query: malformed JSON -> exit 3
const bj = run(['--csv', CSV, '--dims', DIMS, '--query-json', '{not json']);
if (bj.code === 3 && errorKind(bj.stdout).error === 'bad_query') ok('malformed query json -> exit 3 bad_query'); else fail('malformed json exit=' + bj.code);

// 6) bad_dims: dims file with bad contract -> exit 4, qimu-error/v1 bad_dims
const badDims = path.join(tmp, 'bad_dims.json');
fs.writeFileSync(badDims, JSON.stringify({ contract: 'qimu-dims/v0', stores: [], categories: [], channels: [] }));
const bd = run(['--csv', CSV, '--dims', badDims, '--query', path.join(QDIR, 'q01.json')]);
const bdk = errorKind(bd.stdout);
if (bd.code === 4 && bdk.contract === 'qimu-error/v1' && bdk.error === 'bad_dims') ok('bad_dims -> exit 4 qimu-error/v1'); else fail('bad_dims exit=' + bd.code + ' ' + JSON.stringify(bdk));

// 7) bad_dims: dims file is not JSON -> exit 4
const notJson = path.join(tmp, 'not_json_dims.json');
fs.writeFileSync(notJson, 'not-json');
const bd2 = run(['--csv', CSV, '--dims', notJson, '--query', path.join(QDIR, 'q01.json')]);
if (bd2.code === 4 && errorKind(bd2.stdout).error === 'bad_dims') ok('non-json dims -> exit 4 bad_dims'); else fail('non-json dims exit=' + bd2.code);

// 8) io: missing csv -> exit 5, io
const io1 = run(['--csv', path.join(tmp, 'does_not_exist.csv'), '--dims', DIMS, '--query', path.join(QDIR, 'q01.json')]);
const io1k = errorKind(io1.stdout);
if (io1.code === 5 && io1k.contract === 'qimu-error/v1' && io1k.error === 'io') ok('missing csv -> exit 5 io'); else fail('missing csv exit=' + io1.code + ' ' + JSON.stringify(io1k));

// 9) io: missing dims -> exit 5; missing query file -> exit 5
const io2 = run(['--csv', CSV, '--dims', path.join(tmp, 'no_dims.json'), '--query', path.join(QDIR, 'q01.json')]);
if (io2.code === 5 && errorKind(io2.stdout).error === 'io') ok('missing dims -> exit 5 io'); else fail('missing dims exit=' + io2.code);
const io3 = run(['--csv', CSV, '--dims', DIMS, '--query', path.join(tmp, 'no_query.json')]);
if (io3.code === 5 && errorKind(io3.stdout).error === 'io') ok('missing query file -> exit 5 io'); else fail('missing query exit=' + io3.code);

// 10) bad_header / bad_rows -> exit 2 (f06 / f05)
const bh = run(['--csv', path.join(root, 'verifier', 'fixtures', 'csv', 'f06_bad_header.csv'), '--dims', DIMS, '--query', path.join(QDIR, 'q01.json')]);
if (bh.code === 2 && errorKind(bh.stdout).error === 'bad_header') ok('bad_header -> exit 2'); else fail('bad_header exit=' + bh.code);
const br = run(['--csv', path.join(root, 'verifier', 'fixtures', 'csv', 'f05_bad_rows_mixed.csv'), '--dims', DIMS, '--query', path.join(QDIR, 'q01.json')]);
const brk = errorKind(br.stdout);
if (br.code === 2 && brk.error === 'bad_rows') ok('bad_rows -> exit 2'); else fail('bad_rows exit=' + br.code + ' ' + JSON.stringify(brk));

console.log('CLI_EXIT_' + (failed === 0 ? 'OK' : 'FAIL') + ' checks=' + checks + ' failed=' + failed);
process.exit(failed === 0 ? 0 : 1);
