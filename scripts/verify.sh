#!/usr/bin/env bash
# Reproducibility check: two clean builds, identical locked outputs.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
BUILD="${PIVOT_BUILD:-$ROOT/build}"
LOG_DIR="$ROOT/verification/logs"
mkdir -p "$LOG_DIR"
export PIVOT_BUILD="$BUILD"
export PYTHON="${PYTHON:-python3}"
if ! command -v "$PYTHON" >/dev/null 2>&1; then export PYTHON=python; fi
export PYTHONIOENCODING=utf-8
export HIDDEN_SEED=424242

build_and_hash() {
  local out="$1"
  rm -rf "$BUILD"
  bash scripts/build.sh > "$LOG_DIR/repro_build_$out.log" 2>&1
  local wasm cli
  wasm=$(sha256sum "$BUILD/wasm-ref-node/pivot_wasm_bg.wasm" | cut -d' ' -f1)
  if [ -f "$BUILD/bin/pivot-cli.exe" ]; then
    cli=$(sha256sum "$BUILD/bin/pivot-cli.exe" | cut -d' ' -f1)
    export PIVOT_CLI="$BUILD/bin/pivot-cli.exe"
  else
    cli=$(sha256sum "$BUILD/bin/pivot-cli" | cut -d' ' -f1)
    export PIVOT_CLI="$BUILD/bin/pivot-cli"
  fi
  local digest
  digest=$("$PYTHON" verifier/golden_digest.py | tee "$LOG_DIR/repro_digest_$out.log" | grep GOLDEN_DIGEST | awk '{print $2}')
  echo "BUILD_DIGEST_$out wasm_sha256=$wasm cli_sha256=$cli golden_digest=$digest"
  echo "$wasm $digest" > "$LOG_DIR/repro_hashes_$out.txt"
}

build_and_hash 1
build_and_hash 2
if diff -q "$LOG_DIR/repro_hashes_1.txt" "$LOG_DIR/repro_hashes_2.txt" >/dev/null; then
  echo "REPRODUCIBLE two clean builds produced identical wasm sha256 and golden-output digests (cli hash printed for reference only; PE timestamp bytes are not compared)"
else
  echo "REPRO_FAIL build artifacts or golden outputs differ"
  diff "$LOG_DIR/repro_hashes_1.txt" "$LOG_DIR/repro_hashes_2.txt" || true
  exit 1
fi
