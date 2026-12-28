#!/usr/bin/env python3
"""Independent Python oracle for the Qimu pivot contract (qimu-report/v1).

This file intentionally shares no code with the Rust implementation.
It uses only the standard library: csv, json, re, functools.
"""
import csv
import io
import json
import re
import sys
from functools import cmp_to_key

HEADER = ["order_id", "store_code", "category_code", "channel", "month", "net_minor", "quantity"]
DIMENSIONS = ["store", "region", "category", "channel", "month"]
ORDER_BY = ["net_minor", "quantity", "orders"]
MONTH_RE = re.compile(r"^[0-9]{4}-(0[1-9]|1[0-2])$")
INT_RE = re.compile(r"^-?[0-9]{1,10}$")
MAX_MAG = 1000000000


class OracleFail(Exception):
    def __init__(self, payload):
        super().__init__(payload.get("error", "error"))
        self.payload = payload


def err(kind, message="", bad_rows=None):
    p = {"contract": "qimu-error/v1", "error": kind}
    if bad_rows is not None:
        p["bad_rows"] = bad_rows
    if message:
        p["message"] = message
    return p


def parse_dims(dims_text):
    try:
        d = json.loads(dims_text)
    except Exception as e:  # noqa: BLE001
        raise OracleFail(err("bad_dims", "dims json: %s" % e))
    if not isinstance(d, dict):
        raise OracleFail(err("bad_dims", "dims must be an object"))
    if "contract" in d and d["contract"] != "qimu-dims/v1":
        raise OracleFail(err("bad_dims", "dims contract"))
    for key in ("stores", "categories", "channels"):
        if not isinstance(d.get(key), list) or not d[key]:
            raise OracleFail(err("bad_dims", key + " must be non-empty"))
    stores = {}
    regions = []
    for s in d["stores"]:
        code = s.get("code")
        region = s.get("region")
        if not code or not region or code in stores:
            raise OracleFail(err("bad_dims", "bad store entry"))
        stores[code] = region
        if region not in regions:
            regions.append(region)
    cats = []
    for c in d["categories"]:
        if not c.get("code") or c["code"] in cats:
            raise OracleFail(err("bad_dims", "bad category entry"))
        cats.append(c["code"])
    chans = []
    for c in d["channels"]:
        if not c.get("code") or c["code"] in chans:
            raise OracleFail(err("bad_dims", "bad channel entry"))
        chans.append(c["code"])
    return {
        "stores": stores,
        "store_codes": list(stores.keys()),
        "regions": regions,
        "categories": cats,
        "channels": chans,
    }


def _int_value(text):
    if not INT_RE.match(text):
        return None
    v = int(text)
    if abs(v) > MAX_MAG:
        return None
    return v


def parse_csv(data, dims):
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        raise OracleFail(err("bad_header", "csv is not valid UTF-8"))
    if text.startswith("\ufeff"):
        text = text[1:]
    f = io.StringIO(text, newline="")
    reader = csv.reader(f)
    prev_line = 0
    header_seen = False
    rows = []
    bad = []
    for fields in reader:
        start_line = prev_line + 1
        prev_line = reader.line_num
        if not header_seen:
            header_seen = True
            if fields != HEADER:
                raise OracleFail(err("bad_header", "header mismatch"))
            continue
        if fields == []:
            continue
        if len(fields) != 7:
            bad.append({"line": start_line, "code": "E_FIELDS"})
            continue
        order_id, store_code, category_code, channel, month, net_s, qty_s = fields
        if not order_id or len(order_id) > 64 or any(ord(ch) < 0x20 for ch in order_id):
            bad.append({"line": start_line, "code": "E_ORDER_ID"})
            continue
        if store_code not in dims["stores"]:
            bad.append({"line": start_line, "code": "E_STORE"})
            continue
        if category_code not in dims["categories"]:
            bad.append({"line": start_line, "code": "E_CATEGORY"})
            continue
        if channel not in dims["channels"]:
            bad.append({"line": start_line, "code": "E_CHANNEL"})
            continue
        if not MONTH_RE.match(month):
            bad.append({"line": start_line, "code": "E_MONTH"})
            continue
        net = _int_value(net_s)
        if net is None:
            bad.append({"line": start_line, "code": "E_NET_MINOR"})
            continue
        qty = _int_value(qty_s)
        if qty is None:
            bad.append({"line": start_line, "code": "E_QUANTITY"})
            continue
        rows.append(
            {
                "order_id": order_id,
                "store": store_code,
                "region": dims["stores"][store_code],
                "category": category_code,
                "channel": channel,
                "month": month,
                "net_minor": net,
                "quantity": qty,
            }
        )
    if not header_seen:
        raise OracleFail(err("bad_header", "missing header"))
    if bad:
        raise OracleFail(err("bad_rows", bad_rows=bad))
    return rows


def normalize_query(q):
    if not isinstance(q, dict):
        raise OracleFail(err("bad_query", "query must be an object"))
    if "contract" in q and q["contract"] != "qimu-pivot-query/v1":
        raise OracleFail(err("bad_query", "query contract"))
    gb = q.get("group_by")
    if not isinstance(gb, list) or not gb or len(set(gb)) != len(gb):
        raise OracleFail(err("bad_query", "group_by must be a non-empty list without duplicates"))
    for d in gb:
        if d not in DIMENSIONS:
            raise OracleFail(err("bad_query", "unknown group_by dimension"))
    filters = q.get("filters") or {}
    if not isinstance(filters, dict):
        raise OracleFail(err("bad_query", "filters must be an object"))
    norm_filters = {}
    for dim, values in filters.items():
        if dim not in DIMENSIONS:
            raise OracleFail(err("bad_query", "unknown filter dimension"))
        if not isinstance(values, list) or any(not isinstance(v, str) for v in values):
            raise OracleFail(err("bad_query", "filter values must be strings"))
        norm_filters[dim] = set(values)
    order_by = q.get("order_by")
    if order_by is not None and order_by not in ORDER_BY:
        raise OracleFail(err("bad_query", "unknown order_by"))
    direction = q.get("direction")
    if direction is not None and order_by is None:
        raise OracleFail(err("bad_query", "direction requires order_by"))
    if direction is None:
        direction = "desc"
    if direction not in ("desc", "asc"):
        raise OracleFail(err("bad_query", "direction must be desc or asc"))
    top_n = q.get("top_n")
    if top_n is not None:
        if isinstance(top_n, bool) or not isinstance(top_n, int) or top_n < 1 or top_n > 1000000:
            raise OracleFail(err("bad_query", "top_n out of range"))
        if order_by is None:
            raise OracleFail(err("bad_query", "top_n requires order_by"))
    return {
        "group_by": list(gb),
        "filters": norm_filters,
        "order_by": order_by,
        "direction": direction,
        "top_n": top_n,
    }


def _cmp_keys(a, b):
    if a < b:
        return -1
    if a > b:
        return 1
    return 0


def make_report(rows, nq):
    groups = {}
    total_net = total_qty = 0
    total_orders = set()
    matched = 0
    for r in rows:
        ok = True
        for dim, allowed in nq["filters"].items():
            if r[dim] not in allowed:
                ok = False
                break
        if not ok:
            continue
        matched += 1
        total_net += r["net_minor"]
        total_qty += r["quantity"]
        total_orders.add(r["order_id"])
        keys = tuple(r[d] for d in nq["group_by"])
        g = groups.get(keys)
        if g is None:
            g = {"keys": list(keys), "net_minor": 0, "quantity": 0, "orders": set(), "line_count": 0}
            groups[keys] = g
        g["net_minor"] += r["net_minor"]
        g["quantity"] += r["quantity"]
        g["line_count"] += 1
        g["orders"].add(r["order_id"])
    out = []
    for g in groups.values():
        out.append(
            {
                "keys": g["keys"],
                "net_minor": g["net_minor"],
                "quantity": g["quantity"],
                "orders": len(g["orders"]),
                "line_count": g["line_count"],
            }
        )
    groups_total = len(out)
    order_by = nq["order_by"]
    desc = nq["direction"] == "desc"

    def cmp_rows(a, b):
        if order_by is not None:
            av = a[order_by]
            bv = b[order_by]
            if av != bv:
                if desc:
                    return -1 if av > bv else 1
                return -1 if av < bv else 1
        return _cmp_keys(a["keys"], b["keys"])

    out.sort(key=cmp_to_key(cmp_rows))
    if nq["top_n"] is not None:
        out = out[: nq["top_n"]]
    return {
        "contract": "qimu-report/v1",
        "dimensions": list(nq["group_by"]),
        "rows": out,
        "matched_rows": matched,
        "groups_total": groups_total,
        "top_n": nq["top_n"],
        "order_by": order_by,
        "direction": nq["direction"],
        "totals": {
            "net_minor": total_net,
            "quantity": total_qty,
            "orders": len(total_orders),
            "line_count": matched,
        },
        "truncated": groups_total > len(out),
    }


def oracle_query(csv_bytes, dims_text, query_text):
    """Returns a report or error payload dict (never raises)."""
    try:
        dims = parse_dims(dims_text)
        try:
            q = json.loads(query_text)
        except Exception as e:  # noqa: BLE001
            raise OracleFail(err("bad_query", "query json: %s" % e))
        nq = normalize_query(q)
        rows = parse_csv(csv_bytes, dims)
        return make_report(rows, nq)
    except OracleFail as f:
        return f.payload


def export_rows(report):
    """Expected CSV rows (list of lists) for a report: header first."""
    head = list(report["dimensions"]) + ["net_minor", "quantity", "orders", "line_count"]
    out = [head]
    for r in report["rows"]:
        out.append(list(r["keys"]) + [str(r["net_minor"]), str(r["quantity"]), str(r["orders"]), str(r["line_count"])])
    return out


if __name__ == "__main__":
    # CLI: oracle.py <csv> <dims.json> <query.json>
    if len(sys.argv) != 4:
        sys.exit("usage: oracle.py <csv> <dims.json> <query.json>")
    data = open(sys.argv[1], "rb").read()
    dims_text = open(sys.argv[2], "r", encoding="utf-8").read()
    query_text = open(sys.argv[3], "r", encoding="utf-8").read()
    print(json.dumps(oracle_query(data, dims_text, query_text), ensure_ascii=False))
