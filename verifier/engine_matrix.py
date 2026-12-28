#!/usr/bin/env python3
"""Shared helpers for running the golden matrix against engines and mutants."""
import csv
import io
import json
import os
import random
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import oracle  # noqa: E402

ROOT = os.path.dirname(HERE)
FIX = os.path.join(HERE, "fixtures")
DIMS_PATH = os.path.join(ROOT, "workspace", "data", "dims.json")


def dims_text():
    with open(DIMS_PATH, "r", encoding="utf-8") as fh:
        return fh.read()


def load_queries():
    with open(os.path.join(FIX, "queries.json"), "r", encoding="utf-8") as fh:
        return json.load(fh)["queries"]


def write_query_files(tmpdir, queries):
    out = {}
    for name, q in sorted(queries.items()):
        path = os.path.join(tmpdir, name + ".json")
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(q, fh, ensure_ascii=False)
        out[name] = path
    return out


def fixture_cases():
    csv_dir = os.path.join(FIX, "csv")
    return [(name[:-4], os.path.join(csv_dir, name)) for name in sorted(os.listdir(csv_dir)) if name.endswith(".csv")]


def _quote(rows):
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(oracle.HEADER)
    for r in rows:
        w.writerow(r)
    return buf.getvalue()


def make_hidden_valid(seed):
    """Random valid dataset with refunds, duplicates and ties (unknown to mutants)."""
    rnd = random.Random(seed)
    with open(DIMS_PATH, "r", encoding="utf-8") as fh:
        dims = json.load(fh)
    stores = [s["code"] for s in dims["stores"]]
    cats = [c["code"] for c in dims["categories"]]
    chans = [c["code"] for c in dims["channels"]]
    months = ["2025-%02d" % m for m in range(1, 13)]
    rows = []
    seq = 0
    while len(rows) < 320:
        seq += 1
        order = "H%d-%05d" % (seed % 1000, seq)
        if rnd.random() < 0.12:
            order = rnd.choice(['"%s,%05d"' % ("H", seq), 'H"%05d"' % seq, " H-%05d " % seq])
        store = rnd.choice(stores)
        chan = rnd.choice(chans)
        month = rnd.choice(months)
        for _ in range(rnd.choice([1, 1, 2, 3, 4])):
            cat = rnd.choice(cats)
            qty = rnd.choice([1, 2, 2, 3, 5])
            net = rnd.choice([100, 100, 250, 250, 500, 999]) * qty
            if rnd.random() < 0.1:
                net, qty = -net, -qty
            rows.append([order, store, cat, chan, month, str(net), str(qty)])
            if len(rows) >= 340:
                break
    return _quote(rows)


def make_hidden_bad(seed):
    rnd = random.Random(seed + 7)
    with open(DIMS_PATH, "r", encoding="utf-8") as fh:
        dims = json.load(fh)
    stores = [s["code"] for s in dims["stores"]]
    cats = [c["code"] for c in dims["categories"]]
    chans = [c["code"] for c in dims["channels"]]
    bad_pool = [
        lambda i: ["HX-%d" % i, "S77", "C01", "app", "2025-01", "10", "1"],
        lambda i: ["HX-%d" % i, "S01", "C01", "app", "2025-99", "10", "1"],
        lambda i: ["HX-%d" % i, "S01", "C01", "app", "2025-01", "ten", "1"],
        lambda i: ["HX-%d" % i, "S01", "C01", "app", "2025-01", "10"],
        lambda i: ["HX-%d" % i, "S01", "C01", "app", "2025-01", "10", "1", "x"],
        lambda i: ["", "S01", "C01", "app", "2025-01", "10", "1"],
    ]
    rows = []
    seq = 0
    while len(rows) < 60:
        seq += 1
        rows.append(["HB-%05d" % seq, rnd.choice(stores), rnd.choice(cats), rnd.choice(chans), "2025-%02d" % rnd.randint(1, 12), str(rnd.randint(-900, 900)), str(rnd.randint(-3, 6))])
        if len(rows) in (7, 19, 31, 44):
            rows.append(bad_pool[len([r for r in rows if False]) % len(bad_pool)](seq))
            # vary the bad rows deterministically
            rows[-1] = bad_pool[(len(rows) // 7) % len(bad_pool)](seq)
    return _quote(rows)


def add_hidden(cases, workdir, seed):
    valid = os.path.join(workdir, "hidden_%d_valid.csv" % seed)
    with open(valid, "w", encoding="utf-8", newline="") as fh:
        fh.write(make_hidden_valid(seed))
    crlf = os.path.join(workdir, "hidden_%d_valid_crlf.csv" % seed)
    with open(crlf, "w", encoding="utf-8", newline="") as fh:
        fh.write(make_hidden_valid(seed).replace("\n", "\r\n"))
    bad = os.path.join(workdir, "hidden_%d_bad.csv" % seed)
    with open(bad, "w", encoding="utf-8", newline="") as fh:
        fh.write(make_hidden_bad(seed))
    return cases + [("hidden_valid", valid), ("hidden_crlf", crlf), ("hidden_bad", bad)]


def norm(obj):
    if not isinstance(obj, dict):
        return None
    if obj.get("contract") == "qimu-report/v1":
        return obj
    if "error" in obj and isinstance(obj["error"], str):
        out = {"contract": "qimu-error/v1", "error": obj["error"]}
        if obj.get("bad_rows") is not None:
            out["bad_rows"] = obj["bad_rows"]
        return out
    return None


def expected_exit(obj):
    if obj.get("contract") == "qimu-report/v1":
        return 0
    return {"bad_query": 3, "bad_dims": 4, "io": 5}.get(obj.get("error"), 2)


def run_engine(cmd, csv_path, dims_path, qpath, timeout=120, env=None):
    try:
        r = subprocess.run(
            list(cmd) + ["--csv", csv_path, "--dims", dims_path, "--query", qpath],
            capture_output=True,
            timeout=timeout,
            env=env,
        )
    except subprocess.TimeoutExpired:
        return -9, None, "timeout"
    out = r.stdout.decode("utf-8", "replace").strip()
    obj = None
    if out:
        try:
            obj = json.loads(out.splitlines()[-1])
        except Exception:  # noqa: BLE001
            obj = None
    return r.returncode, obj, r.stderr.decode("utf-8", "replace")[:400]


def oracle_expected(csv_path, qpath):
    with open(csv_path, "rb") as fh:
        data = fh.read()
    with open(qpath, "r", encoding="utf-8") as fh:
        qtext = fh.read()
    return oracle.oracle_query(data, dims_text(), qtext)


def run_matrix(cmd, cases, qfiles, max_fail=20, verbose=True, env=None):
    total = 0
    failures = []
    for label, csv_path in cases:
        for qname, qpath in sorted(qfiles.items()):
            total += 1
            exp = oracle_expected(csv_path, qpath)
            code, got, err = run_engine(cmd, csv_path, os.path.join(ROOT, "workspace", "data", "dims.json"), qpath, env=env)
            ok = norm(got) == norm(exp) and code == expected_exit(exp)
            if not ok:
                failures.append(
                    {
                        "fixture": label,
                        "query": qname,
                        "expected_exit": expected_exit(exp),
                        "exit": code,
                        "expected": norm(exp),
                        "got": norm(got),
                        "stderr": err,
                    }
                )
                if verbose and len(failures) <= max_fail:
                    print("CASE_FAIL %s %s exit=%s expected_exit=%s" % (label, qname, code, expected_exit(exp)))
    return total, failures


def check_export(engine_cmd, export_cmd, pairs, cases_by_label, qfiles, max_fail=5):
    """Compare the engine's exported CSV with the report it produced (and the oracle)."""
    total = 0
    failures = []
    dims = os.path.join(ROOT, "workspace", "data", "dims.json")
    for label, qname in pairs:
        total += 1
        csv_path = cases_by_label[label]
        qpath = qfiles[qname]
        expected = oracle_expected(csv_path, qpath)
        if "error" in expected:
            continue
        code, report, err = run_engine(engine_cmd, csv_path, dims, qpath)
        if report is None or report.get("contract") != "qimu-report/v1":
            failures.append({"pair": label + "/" + qname, "why": "engine did not return a report", "exit": code})
            continue
        r = subprocess.run(list(export_cmd), input=json.dumps(report, ensure_ascii=False).encode("utf-8"), capture_output=True, timeout=60)
        try:
            csv_rows = list(csv.reader(io.StringIO(r.stdout.decode("utf-8"))))
        except Exception as exc:  # noqa: BLE001
            failures.append({"pair": label + "/" + qname, "why": "csv parse error: %s" % exc})
            continue
        want = oracle.export_rows(report)
        # tight compare: header + every cell as string
        got_norm = [[c for c in row] for row in csv_rows]
        want_norm = [[str(c) for c in row] for row in want]
        if got_norm != want_norm:
            failures.append({"pair": label + "/" + qname, "why": "export differs from report", "want": want_norm[:4], "got": got_norm[:4], "stderr": r.stderr.decode("utf-8", "replace")[:200]})
            if len(failures) <= max_fail:
                print("EXPORT_FAIL %s %s" % (label, qname))
    return total, failures
