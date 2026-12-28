#!/usr/bin/env python3
"""Regenerate PROVENANCE.md and MANIFEST.md from the current working tree."""
import hashlib
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXCLUDE_DIRS = {"build", "target", "node_modules", "__pycache__", ".git", "dist", ".cache", "test-results", "playwright-report"}
EXCLUDE_NAMES = {"MANIFEST.md", "PROVENANCE.md"}


def walk():
    out = []
    for base, dirs, files in os.walk(ROOT):
        dirs[:] = sorted(d for d in dirs if d not in EXCLUDE_DIRS)
        for name in sorted(files):
            if name in EXCLUDE_NAMES:
                continue
            if name.endswith(".pyc"):
                continue
            rel = os.path.relpath(os.path.join(base, name), ROOT).replace(os.sep, "/")
            out.append(rel)
    return sorted(out)


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def classify(rel):
    if rel.startswith("brief/"):
        return ("题面文档", "Kestrel delivery-21955（AI 代理）原创", "本包自写", "MIT（包内容）", "无")
    if rel.startswith("workspace/crates/"):
        return ("初始 workspace 慢速基线源码（Rust）", "Kestrel delivery-21955（AI 代理）原创", "本包自写", "MIT", "无")
    if rel.startswith("workspace/web/") or rel.startswith("workspace/tools/"):
        if rel.endswith("package-lock.json"):
            return ("npm 锁文件", "Kestrel delivery-21955（AI 代理）生成", "npm registry 解析结果", "记录第三方依赖（MIT/Apache-2.0/BSD）", "锁定依赖版本")
        if rel.endswith("gen_sales.py"):
            return ("合成数据生成器", "Kestrel delivery-21955（AI 代理）原创", "本包自写", "MIT", "仅用标准库 random.Random(seed)")
        return ("初始 workspace 页面与慢速 JS 适配层", "Kestrel delivery-21955（AI 代理）原创", "本包自写", "MIT", "无")
    if rel.startswith("workspace/data/"):
        return ("数据/维表（全部合成）", "Kestrel delivery-21955（AI 代理）生成", "tools/gen_sales.py 或手写维表", "MIT", "seed 12942；品牌/门店/订单/金额均虚构")
    if rel.startswith("solution/"):
        if rel.endswith("package-lock.json"):
            return ("npm 锁文件", "Kestrel delivery-21955（AI 代理）生成", "npm registry 解析结果", "记录第三方依赖（MIT/Apache-2.0/BSD）", "锁定依赖版本")
        return ("参考解源码（Rust 列式索引 / Worker / 页面）", "Kestrel delivery-21955（AI 代理）原创", "本包自写", "MIT", "未复用任何旧题代码")
    if rel.startswith("verifier/baseline/"):
        return ("锁定的原版只读 WASM 基线（nodejs target）", "由 workspace 基线源码构建", "wasm-pack 0.13.1 / Rust 1.83.0 构建产物", "MIT", "SHA-256 记录于 SHA256SUMS 与 perf-contract.json")
    if rel.startswith("verifier/"):
        if rel.endswith((".py", ".mjs", ".js", ".json", ".csv", ".md", ".sh")):
            return ("verifier（oracle、夹具、变异体、基准、UI 测试）", "Kestrel delivery-21955（AI 代理）原创", "本包自写", "MIT", "按 query-contract.md 独立实现")
        return ("毒verifier 资源", "Kestrel delivery-21955（AI 代理）原创", "本包自写", "MIT", "无")
    if rel.startswith("verification/alt_b/"):
        return ("另一套独立正确实现（纯 JavaScript）", "Kestrel delivery-21955（AI 代理）原创", "本包自写", "MIT", "与 Rust 参考解内部结构不同")
    if rel.startswith("verification/"):
        return ("实测日志/验证记录", "Kestrel delivery-21955 实跑产生", "本机真实命令输出", "MIT", "未手工改写数值；仅做路径裁剪（如需要）")
    if rel.startswith("tools/") or rel.startswith("scripts/"):
        return ("构建/校验脚本", "Kestrel delivery-21955（AI 代理）原创", "本包自写", "MIT", "无")
    if rel == "Dockerfile":
        return ("固定版本构建镜像定义", "Kestrel delivery-21955（AI 代理）原创", "本包自写", "MIT", "未在本次交付中实际 docker build（见 README 已知限制）")
    return ("包说明/清单", "Kestrel delivery-21955（AI 代理）原创", "本包自写", "MIT", "无")


def main():
    files = walk()
    rows = []
    manifest_lines = []
    for rel in files:
        digest = sha256(os.path.join(ROOT, rel))
        manifest_lines.append("%s  %s" % (digest, rel))
        cat, author, source, lic, note = classify(rel)
        rows.append("| `%s` | %s | %s | %s | %s | %s | `%s` |" % (rel, cat, author, source, lic, note, digest))

    prov = []
    prov.append("# PROVENANCE.md — 来源与授权说明")
    prov.append("")
    prov.append("## 1. 权利与授权声明")
    prov.append("")
    prov.append("- 本包（`qimu-pivot-wasm`，题名「栖木便利」Rust + WASM 营业透视性能优化）的题面、初始 workspace、参考解、verifier、夹具与日志，除下表明确标注的第三方组件/锁文件/许可证原文外，均由 **Kestrel delivery-21955（AI 代理）** 为本次交付原创编写，未复用任何既往题目代码或素材。")
    prov.append("- 授权：本包原创内容以 MIT 许可证发布，**明确授权用于 AI 模型训练与评测、改写加工及再分发**；第三方组件保留各自许可证（见 THIRD_PARTY_NOTICES.md）。")
    prov.append("- 业务数据：`workspace/data/sample_sales_1200.csv` 与基准用 36 万行数据由 `workspace/tools/gen_sales.py --seed 12942` 合成；所有品牌（「栖木便利」）、门店、区域、品类、订单号、金额均为虚构，**不含真实经营数据、有效凭证、个人隐私或无权对外交付的第三方内容**。维表 `workspace/data/dims.json` 同为虚构。`verifier/fixtures` 的 CSV 由 `make_fixtures.py` 合成（seed 101/202/303 等），hidden 夹具在运行时用系统随机 seed 生成。")
    prov.append("- 第三方依赖：Rust 侧 serde、serde_json、wasm-bindgen、js-sys（MIT/Apache-2.0）；JS 侧 react、react-dom、vite、@vitejs/plugin-react（MIT）、@playwright/test（Apache-2.0）及它们各自的传递依赖；均为公开开源软件，原文见 THIRD_PARTY_NOTICES.md。`workspace/web/package-lock.json`、`solution/web/package-lock.json`、`verifier/ui/package-lock.json` 记录精确版本。")
    prov.append("- 锁定的基线 WASM（`verifier/baseline/`）由本包 `workspace` 基线源码用 Rust 1.83.0 + wasm-pack 0.13.1 构建，SHA-256 见 `verifier/baseline/SHA256SUMS`。")
    prov.append("- 已知限制：本次交付在 Windows 主机（Rust 1.83.0、Node 22.22.2、Python 3.11.9、wasm-pack 0.13.1）实跑；Dockerfile 固定了版本但未在本会话实际构建；Docker 中 Node 为 20.x（与本地 22.x 的差异已在 README 记录）。verifier 的断言与参考解作者同为本次交付代理，无外部人类工程师签字，详见 `verifier/REVIEW.md`。")
    prov.append("")
    prov.append("## 2. 逐文件清单（SHA-256）")
    prov.append("")
    prov.append("| 路径 | 类别 | 作者/来源 | 来源说明 | 许可证 | 改动/备注 | SHA-256 |")
    prov.append("| --- | --- | --- | --- | --- | --- | --- |")
    prov.extend(rows)
    prov.append("")
    with open(os.path.join(ROOT, "PROVENANCE.md"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write("\n".join(prov) + "\n")

    man = []
    man.append("# MANIFEST.md — 文件清单与 SHA-256")
    man.append("")
    man.append("生成命令：`python tools/make_manifest.py`。清单覆盖除 `MANIFEST.md`、`PROVENANCE.md`、构建产物（build/target/node_modules/__pycache__）外的全部文件；每行格式为 `<sha256>  <相对路径>`。")
    man.append("")
    man.append("校验：`python tools/check_package.py` 预期 `PACKAGE_OK`；`python tools/check_provenance.py` 预期 `PROVENANCE_OK`。")
    man.append("")
    man.append("```text")
    man.extend(manifest_lines)
    man.append("```")
    man.append("")
    man.append("文件数：%d" % len(files))
    man.append("")
    with open(os.path.join(ROOT, "MANIFEST.md"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write("\n".join(man) + "\n")
    print("MANIFEST_OK files=%d" % len(files))


if __name__ == "__main__":
    main()
