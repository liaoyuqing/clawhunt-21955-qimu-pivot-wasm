# verifier/REVIEW.md — verifier 设计与复核记录

## 1. 独立性说明（如实）

- verifier 的 oracle（`verifier/oracle.py`，Python 标准库）与另一套实现 `verification/alt_b/cli.mjs`（纯 JavaScript 行式 Map 聚合）都是**按 `brief/query-contract.md` 从零编写**的，与 Rust 参考解不共享任何代码或数据结构；三套实现互相对拍是本包正确性的主要证据。
- 本包的断言、夹具、变异体与参考解作者均为同一交付代理（Kestrel delivery-21955，AI）。**作者自查不能替代 AC3 的独立复核**：独立复核由非参考解作者的复核者按 `INDEPENDENT-REVIEW-REQUEST.md` 任务包亲自复跑并出具报告，报告见**第 5 节 / `verifier/INDEPENDENT-REVIEW.md`**（独立复核者身份、日期、范围与实跑结果以该报告为准；不得签成人类工程师）。
- 追加的 `verifier/REVIEW.md`（本文件）由交付代理在参考解完成后对断言覆盖面自查，记录真实发现与处理。

## 2. AC3 断言覆盖声明（功能 + 回归 + 正确性 + 性能/交互）

| 类别 | 断言位置 | 覆盖内容 | 触发方式 / 证据 |
| --- | --- | --- | --- |
| 语义正确性（功能） | `oracle.py` + `engine_matrix.py` | 整数 net_minor/quantity（含负退款、-0、±1e9 边界）、COUNT(DISTINCT order_id)、行数、合计、matched_rows、groups_total、truncated、TopN 硬截断、并列按 keys 升序（`f07_ties` 专门构造净值/数量/订单数并列）、全部筛选语义（同维度 OR、跨维度 AND、空数组=无匹配） | `bash verifier/run.sh` 的 `oracle_suite.py`；日志 `verification/logs/verifier_run.log` |
| 解析与编码（回归） | `f02`、`f03`、`f05`、`f06` + hidden | UTF-8 BOM、CRLF、引号内逗号/引号、引号内换行（按契约 order_id 含换行 → `E_ORDER_ID`，并验证其后物理行号仍正确）、8 种错误码、行号为记录起始物理行、坏行按行号全量升序列出、表头错 → `bad_header`、空行跳过 | 同上；`verifier/fixtures/f05_expected_bad_rows.json` |
| 交叉实现（正确性） | `oracle_suite.py` | 参考 CLI、参考 WASM（Node 驱动 + JS 适配层）、alt_b 三套实现 × 10 个 CSV × 17 查询（7 个固定夹具 + 运行时随机 seed 的 hidden 有效 / CRLF / 坏行夹具）；比较前统一规范化错误 payload（忽略 message 文案），并校验退出码 0/2/3/4 | `ENGINE ref_cli/ref_wasm/alt_b PASS cases=170` |
| 旧导出回归（契约第 6 节） | `verifier/scan_rows_check.mjs` | 参考 WASM 的 `scan_rows_csv(bytes, on_row)`：4 个合法夹具的回调数量（160/62/17/16）与 JSON 字段形状、3 个坏夹具零回调且 Err 为 `qimu-error/v1`（`bad_rows` 含 `bad_rows` 列表 / `bad_header`）、reset 后重新 `load_dims` 仍可扫描；`contract_version()` 返回 `qimu-pivot-wasm/v1` | `node verifier/scan_rows_check.mjs`；`SCAN_ROWS_OK checks=8 failed=0` |
| 分块协议回归（契约第 6 节） | `verifier/chunked_protocol_check.mjs` | `query_begin`/`query_step`/`query_cancel`：真分块执行（160 行、步长 37 → 5 步）且结果等于一次性 `query()`；cached 路径 `cached=true` 且一步完成；未完成 run 被 `query_cancel` 丢弃、后续 step 不泄漏报告；新 `query_begin` 顶替未完成 run；`reset()` 后查询干净报错 | `node verifier/chunked_protocol_check.mjs`；`PROTO_OK checks=9 failed=0` |
| 导出 | `check_export` + Playwright | 引擎报告 → CSV → 解析回表，与报告逐单元格一致；页面导出下载文件与表格一致 | `EXPORT ref_cli/alt_b PASS checks=5`；UI 用例 3 |
| 性能 | `bench.mjs` + `perf-contract.json` + `baseline/` | 锁定基线（SHA-256 + 阈值 guard）；同进程交错 7 次取中位数；首查≥8×、切维≥15×、参考解 load≤3000 ms；每次迭代报告一致性 | `BENCH ...` / `PERF_OK`；日志 `verification/logs/verifier_run.log` |
| 交互 | `verifier/ui/ui.spec.mjs` | 上传/载入状态、默认透视与合计、多选筛选（BOM+CRLF 夹具）、TopN 并列、坏行展示、36 万行取消（先切重查询→等 cancel enabled+进度可见→点击；极端先完成则刷新重试，最终必须真实得到「已取消」且无结果行）、旧查询结果不覆盖新查询、导出一致性 | `bash verifier/ui/run_ui.sh`（run.sh 内）；`6 passed` / `UI_OK` |
| 变异体（AC4） | `run_mutants.py` + `mutants/` | 8 个变体全部必须 FAIL：m1 漏行、m2 重复计数、m3 并列序错、m4 退款截零、m5 缓存旧结果、m6 导出与表不一致、m7 硬编码样例（hidden 夹具击杀）、m8 篡改基线/阈值（guard 击杀） | `bash verifier/run_mutants.sh`；`MUTANTS_KILLED 8/8` |
| 完整性 | `guard_check.py`、`check_package.py`、`check_provenance.py` | 基线文件哈希、锁定阈值、包内必需文件、MANIFEST 与 PROVENANCE 哈希一致 | `GUARDS_OK` / `PACKAGE_OK` / `PROVENANCE_OK` |

## 3. 复核中发现并处理的问题（真实过程）

1. 初始基线 `truncated` 字段在 TopN 截断时恒为 false（截断前 length 被当成返回行数）——已修正基线并加单元测试；参考解、JS 规则与 oracle 三处语义一致。
2. 夹具 `f05` 曾把含换行的 order_id 当作“合法行”——按契约它应是 `E_ORDER_ID`；改为无换行的引号字段，并保留 `f03` 专门验证“多行记录之后行号仍正确”。
3. `wasm-pack 0.13.1` 的 `--out-dir` 相对 crate 目录解析，最初基线产物落到 `workspace/crates/verifier/baseline`——已移到 `verifier/baseline`，构建脚本一律使用绝对 `--out-dir`。
4. 变异体包装器直接 `json.dumps` 输出中文时按 Windows 控制台编码写 stdout，被 UTF-8 读取方误判——改为显式 UTF-8 字节输出；同时把 `MUTANT_STATE_DIR` 透传给子进程，m5 的“旧缓存”现在从第二查询起被判错（首查正确）。
5. 独立 oracle 初版对空文件的“无表头”路径与 Rust 对齐为 `bad_header`；对 `top_n`/`direction` 的校验顺序按契约固定。
6. 页面测试曾偶发 `load-status = 载入失败：internal`：页面刚打开时上传的文件可能先于 worker 的 `init`（WASM 初始化 + load_dims）到达，`load_csv` 在模块未初始化时被调用。参考解 worker 已把 `init` 排进与 `load/run` 同一条串行链，`load` 先 `await ensureInit()` 并检查 dims 已载入；页面文件输入在 ready 前置灰。修复后 6/6 页面用例连续多次通过。
7. 页面取消用例在更快主机上不稳定：36 万行默认查询的分块让出窗口过短，cancel 按钮在点击前已 disabled。修复：参考解 Worker 分块粒度由 4096 行降为 512 行（事件循环让出更频繁，取消响应窗口约 1–3 秒；一次性 `query` 与基准计时不受影响）；取消用例改为先用更重的查询（全部 5 维、无 TopN），等待 cancel 按钮 enabled 与进度文本可见后再点击，若极端情况下查询先完成则刷新页面重试，最终必须真实得到「已取消」且无结果行，再跑默认查询并与 CLI 结果逐行比对。修复后 `--repeat-each=2` 全量 12/12 通过（含取消用例两次）。**返修第 1 轮保留此修复并复跑通过。**
8. 返修第 1 轮覆盖审查发现：契约第 6 节要求“保留 `scan_rows_csv`”，但 v1 的 verify 阶段从未调用它（workspace 慢基线里才用到）。新增 `verifier/scan_rows_check.mjs` 并以 `SCAN_ROWS_OK checks=8` 纳入 `verifier/run.sh`；同时新增 `verifier/chunked_protocol_check.mjs` 覆盖 `query_begin/query_step/query_cancel` 的协议语义（`PROTO_OK checks=9`）。

## 4. 作者自测结论（非独立复核）

- 功能黄金矩阵：参考 CLI 170/170、参考 WASM 170/170、alt_b 170/170 通过；导出检查 5/5 × 2 引擎通过。
- 旧导出 `scan_rows_csv`：`SCAN_ROWS_OK checks=8 failed=0`；分块协议：`PROTO_OK checks=9 failed=0`。
- 性能：见 `verification/logs/verifier_run.log`（首查/切维远超门槛，参考解 load 远低于预算）。
- 变异体：8/8 被杀；其中 m7 由运行时未知 seed 的 hidden 夹具击杀，m8 由 guard 击杀。
- 页面：6/6 Playwright 用例通过（`verifier_run.log` 中的 UI 段）。
- 未解决项：无功能性缺口；Dockerfile 未实际 `docker build` 为如实声明的限制。

## 5. 独立复核（AC3 核心）

- 独立复核任务包：`delivery/work/21955/INDEPENDENT-REVIEW-REQUEST.md`（仓库外）。复核者由主会话 lead 另行指派，**非参考解作者**；作者不代签、不伪造结论。
- 复核报告：`verifier/INDEPENDENT-REVIEW.md`（若已存在）。报告须写明复核者身份（独立 AI 代理或独立人类工程师）、日期、被复核 commit、复核范围、实跑命令与真实输出/退出码、发现的缺口与处理。
- 截至作者交回时状态：**【待独立复核者完成】**；若复核报告存在，其结论与本文件作者自测的关系以报告为准。
