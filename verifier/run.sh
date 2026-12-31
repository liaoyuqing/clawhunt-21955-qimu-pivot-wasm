#!/usr/bin/env bash
# Full verifier: guards -> functional golden matrix -> performance -> web UI.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
BUILD="${PIVOT_BUILD:-$ROOT/build}"
LOG_DIR="${PIVOT_LOG_DIR:-$ROOT/verification/logs}"
mkdir -p "$LOG_DIR"
exec > >(tee "$LOG_DIR/verifier_run.log") 2>&1

export PIVOT_BUILD="$BUILD"
export PIVOT_BENCH_CSV="${PIVOT_BENCH_CSV:-$BUILD/data/sales_360k.csv}"
export PYTHON="${PYTHON:-python3}"
if ! command -v "$PYTHON" >/dev/null 2>&1; then export PYTHON=python; fi
export NODE="${NODE:-node}"
if [ -z "${PIVOT_CLI:-}" ]; then
  if [ -f "$BUILD/bin/pivot-cli.exe" ]; then export PIVOT_CLI="$BUILD/bin/pivot-cli.exe"; else export PIVOT_CLI="$BUILD/bin/pivot-cli"; fi
fi
export REF_WASM_NODE="${REF_WASM_NODE:-$BUILD/wasm-ref-node}"
export PYTHONIOENCODING=utf-8

echo "== [0/4] guards: locked baseline + locked thresholds =="
"$PYTHON" verifier/guard_check.py

if [ ! -f "$PIVOT_CLI" ] || [ ! -f "$REF_WASM_NODE/pivot_wasm.js" ] || [ ! -f "$BUILD/app/dist/index.html" ]; then
  echo "== building reference solution (scripts/build.sh) =="
  bash scripts/build.sh
fi
if [ ! -f "$PIVOT_BENCH_CSV" ]; then
  "$PYTHON" workspace/tools/gen_sales.py --seed 12942 --rows 360000 --out "$PIVOT_BENCH_CSV" --quiet
fi

echo "== [1/4] functional golden matrix (oracle vs ref CLI / ref WASM / alt_b) =="
"$PYTHON" verifier/oracle_suite.py

echo "== [1.5/4] legacy export scan_rows_csv + chunked query protocol + CLI exit codes =="
"$NODE" verifier/scan_rows_check.mjs
"$NODE" verifier/chunked_protocol_check.mjs
"$NODE" verifier/cli_exit_check.mjs

echo "== [2/4] performance (interleaved 7 runs, locked baseline) =="
"$NODE" verifier/bench.mjs

echo "== [3/4] web UI (Playwright) =="
bash verifier/ui/run_ui.sh

echo "== [4/4] all checks passed =="
echo "VERIFIER_OK"
