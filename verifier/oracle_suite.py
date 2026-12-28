#!/usr/bin/env python3
"""Golden-matrix functional suite: reference CLI, reference WASM and alt_b vs oracle."""
import json
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import engine_matrix as em  # noqa: E402

NODE = os.environ.get("NODE", "node")
PY = os.environ.get("PYTHON", sys.executable)


def main():
    work = tempfile.mkdtemp(prefix="qimu-suite-")
    try:
        queries = em.load_queries()
        qfiles = em.write_query_files(work, queries)
        cases = em.fixture_cases()
        seed = int(os.environ.get("HIDDEN_SEED") or __import__("random").SystemRandom().randrange(1, 10 ** 9))
        cases = em.add_hidden(cases, work, seed)
        print("SUITE fixtures=%d queries=%d hidden_seed=%d" % (len(cases), len(queries), seed))
        cases_by_label = dict(cases)

        failed = False
        engines = [
            ("ref_cli", [os.environ["PIVOT_CLI"]]),
            ("ref_wasm", [NODE, os.path.join(HERE, "drivers", "ref_wasm_query.mjs")]),
            ("alt_b", [NODE, os.path.join(ROOT, "verification", "alt_b", "cli.mjs")]),
        ]
        for name, cmd in engines:
            total, failures = em.run_matrix(cmd, cases, qfiles)
            if failures:
                failed = True
                print("ENGINE %s FAIL cases=%d failures=%d" % (name, total, len(failures)))
                first = failures[0]
                print("  first failure: %s %s exit=%s expected_exit=%s" % (first["fixture"], first["query"], first["exit"], first["expected_exit"]))
                print("  got: %s" % json.dumps(first["got"], ensure_ascii=False)[:400])
                print("  exp: %s" % json.dumps(first["expected"], ensure_ascii=False)[:400])
            else:
                print("ENGINE %s PASS cases=%d" % (name, total))

        export_cmd = [NODE, os.path.join(HERE, "lib", "export.mjs")]
        pairs = [("f01_basic_lf", "q05"), ("f07_ties", "q16"), ("f02_bom_crlf", "q01"), ("f04_refunds_dupes", "q09"), ("f05_bad_rows_mixed", "q01")]
        for name, cmd in (("ref_cli", [os.environ["PIVOT_CLI"]]), ("alt_b", [NODE, os.path.join(ROOT, "verification", "alt_b", "cli.mjs")])):
            total, failures = em.check_export(cmd, export_cmd, pairs, cases_by_label, qfiles)
            if failures:
                failed = True
                print("EXPORT %s FAIL checks=%d failures=%d" % (name, total, len(failures)))
                print("  first: %s" % failures[0])
            else:
                print("EXPORT %s PASS checks=%d" % (name, total))
        if failed:
            print("VERIFIER_FUNCTIONAL_FAIL")
            sys.exit(1)
        print("VERIFIER_FUNCTIONAL_OK")
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
