#!/usr/bin/env python3
"""Normalise CRLF to LF for all text files in the package (keeps the manifest
stable across Windows/Linux checkouts). Binary .wasm files are left untouched."""
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIRS = {"build", "target", "node_modules", "__pycache__", ".git", "dist", ".cache", "test-results", "playwright-report"}
BINARY = (".wasm", ".png", ".jpg", ".exe")


def main():
    changed = 0
    for base, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for name in files:
            if name.endswith(BINARY):
                continue
            path = os.path.join(base, name)
            with open(path, "rb") as fh:
                data = fh.read()
            if b"\r" in data:
                with open(path, "wb") as fh:
                    fh.write(data.replace(b"\r\n", b"\n").replace(b"\r", b"\n"))
                changed += 1
    print("NORMALIZED files=%d" % changed)


if __name__ == "__main__":
    main()
