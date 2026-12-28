// Shared query validation, report finalisation and CSV export rules.
// Kept dependency-free so Node harnesses and the browser can both import it.

export class PivotError extends Error {
  constructor(payload, message) {
    super(message || (payload && payload.error) || 'pivot error');
    this.name = 'PivotError';
    this.payload = payload || { contract: 'qimu-error/v1', error: 'internal' };
  }
}

export const DIMENSIONS = ['store', 'region', 'category', 'channel', 'month'];
export const ORDER_BY = ['net_minor', 'quantity', 'orders'];
export const QUERY_CONTRACT = 'qimu-pivot-query/v1';

export function asPivotError(e) {
  if (e instanceof PivotError) return e;
  let payload = null;
  if (typeof e === 'string') {
    try { payload = JSON.parse(e); } catch { payload = null; }
  } else if (e && typeof e === 'object' && typeof e.error === 'string') {
    payload = e;
  }
  if (payload && typeof payload.error === 'string') return new PivotError(payload);
  const err = new Error(e && e.message ? e.message : String(e));
  err.payload = { contract: 'qimu-error/v1', error: 'internal', message: err.message };
  return err;
}

function badQuery(msg) {
  return new PivotError({ contract: 'qimu-error/v1', error: 'bad_query', message: msg }, msg);
}

export function normalizeQuery(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw badQuery('query must be a JSON object');
  if (input.contract !== undefined && input.contract !== QUERY_CONTRACT) throw badQuery('contract must be ' + QUERY_CONTRACT);
  const gb = input.group_by;
  if (!Array.isArray(gb) || gb.length === 0) throw badQuery('group_by must be a non-empty array');
  const seen = new Set();
  for (const d of gb) {
    if (typeof d !== 'string' || !DIMENSIONS.includes(d)) throw badQuery('unknown dimension in group_by: ' + d);
    if (seen.has(d)) throw badQuery('duplicate dimension in group_by: ' + d);
    seen.add(d);
  }
  const filters = {};
  const rawFilters = input.filters === undefined || input.filters === null ? {} : input.filters;
  if (typeof rawFilters !== 'object' || Array.isArray(rawFilters)) throw badQuery('filters must be an object');
  for (const [dim, values] of Object.entries(rawFilters)) {
    if (!DIMENSIONS.includes(dim)) throw badQuery('unknown dimension in filters: ' + dim);
    if (!Array.isArray(values) || values.some((v) => typeof v !== 'string')) throw badQuery('filter values must be strings');
    filters[dim] = Array.from(new Set(values));
  }
  const orderByName = input.order_by === undefined || input.order_by === null ? null : input.order_by;
  let orderByKey = null;
  if (orderByName !== null) {
    if (!ORDER_BY.includes(orderByName)) throw badQuery('unknown order_by: ' + orderByName);
    orderByKey = orderByName;
  }
  if (input.direction !== undefined && input.direction !== null && orderByKey === null) throw badQuery('direction requires order_by');
  let directionDesc = true;
  if (input.direction !== undefined && input.direction !== null) {
    if (input.direction !== 'desc' && input.direction !== 'asc') throw badQuery('direction must be desc or asc');
    directionDesc = input.direction === 'desc';
  }
  let topN = null;
  if (input.top_n !== undefined && input.top_n !== null) {
    if (!Number.isInteger(input.top_n) || input.top_n < 1 || input.top_n > 1000000) throw badQuery('top_n must be an integer in 1..1000000');
    if (orderByKey === null) throw badQuery('top_n requires order_by');
    topN = input.top_n;
  }
  return {
    groupBy: gb.slice(),
    filters,
    orderByKey,
    orderByName,
    directionDesc,
    topN,
  };
}

export function dimValue(row, dim) {
  switch (dim) {
    case 'store': return row.store_code;
    case 'region': return row.region;
    case 'category': return row.category_code;
    case 'channel': return row.channel;
    case 'month': return row.month;
    default: return undefined;
  }
}

export function compareKeys(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return a.length - b.length;
}

export function sortRows(rows, q) {
  return rows.sort((a, b) => {
    if (q.orderByKey !== null) {
      const av = a[q.orderByKey];
      const bv = b[q.orderByKey];
      if (av !== bv) return q.directionDesc ? bv - av : av - bv;
    }
    return compareKeys(a.keys, b.keys);
  });
}

export function makeReport(q, groups, matchedRows, totals) {
  const groupsTotal = groups.length;
  sortRows(groups, q);
  const truncated = q.topN !== null && groupsTotal > q.topN;
  const rows = q.topN !== null ? groups.slice(0, q.topN) : groups;
  return {
    contract: 'qimu-report/v1',
    dimensions: q.groupBy.slice(),
    rows: rows.map((r) => ({
      keys: r.keys.slice(),
      net_minor: r.net_minor,
      quantity: r.quantity,
      orders: r.orders,
      line_count: r.line_count,
    })),
    matched_rows: matchedRows,
    groups_total: groupsTotal,
    top_n: q.topN,
    order_by: q.orderByName,
    direction: q.directionDesc ? 'desc' : 'asc',
    totals: {
      net_minor: totals.net_minor,
      quantity: totals.quantity,
      orders: totals.orders,
      line_count: totals.line_count,
    },
    truncated,
  };
}

function csvField(value) {
  const s = String(value);
  if (/[",\n\r]/.test(s) || /^\s|\s$/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function reportToCsv(report) {
  const header = report.dimensions.concat(['net_minor', 'quantity', 'orders', 'line_count']);
  const lines = [header.map(csvField).join(',')];
  for (const row of report.rows) {
    const fields = row.keys.concat([row.net_minor, row.quantity, row.orders, row.line_count]);
    lines.push(fields.map(csvField).join(','));
  }
  return lines.join('\n') + '\n';
}
