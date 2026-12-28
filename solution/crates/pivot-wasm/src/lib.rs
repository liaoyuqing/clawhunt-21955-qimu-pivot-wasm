//! pivot-wasm (reference solution).
//!
//! Keeps every legacy export and adds query_begin / query_step / query_cancel
//! for chunked, cancellable queries driven by the Web Worker.
use pivot_core::*;
use std::cell::RefCell;
use wasm_bindgen::prelude::*;

thread_local! {
    static ENGINE: RefCell<Engine> = RefCell::new(Engine::new());
}

fn err_js(e: String) -> JsValue {
    JsValue::from_str(&e)
}

#[wasm_bindgen]
pub fn contract_version() -> String {
    WASM_CONTRACT.to_string()
}

#[wasm_bindgen]
pub fn load_dims(dims_json: &str) -> Result<(), JsValue> {
    ENGINE.with(|e| e.borrow_mut().load_dims(dims_json)).map_err(err_js)
}

#[wasm_bindgen]
pub fn load_csv(bytes: &[u8]) -> Result<u32, JsValue> {
    ENGINE.with(|e| e.borrow_mut().load_csv(bytes)).map_err(err_js)
}

#[wasm_bindgen]
pub fn query(query_json: &str) -> Result<String, JsValue> {
    ENGINE.with(|e| e.borrow_mut().query(query_json)).map_err(err_js)
}

#[wasm_bindgen]
pub fn query_begin(query_json: &str) -> Result<String, JsValue> {
    ENGINE
        .with(|e| e.borrow_mut().begin(query_json))
        .map(|info| info.to_json())
        .map_err(err_js)
}

#[wasm_bindgen]
pub fn query_step(max_rows: u32) -> Result<String, JsValue> {
    ENGINE
        .with(|e| e.borrow_mut().step(max_rows))
        .map(|out| out.to_json())
        .map_err(err_js)
}

#[wasm_bindgen]
pub fn query_cancel() {
    ENGINE.with(|e| e.borrow_mut().cancel());
}

#[wasm_bindgen]
pub fn scan_rows_csv(bytes: &[u8], on_row: &js_sys::Function) -> Result<(), JsValue> {
    ENGINE
        .with(|e| {
            e.borrow_mut().scan_legacy(bytes, |line| {
                let _ = on_row.call1(&JsValue::NULL, &JsValue::from_str(line));
            })
        })
        .map_err(err_js)
}

#[wasm_bindgen]
pub fn reset() {
    ENGINE.with(|e| e.borrow_mut().reset());
}
