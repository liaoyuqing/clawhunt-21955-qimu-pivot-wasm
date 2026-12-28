"""Shared helpers for mutant wrappers (deliberately wrong implementations)."""
import json
import os
import subprocess
import sys


def parse_args(argv):
    out = {}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a in ("--csv", "--dims", "--query") and i + 1 < len(argv):
            out[a[2:]] = argv[i + 1]
            i += 2
        else:
            i += 1
    for key in ("csv", "dims", "query"):
        if key not in out:
            sys.stderr.write("missing --%s\n" % key)
            sys.exit(2)
    return out


def run_ref(args):
    cli = os.environ.get("PIVOT_CLI")
    if not cli:
        sys.stderr.write("PIVOT_CLI not set\n")
        sys.exit(2)
    r = subprocess.run([cli, "--csv", args["csv"], "--dims", args["dims"], "--query", args["query"]], capture_output=True)
    out = r.stdout.decode("utf-8", "replace").strip()
    try:
        obj = json.loads(out.splitlines()[-1]) if out else None
    except Exception:  # noqa: BLE001
        obj = None
    return r.returncode, obj


def emit(exit_code, obj):
    if obj is not None:
        sys.stdout.buffer.write((json.dumps(obj, ensure_ascii=False) + "\n").encode("utf-8"))
        sys.stdout.buffer.flush()
    sys.exit(exit_code)
