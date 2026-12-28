// Slow workspace engine adapter.
//
// Every query calls scan_rows_csv, which re-parses and re-validates the whole
// CSV in Rust and hands one JSON string per row across the WASM boundary.
// This file aggregates in JS with String keys and a fresh Map/Set per query.
import { normalizeQuery, dimValue, makeReport, PivotError, asPivotError } from './rules.js';

export async function createEngine(wasm) {
  let bytes = null;
  let dimsLoaded = false;

  function call(fn) {
    try {
      return fn();
    } catch (e) {
      throw asPivotError(e);
    }
  }

  return {
    loadDims(dimsJson) {
      call(() => wasm.load_dims(dimsJson));
      dimsLoaded = true;
    },
    loadCsv(input) {
      const copy = input instanceof Uint8Array ? input : new Uint8Array(input);
      call(() => wasm.load_csv(copy));
      bytes = copy;
    },
    query(queryJson) {
      if (!bytes) throw new PivotError({ contract: 'qimu-error/v1', error: 'bad_header', message: 'no csv loaded' });
      if (!dimsLoaded) throw new PivotError({ contract: 'qimu-error/v1', error: 'bad_dims', message: 'no dims loaded' });
      let raw;
      try { raw = JSON.parse(queryJson); } catch (e) { throw new PivotError({ contract: 'qimu-error/v1', error: 'bad_query', message: 'query is not valid JSON' }); }
      const q = normalizeQuery(raw);
      const filters = Object.entries(q.filters);
      const groups = new Map();
      let matched = 0;
      let totalNet = 0;
      let totalQty = 0;
      const totalOrders = new Set();
      call(() => {
        wasm.scan_rows_csv(bytes, (rowJson) => {
          const r = JSON.parse(rowJson);
          for (const [dim, values] of filters) {
            if (!values.includes(dimValue(r, dim))) return;
          }
          matched += 1;
          totalNet += r.net_minor;
          totalQty += r.quantity;
          totalOrders.add(r.order_id);
          const keys = q.groupBy.map((d) => dimValue(r, d));
          const key = keys.join('\u001f');
          let g = groups.get(key);
          if (!g) {
            g = { keys, net_minor: 0, quantity: 0, orders: new Set(), line_count: 0 };
            groups.set(key, g);
          }
          g.net_minor += r.net_minor;
          g.quantity += r.quantity;
          g.line_count += 1;
          g.orders.add(r.order_id);
        });
      });
      const rows = [];
      for (const g of groups.values()) {
        rows.push({ keys: g.keys, net_minor: g.net_minor, quantity: g.quantity, orders: g.orders.size, line_count: g.line_count });
      }
      const report = makeReport(q, rows, matched, {
        net_minor: totalNet,
        quantity: totalQty,
        orders: totalOrders.size,
        line_count: matched,
      });
      return JSON.stringify(report);
    },
    reset() {
      bytes = null;
      dimsLoaded = false;
      call(() => wasm.reset());
    },
  };
}
