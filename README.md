# qimu-pivot-wasm — 「栖木便利」Rust + WASM 营业透视性能优化题包

> 一单交一件完整题：**任务说明 + 初始 workspace + 参考解 + verifier/rubric + 来源授权 + 实测证据**，全部在同一仓库。

- 题面：[brief/task.md](brief/task.md)（三轮反馈：[r1](brief/feedback-r1.md)、[r2](brief/feedback-r2.md)、[r3](brief/feedback-r3.md)）
- 唯一口径契约：[brief/query-contract.md](brief/query-contract.md)（报告 `qimu-report/v1`、错误 `qimu-error/v1`、WASM 导出、页面行为与 DOM 约定）
- 初始慢速但正确的 workspace：`workspace/`（Rust 1.83 workspace + React/Vite 页面 + 合成数据生成器）
- 参考解：`solution/`（列式缓冲/字典编码/一次建索引/过滤位图/查询结果缓存/Worker 分块可取消）
- verifier：`verifier/`（Python 独立 oracle、黄金矩阵、8 个变异体、性能基准、Playwright 页面测试、旧导出 scan_rows 回归、分块协议检查）
- 证据与日志：`verification/`（真实命令输出）
- 来源与授权：[PROVENANCE.md](PROVENANCE.md)、[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)、[MANIFEST.md](MANIFEST.md)

## 环境与版本

| 工具 | 验证用版本 | 说明 |
| --- | --- | --- |
| Rust | 1.83.0（含 `wasm32-unknown-unknown`） | `workspace/rust-toolchain.toml` 固定；Dockerfile 固定 |
| wasm-pack | 0.13.1 | 自动获取匹配的 wasm-bindgen CLI |
| Node.js / npm | 22.22.2（Dockerfile 为 20.18.1） | 本机实测用 Node 22；依赖锁定在 package-lock |
| Python | 3.11.9 | 仅标准库（oracle、suite、mutants） |
| Playwright | 1.49.1（Chromium） | 仅页面测试 `verifier/ui` |

`Dockerfile` 用 digest 固定 `rust:1.83.0-bookworm`、`node:20.18.1-bookworm`、wasm-pack 0.13.1、Playwright 1.49.1；**本次交付未实际执行 `docker build`**（已知限制，如实记录）。

## 一键命令与预期输出

```bash
# 0) 构建参考解（CLI、nodejs/web 两套 WASM、Web 应用）
bash scripts/build.sh

# 1) 完整 verifier：门禁 -> 功能黄金矩阵 -> 性能 -> 页面
bash verifier/run.sh                 # 末行 VERIFIER_OK

# 2) 变异体：8 个错误实现/篡改都必须被判 FAIL
bash verifier/run_mutants.sh         # 末行 MUTANTS_KILLED 8/8

# 3) 包完整性 / 来源完整性
python tools/check_package.py        # PACKAGE_OK
python tools/check_provenance.py     # PROVENANCE_OK

# 4) 两次干净构建 + 黄金输出摘要一致
bash scripts/verify.sh               # 末行 REPRODUCIBLE
```

Windows Git Bash 下同样可用（本次交付即用 Git Bash 实跑）；`PYTHON`、`WASM_PACK` 可在环境中覆盖。
基准数据默认生成到 `build/data/sales_360k.csv`（`tools/gen_sales.py --seed 12942 --rows 360000`，约 16 MB，不提交仓库）。

## 实测结果（本机真实运行，完整日志见 verification/logs/）

| 检查 | 命令 | 结果 | 退出码 |
| --- | --- | --- | --- |
| 锁定门禁 | `python verifier/guard_check.py` | `GUARDS_OK baseline files=2 thresholds locked` | 0 |
| 功能黄金矩阵 | `python verifier/oracle_suite.py` | 10 个 CSV（7 个固定夹具 + 3 个运行时随机 seed 的 hidden：有效 / CRLF / 坏行）× 17 个查询 × 参考 CLI / 参考 WASM / alt_b 全部 PASS（各 170 例）；导出与表一致 5/5 × 2 引擎 | 0 |
| 旧导出回归 | `node verifier/scan_rows_check.mjs` | `SCAN_ROWS_OK checks=8 failed=0`（scan_rows_csv：4 合法夹具回调 160/62/17/16 + 3 坏夹具零回调 Err + reset 后重载） | 0 |
| 分块协议 | `node verifier/chunked_protocol_check.mjs` | `PROTO_OK checks=9 failed=0`（query_begin/step/cancel：真分块 5 步=一次性结果、cached、cancel 无报告、新 begin 顶替、reset 后报错） | 0 |
| CLI 退出码（N1 建议） | `node verifier/cli_exit_check.mjs` | `CLI_EXIT_OK checks=14 failed=0`（--version→report/v1；bad_query→3；bad_dims→4；io→5；bad_header/bad_rows→2） | 0 |
| 性能基准 | `node verifier/bench.mjs` | 首查 55.74×（2665.87 ms → 47.83 ms）、切维 96.86×（2140.24 ms → 22.10 ms），门槛 8× / 15×；参考解 load_csv 中位数 609.66 ms（预算 3000 ms） | 0 |
| 变异体 | `python verifier/run_mutants.py` | `MUTANTS_KILLED 8/8`（hidden_seed=562508855） | 0 |
| 页面测试 | `bash verifier/ui/run_ui.sh` | 6 项 Playwright 用例通过，`UI_OK` | 0 |
| 复现 | `bash scripts/verify.sh` | 见 verification/logs/repro_*.log | 0 |
| 包检查/来源 | `python tools/check_package.py` / `check_provenance.py` | `PACKAGE_OK listed=114 required=32` / `PROVENANCE_OK files=114` | 0 |

（上述数值取自本次交前 `verification/logs/` 的最终实跑日志；重跑会刷新日志与数值，门槛不变。独立复核结论：`verifier/INDEPENDENT-REVIEW.md`，PASS-WITH-NOTES，独立 AI 代理 `independent-review-21955` 撰写，非人类工程师签字。）

## 初始 workspace 怎么跑

```bash
cd workspace
cargo test -p pivot-core                # 基线自带 4 个单元测试
cargo run --release -p pivot-cli -- --csv data/sample_sales_1200.csv --dims data/dims.json --query ../verifier/fixtures/queries/q01.json
python tools/gen_sales.py --seed 12942 --rows 360000 --out build/sales_360k.csv
```

初始页面的慢速适配层在 `workspace/web/src/engine/aggregate.js`：每次查询调用 `scan_rows_csv`（Rust 侧重新解析整表）→ 逐行 JSON 跨 WASM 边界 → JS `Map`/`Set` 聚合；Worker 无进度、无取消；页面无导出。

要给初始页面接上 WASM（参考解无需手工做，`scripts/build.sh` 会自动装配）：

```bash
cd workspace
wasm-pack build crates/pivot-wasm --target web --release --out-dir "$PWD/web/src/wasm" --out-name pivot_wasm --no-pack
cd web && npm ci && npm run build
```

注意：wasm-pack 0.13.1 的 `--out-dir` 相对 **crate 目录** 解析，上面用绝对路径 `$PWD` 避免落到 `crates/...` 下。

## 参考解要点（solution/）

- `solution/crates/pivot-core/src/lib.rs`：`Index::build` 一次解析校验；`Vec<u16>` 字典码列（store/region/category/channel/month）+ `Vec<u32>` 订单字典 id + `Vec<i64>` 净额/数量列；过滤位图按 (维度, 排序后的值集合) 缓存；查询可按行分块推进（`begin_run/step_run`），非空组用混合进制稠密数组聚合；结果按查询 JSON 文本缓存（最多 8 条）。
- `solution/crates/pivot-wasm/src/lib.rs`：保留 `contract_version/load_dims/load_csv/query/reset/scan_rows_csv`，新增 `query_begin/query_step/query_cancel`。
- `solution/web/src/workers/pivot.worker.js`：`query_begin` 后每 512 行 `query_step` 一次，每次 `await setTimeout(0)` 让出事件循环以接收 cancel / 新查询；generation 机制保证旧查询被顶替；命中结果缓存时一步返回。
- `solution/web/src/App.jsx`：`data-testid` 与契约 §7 一致；`runIdRef` 丢弃任何旧 id 的 progress/result/cancelled/error；导出复用同一 `reportToCsv`。
- 把 `solution/crates/`、`solution/web/` 覆盖到 `workspace/` 即得提交版（也可看 `solution/README.md`）。

## 验证器如何判定

- **功能**：`verifier/oracle.py` 用 Python 标准库独立实现契约（不共享 Rust 代码）；9 个夹具（BOM/CRLF/引号/多行字段/退款/重复订单/并列/TopN/坏行/坏表头）+ 2 个运行时随机 seed 的 hidden 数据 × 17 个查询；参考 CLI、参考 WASM（Node 驱动 + JS 适配层）、`verification/alt_b/cli.mjs`（纯 JS 行式实现）三者输出与退出码都与 oracle 规范化后逐字段比较。
- **导出**：引擎报告 → CSV 导出 → 用 CSV 解析回二维表，必须与报告逐单元格相等（含表头顺序）。
- **性能**：SHA-256 锁定的原版只读 WASM（`verifier/baseline`，Node 侧用同一份慢速 JS 适配层）对比参考解；同一进程、同一 36 万行数据、预热 1 次后交错 7 次取中位数；`首查` = 载入后对空缓存的第一次 query（不含 load），`切维` = 第二次不同 query；参考解 load 另计并受 3000 ms 预算约束；每次迭代都比对两引擎报告完全一致。
- **页面**：Playwright 实测上传、默认透视、多选筛选、TopN 并列、坏行报错、导出等于表、取消、旧结果不覆盖。
- **变异体**：`m1` 漏行、`m2` 重复计数、`m3` 并列序错、`m4` 退款截零、`m5` 缓存旧结果、`m6` 导出与表不一致、`m7` 硬编码样例（被 hidden 数据击杀）、`m8` 篡改基线/阈值（被 guard 击杀）。

## 已知限制（如实）

1. 本次交付在 Windows 主机实跑；Dockerfile 已固定镜像/工具版本但**未在本会话 docker build**；Docker 内 Node 20 与本地 Node 22 的差异未实测。
2. verifier 的断言由同一交付代理（AI）按契约独立设计（Python oracle / JS alt_b / Rust 参考解三种实现互不共享代码），**没有外部人类工程师签字**；见 `verifier/REVIEW.md`。
3. 未提交 36 万行 CSV（可由生成器确定复现）；仓库不包含 node_modules/target/build。
4. 页面取消采用“Worker 分块 + 事件循环让出”而非 SharedArrayBuffer，兼容普通静态部署；取消窗口依赖分块让出（测试中已验证）。
5. `query-contract.md` 中 order_id 禁止控制字符（含换行），因此“引号内换行”的数据只出现在坏行夹具 `f03_quoted_newlines.csv`（预期 `bad_rows` 且后续行号正确）；仓库文本统一 LF，CRLF 换行覆盖由运行时生成的 `hidden_crlf` 夹具保证（`f02` 保留 BOM 与引号字段）。
