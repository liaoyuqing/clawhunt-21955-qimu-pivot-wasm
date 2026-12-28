#!/usr/bin/env python3
"""MUTANT 1: drops the last result row (incomplete implementation / lost row)."""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common

args = common.parse_args(sys.argv[1:])
code, obj = common.run_ref(args)
if obj is not None and obj.get("contract") == "qimu-report/v1" and obj.get("rows"):
    obj["rows"] = obj["rows"][:-1]
common.emit(code, obj)
