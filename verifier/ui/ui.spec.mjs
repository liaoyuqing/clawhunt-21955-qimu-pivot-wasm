import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const PY = process.env.PYTHON || 'python3';
const CLI = process.env.PIVOT_CLI || path.join(root, 'build', 'bin', 'pivot-cli');
const DIMS = path.join(root, 'workspace', 'data', 'dims.json');
const FIX = path.join(root, 'verifier', 'fixtures', 'csv');
const BIG = process.env.PIVOT_BENCH_CSV || path.join(root, 'build', 'data', 'sales_360k.csv');

function cliReport(csvPath, query) {
  const qpath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'qimu-q-')), 'q.json');
  fs.writeFileSync(qpath, JSON.stringify(query));
  const out = execFileSync(CLI, ['--csv', csvPath, '--dims', DIMS, '--query', qpath], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return JSON.parse(out.trim().split('\n').pop());
}

function expectedCells(report) {
  return report.rows.map((r) => r.keys.concat([r.net_minor, r.quantity, r.orders, r.line_count]).map(String));
}

async function rows(page) {
  return page.locator('[data-testid="result-row"]').evaluateAll((trs) => trs.map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => td.textContent.trim())));
}

async function loadFile(page, file, statusText) {
  await page.locator('[data-testid="csv-file"]').setInputFiles(file);
  await expect(page.locator('[data-testid="load-status"]')).toContainText(statusText, { timeout: 30000 });
  await expect(page.locator('[data-testid="run"]')).toBeEnabled({ timeout: 30000 });
}

async function runAndWait(page) {
  await page.locator('[data-testid="run"]').click();
  await expect(page.locator('[data-testid="query-status"]')).toHaveText('完成', { timeout: 60000 });
}

test('upload, default pivot, totals', async ({ page }) => {
  await page.goto('/');
  const csv = path.join(FIX, 'f01_basic_lf.csv');
  await loadFile(page, csv, '已载入 160 行');
  const q = { contract: 'qimu-pivot-query/v1', group_by: ['region', 'category'], top_n: 5, order_by: 'net_minor', direction: 'desc' };
  const report = cliReport(csv, q);
  await runAndWait(page);
  expect(await rows(page)).toEqual(expectedCells(report));
  const totals = await page.locator('[data-testid="totals"]').textContent();
  expect(totals).toContain('net_minor=' + report.totals.net_minor);
  expect(totals).toContain('quantity=' + report.totals.quantity);
  expect(totals).toContain('orders=' + report.totals.orders);
  expect(totals).toContain('line_count=' + report.totals.line_count);
});

test('multi-select filters and top_n override (BOM + CRLF fixture)', async ({ page }) => {
  await page.goto('/');
  const csv = path.join(FIX, 'f02_bom_crlf.csv');
  await loadFile(page, csv, '已载入 62 行');
  await page.locator('[data-testid="flt-region-华东"]').check();
  await page.locator('[data-testid="flt-region-华北"]').check();
  await page.locator('[data-testid="flt-channel-app"]').check();
  await page.locator('[data-testid="flt-channel-pos"]').check();
  await page.locator('[data-testid="top-n"]').fill('10');
  const q = { group_by: ['region', 'category'], filters: { region: ['华东', '华北'], channel: ['app', 'pos'] }, top_n: 10, order_by: 'net_minor', direction: 'desc' };
  const report = cliReport(csv, q);
  await runAndWait(page);
  expect(await rows(page)).toEqual(expectedCells(report));
});

test('TopN tie-break by key ascending and CSV export equals table', async ({ page }) => {
  await page.goto('/');
  const csv = path.join(FIX, 'f07_ties.csv');
  await loadFile(page, csv, '已载入 16 行');
  await page.locator('[data-testid="gb-region"]').uncheck();
  await page.locator('[data-testid="top-n"]').fill('2');
  const q = { group_by: ['category'], top_n: 2, order_by: 'net_minor', direction: 'desc' };
  const report = cliReport(csv, q);
  expect(report.rows.map((r) => r.keys[0])).toEqual(['C01', 'C02']);
  await runAndWait(page);
  expect(await rows(page)).toEqual(expectedCells(report));
  const downloadPromise = page.waitForEvent('download');
  await page.locator('[data-testid="export"]').click();
  const download = await downloadPromise;
  const file = await download.path();
  const text = fs.readFileSync(file, 'utf8');
  const lines = text.trim().split(/\r?\n/);
  expect(lines[0]).toBe('category,net_minor,quantity,orders,line_count');
  const csvRows = lines.slice(1).map((l) => l.split(','));
  expect(csvRows).toEqual(expectedCells(report));
});

test('bad rows are reported with line numbers, table not replaced', async ({ page }) => {
  await page.goto('/');
  const csv = path.join(FIX, 'f05_bad_rows_mixed.csv');
  await loadFile(page, csv, '已载入');
  await page.locator('[data-testid="run"]').click();
  await expect(page.locator('[data-testid="query-status"]')).toHaveText('错误：bad_rows', { timeout: 60000 });
  const err = await page.locator('[data-testid="error"]').textContent();
  expect(err).toContain('bad_rows');
  expect(err).toContain('第 3 行 E_STORE');
  expect(err).toContain('第 20 行 E_ORDER_ID');
  expect(await page.locator('[data-testid="result-row"]').count()).toBe(0);
});

test('cancel on 360k rows and then run to completion', async ({ page }) => {
  test.setTimeout(300000);
  const status = page.locator('[data-testid="query-status"]');
  const cancel = page.locator('[data-testid="cancel"]');
  // A heavier query (all five dimensions, no top_n) is used so that the
  // chunked worker is still running when the cancel click is delivered.
  async function prepareHeavy() {
    await page.goto('/');
    await loadFile(page, BIG, '已载入 360000 行');
    for (const d of ['store', 'channel', 'month']) await page.locator('[data-testid="gb-' + d + '"]').check();
    await page.locator('[data-testid="topn-enabled"]').uncheck();
  }
  await prepareHeavy();
  let cancelled = false;
  for (let attempt = 0; attempt < 5 && !cancelled; attempt++) {
    await page.locator('[data-testid="run"]').click();
    // the cancel button is only enabled while a query is running; wait for it
    await expect(cancel).toBeEnabled({ timeout: 10000 });
    await expect(page.locator('[data-testid="progress-text"]')).toBeVisible({ timeout: 10000 });
    if ((await status.textContent()) === '计算中…') {
      await cancel.click({ timeout: 5000 }).catch(() => {});
    }
    try {
      await expect(status).toHaveText('已取消', { timeout: 6000 });
      cancelled = true;
    } catch {
      // The query finished before the click landed (possible on a very fast
      // machine): reload for a clean state and retry the cancellation.
      await prepareHeavy();
    }
  }
  expect(cancelled).toBe(true);
  // a cancelled query must not publish any result rows
  expect(await page.locator('[data-testid="result-row"]').count()).toBe(0);
  // switch back to the default query and let it run to completion
  for (const d of ['store', 'channel', 'month']) await page.locator('[data-testid="gb-' + d + '"]').uncheck();
  await page.locator('[data-testid="topn-enabled"]').check();
  await page.locator('[data-testid="top-n"]').fill('5');
  const q = { contract: 'qimu-pivot-query/v1', group_by: ['region', 'category'], top_n: 5, order_by: 'net_minor', direction: 'desc' };
  const report = cliReport(BIG, q);
  await runAndWait(page);
  expect(await rows(page)).toEqual(expectedCells(report));
});

test('starting a new query while one is running: stale result never wins', async ({ page }) => {
  test.setTimeout(240000);
  await page.goto('/');
  await loadFile(page, BIG, '已载入 360000 行');
  // heavy query A: all five dimensions
  for (const d of ['store', 'channel', 'month']) await page.locator('[data-testid="gb-' + d + '"]').check();
  await page.locator('[data-testid="topn-enabled"]').uncheck();
  await page.locator('[data-testid="run"]').click();
  // immediately switch to query B: region + category, top 5
  await page.locator('[data-testid="gb-store"]').uncheck();
  await page.locator('[data-testid="gb-channel"]').uncheck();
  await page.locator('[data-testid="gb-month"]').uncheck();
  await page.locator('[data-testid="topn-enabled"]').check();
  await page.locator('[data-testid="top-n"]').fill('5');
  await page.locator('[data-testid="run"]').click();
  await expect(page.locator('[data-testid="query-status"]')).toHaveText('完成', { timeout: 90000 });
  const q = { contract: 'qimu-pivot-query/v1', group_by: ['region', 'category'], top_n: 5, order_by: 'net_minor', direction: 'desc' };
  const report = cliReport(BIG, q);
  await expect.poll(async () => JSON.stringify(await rows(page)), { timeout: 90000 }).toBe(JSON.stringify(expectedCells(report)));
  expect(await page.locator('thead th').count()).toBe(6);
});
