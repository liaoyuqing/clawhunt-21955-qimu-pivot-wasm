#!/usr/bin/env python3
"""Package completeness + manifest SHA-256 check. Expected output: PACKAGE_OK."""
import hashlib
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LINE = re.compile(r"^([0-9a-f]{64})  (.+)$")
REQUIRED = [
    "README.md",
    "brief/query-contract.md",
    "verifier/run.sh",
    "verifier/run_mutants.sh",
    "verifier/oracle.py",
    "verifier/fixtures/make_fixtures.py",
    "verifier/fixtures/queries.json",
    "verifier/baseline/SHA256SUMS",
    "verifier/baseline/pivot_wasm_bg.wasm",
    "verifier/perf-contract.json",
    "verifier/REVIEW.md",
    "verification/alt_b/cli.mjs",
    "solution/crates/pivot-core/src/lib.rs",
    "solution/crates/pivot-wasm/src/lib.rs",
    "solution/web/src/App.jsx",
    "solution/web/src/workers/pivot.worker.js",
    "solution/web/src/engine/pivot.js",
    "workspace/Cargo.lock",
    "workspace/web/package-lock.json",
    "workspace/web/src/engine/aggregate.js",
    "workspace/crates/pivot-core/src/lib.rs",
    "workspace/crates/pivot-wasm/src/lib.rs",
    "Dockerfile",
    "PROVENANCE.md",
    "THIRD_PARTY_NOTICES.md",
    "MANIFEST.md",
]
REQUIRED_FILES = {
    "brief/task.md": 1,
    "brief/feedback-r1.md": 1,
    "brief/feedback-r2.md": 1,
    "brief/feedback-r3.md": 1,
    "workspace/data/dims.json": 1,
    "workspace/tools/gen_sales.py": 1,
}


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    errors = []
    for rel in REQUIRED + list(REQUIRED_FILES):
        if not os.path.isfile(os.path.join(ROOT, rel)):
            errors.append("missing required file: " + rel)
    for name in sorted(os.listdir(os.path.join(ROOT, "verifier", "fixtures", "csv"))):
        if name.endswith(".csv") and name not in {"f01_basic_lf.csv", "f02_bom_crlf.csv", "f03_quoted_newlines.csv", "f04_refunds_dupes.csv", "f05_bad_rows_mixed.csv", "f06_bad_header.csv", "f07_ties.csv"}:
            errors.append("unexpected fixture: " + name)
    manifest = os.path.join(ROOT, "MANIFEST.md")
    if not os.path.isfile(manifest):
        print("PACKAGE_FAIL manifest missing")
        sys.exit(1)
    listed = 0
    with open(manifest, "r", encoding="utf-8") as fh:
        for line in fh:
            m = LINE.match(line.rstrip("\n"))
            if not m:
                continue
            digest, rel = m.group(1), m.group(2)
            path = os.path.join(ROOT, rel)
            listed += 1
            if not os.path.isfile(path):
                errors.append("manifest lists missing file: " + rel)
                continue
            got = sha256(path)
            if got != digest:
                errors.append("manifest hash mismatch: " + rel)
    if listed < 60:
        errors.append("manifest lists too few files (%d)" % listed)
    # quick structural checks of the brief
    task = open(os.path.join(ROOT, "brief", "task.md"), "r", encoding="utf-8").read()
    contract = open(os.path.join(ROOT, "brief", "query-contract.md"), "r", encoding="utf-8").read()
    for token in ["任务说明", "初始 workspace", "参考解", "verifier"]:
        if token not in task:
            errors.append("task.md lacks " + token)
    for token in ["qimu-report/v1", "COUNT DISTINCT", "query_begin", "scan_rows_csv", "bad_rows"]:
        if token not in contract:
            errors.append("query-contract.md lacks " + token)
    if errors:
        for e in errors:
            print("PACKAGE_ERROR " + e)
        print("PACKAGE_FAIL")
        sys.exit(1)
    print("PACKAGE_OK listed=%d required=%d" % (listed, len(REQUIRED) + len(REQUIRED_FILES)))


if __name__ == "__main__":
    main()
