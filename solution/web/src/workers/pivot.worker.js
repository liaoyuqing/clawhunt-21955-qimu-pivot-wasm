// Reference worker: chunked execution with progress and cooperative cancel.
import init, { load_dims, load_csv, query, query_begin, query_step, query_cancel, reset } from '../wasm/pivot_wasm.js';
import wasmUrl from '../wasm/pivot_wasm_bg.wasm?url';

let initPromise = null;
let chain = Promise.resolve();
let cancelFlag = false;
let gen = 0;
let dimsLoaded = false;

function payloadOf(e) {
  if (typeof e === 'string') {
    try { return JSON.parse(e); } catch { return { contract: 'qimu-error/v1', error: 'internal', message: e }; }
  }
  if (e && typeof e === 'object' && typeof e.error === 'string') return e;
  return { contract: 'qimu-error/v1', error: 'internal', message: String(e) };
}

async function ensureInit() {
  if (!initPromise) initPromise = init(wasmUrl);
  await initPromise;
}

async function runQuery(msg) {
  const id = msg.id;
  const stepRows = msg.stepRows || 4096;
  if (msg.gen !== gen) {
    self.postMessage({ type: 'cancelled', id });
    return;
  }
  cancelFlag = false;
  try {
    const begin = JSON.parse(query_begin(msg.queryJson));
    if (begin.cached) {
      const done = JSON.parse(query_step(0));
      self.postMessage({ type: 'result', id, report: done.report });
      return;
    }
    self.postMessage({ type: 'progress', id, scanned: 0, total: begin.total_rows });
    for (;;) {
      if (cancelFlag || msg.gen !== gen) {
        query_cancel();
        self.postMessage({ type: 'cancelled', id });
        return;
      }
      const step = JSON.parse(query_step(stepRows));
      if (step.done) {
        self.postMessage({ type: 'result', id, report: step.report });
        return;
      }
      self.postMessage({ type: 'progress', id, scanned: step.scanned, total: step.total_rows });
      // yield to the event loop so cancel / newer run messages are delivered
      await new Promise((r) => setTimeout(r, 0));
    }
  } catch (e) {
    query_cancel();
    self.postMessage({ type: 'error', id, error: payloadOf(e) });
  }
}

self.onmessage = async (ev) => {
  const msg = ev.data;
  if (msg.type === 'init') {
    // Init is queued on the same chain as load/run so that a load arriving
    // before the WASM module finished initialising waits for it instead of
    // calling an uninitialised module.
    chain = chain.then(async () => {
      try {
        await ensureInit();
        load_dims(msg.dimsJson);
        dimsLoaded = true;
        self.postMessage({ type: 'ready' });
      } catch (e) {
        self.postMessage({ type: 'fatal', error: payloadOf(e) });
      }
    });
    return;
  }
  if (msg.type === 'load') {
    cancelFlag = true;
    gen += 1;
    const myGen = gen;
    chain = chain.then(async () => {
      if (myGen !== gen) return;
      try {
        await ensureInit();
        if (!dimsLoaded) throw { contract: 'qimu-error/v1', error: 'bad_dims', message: 'load_dims must be called first' };
        const rows = load_csv(new Uint8Array(msg.bytes));
        self.postMessage({ type: 'loaded', id: msg.id, rows });
      } catch (e) {
        self.postMessage({ type: 'load_error', id: msg.id, error: payloadOf(e) });
      }
    });
    return;
  }
  if (msg.type === 'cancel') {
    cancelFlag = true;
    return;
  }
  if (msg.type === 'run') {
    cancelFlag = true;
    const myGen = ++gen;
    msg.gen = myGen;
    chain = chain.then(() => runQuery(msg));
  }
};
