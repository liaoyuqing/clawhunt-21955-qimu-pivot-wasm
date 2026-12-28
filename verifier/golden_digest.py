#!/usr/bin/env python3
"""Deterministic golden-output digest: reference CLI over all fixtures + a fixed
hidden dataset. Used by scripts/verify.sh to compare two clean builds."""
import hashlib
import json
import os
import shutil
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import engine_matrix as em  # noqa: E402


def main():
    seed = int(os.environ.get("HIDDEN_SEED", "424242"))
    cli = os.environ["PIVOT_CLI"]
    work = tempfile.mkdtemp(prefix="qimu-golden-")
    try:
        queries = em.load_queries()
        qfiles = em.write_query_files(work, queries)
        cases = em.add_hidden(em.fixture_cases(), work, seed)
        h = hashlib.sha256()
        n = 0
        for label, csv_path in cases:
            for qname, qpath in sorted(qfiles.items()):
                code, obj, _ = em.run_engine([cli], csv_path, os.path.join(ROOT, "workspace", "data", "dims.json"), qpath)
                payload = json.dumps({"code": code, "obj": em.norm(obj)}, ensure_ascii=False, sort_keys=True)
                h.update(payload.encode("utf-8"))
                n += 1
        print("GOLDEN_DIGEST %s cases=%d hidden_seed=%d" % (h.hexdigest(), n, seed))
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
