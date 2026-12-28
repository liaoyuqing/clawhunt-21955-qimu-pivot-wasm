// Slow workspace worker: synchronous, no progress, no cancel.
import init, { load_dims, load_csv, scan_rows_csv, query, reset } from '../wasm/pivot_wasm.js';
import wasmUrl from '../wasm/pivot_wasm_bg.wasm?url';
import { createEngine } from '../engine/aggregate.js';

let engine = null;

async function getEngine() {
  if (engine) return engine;
  await init(wasmUrl);
  const wasm = {
    load_dims: (json) => load_dims(json),
    load_csv: (bytes) => load_csv(bytes),
    scan_rows_csv: (bytes, onRow) => scan_rows_csv(bytes, onRow),
    query: (json) => query(json),
    reset: () => reset(),
  };
  engine = await createEngine(wasm);
  return engine;
}

self.onmessage = async (ev) => {
  const msg = ev.data;
  if (msg.type === 'init') {
    try {
      const e = await getEngine();
      e.loadDims(msg.dimsJson);
      self.postMessage({ type: 'ready' });
    } catch (err) {
      self.postMessage({ type: 'fatal', error: (err && err.payload) || { error: 'internal', message: String(err) } });
    }
    return;
  }
  if (msg.type === 'load') {
    try {
      const e = await getEngine();
      e.loadCsv(new Uint8Array(msg.bytes));
      self.postMessage({ type: 'loaded', id: msg.id });
    } catch (err) {
      self.postMessage({ type: 'error', id: msg.id, error: (err && err.payload) || { error: 'internal', message: String(err) } });
    }
    return;
  }
  if (msg.type === 'run') {
    try {
      const e = await getEngine();
      const out = e.query(msg.queryJson);
      self.postMessage({ type: 'result', id: msg.id, report: JSON.parse(out) });
    } catch (err) {
      self.postMessage({ type: 'error', id: msg.id, error: (err && err.payload) || { error: 'internal', message: String(err) } });
    }
  }
};
