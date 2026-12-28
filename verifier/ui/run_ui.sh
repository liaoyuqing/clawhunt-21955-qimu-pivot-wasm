#!/usr/bin/env bash
# Runs the Playwright UI checks against the built reference web app.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
BUILD="${PIVOT_BUILD:-$ROOT/build}"
export PIVOT_BUILD="$BUILD"
export PIVOT_BENCH_CSV="${PIVOT_BENCH_CSV:-$BUILD/data/sales_360k.csv}"
if [ -z "${PIVOT_CLI:-}" ]; then
  if [ -f "$BUILD/bin/pivot-cli.exe" ]; then export PIVOT_CLI="$BUILD/bin/pivot-cli.exe"; else export PIVOT_CLI="$BUILD/bin/pivot-cli"; fi
fi
export PYTHON="${PYTHON:-python3}"
if ! command -v "$PYTHON" >/dev/null 2>&1; then export PYTHON=python; fi
cd verifier/ui
if [ ! -d node_modules ]; then
  npm ci --no-audit --no-fund
fi
# Browsers are a one-time prerequisite; install them explicitly when needed:
#   npx playwright install chromium            (or PIVOT_UI_INSTALL=1 bash verifier/ui/run_ui.sh)
if [ "${PIVOT_UI_INSTALL:-0}" = "1" ]; then
  npx playwright install chromium
fi
npx playwright test --config playwright.config.mjs
echo "UI_OK"
