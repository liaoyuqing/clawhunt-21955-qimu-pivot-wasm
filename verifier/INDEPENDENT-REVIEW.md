# verifier/INDEPENDENT-REVIEW.md — AC3 独立复核报告（独立 AI 代理）

> 本文件由**非参考解作者、非 oracle 作者的独立复核者**亲自撰写；交付代理（Kestrel delivery-21955）不得代签、不得补填结论。

## 0. 复核者身份声明

- 复核者：**独立 AI 代理**（由主会话 lead 指派的子代理 `independent-review-21955`），**不是人类工程师**，故本报告不含、也不替代任何人类工程师签字。
- 独立性：未参与订单 21955 的参考解（`solution/`）、oracle（`verifier/oracle.py`）、`alt_b`、夹具或变异体的编写；与 delivery-21955 不是同一代理；本报告的全部结论来自本人亲自执行的实跑与对照，不采信作者陈述。
- 复核日期：2026-12-31（Asia/Shanghai）。
- 被复核仓库：https://github.com/liaoyuqing/clawhunt-21955-qimu-pivot-wasm （public，main）。
- 被复核 commit：**`289797da00592ca28998d0f68a612cfded00b72c`**（`deliver: sync from local (rest fallback)`；由 GitHub REST API `/commits` 回读确认与 `git ls-remote` 同值）；前一基线为 `4e3e4e32981a052ec54f4d9bd9a0eb439c42f1ac`（v1 终态），两者均被复核。
- 获取方式与限制：本机 git 的 HTTPS 传输在复核时段无法连接 github.com:443（`git fetch`/`git ls-remote` 超时），改经 `https://codeload.github.com/.../tar.gz/289797da00592ca28998d0f68a612cfded00b72c` 下载该 commit 的归档（HTTP 200，251,875 bytes）并解压核对：其中 115 个文件与作者本地工作副本 `qimu-pivot-wasm/` 逐文件 SHA-256 **全部一致**（0 不一致/0 缺失），即远端 `289797da` 内容 == v2 返修包。我在自己的干净 clone（`delivery/work/21955/independent-review-clean`，原 clone 自 `4e3e4e3`）上开 `review-v2-289797da` 分支持有该快照并实跑（仅本地 commit，**未 push**，最终由 lead 经 repo-queue 处理）。
- 复核对象：`brief/task.md`、`brief/query-contract.md`、`brief/feedback-r1..r3.md`、`AC` 原文（`delivery/work/21955/REQUIREMENT.md` AC3）与 `verifier/` 全量（oracle、oracle_suite、engine_matrix、bench、perf-contract、baseline、guard_check、golden_digest、run.sh、run_mutants、mutants、ui/、fixtures、drivers、lib）＋ `verification/alt_b/cli.mjs` + 本轮新增的 `scan_rows_check.mjs`、`chunked_protocol_check.mjs`。

## 1. 依据（AC3 原文）

> 「verifier 由工程师独立设计复核，覆盖功能与回归，含正确性检查，适用时含性能/交互。」

本复核者按该句 + `brief/query-contract.md`（唯一口径）+ `brief/task.md` §3 性能契约，独立列出应覆盖项并逐项实测。

## 2. 独立检查清单（复核者自己先写下，再与 verifier 对照）

| # | 类别 | 复核者预期判据 | verifier 位置 | 结论 |
| --- | --- | --- | --- | --- |
| F1 | 功能/语义 | 整数分 `net_minor`/`quantity`（含负数退款、±1e9 边界、`-0`）、`COUNT(DISTINCT order_id)`、行数、`totals` 覆盖全部匹配行、`matched_rows`/`groups_total`/`truncated`、TopN 硬截断、并列按 keys 升序（逐元素）、`direction` 默认回显 `desc` | `oracle.py` + `f01/f04/f07` + `q01..q17`；`f07_ties` 构造净值/数量/订单数并列（逆序插入） | 一致 |
| F2 | 功能/筛选 | 同维 OR、跨维 AND、空数组=无匹配（rows=[], totals 全 0, groups_total 0, truncated false） | `q04/q07/q08/q13/q15` + `oracle.py:167-176`（空集 -> 全无匹配） | 一致 |
| F3 | 功能/解析 | BOM、CRLF、引号内逗号/引号、引号内换行计为 `E_ORDER_ID`（`order_id` 含 U+0000–U+001F）、记录起始物理行号、空行跳过、坏行全量按行号升序、8 种错误码优先级、`bad_header` | `f02/f03/f05/f06` + `f05_expected_bad_rows.json` + hidden（随机 seed 的有效/CRLF/坏行） | 一致 |
| F4 | 功能/错误码与退出码 | CLI：0/2/3/4/5；错误 stdout 单行 `qimu-error/v1`；`bad_rows` 带升序 `bad_rows`；`bad_query` `message` 不限 | `engine_matrix.norm()` 归一化（忽略 message）+ `expected_exit()`；`f05/f06` 覆盖 0/2 | 一致（见 N7） |
| F5 | 回归/旧导出 | `scan_rows_csv` 仍存在且正确：合法行按文件顺序回调、字段 `order_id,store_code,region,category_code,channel,month,net_minor,quantity`、坏数据零回调且 Err 为 `qimu-error/v1`、reset 后可复用 | `verifier/scan_rows_check.mjs`（本轮新增，`SCAN_ROWS_OK checks=8`） | 一致 |
| F6 | 回归/分块协议 | `query_begin/query_step/query_cancel`：真分块、结果=一次性 `query()`、cached 路径 `cached=true` 一步完成、cancel 丢弃且不泄漏报告、新 begin 顶替未完成 run、reset 后干净报错 | `verifier/chunked_protocol_check.mjs`（本轮新增，`PROTO_OK checks=9`） | 一致 |
| F7 | 正确性/独立 oracle | oracle 为 Python 标准库重写，不读取 `solution/` 输出、不硬编码 36 万行答案；比较前归一化；三实现（ref CLI/ref WASM/alt_b）对照 | `verifier/oracle.py` 全量 grep：无 `solution/`、无 360000 硬编码；`engine_matrix.run_matrix` | 一致（见 N1/N8） |
| F8 | 正确性/alt_b 独立 | `alt_b` 为纯 JS 行式 Map 聚合，独立于 Rust 参考解 | `verification/alt_b/cli.mjs`（322 行，与 Rust 无共享代码） | 一致 |
| F9 | 回归/导出 | 导出 CSV 与报告逐单元格一致（表头 `dimensions+net_minor,quantity,orders,line_count`，同序） | `check_export`（5 例 × 2 引擎）+ UI 用例 3 | 一致 |
| P1 | 性能 | 首查≥8×、切维≥15×、参考解 `load_csv`≤3000 ms；同机同数据、预热 1 次、交错 7 次取中位数；基线 SHA-256 锁定且阈值不可篡改 | `bench.mjs` + `perf-contract.json` + `baseline/SHA256SUMS` + `guard_check.py` + m8 | 一致（见 N5） |
| P2 | 性能 | 每次迭代两引擎报告一致，不靠改慢基线/改阈值达标 | `bench.mjs` `canon` 比对；`guard_check.py` `EXPECTED` 硬编码 + 交叉核对 | 一致 |
| U1 | 交互 | 上传/载入状态、默认透视与合计 | UI 用例 1 | 一致 |
| U2 | 交互 | 多选筛选（同维 OR/跨维 AND）与 TopN；BOM+CRLF 夹具 | UI 用例 2 | 一致 |
| U3 | 交互 | TopN 并列按 keys 升序；导出下载文件=表 | UI 用例 3 | 一致 |
| U4 | 交互 | 坏行显示行号/错误码，错误不覆盖/不静默 | UI 用例 4 | 一致 |
| U5 | 交互 | 36 万行取消：cancel 可用、进度可见、取消后显示「已取消」且无结果行，再跑完成与 CLI 一致 | UI 用例 5（重查询 + 等 cancel enabled/进度可见 + 点击 + 必须 `已取消`；先完成则刷新重试，最多 5 次） | 一致 |
| U6 | 交互 | 旧查询/被顶替查询的结果不得覆盖新查询 | UI 用例 6（A 运行中切换到 B，最终表 = B 的 CLI 结果、表头 6 列） | 一致（见 N3） |
| R1 | 复现/完整性 | 干净重建 + 两次一致（`scripts/verify.sh`）；包/来源清单一致 | `verify.sh`、`check_package.py`、`check_provenance.py` | 部分（见 N2/N9） |

## 3. 对照发现（逐项）

- **oracle 与契约逐条对照（读码 + 实跑）**：`parse_dims`（非空三表、code 唯一、contract=必须 qimu-dims/v1）✓；`parse_csv`（UTF-8 解码失败→`bad_header`、BOM 剥离、`csv.reader` 记录起始物理行 = `prev_line+1`、空记录跳过、列数≠7→`E_FIELDS`、`order_id` 空/长度>64/含 U+0000–U+001F→`E_ORDER_ID`、store/category/channel/month/net/quantity 顺序 ✓；`INT_RE ^-?[0-9]{1,10}$` + `abs≤1e9` ✓，`-0`→0 ✓）；`normalize_query`（contract、group_by 非空无重复、未知维度、filters 字符串数组、order_by、direction 需 order_by、top_n 1..1e6 需 order_by、direction 默认 desc）✓；`make_report`（AND/OR、空集=无匹配、COUNT DISTINCT、totals 覆盖全量、truncated=groups_total>len(rows)、keys 逐元素 Unicode 标量比较、指标相同 keys 升序、TopN 硬截断、report 字段）✓；`export_rows` 表头/单元格 ✓。
- **oracle 不读 reference、不硬编码**：`oracle.py` 仅导入标准库（csv/io/json/re/sys/functools）；`grep` 无 `solution`、无 360000/硬编码答案。`engine_matrix.run_matrix` 归一化后逐字段比较并同时核对退出码。
- **f05/f03 语义**：oracle 对 `f05_bad_rows_mixed.csv` 给出 13 条 `bad_rows`，与 `verifier/fixtures/f05_expected_bad_rows.json` 完全相等（行号 3,4,5,7,8,9,11,12,13,15,16,17,20）；`f03_quoted_newlines.csv` 按契约是 `bad_rows`（11 条 `E_ORDER_ID`，行号 6,9,13,18,20,26,28,33,37,40,42，且引号内换行后物理行号仍正确），不是合法数据，与设计意图一致。
- **独立探针（复核者自造输入，三实现对照）**：`order_id` 64 个 CJK 字符 / 64 个 emoji / 65 个 ASCII / 64 ASCII+空格 → oracle、ref CLI、alt_b 一致（仅 65 字符与带尾空格报 `E_ORDER_ID`，第 3/5/6 行）；阿拉伯数字 `١٠`/`+10`/`0e1`/`00000000010` → 一致报 `E_NET_MINOR`；`01`、`-0` 合法。
- **性能基线锁定**：`SHA256SUMS` 4 行对 `pivot_wasm.js`/`pivot_wasm_bg.wasm` 等逐一校验，`perf-contract.json.baseline_wasm_sha256` 与 `guard_check.EXPECTED` 交叉核对（阈值 8/15/7/1/360000/12942/3000 硬编码），m8 篡改基线字节 + 改阈值均被拒。
- **UI cancel 竞态修复**：用例 5 先切重查询（5 维无 TopN）、`await expect(cancel).toBeEnabled` + 进度可见 + `计算中…` 才点击，`已取消` 必须真实出现且结果行 0；本机实测三次 6/6 稳定（含 `--repeat-each=2` 12/12）。用例 6 对 A→B 顶替做最终表比对。
- **变异体**：m1 漏行 / m2 重复计数 / m3 并列序 / m4 退款截零 / m5 旧缓存 / m6 导出不一致 / m7 硬编码（被随机 hidden 击杀）/ m8 篡改基线阈值，均被正确击杀。

## 4. 实跑记录（复核者亲自执行，真实 EXIT 与关键输出）

环境：Windows 10 + Git Bash（`E:/Git/bin/bash.exe`）；Rust 1.83.0；wasm-pack 0.13.1；Node 22.22.2；Python 3.11.9；Playwright 1.49.1 Chromium。干净 clone：`delivery/work/21955/independent-review-clean`。

### 4.1 基线 `4e3e4e3`（clone 时的 HEAD）

| 命令 | EXIT | 关键输出 |
| --- | --- | --- |
| `bash scripts/build.sh`（干净构建） | 0 | `[build] done` |
| `bash verifier/run.sh` | 0 | `GUARDS_OK`；`SUITE fixtures=10 queries=17 hidden_seed=100294922`；`ENGINE ref_cli/ref_wasm/alt_b PASS cases=170`；`EXPORT ref_cli/alt_b PASS checks=5`；`BENCH rows=360000 iterations=7 warmup=1`，first 3211.46→69.54 ms **46.18×**，switch 2759.45→32.69 ms **84.42×**，load 765.71 ms；`6 passed`、`UI_OK`、`VERIFIER_OK` |
| `bash verifier/run_mutants.sh` | 0 | `MUTANTS_KILLED 8/8`（m1..m8 逐个 KILLED；m7 由 `hidden_valid/q02` 击杀；m8 篡改基线与阈值均被拒） |
| `node verifier/scan_rows_check.mjs` | 0 | `SCAN_ROWS_OK checks=8 failed=0`（从作者工作副本复制到 clone 执行） |
| `node verifier/chunked_protocol_check.mjs` | 0 | `PROTO_OK checks=9 failed=0`（同上） |
| `python tools/check_package.py` | 0（恢复被 run.sh 覆写的日志后） | `PACKAGE_OK listed=110 required=32` |
| `python tools/check_provenance.py` | 0（同上） | `PROVENANCE_OK files=110` |
| `bash verifier/ui/run_ui.sh`（复跑 2） | 0 | `6 passed`、`UI_OK` |
| `npx playwright test --repeat-each=2` | 0 | `12 passed` |

### 4.2 新远端 `289797da00592ca28998d0f68a612cfded00b72c`（v2）

| 命令 | EXIT | 关键输出 |
| --- | --- | --- |
| `git ls-remote`（GitHub REST API 回读） | — | `289797da00592ca28998d0f68a612cfded00b72c refs/heads/main`；codeload tar.gz HTTP 200；115 文件与作者工作副本逐文件哈希一致 |
| `bash verifier/run.sh` | 0 | `GUARDS_OK`；`SUITE fixtures=10 queries=17 hidden_seed=875036004`；`ENGINE ref_cli/ref_wasm/alt_b PASS cases=170`；`EXPORT ref_cli/alt_b PASS checks=5`；`SCAN_ROWS_OK checks=8 failed=0`；`PROTO_OK checks=9 failed=0`；first 2308.96→40.65 ms **56.80×**，switch 2153.99→21.37 ms **100.79×**，load 578.02 ms；`6 passed`、`UI_OK`、`VERIFIER_OK` |
| `bash verifier/run_mutants.sh` | 0 | `MUTANTS_KILLED 8/8` |
| `python tools/check_package.py`（新 clone 未撰写复核报告时） | 1 | `PACKAGE_ERROR manifest lists missing file: verifier/INDEPENDENT-REVIEW.md`（预期：MANIFEST 含占位文件哈希 `def8b2c5…`，撰写/替换本报告后需由作者重算） |
| `python tools/check_provenance.py`（同上） | 1 | `PROVENANCE_ERROR provenance lists missing file: verifier/INDEPENDENT-REVIEW.md`（同上） |

## 5. 发现与处理

- **N1（非阻断，建议）**：`oracle_suite.py` 的 170 例中全部 `bad_query`/`bad_dims`/`io` 路径只经 `qimu-error/v1` 的 `norm()` 比较，未覆盖退出码 3/4/5 的端到端用例；`engine_matrix` 的 `expected_exit` 已实现映射，但 17 个查询均为合法查询（退出码 0 或 2）。复核者手动验证 ref CLI：`--query-json '{"group_by":["bogus"]}'` → EXIT 3、`bad_query`；不存在的 dims/csv → EXIT 5、`io`；`--version` → `report/v1` EXIT 0。行为正确，属覆盖建议。
- **N2（非阻断，已实测解释）**：`verifier/run.sh`/`run_mutants.sh` 会把 `verification/logs/verifier_run.log`、`run_mutants.log` 覆写为 `tee` 输出（CRLF），导致随后在 Windows 上 `check_package.py`/`check_provenance.py` 报这两份日志 hash 不一致；执行 `git checkout -- verification/logs/verifier_run.log verification/logs/run_mutants.log` 后即恢复 `PACKAGE_OK listed=110 required=32` / `PROVENANCE_OK files=110`（基线 commit 下实测）。v2 新增的 `verifier/INDEPENDENT-REVIEW.md` 被写入 `MANIFEST.md`/`PROVENANCE.md`（占位哈希 `def8b2c5…`）：本报告落盘后其哈希改变，作者需按正常流程重算 manifest/provenance 并复跑两项检查。
- **N3（非阻断，低概率）**：UI 用例 6 `expect(await page.locator('thead th').count()).toBe(6)` 隐式依赖默认维度为 `region+category`（表头 4 指标 + 2 维 = 6 列）；契约 §7.2 允许任意非空子集作默认值，若参考解改默认维度该断言会误报。当前参考解默认 `region, category`，实测通过。
- **N4（非阻断，建议）**：`scan_rows_check.mjs` 的 `PROTO`/`SCAN` 新检查只验参考 WASM 的 `build/wasm-ref-node`，且 `scan_rows_check` 依赖参考解声明了 `scan_rows_csv`（契约要求保留）；若提交版 WASM 丢失该导出，`verifier/run.sh` 会在 [1.5/4] 阶段失败——这正是所需回归保护，已实测 `SCAN_ROWS_OK`。
- **N5（非阻断，已实测解释）**：`bench.mjs` 的 `load_csv` 预算只测参考解（`rl <= perf.max_load_ms`），未测基线 load；基线 load 在 `base` 每次迭代均为 0 ms（`runOnce` 不对 base 计时），基线代价体现在 first/switch 的冷/热查询中——与契约「首查/切维相对原版」一致。
- **N6（非阻断，Windows 口径）**：`scripts/verify.sh` 只比较 `wasm_sha256` 与 golden digest，PE timestamp 字节不比较（脚本注释已如实说明）；本次未执行 `scripts/verify.sh`（两次全新构建约 10 分钟，时间预算内已完成 2 个 commit 的完整 verifier + 变异体 + UI 复跑），如实记录**未执行**。
- **N7（非阻断，信息）**：`bad_query` 的 `message` 文案未纳入比较（契约允许）；`f05` 已覆盖 `E_FIELDS/E_ORDER_ID/E_STORE/E_CATEGORY/E_CHANNEL/E_MONTH/E_NET_MINOR/E_QUANTITY` 8 种行错误码，`f06` 覆盖 `bad_header`。
- **N8（非阻断，信息）**：`oracle.py` 的 `len(order_id) > 64` 为 Python 码点计数；复核者自造探针验证 64/65 CJK 与 emoji 在 oracle、ref CLI（Rust）与 alt_b（JS `[...orderId].length`）三处语义一致，未发现分歧。
- **N9（非阻断，已证实未申报上游差异）**：`engine_matrix.py:87-111` `make_hidden_bad` 仅构造 6 种坏行形态（`E_STORE`×2、`E_MONTH`、`E_NET_MINOR`、`E_FIELDS` 两种），不含 `E_ORDER_ID/E_CATEGORY/E_CHANNEL/E_QUANTITY` 的 hidden 形态；固定夹具 `f05` 已覆盖全部 8 种错误码。
- **N10（阻断前需处理，仅流程）**：v2 远端 `MANIFEST.md`/`PROVENANCE.md` 把 `verifier/INDEPENDENT-REVIEW.md` 登记为占位文件哈希。作者据本报告替换该文件后必须重算 `MANIFEST`/`PROVENANCE`（`python tools/make_manifest.py` 等）并复跑 `check_package.py`、`check_provenance.py`，否则公开仓库提交后这两项检查为 FAIL。
- **未发现**：oracle 与契约不一致、错误码/行号/并列排序/空数组/整数分语义偏差；未发现基线可被无痕篡改（m8 已验）；未发现 UI 取消竞态复现（三次 6/6，12/12 repeat）；未发现 verifier 读取 reference 或硬编码 36 万行答案。

## 6. AC3 四类结论

- **功能**：PASS。oracle 按契约逐条实现；10 个 CSV（7 固定 + 3 随机 hidden）×17 查询 × 3 实现（ref CLI / ref WASM / alt_b）= 170×3 全 PASS（两 commit 各自复跑）；`f05_expected_bad_rows.json` 与 oracle 输出逐项相等；`f03` 按契约判 `bad_rows`（`E_ORDER_ID`）且行号正确。
- **回归/正确性**：PASS。`scan_rows_check.mjs`（`SCAN_ROWS_OK checks=8`）覆盖旧导出 `scan_rows_csv` 的字段、回调数量、坏数据零回调与 `qimu-error/v1`、reset 后复用；`chunked_protocol_check.mjs`（`PROTO_OK checks=9`）覆盖 `query_begin/query_step/query_cancel` 协议；oracle 为 Python 独立实现，不读 reference、不硬编码答案；alt_b 为独立 JS 实现；导出与表一致（5×2）。待确认的流程项：MANIFEST/PROVENANCE 需在落盘本报告后重算（N10）。
- **性能**：PASS。基线 SHA-256 锁定 + 阈值硬编码 + 交叉核对 + m8 篡改被拒；同进程交错 7 次、预热 1 次；基线 46.18×/84.42×（4e3e4e3）与 56.80×/100.79×（289797da），load 765.71 ms / 578.02 ms，均达标；每次迭代两引擎报告一致。
- **交互**：PASS。Playwright 6 用例覆盖上传/默认透视/合计、BOM+CRLF 多选筛选与 TopN、TopN 并列+导出等于表、坏行行号展示、36 万行取消（重查询 + 等 cancel enabled/进度可见 + 必须「已取消」且无结果行 + 再跑完成与 CLI 一致）、旧查询不得覆盖新查询；三个 commit 复跑 6/6 稳定，`--repeat-each=2` 12/12。

## 7. 未覆盖 / 限制（如实）

1. 未实际 `docker build`（Dockerfile 固定了 digest/版本，本机 Windows 实跑）；Docker 内 Node 20 与本地 Node 22 的差异未实测。
2. `alt_b`（`verification/alt_b/cli.mjs`）只参与功能矩阵与导出，不跑性能/页面。
3. 未执行 `bash scripts/verify.sh`（两次全新构建 ~10 分钟）；只执行了 `scripts/build.sh` 干净构建 + 两次 `verifier/run.sh`（不同 hidden_seed）。
4. 本报告由**独立 AI 代理**出具，非人类工程师签字；按 AC3 原话「由工程师独立设计复核」，如买方坚持人类工程师签字，此条仍需人类工程师本人确认。
5. `git` 传输通道在本时段不可达，`289797da` 通过 codeload 归档获取并逐文件哈希核对；该 commit 未在我的 clone 中以原始 `git clone` 取得（clone 基线为 `4e3e4e3`）。
6. 本复核不修改 `verifier/` 中任何检查逻辑，不涉及平台提交/PATCH/withdraw；仅撰写本报告文件。

## 8. 最终判定

**PASS-WITH-NOTES**（AC3 四类检查全部通过、实跑可复现；存在 N1–N10 非阻断性建议/流程项，其中 N10 需作者在替换本报告后重算 MANIFEST/PROVENANCE 并复跑两项检查；N6 如实记录未执行 `scripts/verify.sh`）。

— 复核者：独立 AI 代理 `independent-review-21955`（非参考解作者、非 oracle 作者、非人类工程师）；无人类签名。
