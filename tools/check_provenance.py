#!/usr/bin/env python3
"""Checks PROVENANCE.md: every manifest file is attributed and hashes match."""
import hashlib
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST_LINE = re.compile(r"^([0-9a-f]{64})  (.+)$")
PROV_ROW = re.compile(r"^\| `(.+?)` \| (.+?) \| (.+?) \| (.+?) \| (.+?) \| (.+?) \| `([0-9a-f]{64})` \|$")


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    errors = []
    prov_path = os.path.join(ROOT, "PROVENANCE.md")
    man_path = os.path.join(ROOT, "MANIFEST.md")
    if not os.path.isfile(prov_path) or not os.path.isfile(man_path):
        print("PROVENANCE_FAIL missing PROVENANCE.md or MANIFEST.md")
        sys.exit(1)
    prov_text = open(prov_path, encoding="utf-8").read()
    for token in ["AI 模型训练与评测", "seed 12942", "MIT", "Apache-2.0"]:
        if token not in prov_text:
            errors.append("PROVENANCE.md lacks required statement token: " + token)
    prov = {}
    for line in prov_text.splitlines():
        m = PROV_ROW.match(line.strip())
        if m:
            rel, cat, author, source, lic, note, digest = m.groups()
            prov[rel] = digest
            path = os.path.join(ROOT, rel)
            if not os.path.isfile(path):
                errors.append("provenance lists missing file: " + rel)
            elif sha256(path) != digest:
                errors.append("provenance hash mismatch: " + rel)
            if not author.strip() or not lic.strip():
                errors.append("provenance row lacks author/license: " + rel)
    manifest = {}
    for line in open(man_path, encoding="utf-8"):
        m = MANIFEST_LINE.match(line.rstrip("\n"))
        if m:
            manifest[m.group(2)] = m.group(1)
    if not manifest:
        errors.append("manifest is empty or unparsable")
    for rel in manifest:
        if rel in ("MANIFEST.md", "PROVENANCE.md"):
            continue
        if rel not in prov:
            errors.append("manifest file missing from PROVENANCE.md: " + rel)
        elif prov[rel] != manifest[rel]:
            errors.append("hash differs between manifest and provenance: " + rel)
    for rel in prov:
        if rel not in manifest:
            errors.append("provenance file missing from MANIFEST.md: " + rel)
    if len(prov) < 60:
        errors.append("provenance lists too few files (%d)" % len(prov))
    if errors:
        for e in errors:
            print("PROVENANCE_ERROR " + e)
        print("PROVENANCE_FAIL")
        sys.exit(1)
    print("PROVENANCE_OK files=%d" % len(prov))


if __name__ == "__main__":
    main()
