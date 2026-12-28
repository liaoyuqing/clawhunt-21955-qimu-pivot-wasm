//! pivot-core: CSV parsing, validation and pivot aggregation for the Qimu sales data.
//!
//! Baseline (slow but correct) implementation used by the task workspace.
//! The public contract (report JSON, error payloads, query validation) is
//! described in brief/query-contract.md.

use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::{BTreeMap, HashMap, HashSet};

pub const DIMS_CONTRACT: &str = "qimu-dims/v1";
pub const QUERY_CONTRACT: &str = "qimu-pivot-query/v1";
pub const REPORT_CONTRACT: &str = "qimu-report/v1";
pub const ERROR_CONTRACT: &str = "qimu-error/v1";
pub const WASM_CONTRACT: &str = "qimu-pivot-wasm/v1";
pub const HEADER: [&str; 7] = [
    "order_id",
    "store_code",
    "category_code",
    "channel",
    "month",
    "net_minor",
    "quantity",
];
pub const DIMENSIONS: [&str; 5] = ["store", "region", "category", "channel", "month"];
pub const ORDER_BY: [&str; 3] = ["net_minor", "quantity", "orders"];
pub const MAX_MAG: i128 = 1_000_000_000;
pub const MAX_TOP_N: i64 = 1_000_000;

// ---------------------------------------------------------------- dims

#[derive(Debug, Clone, Deserialize)]
pub struct NamedCode {
    pub code: String,
    #[serde(default)]
    pub name: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct StoreDim {
    pub code: String,
    #[serde(default)]
    pub name: String,
    pub region: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Dims {
    #[serde(default)]
    pub contract: Option<String>,
    pub stores: Vec<StoreDim>,
    pub categories: Vec<NamedCode>,
    pub channels: Vec<NamedCode>,
}

impl Dims {
    pub fn parse(json_text: &str) -> Result<Dims, String> {
        let d: Dims = serde_json::from_str(json_text).map_err(|e| format!("dims json: {e}"))?;
        if let Some(c) = &d.contract {
            if c != DIMS_CONTRACT {
                return Err(format!("dims contract must be {DIMS_CONTRACT}"));
            }
        }
        if d.stores.is_empty() || d.categories.is_empty() || d.channels.is_empty() {
            return Err("dims must contain non-empty stores, categories and channels".into());
        }
        let mut seen: HashSet<&str> = HashSet::new();
        for s in &d.stores {
            if s.code.is_empty() || s.region.is_empty() {
                return Err("store code and region must not be empty".into());
            }
            if !seen.insert(s.code.as_str()) {
                return Err(format!("duplicate store code {}", s.code));
            }
        }
        let mut seen: HashSet<&str> = HashSet::new();
        for c in &d.categories {
            if c.code.is_empty() {
                return Err("category code must not be empty".into());
            }
            if !seen.insert(c.code.as_str()) {
                return Err(format!("duplicate category code {}", c.code));
            }
        }
        let mut seen: HashSet<&str> = HashSet::new();
        for c in &d.channels {
            if c.code.is_empty() {
                return Err("channel code must not be empty".into());
            }
            if !seen.insert(c.code.as_str()) {
                return Err(format!("duplicate channel code {}", c.code));
            }
        }
        Ok(d)
    }

    pub fn region_of(&self, store_code: &str) -> Option<&str> {
        self.stores
            .iter()
            .find(|s| s.code == store_code)
            .map(|s| s.region.as_str())
    }

    pub fn has_category(&self, code: &str) -> bool {
        self.categories.iter().any(|c| c.code == code)
    }

    pub fn has_channel(&self, code: &str) -> bool {
        self.channels.iter().any(|c| c.code == code)
    }

    pub fn regions(&self) -> Vec<String> {
        let mut out: Vec<String> = Vec::new();
        for s in &self.stores {
            if !out.contains(&s.region) {
                out.push(s.region.clone());
            }
        }
        out
    }
}

// ---------------------------------------------------------------- errors

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct BadRow {
    pub line: u32,
    pub code: &'static str,
}

pub fn error_payload(kind: &str, message: &str, bad_rows: Option<&[BadRow]>) -> String {
    let mut v = json!({
        "contract": ERROR_CONTRACT,
        "error": kind,
    });
    if let Some(rows) = bad_rows {
        v["bad_rows"] = json!(rows);
    }
    if !message.is_empty() {
        v["message"] = json!(message);
    }
    v.to_string()
}

pub fn bad_dims_error(message: &str) -> String {
    error_payload("bad_dims", message, None)
}
pub fn bad_header_error(message: &str) -> String {
    error_payload("bad_header", message, None)
}
pub fn bad_query_error(message: &str) -> String {
    error_payload("bad_query", message, None)
}
pub fn bad_rows_error(rows: &[BadRow]) -> String {
    error_payload("bad_rows", "", Some(rows))
}
pub fn io_error(message: &str) -> String {
    error_payload("io", message, None)
}

// ---------------------------------------------------------------- rows

#[derive(Debug, Clone)]
pub struct Row {
    pub order_id: String,
    pub store_code: String,
    pub region: String,
    pub category_code: String,
    pub channel: String,
    pub month: String,
    pub net_minor: i64,
    pub quantity: i64,
}

pub enum CsvFailure {
    Header(String),
    Rows(Vec<BadRow>),
}

struct RawRecord {
    start_line: u32,
    fields: Vec<String>,
    error: Option<&'static str>,
}

struct Reader<'a> {
    b: &'a [u8],
    pos: usize,
    line: u32,
}

impl<'a> Reader<'a> {
    fn new(b: &'a [u8]) -> Self {
        let mut pos = 0;
        if b.len() >= 3 && b[0] == 0xEF && b[1] == 0xBB && b[2] == 0xBF {
            pos = 3;
        }
        Reader { b, pos, line: 1 }
    }

    fn at_newline(&self) -> bool {
        let b = self.b;
        if self.pos >= b.len() {
            return false;
        }
        b[self.pos] == b'\n'
            || (b[self.pos] == b'\r' && self.pos + 1 < b.len() && b[self.pos + 1] == b'\n')
    }

    fn next_record(&mut self) -> Option<RawRecord> {
        let b = self.b;
        if self.pos >= b.len() {
            return None;
        }
        let start = self.line;
        if self.at_newline() {
            if b[self.pos] == b'\r' {
                self.pos += 2;
            } else {
                self.pos += 1;
            }
            self.line += 1;
            return Some(RawRecord {
                start_line: start,
                fields: Vec::new(),
                error: None,
            });
        }
        let mut fields: Vec<String> = Vec::new();
        loop {
            let mut buf: Vec<u8> = Vec::new();
            let mut err: Option<&'static str> = None;
            if self.pos < b.len() && b[self.pos] == b'"' {
                self.pos += 1;
                loop {
                    if self.pos >= b.len() {
                        err = Some("E_FIELDS");
                        break;
                    }
                    let c = b[self.pos];
                    if c == b'"' {
                        if self.pos + 1 < b.len() && b[self.pos + 1] == b'"' {
                            buf.push(b'"');
                            self.pos += 2;
                        } else {
                            self.pos += 1;
                            break;
                        }
                    } else {
                        if c == b'\n' {
                            self.line += 1;
                        }
                        buf.push(c);
                        self.pos += 1;
                    }
                }
                if err.is_none() && self.pos < b.len() {
                    let c = b[self.pos];
                    let ok = c == b','
                        || c == b'\n'
                        || (c == b'\r' && self.pos + 1 < b.len() && b[self.pos + 1] == b'\n');
                    if !ok {
                        err = Some("E_FIELDS");
                    }
                }
            } else {
                while self.pos < b.len() {
                    let c = b[self.pos];
                    if c == b',' || c == b'\n' {
                        break;
                    }
                    if c == b'\r' && self.pos + 1 < b.len() && b[self.pos + 1] == b'\n' {
                        break;
                    }
                    if c == b'"' {
                        err = Some("E_FIELDS");
                        break;
                    }
                    buf.push(c);
                    self.pos += 1;
                }
            }
            if err.is_none() {
                match String::from_utf8(buf) {
                    Ok(s) => fields.push(s),
                    Err(_) => err = Some("E_FIELDS"),
                }
            }
            if let Some(code) = err {
                while self.pos < b.len() && b[self.pos] != b'\n' {
                    self.pos += 1;
                }
                if self.pos < b.len() {
                    self.pos += 1;
                    self.line += 1;
                }
                return Some(RawRecord {
                    start_line: start,
                    fields: Vec::new(),
                    error: Some(code),
                });
            }
            if self.pos >= b.len() {
                break;
            }
            let c = b[self.pos];
            if c == b',' {
                self.pos += 1;
                continue;
            }
            if c == b'\n' {
                self.pos += 1;
                self.line += 1;
                break;
            }
            if c == b'\r' {
                self.pos += 2;
                self.line += 1;
                break;
            }
            break;
        }
        Some(RawRecord {
            start_line: start,
            fields,
            error: None,
        })
    }
}

// ---------------------------------------------------------------- validation

fn parse_int(s: &str) -> Option<i64> {
    let bytes = s.as_bytes();
    if bytes.is_empty() {
        return None;
    }
    let (neg, digits) = if bytes[0] == b'-' {
        (true, &bytes[1..])
    } else {
        (false, bytes)
    };
    if digits.is_empty() || digits.len() > 10 {
        return None;
    }
    let mut v: i128 = 0;
    for &c in digits {
        if !c.is_ascii_digit() {
            return None;
        }
        v = v * 10 + (c - b'0') as i128;
    }
    if v > MAX_MAG {
        return None;
    }
    if neg {
        Some((-v) as i64)
    } else {
        Some(v as i64)
    }
}

fn valid_month(s: &str) -> bool {
    let b = s.as_bytes();
    if b.len() != 7 || b[4] != b'-' {
        return false;
    }
    if !b[0..4].iter().all(|c| c.is_ascii_digit()) || !b[5].is_ascii_digit() || !b[6].is_ascii_digit() {
        return false;
    }
    let m = (b[5] - b'0') * 10 + (b[6] - b'0');
    (1..=12).contains(&m)
}

fn validate_record(fields: &[String], dims: &Dims) -> Result<Row, &'static str> {
    if fields.len() != 7 {
        return Err("E_FIELDS");
    }
    let order_id = &fields[0];
    if order_id.is_empty()
        || order_id.chars().count() > 64
        || order_id.chars().any(|c| (c as u32) < 0x20)
    {
        return Err("E_ORDER_ID");
    }
    let store_code = &fields[1];
    let region = match dims.region_of(store_code) {
        Some(r) => r.to_string(),
        None => return Err("E_STORE"),
    };
    let category_code = &fields[2];
    if !dims.has_category(category_code) {
        return Err("E_CATEGORY");
    }
    let channel = &fields[3];
    if !dims.has_channel(channel) {
        return Err("E_CHANNEL");
    }
    let month = &fields[4];
    if !valid_month(month) {
        return Err("E_MONTH");
    }
    let net_minor = match parse_int(&fields[5]) {
        Some(v) => v,
        None => return Err("E_NET_MINOR"),
    };
    let quantity = match parse_int(&fields[6]) {
        Some(v) => v,
        None => return Err("E_QUANTITY"),
    };
    Ok(Row {
        order_id: order_id.clone(),
        store_code: store_code.clone(),
        region,
        category_code: category_code.clone(),
        channel: channel.clone(),
        month: month.clone(),
        net_minor,
        quantity,
    })
}

/// Parse the whole CSV. Header problems are reported as CsvFailure::Header,
/// row problems as the complete, line-sorted list of BadRow.
pub fn parse_rows(bytes: &[u8], dims: &Dims) -> Result<Vec<Row>, CsvFailure> {
    let mut reader = Reader::new(bytes);
    let header = match reader.next_record() {
        Some(r) => r,
        None => return Err(CsvFailure::Header("empty csv: missing header".into())),
    };
    if header.error.is_some() || header.fields != HEADER {
        return Err(CsvFailure::Header(format!(
            "header must be exactly: {}",
            HEADER.join(",")
        )));
    }
    let mut rows: Vec<Row> = Vec::new();
    let mut bads: Vec<BadRow> = Vec::new();
    while let Some(rec) = reader.next_record() {
        if let Some(code) = rec.error {
            bads.push(BadRow {
                line: rec.start_line,
                code,
            });
            continue;
        }
        if rec.fields.is_empty() {
            continue;
        }
        match validate_record(&rec.fields, dims) {
            Ok(row) => rows.push(row),
            Err(code) => bads.push(BadRow {
                line: rec.start_line,
                code,
            }),
        }
    }
    if !bads.is_empty() {
        return Err(CsvFailure::Rows(bads));
    }
    Ok(rows)
}

// ---------------------------------------------------------------- query

#[derive(Debug, Clone, Default, Deserialize)]
pub struct Query {
    #[serde(default)]
    pub contract: Option<String>,
    #[serde(default)]
    pub group_by: Vec<String>,
    #[serde(default)]
    pub filters: HashMap<String, Vec<String>>,
    #[serde(default)]
    pub top_n: Option<i64>,
    #[serde(default)]
    pub order_by: Option<String>,
    #[serde(default)]
    pub direction: Option<String>,
}

#[derive(Debug, Clone)]
pub struct NormQuery {
    pub group_by: Vec<usize>,
    pub filters: Vec<(usize, HashSet<String>)>,
    pub top_n: Option<usize>,
    pub order_by: Option<usize>,
    pub direction_desc: bool,
}

pub fn dim_index(name: &str) -> Option<usize> {
    DIMENSIONS.iter().position(|d| *d == name)
}

pub fn normalize_query(q: &Query) -> Result<NormQuery, String> {
    if let Some(c) = &q.contract {
        if c != QUERY_CONTRACT {
            return Err(format!("contract must be {QUERY_CONTRACT}"));
        }
    }
    if q.group_by.is_empty() {
        return Err("group_by must not be empty".into());
    }
    if q.group_by.len() > DIMENSIONS.len() {
        return Err("group_by has too many dimensions".into());
    }
    let mut group_by: Vec<usize> = Vec::new();
    for name in &q.group_by {
        let idx = dim_index(name).ok_or_else(|| format!("unknown dimension in group_by: {name}"))?;
        if group_by.contains(&idx) {
            return Err(format!("duplicate dimension in group_by: {name}"));
        }
        group_by.push(idx);
    }
    let mut filters: Vec<(usize, HashSet<String>)> = Vec::new();
    for (name, values) in &q.filters {
        let idx = dim_index(name).ok_or_else(|| format!("unknown dimension in filters: {name}"))?;
        let set: HashSet<String> = values.iter().cloned().collect();
        filters.push((idx, set));
    }
    filters.sort_by_key(|(i, _)| *i);
    let order_by = match &q.order_by {
        None => None,
        Some(name) => Some(
            ORDER_BY
                .iter()
                .position(|d| d == name)
                .ok_or_else(|| format!("unknown order_by: {name}"))?,
        ),
    };
    if q.direction.is_some() && order_by.is_none() {
        return Err("direction requires order_by".into());
    }
    let direction_desc = match q.direction.as_deref() {
        None | Some("desc") => true,
        Some("asc") => false,
        Some(other) => return Err(format!("direction must be desc or asc, got {other}")),
    };
    let top_n = match q.top_n {
        None => None,
        Some(n) => {
            if order_by.is_none() {
                return Err("top_n requires order_by".into());
            }
            if n < 1 || n > MAX_TOP_N {
                return Err(format!("top_n must be in 1..={MAX_TOP_N}"));
            }
            Some(n as usize)
        }
    };
    Ok(NormQuery {
        group_by,
        filters,
        top_n,
        order_by,
        direction_desc,
    })
}

pub fn parse_query(query_json: &str) -> Result<NormQuery, String> {
    let q: Query = serde_json::from_str(query_json).map_err(|e| format!("query json: {e}"))?;
    normalize_query(&q)
}

// ---------------------------------------------------------------- report

#[derive(Debug, Clone, Serialize)]
pub struct GroupRow {
    pub keys: Vec<String>,
    pub net_minor: i64,
    pub quantity: i64,
    pub orders: i64,
    pub line_count: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct Totals {
    pub net_minor: i64,
    pub quantity: i64,
    pub orders: i64,
    pub line_count: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct Report {
    pub contract: &'static str,
    pub dimensions: Vec<String>,
    pub rows: Vec<GroupRow>,
    pub matched_rows: i64,
    pub groups_total: i64,
    pub top_n: Option<i64>,
    pub order_by: Option<String>,
    pub direction: String,
    pub totals: Totals,
    pub truncated: bool,
}

pub fn dim_value<'a>(row: &'a Row, dim: usize) -> &'a str {
    match dim {
        0 => &row.store_code,
        1 => &row.region,
        2 => &row.category_code,
        3 => &row.channel,
        _ => &row.month,
    }
}

pub fn row_matches(row: &Row, q: &NormQuery) -> bool {
    for (dim, allowed) in &q.filters {
        if !allowed.contains(dim_value(row, *dim)) {
            return false;
        }
    }
    true
}

struct Acc {
    keys: Vec<String>,
    net_minor: i64,
    quantity: i64,
    orders: HashSet<String>,
    line_count: i64,
}

fn cmp_keys(a: &[String], b: &[String]) -> std::cmp::Ordering {
    for (x, y) in a.iter().zip(b.iter()) {
        match x.as_bytes().cmp(y.as_bytes()) {
            std::cmp::Ordering::Equal => {}
            other => return other,
        }
    }
    a.len().cmp(&b.len())
}

/// Slow reference aggregation: String keys, rebuilt Maps, full scan every query.
pub fn aggregate_rows(rows: &[Row], q: &NormQuery) -> Report {
    let mut groups: BTreeMap<String, Acc> = BTreeMap::new();
    let mut matched_rows: i64 = 0;
    let mut total_net: i64 = 0;
    let mut total_qty: i64 = 0;
    let mut total_orders: HashSet<&str> = HashSet::new();
    for row in rows {
        if !row_matches(row, q) {
            continue;
        }
        matched_rows += 1;
        total_net += row.net_minor;
        total_qty += row.quantity;
        total_orders.insert(row.order_id.as_str());
        let keys: Vec<&str> = q.group_by.iter().map(|d| dim_value(row, *d)).collect();
        let map_key = keys.join("\u{1f}");
        let acc = groups.entry(map_key).or_insert_with(|| Acc {
            keys: keys.iter().map(|s| s.to_string()).collect(),
            net_minor: 0,
            quantity: 0,
            orders: HashSet::new(),
            line_count: 0,
        });
        acc.net_minor += row.net_minor;
        acc.quantity += row.quantity;
        acc.line_count += 1;
        acc.orders.insert(row.order_id.clone());
    }
    let groups_total = groups.len() as i64;
    let mut out: Vec<(GroupRow, i64, i64, i64)> = groups
        .into_values()
        .map(|acc| {
            let orders = acc.orders.len() as i64;
            (
                GroupRow {
                    keys: acc.keys,
                    net_minor: acc.net_minor,
                    quantity: acc.quantity,
                    orders,
                    line_count: acc.line_count,
                },
                acc.net_minor,
                acc.quantity,
                orders,
            )
        })
        .collect();
    match q.order_by {
        Some(metric) => {
            out.sort_by(|a, b| {
                let (av, bv) = match metric {
                    0 => (a.1, b.1),
                    1 => (a.2, b.2),
                    _ => (a.3, b.3),
                };
                let ord = av.cmp(&bv);
                let ord = if q.direction_desc { ord.reverse() } else { ord };
                if ord != std::cmp::Ordering::Equal {
                    return ord;
                }
                cmp_keys(&a.0.keys, &b.0.keys)
            });
        }
        None => out.sort_by(|a, b| cmp_keys(&a.0.keys, &b.0.keys)),
    }
    if let Some(n) = q.top_n {
        out.truncate(n);
    }
    let rows_out: Vec<GroupRow> = out.into_iter().map(|(r, _, _, _)| r).collect();
    let rows_out_len = rows_out.len();
    Report {
        contract: REPORT_CONTRACT,
        dimensions: q.group_by.iter().map(|i| DIMENSIONS[*i].to_string()).collect(),
        rows: rows_out,
        matched_rows,
        groups_total,
        top_n: q.top_n.map(|n| n as i64),
        order_by: q.order_by.map(|i| ORDER_BY[i].to_string()),
        direction: if q.direction_desc { "desc".into() } else { "asc".into() },
        totals: Totals {
            net_minor: total_net,
            quantity: total_qty,
            orders: total_orders.len() as i64,
            line_count: matched_rows,
        },
        truncated: groups_total > rows_out_len as i64,
    }
}

// ---------------------------------------------------------------- entry points

/// Execute a query against a CSV. Err is a complete qimu-error/v1 payload.
pub fn execute(csv: &[u8], dims: &Dims, q: &NormQuery) -> Result<String, String> {
    let rows = match parse_rows(csv, dims) {
        Ok(rows) => rows,
        Err(CsvFailure::Header(msg)) => return Err(bad_header_error(&msg)),
        Err(CsvFailure::Rows(bads)) => return Err(bad_rows_error(&bads)),
    };
    let report = aggregate_rows(&rows, q);
    serde_json::to_string(&report).map_err(|e| bad_query_error(&format!("serialize: {e}")))
}

pub fn execute_json(csv: &[u8], dims: &Dims, query_json: &str) -> Result<String, String> {
    // Reference solution: build the index once, then answer from it.
    let mut index = Index::build(csv, dims.clone())?;
    index.begin_run(query_json)?;
    let out = index.step_run(0)?;
    Ok(out.report.map(|v| v.to_string()).unwrap_or_default())
}


// ================================================================ fast engine
//
// Reference solution: one parse at load time, compact columnar storage with
// dictionary-encoded dimensions, cached filter bitsets and cached results.

pub fn ensure_code(dict: &mut Vec<String>, map: &mut HashMap<String, u16>, value: &str) -> u16 {
    if let Some(&i) = map.get(value) {
        return i;
    }
    let i = dict.len() as u16;
    dict.push(value.to_string());
    map.insert(value.to_string(), i);
    i
}

#[derive(Debug, Clone)]
pub struct BeginInfo {
    pub total_rows: i64,
    pub cached: bool,
}

impl BeginInfo {
    pub fn to_json(&self) -> String {
        json!({"total_rows": self.total_rows, "cached": self.cached}).to_string()
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct StepOut {
    pub done: bool,
    pub scanned: i64,
    pub total_rows: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub report: Option<serde_json::Value>,
}

impl StepOut {
    pub fn to_json(&self) -> String {
        serde_json::to_string(self).unwrap_or_else(|_| "{}".to_string())
    }
}

struct QueryRun {
    q: NormQuery,
    cache_key: String,
    group_dims: Vec<usize>,
    strides: Vec<usize>,
    group_count: usize,
    combined: Option<Vec<u64>>,
    cursor: usize,
    scanned: i64,
    net: Vec<i64>,
    qty: Vec<i64>,
    lines: Vec<i64>,
    order_sets: Vec<HashSet<u32>>,
    total_net: i64,
    total_qty: i64,
    total_lines: i64,
    global_orders: Vec<u64>,
    cached_report: Option<String>,
}

pub struct Index {
    pub dims: Dims,
    dicts: Vec<Vec<String>>,
    dict_maps: Vec<HashMap<String, u16>>,
    cardinalities: [usize; 5],
    cols: Vec<Vec<u16>>,
    col_order: Vec<u32>,
    col_net: Vec<i64>,
    col_qty: Vec<i64>,
    order_map: HashMap<String, u32>,
    order_count: usize,
    row_count: usize,
    bad: Option<Vec<BadRow>>,
    filter_cache: HashMap<String, Vec<u64>>,
    result_cache: HashMap<String, String>,
    result_order: std::collections::VecDeque<String>,
    run: Option<QueryRun>,
}

impl Index {
    pub fn valid_len(&self) -> usize {
        if self.bad.is_some() {
            0
        } else {
            self.row_count
        }
    }

    pub fn build(csv: &[u8], dims: Dims) -> Result<Index, String> {
        let rows = match parse_rows(csv, &dims) {
            Ok(r) => r,
            Err(CsvFailure::Rows(bads)) => return Ok(Index::from_rows(Vec::new(), dims, Some(bads))),
            Err(CsvFailure::Header(m)) => return Err(bad_header_error(&m)),
        };
        Ok(Index::from_rows(rows, dims, None))
    }

    fn from_rows(rows: Vec<Row>, dims: Dims, bad: Option<Vec<BadRow>>) -> Index {
        let mut dicts: Vec<Vec<String>> = vec![Vec::new(); 5];
        let mut dict_maps: Vec<HashMap<String, u16>> = vec![HashMap::new(); 5];
        for s in &dims.stores {
            ensure_code(&mut dicts[0], &mut dict_maps[0], &s.code);
            ensure_code(&mut dicts[1], &mut dict_maps[1], &s.region);
        }
        for c in &dims.categories {
            ensure_code(&mut dicts[2], &mut dict_maps[2], &c.code);
        }
        for c in &dims.channels {
            ensure_code(&mut dicts[3], &mut dict_maps[3], &c.code);
        }
        let n = rows.len();
        let mut cols: Vec<Vec<u16>> = vec![Vec::with_capacity(n), Vec::with_capacity(n), Vec::with_capacity(n), Vec::with_capacity(n), Vec::with_capacity(n)];
        let mut col_order: Vec<u32> = Vec::with_capacity(n);
        let mut col_net: Vec<i64> = Vec::with_capacity(n);
        let mut col_qty: Vec<i64> = Vec::with_capacity(n);
        let mut order_map: HashMap<String, u32> = HashMap::new();
        let mut order_count = 0usize;
        for row in &rows {
            let store = *dict_maps[0].get(&row.store_code).unwrap_or(&0);
            let region = ensure_code(&mut dicts[1], &mut dict_maps[1], &row.region);
            let cat = *dict_maps[2].get(&row.category_code).unwrap_or(&0);
            let chan = *dict_maps[3].get(&row.channel).unwrap_or(&0);
            let month = ensure_code(&mut dicts[4], &mut dict_maps[4], &row.month);
            cols[0].push(store);
            cols[1].push(region);
            cols[2].push(cat);
            cols[3].push(chan);
            cols[4].push(month);
            let oi = match order_map.get(&row.order_id) {
                Some(&i) => i,
                None => {
                    let i = order_count as u32;
                    order_count += 1;
                    order_map.insert(row.order_id.clone(), i);
                    i
                }
            };
            col_order.push(oi);
            col_net.push(row.net_minor);
            col_qty.push(row.quantity);
        }
        let cardinalities = [dicts[0].len(), dicts[1].len(), dicts[2].len(), dicts[3].len(), dicts[4].len()];
        Index {
            dims,
            dicts,
            dict_maps,
            cardinalities,
            cols,
            col_order,
            col_net,
            col_qty,
            order_map,
            order_count,
            row_count: n,
            bad,
            filter_cache: HashMap::new(),
            result_cache: HashMap::new(),
            result_order: std::collections::VecDeque::new(),
            run: None,
        }
    }

    fn bitset(&mut self, dim: usize, values: &HashSet<String>) -> Vec<u64> {
        let mut vals: Vec<&String> = values.iter().collect();
        vals.sort();
        let mut key = String::new();
        key.push_str(DIMENSIONS[dim]);
        key.push(':');
        for v in &vals {
            key.push_str(v);
            key.push('\u{1f}');
        }
        if let Some(b) = self.filter_cache.get(&key) {
            return b.clone();
        }
        let n = self.row_count;
        let words = (n + 63) / 64;
        let mut bits = vec![0u64; words.max(1)];
        let mut allowed = vec![false; self.dicts[dim].len()];
        for v in &vals {
            if let Some(&i) = self.dict_maps[dim].get(v.as_str()) {
                allowed[i as usize] = true;
            }
        }
        {
            let col = &self.cols[dim];
            for i in 0..n {
                if allowed[col[i] as usize] {
                    bits[i >> 6] |= 1u64 << (i & 63);
                }
            }
        }
        self.filter_cache.insert(key, bits.clone());
        bits
    }

    pub fn begin_run(&mut self, query_json: &str) -> Result<BeginInfo, String> {
        if let Some(bads) = &self.bad {
            return Err(bad_rows_error(bads));
        }
        let q = parse_query(query_json).map_err(|e| bad_query_error(&e))?;
        let n = self.row_count;
        if let Some(rep) = self.result_cache.get(query_json) {
            let group_count = 1usize;
            let run = QueryRun {
                q,
                cache_key: query_json.to_string(),
                group_dims: Vec::new(),
                strides: Vec::new(),
                group_count,
                combined: None,
                cursor: n,
                scanned: n as i64,
                net: Vec::new(),
                qty: Vec::new(),
                lines: Vec::new(),
                order_sets: Vec::new(),
                total_net: 0,
                total_qty: 0,
                total_lines: 0,
                global_orders: Vec::new(),
                cached_report: Some(rep.clone()),
            };
            self.run = Some(run);
            return Ok(BeginInfo {
                total_rows: n as i64,
                cached: true,
            });
        }
        let group_dims = q.group_by.clone();
        let mut strides: Vec<usize> = Vec::with_capacity(group_dims.len());
        let mut group_count = 1usize;
        for d in &group_dims {
            strides.push(group_count);
            group_count *= self.cardinalities[*d];
        }
        let mut combined: Option<Vec<u64>> = None;
        for (dim, values) in &q.filters {
            let bits = self.bitset(*dim, values);
            combined = Some(match combined {
                None => bits,
                Some(prev) => prev.iter().zip(bits.iter()).map(|(a, b)| a & b).collect(),
            });
        }
        let words = (self.order_count + 64) / 64;
        let run = QueryRun {
            q,
            cache_key: query_json.to_string(),
            group_dims,
            strides,
            group_count,
            combined,
            cursor: 0,
            scanned: 0,
            net: vec![0i64; group_count],
            qty: vec![0i64; group_count],
            lines: vec![0i64; group_count],
            order_sets: (0..group_count).map(|_| HashSet::new()).collect(),
            total_net: 0,
            total_qty: 0,
            total_lines: 0,
            global_orders: vec![0u64; words.max(1)],
            cached_report: None,
        };
        self.run = Some(run);
        Ok(BeginInfo {
            total_rows: n as i64,
            cached: false,
        })
    }

    pub fn step_run(&mut self, max_rows: u32) -> Result<StepOut, String> {
        let mut run = match self.run.take() {
            Some(r) => r,
            None => return Err(bad_query_error("no active query")),
        };
        let total_rows = self.row_count as i64;
        if let Some(rep) = run.cached_report.clone() {
            let v: serde_json::Value =
                serde_json::from_str(&rep).map_err(|e| bad_query_error(&format!("report: {e}")))?;
            return Ok(StepOut {
                done: true,
                scanned: total_rows,
                total_rows,
                report: Some(v),
            });
        }
        let n = self.row_count;
        let remaining = n - run.cursor;
        let take = if max_rows == 0 {
            remaining
        } else {
            (max_rows as usize).min(remaining)
        };
        let end = run.cursor + take;
        let gd = run.group_dims.clone();
        let strides = run.strides.clone();
        for i in run.cursor..end {
            if let Some(bits) = &run.combined {
                if bits[i >> 6] & (1u64 << (i & 63)) == 0 {
                    continue;
                }
            }
            let mut gid = 0usize;
            for (k, d) in gd.iter().enumerate() {
                gid += self.cols[*d][i] as usize * strides[k];
            }
            let net = self.col_net[i];
            let qty = self.col_qty[i];
            run.net[gid] += net;
            run.qty[gid] += qty;
            run.lines[gid] += 1;
            run.order_sets[gid].insert(self.col_order[i]);
            run.total_net += net;
            run.total_qty += qty;
            run.total_lines += 1;
            let oi = self.col_order[i] as usize;
            run.global_orders[oi >> 6] |= 1u64 << (oi & 63);
        }
        run.cursor = end;
        run.scanned = end as i64;
        if end >= n {
            return self.finish_run(run);
        }
        let scanned = run.scanned;
        self.run = Some(run);
        Ok(StepOut {
            done: false,
            scanned,
            total_rows,
            report: None,
        })
    }

    fn finish_run(&mut self, run: QueryRun) -> Result<StepOut, String> {
        let mut out: Vec<(GroupRow, i64, i64, i64)> = Vec::new();
        for gid in 0..run.group_count {
            if run.lines[gid] == 0 {
                continue;
            }
            let mut keys: Vec<String> = Vec::with_capacity(run.group_dims.len());
            for (k, d) in run.group_dims.iter().enumerate() {
                let digit = (gid / run.strides[k]) % self.cardinalities[*d];
                keys.push(self.dicts[*d][digit].clone());
            }
            let orders = run.order_sets[gid].len() as i64;
            let net = run.net[gid];
            let qty = run.qty[gid];
            let lines = run.lines[gid];
            out.push((
                GroupRow {
                    keys,
                    net_minor: net,
                    quantity: qty,
                    orders,
                    line_count: lines,
                },
                net,
                qty,
                orders,
            ));
        }
        let groups_total = out.len() as i64;
        match run.q.order_by {
            Some(metric) => {
                out.sort_by(|a, b| {
                    let (av, bv) = match metric {
                        0 => (a.1, b.1),
                        1 => (a.2, b.2),
                        _ => (a.3, b.3),
                    };
                    let ord = av.cmp(&bv);
                    let ord = if run.q.direction_desc { ord.reverse() } else { ord };
                    if ord != std::cmp::Ordering::Equal {
                        return ord;
                    }
                    cmp_keys(&a.0.keys, &b.0.keys)
                });
            }
            None => out.sort_by(|a, b| cmp_keys(&a.0.keys, &b.0.keys)),
        }
        if let Some(t) = run.q.top_n {
            out.truncate(t);
        }
        let returned = out.len();
        let rows_out: Vec<GroupRow> = out.into_iter().map(|(r, _, _, _)| r).collect();
        let global_orders: i64 = run.global_orders.iter().map(|w| w.count_ones() as i64).sum();
        let report = Report {
            contract: REPORT_CONTRACT,
            dimensions: run.q.group_by.iter().map(|i| DIMENSIONS[*i].to_string()).collect(),
            rows: rows_out,
            matched_rows: run.total_lines,
            groups_total,
            top_n: run.q.top_n.map(|n| n as i64),
            order_by: run.q.order_by.map(|i| ORDER_BY[i].to_string()),
            direction: if run.q.direction_desc { "desc".into() } else { "asc".into() },
            totals: Totals {
                net_minor: run.total_net,
                quantity: run.total_qty,
                orders: global_orders,
                line_count: run.total_lines,
            },
            truncated: groups_total > returned as i64,
        };
        let text = serde_json::to_string(&report).map_err(|e| bad_query_error(&format!("serialize: {e}")))?;
        if self.result_cache.len() >= 8 {
            if let Some(old) = self.result_order.pop_front() {
                self.result_cache.remove(&old);
            }
        }
        self.result_cache.insert(run.cache_key.clone(), text.clone());
        self.result_order.push_back(run.cache_key.clone());
        let value: serde_json::Value =
            serde_json::from_str(&text).map_err(|e| bad_query_error(&format!("report: {e}")))?;
        Ok(StepOut {
            done: true,
            scanned: self.row_count as i64,
            total_rows: self.row_count as i64,
            report: Some(value),
        })
    }
}

/// Stateful engine used by the WASM wrapper (and the CLI one-shot helper).
#[derive(Default)]
pub struct Engine {
    dims: Option<Dims>,
    index: Option<Index>,
}

impl Engine {
    pub fn new() -> Engine {
        Engine::default()
    }

    pub fn load_dims(&mut self, dims_json: &str) -> Result<(), String> {
        let dims = Dims::parse(dims_json).map_err(|e| bad_dims_error(&e))?;
        self.dims = Some(dims);
        self.index = None;
        Ok(())
    }

    pub fn load_csv(&mut self, bytes: &[u8]) -> Result<u32, String> {
        let dims = self
            .dims
            .clone()
            .ok_or_else(|| bad_dims_error("load_dims must be called first"))?;
        let index = Index::build(bytes, dims)?;
        let n = index.valid_len() as u32;
        self.index = Some(index);
        Ok(n)
    }

    pub fn begin(&mut self, query_json: &str) -> Result<BeginInfo, String> {
        let index = self
            .index
            .as_mut()
            .ok_or_else(|| bad_header_error("load_csv must be called first"))?;
        index.begin_run(query_json)
    }

    pub fn step(&mut self, max_rows: u32) -> Result<StepOut, String> {
        let index = self
            .index
            .as_mut()
            .ok_or_else(|| bad_header_error("load_csv must be called first"))?;
        index.step_run(max_rows)
    }

    pub fn query(&mut self, query_json: &str) -> Result<String, String> {
        self.begin(query_json)?;
        let out = self.step(0)?;
        Ok(out.report.map(|v| v.to_string()).unwrap_or_default())
    }

    pub fn cancel(&mut self) {
        if let Some(idx) = self.index.as_mut() {
            idx.run = None;
        }
    }

    pub fn reset(&mut self) {
        self.dims = None;
        self.index = None;
    }

    pub fn scan_legacy<F: FnMut(&str)>(&mut self, bytes: &[u8], sink: F) -> Result<(), String> {
        let dims = self
            .dims
            .clone()
            .ok_or_else(|| bad_dims_error("load_dims must be called first"))?;
        scan_rows_json(bytes, &dims, sink)
    }
}



#[derive(Serialize)]
struct ScanRow<'a> {
    order_id: &'a str,
    store_code: &'a str,
    region: &'a str,
    category_code: &'a str,
    channel: &'a str,
    month: &'a str,
    net_minor: i64,
    quantity: i64,
}

/// Legacy per-row boundary: re-parse everything, then call sink with one JSON
/// string per valid row. Used by the slow workspace web adapter.
pub fn scan_rows_json<F: FnMut(&str)>(csv: &[u8], dims: &Dims, mut sink: F) -> Result<(), String> {
    let rows = match parse_rows(csv, dims) {
        Ok(rows) => rows,
        Err(CsvFailure::Header(msg)) => return Err(bad_header_error(&msg)),
        Err(CsvFailure::Rows(bads)) => return Err(bad_rows_error(&bads)),
    };
    for row in &rows {
        let out = ScanRow {
            order_id: &row.order_id,
            store_code: &row.store_code,
            region: &row.region,
            category_code: &row.category_code,
            channel: &row.channel,
            month: &row.month,
            net_minor: row.net_minor,
            quantity: row.quantity,
        };
        let s = serde_json::to_string(&out).map_err(|e| bad_query_error(&format!("serialize row: {e}")))?;
        sink(&s);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dims() -> Dims {
        Dims::parse(include_str!("../../../data/dims.json")).unwrap()
    }

    #[test]
    fn parses_sample_and_aggregates() {
        let csv = "order_id,store_code,category_code,channel,month,net_minor,quantity\nO1,S01,C01,app,2025-01,100,2\nO1,S01,C01,app,2025-01,-50,-1\nO2,S04,C02,pos,2025-01,70,1\n";
        let d = dims();
        let q = parse_query(r#"{"group_by":["region"],"top_n":1,"order_by":"net_minor"}"#).unwrap();
        let out = execute(csv.as_bytes(), &d, &q).unwrap();
        let v: serde_json::Value = serde_json::from_str(&out).unwrap();
        assert_eq!(v["rows"][0]["keys"][0], "华北");
        assert_eq!(v["rows"][0]["net_minor"], 70);
        assert_eq!(v["rows"][0]["orders"], 1);
        assert_eq!(v["rows"][0]["line_count"], 1);
        assert_eq!(v["totals"]["orders"], 2);
        assert_eq!(v["totals"]["net_minor"], 120);
        assert_eq!(v["truncated"], true);
    }

    #[test]
    fn reports_bad_rows_with_lines() {
        let csv = "order_id,store_code,category_code,channel,month,net_minor,quantity\nO1,S99,C01,app,2025-01,100,1\nO2,S01,C01,app,2025-13,1.5,1\n";
        let d = dims();
        let err = execute_json(csv.as_bytes(), &d, r#"{"group_by":["region"]}"#).unwrap_err();
        let v: serde_json::Value = serde_json::from_str(&err).unwrap();
        assert_eq!(v["error"], "bad_rows");
        assert_eq!(v["bad_rows"][0]["line"], 2);
        assert_eq!(v["bad_rows"][0]["code"], "E_STORE");
        assert_eq!(v["bad_rows"][1]["line"], 3);
        assert_eq!(v["bad_rows"][1]["code"], "E_MONTH");
    }

    #[test]
    fn quoted_fields_and_bom() {
        let csv = "\u{feff}order_id,store_code,category_code,channel,month,net_minor,quantity\r\n\"O,1\",S01,C01,app,2025-02,10,1\r\n\"O\"\"2\",S01,C01,app,2025-02,20,1\r\n";
        let d = dims();
        let rows = parse_rows(csv.as_bytes(), &d).unwrap_or_else(|_| panic!("parse failed"));
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0].order_id, "O,1");
        assert_eq!(rows[1].order_id, "O\"2");
    }

    #[test]
    fn rejects_bad_query() {
        assert!(parse_query(r#"{"group_by":[]}"#).is_err());
        assert!(parse_query(r#"{"group_by":["region"],"top_n":3}"#).is_err());
        assert!(parse_query(r#"{"group_by":["region"],"filters":{"planet":["x"]}}"#).is_err());
    }
}
