#!/usr/bin/env bash
# Build the reference solution and assemble the runnable web app.
# Requires: Rust 1.83.0 (with wasm32-unknown-unknown), wasm-pack 0.13.1, Node 20+.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BUILD="${PIVOT_BUILD:-$ROOT/build}"
export PATH="$HOME/.cargo/bin:$PATH"
if [ -z "${RUSTUP_TOOLCHAIN:-}" ] && [ -d "$HOME/.rustup/toolchains/1.83.0-x86_64-unknown-linux-gnu" ]; then
  export RUSTUP_TOOLCHAIN=1.83.0
fi
WASM_PACK="${WASM_PACK:-wasm-pack}"
PYTHON="${PYTHON:-python3}"
if ! command -v "$PYTHON" >/dev/null 2>&1; then PYTHON=python; fi
mkdir -p "$BUILD/bin" "$BUILD/data"

echo "[build] data: generating 360k rows (seed 12942) if missing"
if [ ! -f "$BUILD/data/sales_360k.csv" ]; then
  "$PYTHON" "$ROOT/workspace/tools/gen_sales.py" --seed 12942 --rows 360000 --out "$BUILD/data/sales_360k.csv" --quiet
fi

echo "[build] assembling reference workspace (workspace + solution overlay)"
rm -rf "$BUILD/solution-ws"
cp -r "$ROOT/workspace" "$BUILD/solution-ws"
rm -rf "$BUILD/solution-ws/target" "$BUILD/solution-ws/web/node_modules" "$BUILD/solution-ws/web/dist" "$BUILD/solution-ws/web/src/wasm"
cp -r "$ROOT/solution/crates/." "$BUILD/solution-ws/crates/"
cp -r "$ROOT/solution/web/." "$BUILD/solution-ws/web/"

echo "[build] cargo test -p pivot-core (reference)"
(cd "$BUILD/solution-ws" && cargo test -p pivot-core --release 2>&1 | tail -n 12)

echo "[build] cargo build --release -p pivot-cli (reference)"
(cd "$BUILD/solution-ws" && cargo build --release -p pivot-cli)
if [ -f "$BUILD/solution-ws/target/release/pivot-cli.exe" ]; then
  cp "$BUILD/solution-ws/target/release/pivot-cli.exe" "$BUILD/bin/pivot-cli.exe"
  cp "$BUILD/solution-ws/target/release/pivot-cli.exe" "$BUILD/bin/pivot-cli"
else
  cp "$BUILD/solution-ws/target/release/pivot-cli" "$BUILD/bin/pivot-cli"
fi

echo "[build] wasm-pack nodejs build (reference)"
rm -rf "$BUILD/wasm-ref-node"
(cd "$BUILD/solution-ws" && "$WASM_PACK" build crates/pivot-wasm --target nodejs --release --out-dir "$BUILD/wasm-ref-node" --out-name pivot_wasm --no-pack)

echo "[build] wasm-pack web build (reference)"
rm -rf "$BUILD/wasm-ref-web"
(cd "$BUILD/solution-ws" && "$WASM_PACK" build crates/pivot-wasm --target web --release --out-dir "$BUILD/wasm-ref-web" --out-name pivot_wasm --no-pack)

echo "[build] assembling web app"
rm -rf "$BUILD/app"
cp -r "$BUILD/solution-ws/web" "$BUILD/app"
rm -rf "$BUILD/app/node_modules" "$BUILD/app/dist"
mkdir -p "$BUILD/app/src/wasm"
cp "$BUILD/wasm-ref-web/"* "$BUILD/app/src/wasm/"
cp "$ROOT/workspace/data/dims.json" "$BUILD/app/public/dims.json"
(cd "$BUILD/app" && npm ci --no-audit --no-fund 2>&1 | tail -n 3 && npm run build 2>&1 | tail -n 8)

echo "[build] done: $BUILD"
