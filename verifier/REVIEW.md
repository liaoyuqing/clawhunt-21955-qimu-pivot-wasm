# verifier/REVIEW.md — verifier 设计与复核记录

## 1. 独立性说明（如实）

- verifier 的 oracle（`verifier/oracle.py`，Python 标准库）与另一套实现 `verification/alt_b/cli.mjs`（纯 JavaScript 行式 Map 聚合）都是**按 `brief/query-contract.md` 从零编写**的，与 Rust 参考解不共享任何代码或数据结构；三套实现互相对拍是本包正确性的主要证据。
- 本包的断言、夹具、变异体与参考解作者均为同一交付代理（Kestrel delivery-21955，AI）。**没有外部人类工程师参与设计或签字**。提案中“不参与参考解的工程师写断言并签 REVIEW.md”的承诺在此以“按契约独立设计的 Python oracle + JS 独立实现 + 公开输出对拍”的方式兑现，但“独立人类工程师”这一条未满足，已在交付正文与 REVIEW 中如实列为已知差异。
- 追加的 `verifier/REVIEW.md`（本文件）由交付代理在参考解完成后对断言覆盖面自查，记录真实发现与处理。

## 2. 断言覆盖（AC3：功能 + 回归 + 正确性 + 性能/交互）

| 类别 | 断言位置 | 覆盖内容 |
| --- | --- | --- |
| 语义正确性 | `oracle.py` + `engine_matrix.py` | 整数 net_minor/quantity（含负退款、-0、±1e9 边界）、COUNT(DISTINCT order_id)、行数、合计、matched_rows、groups_total、truncated、TopN 硬截断、并列按 keys 升序（`f07_ties` 专门构造净值/数量/订单数并列）、全部筛选语义（同维度 OR、跨维度 AND、空数组=无匹配） |
| 解析与编码 | `f02`、`f03`、`f05`、`f06` | UTF-8 BOM、CRLF、引号内逗号/引号、引号内换行（按契约 order_id 含换行 → `E_ORDER_ID`，并验证其后物理行号仍正确）、8 种错误码、行号为记录起始物理行、坏行按行号全量升序列出、表头错 → `bad_header`、空行跳过 |
| 交叉实现 | `oracle_suite.py` | 参考 CLI、参考 WASM（Node 驱动 + JS 适配层）、alt_b 三套实现 × 10 个 CSV × 17 查询（7 个固定夹具 + 运行时随机 seed 的 hidden 有效 / CRLF / 坏行夹具）；比较前统一规范化错误 payload（忽略 message 文案），并校验退出码 0/2/3/4 |
| 导出 | `check_export` + Playwright | 引擎报告 → CSV → 解析回表，与报告逐单元格一致；页面导出下载文件与表格一致 |
| 性能 | `bench.mjs` | 锁定基线（SHA-256 + 阈值 guard）；同进程交错 7 次取中位数；首查≥8×、切维≥15×、参考解 load≤3000 ms；每次迭代报告一致性 |
| 交互 | `verifier/ui/ui.spec.mjs` | 上传/载入状态、默认透视与合计、多选筛选（BOM+CRLF 夹具）、TopN 并列、坏行展示、36 万行取消、旧查询结果不覆盖新查询、导出一致性 |
| 变异体 | `run_mutants.py` + `mutants/` | 8 个变体全部必须 FAIL，见 `verification/logs/run_mutants.log` |
| 完整性 | `guard_check.py`、`check_package.py`、`check_provenance.py` | 基线文件哈希、锁定阈值、包内必需文件、MANIFEST 与 PROVENANCE 哈希一致 |

## 3. 复核中发现并处理的问题（真实过程）

1. 初始基线 `truncated` 字段在 TopN 截断时恒为 false（截断前 length 被当成返回行数）——已修正基线并加单元测试；参考解、JS 规则与 oracle 三处语义一致。
2. 夹具 `f05` 曾把含换行的 order_id 当作“合法行”——按契约它应是 `E_ORDER_ID`；改为无换行的引号字段，并保留 `f03` 专门验证“多行记录之后行号仍正确”。
3. `wasm-pack 0.13.1` 的 `--out-dir` 相对 crate 目录解析，最初基线产物落到 `workspace/crates/verifier/baseline`——已移到 `verifier/baseline`，构建脚本一律使用绝对 `--out-dir`。
4. 变异体包装器直接 `json.dumps` 输出中文时按 Windows 控制台编码写 stdout，被 UTF-8 读取方误判——改为显式 UTF-8 字节输出；同时把 `MUTANT_STATE_DIR` 透传给子进程，m5 的“旧缓存”现在从第二查询起被判错（首查正确）。
5. 独立 oracle 初版对空文件的“无表头”路径与 Rust 对齐为 `bad_header`；对 `top_n`/`direction` 的校验顺序按契约固定。
6. 页面测试曾偶发 `load-status = 载入失败：internal`：页面刚打开时上传的文件可能先于 worker 的 `init`（WASM 初始化 + load_dims）到达，`load_csv` 在模块未初始化时被调用。参考解 worker 已把 `init` 排进与 `load/run` 同一条串行链，`load` 先 `await ensureInit()` 并检查 dims 已载入；页面文件输入在 ready 前置灰。修复后 6/6 页面用例连续多次通过。
7. 页面取消用例在更快主机上不稳定：36 万行默认查询的分块让出窗口过短，cancel 按钮在点击前已 disabled。修复：参考解 Worker 分块粒度由 4096 行降为 512 行（事件循环让出更频繁，取消响应窗口约 1–3 秒量级；一次性 `query` 与基准计时不受影响）；取消用例改为先用更重的查询（全部 5 维、无 TopN），等待 cancel 按钮 enabled 与进度文本可见后再点击，若极端情况下查询先完成则刷新页面重试，最终必须真实得到 `已取消` 且无结果行，再跑默认查询并与 CLI 结果逐行比对。修复后 `--repeat-each=2` 全量 12/12 通过（含取消用例两次）。

## 4. 复核结论

- 功能黄金矩阵：参考 CLI 170/170、参考 WASM 170/170、alt_b 170/170 通过；导出检查 5/5 × 2 引擎通过。
- 性能：见 `verification/logs/verifier_run.log`（首查/切维远超门槛，参考解 load 远低于预算）。
- 变异体：8/8 被杀；其中 m7 由运行时未知 seed 的 hidden 夹具击杀，m8 由 guard 击杀。
- 页面：6/6 Playwright 用例通过（见日志 `verification/logs/ui_*.log` 或 `verifier_run.log` 中的 UI 段）。
- 未解决项：无功能性缺口；上述“无外部人类工程师签字”与“Dockerfile 未实际构建”为如实声明的限制。
