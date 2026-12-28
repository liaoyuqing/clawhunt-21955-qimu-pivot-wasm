//! pivot-wasm: wasm-bindgen exports for the Qimu pivot engine.
//!
//! Baseline (slow) implementation: load_csv only stores the raw bytes,
//! scan_rows_csv re-parses everything and hands one JSON string per row to JS.
use pivot_core::*;
use std::cell::RefCell;
use wasm_bindgen::prelude::*;

thread_local! {
    static STATE: RefCell<State> = RefCell::new(State::default());
}

#[derive(Default)]
struct State {
    dims: Option<Dims>,
    csv: Option<Vec<u8>>,
}

#[wasm_bindgen]
pub fn contract_version() -> String {
    WASM_CONTRACT.to_string()
}

#[wasm_bindgen]
pub fn load_dims(dims_json: &str) -> Result<(), JsValue> {
    let dims = Dims::parse(dims_json).map_err(|e| JsValue::from_str(&bad_dims_error(&e)))?;
    STATE.with(|s| s.borrow_mut().dims = Some(dims));
    Ok(())
}

#[wasm_bindgen]
pub fn load_csv(bytes: &[u8]) -> Result<u32, JsValue> {
    STATE.with(|s| s.borrow_mut().csv = Some(bytes.to_vec()));
    Ok(0)
}

#[wasm_bindgen]
pub fn query(query_json: &str) -> Result<String, JsValue> {
    let (dims, csv) = STATE.with(|s| {
        let st = s.borrow();
        (st.dims.clone(), st.csv.clone())
    });
    let dims = dims.ok_or_else(|| JsValue::from_str(&bad_dims_error("load_dims must be called first")))?;
    let csv = csv.ok_or_else(|| JsValue::from_str(&bad_header_error("load_csv must be called first")))?;
    execute_json(&csv, &dims, query_json).map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn scan_rows_csv(bytes: &[u8], on_row: &js_sys::Function) -> Result<(), JsValue> {
    let dims = STATE
        .with(|s| s.borrow().dims.clone())
        .ok_or_else(|| JsValue::from_str(&bad_dims_error("load_dims must be called first")))?;
    let result = scan_rows_json(bytes, &dims, |line| {
        let _ = on_row.call1(&JsValue::NULL, &JsValue::from_str(line));
    });
    result.map_err(|e| JsValue::from_str(&e))
}

#[wasm_bindgen]
pub fn reset() {
    STATE.with(|s| {
        let mut st = s.borrow_mut();
        st.dims = None;
        st.csv = None;
    });
}
