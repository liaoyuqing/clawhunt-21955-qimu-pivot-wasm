#!/usr/bin/env python3
"""MUTANT 3: reverses result order, breaking the key-ascending tie rule."""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common

args = common.parse_args(sys.argv[1:])
code, obj = common.run_ref(args)
if obj is not None and obj.get("contract") == "qimu-report/v1":
    obj["rows"] = list(reversed(obj["rows"]))
common.emit(code, obj)
