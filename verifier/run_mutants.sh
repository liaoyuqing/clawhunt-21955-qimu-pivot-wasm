#!/usr/bin/env bash
# Mutant suite: every mutant must be killed by the verifier.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
BUILD="${PIVOT_BUILD:-$ROOT/build}"
LOG_DIR="${PIVOT_LOG_DIR:-$ROOT/verification/logs}"
mkdir -p "$LOG_DIR"
exec > >(tee "$LOG_DIR/run_mutants.log") 2>&1
export PIVOT_BUILD="$BUILD"
export PYTHON="${PYTHON:-python3}"
if ! command -v "$PYTHON" >/dev/null 2>&1; then export PYTHON=python; fi
if [ -z "${PIVOT_CLI:-}" ]; then
  if [ -f "$BUILD/bin/pivot-cli.exe" ]; then export PIVOT_CLI="$BUILD/bin/pivot-cli.exe"; else export PIVOT_CLI="$BUILD/bin/pivot-cli"; fi
fi
export PYTHONIOENCODING=utf-8
if [ ! -f "$PIVOT_CLI" ]; then
  bash scripts/build.sh
fi
exec "$PYTHON" verifier/run_mutants.py
