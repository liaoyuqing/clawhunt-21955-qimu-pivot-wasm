//! pivot-cli: native report/v1 command line interface.
use pivot_core::*;
use std::env;
use std::fs;
use std::process::exit;

fn usage() -> ! {
    eprintln!("usage: pivot-cli --csv <path> --dims <path> (--query <path> | --query-json <json>)");
    eprintln!("       pivot-cli --version");
    exit(3);
}

fn emit_error(payload: &str, code: i32) -> ! {
    println!("{payload}");
    exit(code);
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.len() == 1 && args[0] == "--version" {
        println!("report/v1");
        return;
    }
    let mut csv_path: Option<String> = None;
    let mut dims_path: Option<String> = None;
    let mut query_path: Option<String> = None;
    let mut query_json: Option<String> = None;
    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "--csv" => {
                i += 1;
                if i >= args.len() {
                    usage();
                }
                csv_path = Some(args[i].clone());
            }
            "--dims" => {
                i += 1;
                if i >= args.len() {
                    usage();
                }
                dims_path = Some(args[i].clone());
            }
            "--query" => {
                i += 1;
                if i >= args.len() {
                    usage();
                }
                query_path = Some(args[i].clone());
            }
            "--query-json" => {
                i += 1;
                if i >= args.len() {
                    usage();
                }
                query_json = Some(args[i].clone());
            }
            _ => usage(),
        }
        i += 1;
    }
    let (csv_path, dims_path) = match (csv_path, dims_path) {
        (Some(c), Some(d)) => (c, d),
        _ => usage(),
    };
    let query_text = match (query_path, query_json) {
        (Some(p), None) => match fs::read_to_string(&p) {
            Ok(s) => s,
            Err(e) => emit_error(&io_error(&format!("cannot read query file: {e}")), 5),
        },
        (None, Some(j)) => j,
        _ => usage(),
    };
    let dims_text = match fs::read_to_string(&dims_path) {
        Ok(s) => s,
        Err(e) => emit_error(&io_error(&format!("cannot read dims file: {e}")), 5),
    };
    let dims = match Dims::parse(&dims_text) {
        Ok(d) => d,
        Err(e) => emit_error(&bad_dims_error(&e), 4),
    };
    let csv = match fs::read(&csv_path) {
        Ok(b) => b,
        Err(e) => emit_error(&io_error(&format!("cannot read csv file: {e}")), 5),
    };
    match execute_json(&csv, &dims, &query_text) {
        Ok(report) => {
            println!("{report}");
        }
        Err(payload) => {
            let kind = serde_json::from_str::<serde_json::Value>(&payload)
                .ok()
                .and_then(|v| v.get("error").and_then(|e| e.as_str()).map(|s| s.to_string()))
                .unwrap_or_default();
            let code = match kind.as_str() {
                "bad_query" => 3,
                "bad_dims" => 4,
                "io" => 5,
                _ => 2,
            };
            emit_error(&payload, code);
        }
    }
}
