#!/usr/bin/env python3
"""MUTANT 2: double counts the first result row."""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common

args = common.parse_args(sys.argv[1:])
code, obj = common.run_ref(args)
if obj is not None and obj.get("contract") == "qimu-report/v1" and obj.get("rows"):
    r = obj["rows"][0]
    for k in ("net_minor", "quantity", "orders", "line_count"):
        r[k] = r[k] * 2
common.emit(code, obj)
