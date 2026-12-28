#!/usr/bin/env python3
"""Run the 8 mutants; each one must be killed by the verifier."""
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
MUT = os.path.join(HERE, "mutants")
KILLED = []


def killed(name, detail):
    KILLED.append(name)
    print("MUTANT %s KILLED (%s)" % (name, detail))


def main():
    g = subprocess.run([PY, os.path.join(HERE, "guard_check.py")], capture_output=True)
    if g.returncode != 0:
        print("GUARD_FAIL before mutants")
        sys.exit(1)
    work = tempfile.mkdtemp(prefix="qimu-mutants-")
    state = tempfile.mkdtemp(prefix="qimu-mutants-state-")
    try:
        queries = em.load_queries()
        qfiles = em.write_query_files(work, queries)
        cases = em.fixture_cases()
        seed = int(os.environ.get("HIDDEN_SEED") or __import__("random").SystemRandom().randrange(1, 10 ** 9))
        cases = em.add_hidden(cases, work, seed)
        print("MUTANTS hidden_seed=%d cases=%d" % (seed, len(cases)))
        for name in ["m1_drop_row", "m2_double_count", "m3_tie_order", "m4_refund_clamp", "m5_stale_cache", "m7_hardcoded"]:
            env = dict(os.environ)
            env["MUTANT_STATE_DIR"] = os.path.join(state, name)
            os.makedirs(env["MUTANT_STATE_DIR"], exist_ok=True)
            cmd = [PY, os.path.join(MUT, name + ".py")]
            total, failures = em.run_matrix(cmd, cases, qfiles, verbose=False, env=env)
            if failures:
                f = failures[0]
                killed(name, "caught by %s/%s (cases=%d failures=%d, exit=%s expected_exit=%s)" % (f["fixture"], f["query"], total, len(failures), f["exit"], f["expected_exit"]))
            else:
                print("MUTANT %s SURVIVED (cases=%d)" % (name, total))
        # m6: export disagrees with table
        cases_by_label = dict(cases)
        pairs = [("f01_basic_lf", "q05"), ("f07_ties", "q16"), ("f02_bom_crlf", "q01"), ("f04_refunds_dupes", "q09")]
        total, failures = em.check_export(
            [os.environ["PIVOT_CLI"]],
            [PY, os.path.join(MUT, "m6_export.py")],
            pairs,
            cases_by_label,
            qfiles,
        )
        if failures:
            killed("m6_export", "caught by export check (%s)" % failures[0]["pair"])
        else:
            print("MUTANT m6_export SURVIVED")
        # m8: tampered baseline or threshold must be detected by guard_check.py
        tmp = os.path.join(work, "tamper")
        os.makedirs(tmp, exist_ok=True)
        tam_base = os.path.join(tmp, "baseline")
        shutil.copytree(os.path.join(HERE, "baseline"), tam_base)
        wasm = os.path.join(tam_base, "pivot_wasm_bg.wasm")
        data = bytearray(open(wasm, "rb").read())
        data[0] ^= 0xFF
        open(wasm, "wb").write(bytes(data))
        r1 = subprocess.run([PY, os.path.join(HERE, "guard_check.py"), "--baseline-dir", tam_base], capture_output=True)
        with open(os.path.join(HERE, "perf-contract.json"), "r", encoding="utf-8") as fh:
            perf = json.load(fh)
        perf["first_query_speedup_min"] = 1
        tam_perf = os.path.join(tmp, "perf-contract.json")
        with open(tam_perf, "w", encoding="utf-8") as fh:
            json.dump(perf, fh)
        r2 = subprocess.run([PY, os.path.join(HERE, "guard_check.py"), "--perf", tam_perf], capture_output=True)
        if r1.returncode != 0 and r2.returncode != 0:
            killed("m8_tamper", "tampered baseline hash and lowered threshold both rejected")
        else:
            print("MUTANT m8_tamper SURVIVED (baseline_rc=%d perf_rc=%d)" % (r1.returncode, r2.returncode))
        n = len([k for k in KILLED])
        if n == 8:
            print("MUTANTS_KILLED 8/8")
            sys.exit(0)
        print("MUTANTS_KILLED %d/8" % n)
        sys.exit(1)
    finally:
        shutil.rmtree(work, ignore_errors=True)
        shutil.rmtree(state, ignore_errors=True)


if __name__ == "__main__":
    main()
