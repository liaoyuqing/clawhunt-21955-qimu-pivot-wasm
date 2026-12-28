#!/usr/bin/env python3
"""MUTANT 4: clamps negative refund values to zero."""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common

args = common.parse_args(sys.argv[1:])
code, obj = common.run_ref(args)
if obj is not None and obj.get("contract") == "qimu-report/v1":
    for r in obj["rows"]:
        r["net_minor"] = max(0, r["net_minor"])
        r["quantity"] = max(0, r["quantity"])
    t = obj["totals"]
    t["net_minor"] = max(0, t["net_minor"])
    t["quantity"] = max(0, t["quantity"])
common.emit(code, obj)
