#!/usr/bin/env python3
"""Deterministic synthetic sales generator for the Qimu Pivot task.

All names, stores, orders and amounts are fictional. Output is reproducible
for a given seed and Python 3 version (uses random.Random only).
"""
import argparse
import json
import os
import random
import sys

CATEGORY_PRICE = {"C01": 450, "C02": 680, "C03": 1250, "C04": 1990, "C05": 2380}  # minor units (cents)
HEADER = "order_id,store_code,category_code,channel,month,net_minor,quantity"


def load_dims(path):
    with open(path, "r", encoding="utf-8") as f:
        dims = json.load(f)
    stores = [s["code"] for s in dims["stores"]]
    cats = [c["code"] for c in dims["categories"]]
    chans = [c["code"] for c in dims["channels"]]
    return stores, cats, chans


def main():
    ap = argparse.ArgumentParser(description="Generate synthetic Qimu sales CSV")
    ap.add_argument("--seed", type=int, default=12942)
    ap.add_argument("--rows", type=int, default=360000)
    ap.add_argument("--dims", default=os.path.join(os.path.dirname(__file__), "..", "data", "dims.json"))
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "data", "sales_360k.csv"))
    ap.add_argument("--quiet", action="store_true")
    a = ap.parse_args()
    if a.rows < 1:
        sys.exit("rows must be >= 1")
    stores, cats, chans = load_dims(a.dims)
    rnd = random.Random(a.seed)
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    tag = "QM%04d" % (a.seed % 10000)
    written = 0
    order_seq = 0
    with open(a.out, "w", encoding="utf-8", newline="\n") as f:
        f.write(HEADER + "\n")
        while written < a.rows:
            order_seq += 1
            store = rnd.choice(stores)
            chan = rnd.choices(chans, weights=[32, 38, 30])[0]
            month = "2025-%02d" % (1 + rnd.randrange(12))
            lines = min(rnd.choices([1, 2, 3, 4], weights=[45, 30, 18, 7])[0], a.rows - written)
            order_id = "%s-2025-%06d" % (tag, order_seq)
            for _ in range(lines):
                cat = rnd.choice(cats)
                qty = rnd.choices([1, 2, 3, 5, 8], weights=[50, 25, 15, 7, 3])[0]
                price = CATEGORY_PRICE[cat] + rnd.randrange(-60, 61)
                net = price * qty
                kind = rnd.random()
                if kind < 0.055:
                    # refund: negative quantity and negative net, same order id as a purchase
                    qty = -qty
                    net = -net
                elif kind < 0.062:
                    # free sample line: zero amount, positive quantity
                    net = 0
                f.write("%s,%s,%s,%s,%s,%d,%d\n" % (order_id, store, cat, chan, month, net, qty))
                written += 1
    if not a.quiet:
        print("GEN_OK rows=%d seed=%d orders=%d out=%s" % (written, a.seed, order_seq, a.out))


if __name__ == "__main__":
    main()
