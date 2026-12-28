#!/usr/bin/env python3
"""Guards for verifier integrity: locked baseline hashes and performance thresholds."""
import argparse
import hashlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DEFAULT_BASELINE = os.path.join(HERE, "baseline")
DEFAULT_PERF = os.path.join(HERE, "perf-contract.json")
EXPECTED = {
    "first_query_speedup_min": 8,
    "switch_query_speedup_min": 15,
    "iterations": 7,
    "warmup": 1,
    "dataset_rows": 360000,
    "seed": 12942,
    "max_load_ms": 3000,
}
REQUIRED_FILES = ["pivot_wasm.js", "pivot_wasm_bg.wasm"]


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def baseline_hashes(baseline_dir):
    sums = os.path.join(baseline_dir, "SHA256SUMS")
    if not os.path.isfile(sums):
        raise ValueError("missing SHA256SUMS")
    out = {}
    with open(sums, "r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            parts = line.split()
            if len(parts) != 2:
                raise ValueError("bad SHA256SUMS line: " + line)
            out[parts[1]] = parts[0].lower()
    return out


def check_baseline(baseline_dir):
    errors = []
    try:
        sums = baseline_hashes(baseline_dir)
    except ValueError as exc:
        return ["SHA256SUMS: %s" % exc]
    for name in REQUIRED_FILES:
        if name not in sums:
            errors.append("SHA256SUMS does not list " + name)
    for name, want in sums.items():
        path = os.path.join(baseline_dir, name)
        if not os.path.isfile(path):
            errors.append("missing baseline file " + name)
            continue
        got = sha256_file(path)
        if got != want:
            errors.append("hash mismatch for %s: %s != %s" % (name, got, want))
    return errors


def check_perf(perf_path):
    errors = []
    try:
        with open(perf_path, "r", encoding="utf-8") as fh:
            perf = json.load(fh)
    except Exception as exc:  # noqa: BLE001
        return ["perf contract unreadable: %s" % exc]
    for key, want in EXPECTED.items():
        if perf.get(key) != want:
            errors.append("perf contract %s must be %r, got %r" % (key, want, perf.get(key)))
    wasm_hash = perf.get("baseline_wasm_sha256")
    if not isinstance(wasm_hash, str) or len(wasm_hash) != 64:
        errors.append("baseline_wasm_sha256 missing")
    return errors


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--baseline-dir", default=DEFAULT_BASELINE)
    ap.add_argument("--perf", default=DEFAULT_PERF)
    a = ap.parse_args()
    errors = check_baseline(a.baseline_dir) + check_perf(a.perf)
    # the perf contract must pin the locked baseline wasm
    try:
        with open(a.perf, "r", encoding="utf-8") as fh:
            perf = json.load(fh)
        sums = baseline_hashes(a.baseline_dir)
        if sums.get("pivot_wasm_bg.wasm") != perf.get("baseline_wasm_sha256"):
            errors.append("perf contract baseline_wasm_sha256 does not match SHA256SUMS")
    except Exception as exc:  # noqa: BLE001
        errors.append("cross-check failed: %s" % exc)
    if errors:
        for e in errors:
            print("GUARD_ERROR " + e)
        print("GUARDS_FAIL")
        sys.exit(1)
    print("GUARDS_OK baseline files=%d thresholds locked" % len(REQUIRED_FILES))
    sys.exit(0)


if __name__ == "__main__":
    main()
