// Reference engine adapter: one parse/index at load time, queries fully inside Rust.
import { asPivotError } from './rules.js';

export async function createEngine(wasm) {
  let loaded = false;
  let dimsOk = false;
  return {
    loadDims(dimsJson) {
      try { wasm.load_dims(dimsJson); } catch (e) { throw asPivotError(e); }
      dimsOk = true;
    },
    loadCsv(input) {
      const copy = input instanceof Uint8Array ? input : new Uint8Array(input);
      try { wasm.load_csv(copy); } catch (e) { throw asPivotError(e); }
      loaded = true;
    },
    query(queryJson) {
      if (!dimsOk) throw asPivotError({ contract: 'qimu-error/v1', error: 'bad_dims', message: 'no dims loaded' });
      if (!loaded) throw asPivotError({ contract: 'qimu-error/v1', error: 'bad_header', message: 'no csv loaded' });
      try { return wasm.query(queryJson); } catch (e) { throw asPivotError(e); }
    },
    reset() {
      loaded = false;
      dimsOk = false;
      try { wasm.reset(); } catch (e) { throw asPivotError(e); }
    },
  };
}
