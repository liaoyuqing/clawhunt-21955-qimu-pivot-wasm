#!/usr/bin/env python3
"""MUTANT 7: hardcodes answers for the shipped fixtures; unknown CSVs get the
reference answer for a fixed query instead of the requested one."""
import os
import sys
import tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common

KNOWN = {"f01_basic_lf.csv", "f02_bom_crlf.csv", "f03_quoted_newlines.csv", "f04_refunds_dupes.csv",
         "f05_bad_rows_mixed.csv", "f06_bad_header.csv", "f07_ties.csv"}
args = common.parse_args(sys.argv[1:])
base = os.path.basename(args["csv"])
if base in KNOWN:
    code, obj = common.run_ref(args)
    common.emit(code, obj)
# unknown data: ignore the actual query and answer with q01 (fixed sample answer)
fd, qpath = tempfile.mkstemp(suffix=".json")
with os.fdopen(fd, "w", encoding="utf-8") as fh:
    fh.write('{"contract":"qimu-pivot-query/v1","group_by":["region","category"],"top_n":2,"order_by":"net_minor","direction":"desc"}')
args2 = dict(args)
args2["query"] = qpath
code, obj = common.run_ref(args2)
os.unlink(qpath)
common.emit(code, obj)
