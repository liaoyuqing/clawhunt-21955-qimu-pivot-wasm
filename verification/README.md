# verification — 证据索引（全部为真实运行输出）

本目录只存放本次交付在本机真实执行产生的结果或固定的证据说明；没有手写“预期日志”。重跑 `bash verifier/run.sh`、`bash verifier/run_mutants.sh`、`bash scripts/verify.sh` 会刷新对应日志。

| 文件 | 产生命令 | 证明什么 |
| --- | --- | --- |
| `logs/verifier_run.log` | `bash verifier/run.sh` | 门禁（GUARDS_OK）→ 功能黄金矩阵（10 个 CSV × 17 查询：参考 CLI / 参考 WASM / alt_b 各 170 例 PASS，导出 5/5 × 2）→ 旧导出 `scan_rows_csv` 回归（`SCAN_ROWS_OK checks=8`）、分块协议（`PROTO_OK checks=9`）与 CLI 退出码（`CLI_EXIT_OK checks=14`）→ 性能（PERF_OK 及实测数字）→ 页面 6/6 通过 → 末行 `VERIFIER_OK` |
| `logs/run_mutants.log` | `bash verifier/run_mutants.sh` | 8 个错误实现/篡改逐个 KILLED，末行 `MUTANTS_KILLED 8/8` |
| `logs/repro_verifier.log` | `bash scripts/verify.sh` | 两次全新构建的 wasm SHA-256 与黄金输出摘要一致，末行 `REPRODUCIBLE` |
| `logs/repro_build_1.log`, `logs/repro_build_2.log` | `scripts/build.sh`（由 verify.sh 调用） | 两次构建的完整输出（cargo test、cargo build、wasm-pack、npm ci、vite build） |
| `logs/repro_digest_1.log`, `logs/repro_digest_2.log`, `logs/repro_hashes_1.txt`, `logs/repro_hashes_2.txt` | `verifier/golden_digest.py` | 固定 `HIDDEN_SEED=424242` 下参考 CLI 在 10 夹具 × 17 查询上的规范化输出摘要 |
| `ac-evidence.json` | 手工维护的索引 | AC1–AC5 与题包产物、证据文件、复核命令的机器可读对照 |
| `alt_b/cli.mjs` | 手写独立实现 | 另一套内部结构完全不同的正确实现（功能矩阵 170/170 通过；仅功能与导出，不跑性能/页面） |
| `verifier/scan_rows_check.mjs` | `node verifier/scan_rows_check.mjs` | 契约第 6 节旧导出 `scan_rows_csv` 的行为回归（7 夹具 + reset 后重载，`SCAN_ROWS_OK checks=8`） |
| `verifier/chunked_protocol_check.mjs` | `node verifier/chunked_protocol_check.mjs` | `query_begin/query_step/query_cancel` 协议语义（`PROTO_OK checks=9`） |
| `verifier/cli_exit_check.mjs` | `node verifier/cli_exit_check.mjs` | CLI 退出码 0/2/3/4/5 与错误信封端到端（`CLI_EXIT_OK checks=14`，N1 建议） |

说明：

- 日志中若出现临时目录路径（如 `qimu-suite-*`、`qimu-mutants-*`）为运行时路径，不影响结论。
- 36 万行数据不提交；`bash scripts/build.sh` 或 `verifier/run.sh` 会按固定 seed 重新生成到 `build/data/sales_360k.csv`。
- 页面测试没有截图需求：AC 不涉及视觉验收，交互结论以断言 + 文本日志给出；Playwright 的 list reporter 输出已在 `verifier_run.log` 中。
- 独立复核（AC3）报告见仓库 `verifier/INDEPENDENT-REVIEW.md`（独立 AI 代理 `independent-review-21955` 撰写，19672 字节，SHA-256 `bae9fd14…`，判定 PASS-WITH-NOTES；非人类工程师、无人类签名）；任务包在仓库外 `delivery/work/21955/INDEPENDENT-REVIEW-REQUEST.md`；作者自查不替代独立复核。
