#!/usr/bin/env node
// Alternative implementation (verification/alt_b): plain JavaScript, row-major
// array of records, per-query Map aggregation. Written independently from the
// Rust reference; used to show that the verifier accepts different correct
// implementations (it never inspects source structure).
import fs from 'node:fs';

const HEADER = ['order_id', 'store_code', 'category_code', 'channel', 'month', 'net_minor', 'quantity'];
const DIMENSIONS = ['store', 'region', 'category', 'channel', 'month'];
const ORDER_BY = ['net_minor', 'quantity', 'orders'];
const MONTH_RE = /^[0-9]{4}-(0[1-9]|1[0-2])$/;
const INT_RE = /^-?[0-9]{1,10}$/;
const MAX_MAG = 1000000000;

class Fail extends Error {
  constructor(payload) {
    super(payload.error);
    this.payload = payload;
  }
}

function err(kind, message, bad_rows) {
  const p = { contract: 'qimu-error/v1', error: kind };
  if (bad_rows !== undefined) p.bad_rows = bad_rows;
  if (message) p.message = message;
  return p;
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--csv' || a === '--dims' || a === '--query') {
      out[a.slice(2)] = argv[++i];
    } else if (a === '--version') {
      out.version = true;
    }
  }
  return out;
}

function parseDims(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { throw new Fail(err('bad_dims', 'dims json')); }
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Fail(err('bad_dims', 'dims must be an object'));
  if (d.contract !== undefined && d.contract !== 'qimu-dims/v1') throw new Fail(err('bad_dims', 'dims contract'));
  for (const key of ['stores', 'categories', 'channels']) {
    if (!Array.isArray(d[key]) || d[key].length === 0) throw new Fail(err('bad_dims', key + ' must be non-empty'));
  }
  const storeRegion = new Map();
  const regions = [];
  for (const s of d.stores) {
    const code = s && s.code; const region = s && s.region;
    if (typeof code !== 'string' || !code || typeof region !== 'string' || !region || storeRegion.has(code)) throw new Fail(err('bad_dims', 'bad store entry'));
    storeRegion.set(code, region);
    if (!regions.includes(region)) regions.push(region);
  }
  const categories = [];
  for (const c of d.categories) {
    const code = c && c.code;
    if (typeof code !== 'string' || !code || categories.includes(code)) throw new Fail(err('bad_dims', 'bad category entry'));
    categories.push(code);
  }
  const channels = [];
  for (const c of d.channels) {
    const code = c && c.code;
    if (typeof code !== 'string' || !code || channels.includes(code)) throw new Fail(err('bad_dims', 'bad channel entry'));
    channels.push(code);
  }
  return {
    storeRegion,
    regions,
    categorySet: new Set(categories),
    channelSet: new Set(channels),
    categoryCodes: categories,
    channelCodes: channels,
    storeCodes: Array.from(storeRegion.keys()),
  };
}

function parseIntField(s) {
  if (!INT_RE.test(s)) return null;
  const v = Number(s);
  if (!Number.isFinite(v) || Math.abs(v) > MAX_MAG) return null;
  return v;
}

function parseCsv(text, dims) {
  let i = 0;
  const n = text.length;
  let line = 1;
  if (text.charCodeAt(0) === 0xfeff) i = 1;

  function readRecord() {
    if (i >= n) return null;
    const startLine = line;
    if (text[i] === '\n' || (text[i] === '\r' && text[i + 1] === '\n')) {
      i += text[i] === '\r' ? 2 : 1;
      line += 1;
      return { startLine, fields: [], error: null };
    }
    const fields = [];
    let error = null;
    for (;;) {
      let buf = '';
      if (text[i] === '"') {
        i += 1;
        let closed = false;
        while (i < n) {
          const c = text[i];
          if (c === '"') {
            if (i + 1 < n && text[i + 1] === '"') { buf += '"'; i += 2; } else { i += 1; closed = true; break; }
          } else {
            if (c === '\n') line += 1;
            buf += c;
            i += 1;
          }
        }
        if (!closed) error = 'E_FIELDS';
        else if (i < n) {
          const c = text[i];
          if (!(c === ',' || c === '\n' || (c === '\r' && text[i + 1] === '\n'))) error = 'E_FIELDS';
        }
      } else {
        while (i < n) {
          const c = text[i];
          if (c === ',' || c === '\n') break;
          if (c === '\r' && text[i + 1] === '\n') break;
          if (c === '"') { error = 'E_FIELDS'; break; }
          buf += c;
          i += 1;
        }
      }
      if (error) {
        while (i < n && text[i] !== '\n') i += 1;
        if (i < n) { i += 1; line += 1; }
        return { startLine, fields: [], error };
      }
      fields.push(buf);
      if (i >= n) break;
      const c = text[i];
      if (c === ',') { i += 1; continue; }
      if (c === '\n') { i += 1; line += 1; break; }
      if (c === '\r') { i += 2; line += 1; break; }
      break;
    }
    return { startLine, fields, error: null };
  }

  const header = readRecord();
  if (!header || header.error || header.fields.length !== 7 || header.fields.join('\u0000') !== HEADER.join('\u0000')) {
    throw new Fail(err('bad_header', 'header must be exactly: ' + HEADER.join(',')));
  }
  const rows = [];
  const bad = [];
  for (;;) {
    const rec = readRecord();
    if (!rec) break;
    if (rec.error) { bad.push({ line: rec.startLine, code: rec.error }); continue; }
    if (rec.fields.length === 0) continue;
    if (rec.fields.length !== 7) { bad.push({ line: rec.startLine, code: 'E_FIELDS' }); continue; }
    const [orderId, store, category, channel, month, netS, qtyS] = rec.fields;
    if (!orderId || [...orderId].length > 64 || /[\u0000-\u001f]/.test(orderId)) { bad.push({ line: rec.startLine, code: 'E_ORDER_ID' }); continue; }
    if (!dims.storeRegion.has(store)) { bad.push({ line: rec.startLine, code: 'E_STORE' }); continue; }
    if (!dims.categorySet.has(category)) { bad.push({ line: rec.startLine, code: 'E_CATEGORY' }); continue; }
    if (!dims.channelSet.has(channel)) { bad.push({ line: rec.startLine, code: 'E_CHANNEL' }); continue; }
    if (!MONTH_RE.test(month)) { bad.push({ line: rec.startLine, code: 'E_MONTH' }); continue; }
    const net = parseIntField(netS);
    if (net === null) { bad.push({ line: rec.startLine, code: 'E_NET_MINOR' }); continue; }
    const qty = parseIntField(qtyS);
    if (qty === null) { bad.push({ line: rec.startLine, code: 'E_QUANTITY' }); continue; }
    rows.push({ order: orderId, store, region: dims.storeRegion.get(store), category, channel, month, net, qty });
  }
  if (bad.length) throw new Fail(err('bad_rows', '', bad));
  return rows;
}

function normalizeQuery(q) {
  if (!q || typeof q !== 'object' || Array.isArray(q)) throw new Fail(err('bad_query', 'query must be an object'));
  if (q.contract !== undefined && q.contract !== 'qimu-pivot-query/v1') throw new Fail(err('bad_query', 'query contract'));
  const gb = q.group_by;
  if (!Array.isArray(gb) || gb.length === 0 || new Set(gb).size !== gb.length) throw new Fail(err('bad_query', 'group_by must be non-empty without duplicates'));
  for (const d of gb) if (!DIMENSIONS.includes(d)) throw new Fail(err('bad_query', 'unknown group_by dimension'));
  const filters = q.filters || {};
  if (typeof filters !== 'object' || Array.isArray(filters)) throw new Fail(err('bad_query', 'filters must be an object'));
  const nf = {};
  for (const [dim, values] of Object.entries(filters)) {
    if (!DIMENSIONS.includes(dim)) throw new Fail(err('bad_query', 'unknown filter dimension'));
    if (!Array.isArray(values) || values.some((v) => typeof v !== 'string')) throw new Fail(err('bad_query', 'filter values must be strings'));
    nf[dim] = new Set(values);
  }
  const orderBy = q.order_by === undefined || q.order_by === null ? null : q.order_by;
  if (orderBy !== null && !ORDER_BY.includes(orderBy)) throw new Fail(err('bad_query', 'unknown order_by'));
  const direction = q.direction === undefined || q.direction === null ? 'desc' : q.direction;
  if ((q.direction !== undefined && q.direction !== null) && orderBy === null) throw new Fail(err('bad_query', 'direction requires order_by'));
  if (direction !== 'desc' && direction !== 'asc') throw new Fail(err('bad_query', 'direction must be desc or asc'));
  const topN = q.top_n === undefined || q.top_n === null ? null : q.top_n;
  if (topN !== null) {
    if (!Number.isInteger(topN) || topN < 1 || topN > 1000000) throw new Fail(err('bad_query', 'top_n out of range'));
    if (orderBy === null) throw new Fail(err('bad_query', 'top_n requires order_by'));
  }
  return { groupBy: gb.slice(), filters: nf, orderBy, direction, topN };
}

function dimVal(row, d) {
  switch (d) {
    case 'store': return row.store;
    case 'region': return row.region;
    case 'category': return row.category;
    case 'channel': return row.channel;
    default: return row.month;
  }
}

function cmpKeys(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return a.length - b.length;
}

function buildReport(rows, q) {
  const groups = new Map();
  const totalOrders = new Set();
  let matched = 0;
  let totalNet = 0;
  let totalQty = 0;
  const filters = Object.entries(q.filters);
  for (const row of rows) {
    let ok = true;
    for (const [dim, allowed] of filters) {
      if (!allowed.has(dimVal(row, dim))) { ok = false; break; }
    }
    if (!ok) continue;
    matched += 1;
    totalNet += row.net;
    totalQty += row.qty;
    totalOrders.add(row.order);
    const keys = q.groupBy.map((d) => dimVal(row, d));
    const mapKey = keys.join('\u001f');
    let g = groups.get(mapKey);
    if (!g) {
      g = { keys, net_minor: 0, quantity: 0, orders: new Set(), line_count: 0 };
      groups.set(mapKey, g);
    }
    g.net_minor += row.net;
    g.quantity += row.qty;
    g.line_count += 1;
    g.orders.add(row.order);
  }
  const out = [];
  for (const g of groups.values()) out.push({ keys: g.keys, net_minor: g.net_minor, quantity: g.quantity, orders: g.orders.size, line_count: g.line_count });
  const groupsTotal = out.length;
  out.sort((a, b) => {
    if (q.orderBy !== null) {
      const av = a[q.orderBy];
      const bv = b[q.orderBy];
      if (av !== bv) return q.direction === 'desc' ? bv - av : av - bv;
    }
    return cmpKeys(a.keys, b.keys);
  });
  const shown = q.topN !== null ? out.slice(0, q.topN) : out;
  return {
    contract: 'qimu-report/v1',
    dimensions: q.groupBy.slice(),
    rows: shown,
    matched_rows: matched,
    groups_total: groupsTotal,
    top_n: q.topN,
    order_by: q.orderBy,
    direction: q.direction,
    totals: { net_minor: totalNet, quantity: totalQty, orders: totalOrders.size, line_count: matched },
    truncated: groupsTotal > shown.length,
  };
}

function exitCodeFor(payload) {
  if (payload.error === 'bad_query') return 3;
  if (payload.error === 'bad_dims') return 4;
  if (payload.error === 'io') return 5;
  return 2;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.version) { process.stdout.write('report/v1\n'); return; }
  if (!args.csv || !args.dims || !args.query) {
    process.stderr.write('usage: cli.mjs --csv <path> --dims <path> --query <query.json>\n');
    process.exit(3);
  }
  try {
    let dimsText;
    try { dimsText = fs.readFileSync(args.dims, 'utf8'); } catch (e) { throw new Fail(err('io', 'cannot read dims file')); }
    let dims;
    try { dims = parseDims(dimsText); } catch (e) { throw e; }
    let csvBytes;
    try { csvBytes = fs.readFileSync(args.csv); } catch (e) { throw new Fail(err('io', 'cannot read csv file')); }
    let queryText;
    try { queryText = fs.readFileSync(args.query, 'utf8'); } catch (e) { throw new Fail(err('io', 'cannot read query file')); }
    let q;
    try { q = normalizeQuery(JSON.parse(queryText)); } catch (e) { if (e instanceof Fail) throw e; throw new Fail(err('bad_query', 'query json')); }
    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(csvBytes);
    } catch (e) {
      throw new Fail(err('bad_header', 'csv is not valid UTF-8'));
    }
    const rows = parseCsv(text, dims);
    const report = buildReport(rows, q);
    process.stdout.write(JSON.stringify(report) + '\n');
  } catch (e) {
    if (e instanceof Fail) {
      process.stdout.write(JSON.stringify(e.payload) + '\n');
      process.exit(exitCodeFor(e.payload));
    }
    process.stdout.write(JSON.stringify(err('internal', String(e))) + '\n');
    process.exit(1);
  }
}

main();
