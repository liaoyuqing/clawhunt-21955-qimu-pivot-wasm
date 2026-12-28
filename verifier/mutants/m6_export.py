#!/usr/bin/env python3
"""MUTANT 6: exported CSV disagrees with the report (amounts converted to yuan)."""
import csv
import io
import json
import sys

report = json.load(sys.stdin)
buf = io.StringIO()
w = csv.writer(buf, lineterminator="\n")
w.writerow(list(report["dimensions"]) + ["net_minor", "quantity", "orders", "line_count"])
for r in report["rows"]:
    w.writerow(list(r["keys"]) + ["%.2f" % (r["net_minor"] / 100.0), r["quantity"], r["orders"], r["line_count"]])
sys.stdout.write(buf.getvalue())
