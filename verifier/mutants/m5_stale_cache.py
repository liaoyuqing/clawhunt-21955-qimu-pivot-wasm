#!/usr/bin/env python3
"""MUTANT 5: caches the first answer per CSV and returns it for later queries
(stale result after the query changed)."""
import hashlib
import json
import os
import sys
import tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common

args = common.parse_args(sys.argv[1:])
state = os.environ.get("MUTANT_STATE_DIR") or tempfile.gettempdir()
os.makedirs(state, exist_ok=True)
with open(args["csv"], "rb") as fh:
    key = hashlib.sha1(os.path.basename(args["csv"]).encode("utf-8") + fh.read()).hexdigest()
path = os.path.join(state, "m5_" + key + ".json")
if os.path.isfile(path):
    with open(path, "r", encoding="utf-8") as fh:
        saved = json.load(fh)
    common.emit(saved["exit"], saved["obj"])
code, obj = common.run_ref(args)
with open(path, "w", encoding="utf-8") as fh:
    json.dump({"exit": code, "obj": obj}, fh, ensure_ascii=False)
common.emit(code, obj)
