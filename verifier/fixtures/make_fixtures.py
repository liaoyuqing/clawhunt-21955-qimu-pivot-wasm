#!/usr/bin/env python3
"""Deterministic fixture generator for the Qimu pivot golden matrix.

All data is synthetic. Run from anywhere: python verifier/fixtures/make_fixtures.py
Outputs CSV fixtures into verifier/fixtures/csv/.
"""
import csv
import io
import json
import os
import random

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
DIMS_PATH = os.path.join(ROOT, "workspace", "data", "dims.json")
OUT = os.path.join(HERE, "csv")
HEADER = ["order_id", "store_code", "category_code", "channel", "month", "net_minor", "quantity"]

with open(DIMS_PATH, "r", encoding="utf-8") as fh:
    DIMS = json.load(fh)
STORES = [s["code"] for s in DIMS["stores"]]
REGION_OF = {s["code"]: s["region"] for s in DIMS["stores"]}
CATS = [c["code"] for c in DIMS["categories"]]
CHANS = [c["code"] for c in DIMS["channels"]]
MONTHS = ["2025-%02d" % m for m in range(1, 13)]


def write_text(name, text):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name), "wb") as fh:
        fh.write(text.encode("utf-8"))


def rows_to_csv(rows, lineterminator="\n"):
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator=lineterminator)
    w.writerow(HEADER)
    for r in rows:
        w.writerow(r)
    return buf.getvalue()


def make_basic():
    rnd = random.Random(101)
    rows = []
    seq = 0
    total = 0
    while total < 160:
        seq += 1
        order = "F1-%05d" % seq
        store = rnd.choice(STORES)
        chan = rnd.choice(CHANS)
        month = rnd.choice(MONTHS)
        for _ in range(rnd.choice([1, 2, 3])):
            cat = rnd.choice(CATS)
            qty = rnd.choice([1, 2, 3, 5, 8])
            price = rnd.choice([300, 450, 680, 1250, 1990])
            net = price * qty
            if rnd.random() < 0.07:
                net, qty = -net, -qty
            rows.append([order, store, cat, chan, month, str(net), str(qty)])
            total += 1
            if total >= 160:
                break
    write_text("f01_basic_lf.csv", rows_to_csv(rows))


def make_bom_crlf():
    rnd = random.Random(202)
    rows = []
    for i in range(1, 61):
        order = rnd.choice(
            [
                "QM,%04d" % i,
                'QM"%04d"' % i,
                " QM-%04d " % i,
                "订单-%04d" % i,
                "QM普通-%04d" % i,
            ]
        )
        store = rnd.choice(STORES)
        cat = rnd.choice(CATS)
        chan = rnd.choice(CHANS)
        month = rnd.choice(MONTHS)
        net = rnd.randint(-9000, 9000)
        qty = rnd.randint(-9, 9)
        rows.append([order, store, cat, chan, month, str(net), str(qty)])
    # duplicates across lines
    rows.append(list(rows[0]))
    rows.append(list(rows[3]))
    write_text("f02_bom_crlf.csv", "\ufeff" + rows_to_csv(rows, lineterminator="\r\n"))


def make_multiline():
    rnd = random.Random(303)
    rows = []
    for i in range(1, 31):
        if i % 5 == 0:
            order = "多行-%04d\n第二行" % i
        elif i % 7 == 0:
            order = "多行-%04d\r\n回车换行" % i
        else:
            order = "ML-%04d" % i
        rows.append([order, rnd.choice(STORES), rnd.choice(CATS), rnd.choice(CHANS), rnd.choice(MONTHS), str(rnd.randint(-5000, 5000)), str(rnd.randint(-5, 9))])
    # duplicate order id after the multiline records
    rows.append(list(rows[4]))
    write_text("f03_quoted_newlines.csv", rows_to_csv(rows))


def make_refunds_dupes():
    rows = []
    o = "R-0001"
    # one order with many lines across categories and channels, including refunds
    rows.append([o, "S01", "C01", "app", "2025-01", "1000000000", "1000000000"])
    rows.append([o, "S01", "C01", "app", "2025-01", "-1000000000", "-1000000000"])
    rows.append([o, "S01", "C02", "pos", "2025-01", "0", "0"])
    rows.append([o, "S02", "C03", "mini", "2025-02", "-250", "-3"])
    o = "R-0002"
    rows.append([o, "S04", "C01", "app", "2025-02", "999", "1"])
    rows.append([o, "S04", "C01", "app", "2025-02", "-999", "-1"])
    rows.append([o, "S04", "C02", "app", "2025-02", "1200", "2"])
    o = "R-0003"
    rows.append([o, "S07", "C05", "app", "2025-03", "-4050", "-2"])
    rows.append([o, "S07", "C05", "app", "2025-03", "4050", "2"])
    rows.append([o, "S07", "C05", "app", "2025-03", "0", "0"])
    # same order id in two different months (allowed by the data model)
    o = "R-0004"
    rows.append([o, "S10", "C04", "pos", "2025-04", "1500", "1"])
    rows.append([o, "S10", "C04", "pos", "2025-05", "-500", "-1"])
    # zero quantity and negative total
    rows.append(["R-0005", "S11", "C01", "mini", "2025-06", "-1", "0"])
    rows.append(["R-0006", "S05", "C02", "pos", "2025-06", "1", "-0"])
    # duplicated identical lines
    rows.append(["R-0007", "S03", "C03", "app", "2025-07", "777", "7"])
    rows.append(["R-0007", "S03", "C03", "app", "2025-07", "777", "7"])
    rows.append(["R-0007", "S03", "C03", "app", "2025-07", "777", "7"])
    write_text("f04_refunds_dupes.csv", rows_to_csv(rows))


def make_bad_rows():
    parts = []
    line = 1
    parts.append(",".join(HEADER) + "\n")
    line += 1
    good = [
        "G-0001,S01,C01,app,2025-01,100,1",
        "G-0002,S02,C02,pos,2025-02,-200,-2",
        '"多,行订单-G3",S04,C03,mini,2025-03,300,3',
        "G-0004,S07,C04,app,2025-04,0,0",
    ]
    bad_specs = [
        ("O-BAD1,S99,C01,app,2025-01,100,1", "E_STORE"),
        ("O-BAD2,S01,C99,app,2025-01,100,1", "E_CATEGORY"),
        ("O-BAD3,S01,C01,web,2025-01,100,1", "E_CHANNEL"),
        ("O-BAD4,S01,C01,app,2025-13,100,1", "E_MONTH"),
        ("O-BAD5,S01,C01,app,2025-1,100,1", "E_MONTH"),
        ("O-BAD6,S01,C01,app,2025-01,1.5,1", "E_NET_MINOR"),
        ("O-BAD7,S01,C01,app,2025-01,1000000001,1", "E_NET_MINOR"),
        ("O-BAD8,S01,C01,app,2025-01,100,abc", "E_QUANTITY"),
        ("O-BAD9,S01,C01,app,2025-01,100,-1000000001", "E_QUANTITY"),
        ("O-BAD10,S01,C01,app,2025-01,100", "E_FIELDS"),
        (",S01,C01,app,2025-01,100,1", "E_ORDER_ID"),
        ("O-BAD12,S01,C01,app,2025-01,100,1,extra", "E_FIELDS"),
        # valid edge row between bad rows
        ("G-0005,S01,C01,app,2025-01,-0,0", "OK"),
        ("O-BAD14,S05,C02,pos,2025-05,10,1", "OK"),
        # control character inside a quoted order id -> E_ORDER_ID
        ('"O-BAD15\u0001",S01,C01,app,2025-01,100,1', "E_ORDER_ID"),
        ("O-BAD16,S01,C01,app,2025-01,100,1", "OK"),
    ]
    expected = []
    seq = 0
    for raw, code in bad_specs:
        if code != "OK" and seq % 3 == 0:
            parts.append("\n")
            line += 1
        parts.append(raw + "\n")
        if code != "OK":
            expected.append({"line": line, "code": code})
        lines_in_raw = raw.count("\n") + 1
        line += lines_in_raw
        seq += 1
    for g in good:
        parts.append(g + "\n")
        line += g.count("\n") + 1
    write_text("f05_bad_rows_mixed.csv", "".join(parts))
    with open(os.path.join(HERE, "f05_expected_bad_rows.json"), "w", encoding="utf-8") as fh:
        json.dump(expected, fh, ensure_ascii=False, indent=1)
        fh.write("\n")


def make_bad_header():
    text = "order_id,store_code,category_code,channel,month,net_minor,qtty\nO1,S01,C01,app,2025-01,100,1\n"
    write_text("f06_bad_header.csv", text)


def make_ties():
    rows = []
    base = [("C01", "T1"), ("C02", "T2"), ("C03", "T3"), ("C04", "T4"), ("C05", "T5")]
    # reverse order so the tie must be decided by key ordering, not insertion order
    for cat, oid in reversed(base):
        rows.append([oid, "S01", cat, "app", "2025-01", "100", "10"])
    # duplicate region with identical aggregates
    for cat, oid in reversed(base):
        rows.append(["N-" + oid, "S04", cat, "app", "2025-01", "100", "10"])
    # channel ties: mini and pos each 100
    rows.append(["CH-MINI", "S01", "C01", "mini", "2025-01", "100", "10"])
    rows.append(["CH-POS", "S01", "C01", "pos", "2025-01", "100", "10"])
    # order-count ties: two groups with 2 distinct orders and net 50
    rows.append(["D1", "S07", "C02", "app", "2025-02", "25", "1"])
    rows.append(["D2", "S07", "C02", "app", "2025-02", "25", "1"])
    rows.append(["D3", "S08", "C02", "app", "2025-02", "25", "1"])
    rows.append(["D4", "S08", "C02", "app", "2025-02", "25", "1"])
    write_text("f07_ties.csv", rows_to_csv(rows))


def main():
    make_basic()
    make_bom_crlf()
    make_multiline()
    make_refunds_dupes()
    make_bad_rows()
    make_bad_header()
    make_ties()
    print("FIXTURES_OK files=%s" % len([n for n in os.listdir(OUT) if n.endswith(".csv")]))


if __name__ == "__main__":
    main()
