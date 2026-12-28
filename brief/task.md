# 栖木便利 · 浏览器本地 Rust + WASM 销售透视引擎性能优化

> 出题包 qimu-pivot-wasm · 难度：中等 · 技术栈：Rust 1.83 + WebAssembly + TypeScript/JavaScript + React/Vite

本次交付四部分：**任务说明（本文与 `query-contract.md`）**、**初始 workspace（`workspace/`）**、**参考解（`solution/`）**、**verifier（`verifier/`，含独立 oracle、黄金矩阵与变异体）**。

## 1. 背景

「栖木便利」是一家虚构的连锁便利店品牌（12 家门店、4 个区域、5 个品类、3 个销售渠道）。
门店经理需要把营业明细 CSV 拉到浏览器本地，按区域/门店、品类、月份、渠道透视
净额（整数「分」）、数量与去重订单数，用于对账和选品复盘。数据不出浏览器。

初始 workspace 里已经有一套**结果正确但很慢**的实现：

- `pivot-core`：CSV 解析、行校验、聚合（整数分口径、COUNT(DISTINCT order_id)、TopN 并列按维度码升序）。
- `pivot-cli`：旧原生 CLI，输出 `qimu-report/v1` JSON，下游对账脚本依赖它。
- `pivot-wasm`：wasm-bindgen 导出，供 Web 页面调用。
- `web/`：React + Vite 页面，Worker 中调用 WASM，上传 CSV、选维度/筛选、出表。
- `tools/gen_sales.py`：确定性合成数据生成器（`--seed 12942` 生成 36 万行）。

慢在哪里（打开 `workspace/web/src/engine/aggregate.js` 与 `workspace/crates/pivot-wasm/src/lib.rs` 即可确认）：

1. 每次查询都调用 `scan_rows_csv` 把整份 CSV **重新解析、重新校验**一遍；
2. 逐行把行对象序列化成 JSON 字符串跨 WASM 边界交给 JS，JS 再 `JSON.parse`；
3. JS 里用字符串拼接的维度键重建 `Map` 聚合，每次查询新建 `Set` 统计去重订单；
4. 页面不能取消长查询，旧查询的结果回调也没有任何保护，可能覆盖新查询的结果。

36 万行数据下，载入后第一次查询和每次切换维度都要数秒，页面长时间无响应、无进度、无法取消。

## 2. 目标

在不改变**对外契约**的前提下，把引擎优化到可交互：

- 消除每次查询的重复解析：数据载入时一次解析并建立紧凑索引（列式缓冲、字典编码、位图等均可，内部布局不限）。
- 消除逐行跨 WASM 边界的 JSON 拷贝：查询在 Rust 侧完成聚合，只把最终报告 JSON 返回。
- 复用过滤结果与查询结果（按查询键缓存），切换维度/筛选时不要重扫全表做重复工作。
- Worker 分块执行并上报进度；支持取消；切换查询时旧结果不得覆盖新结果。
- 保持所有功能语义：整数分、负数退款、去重订单、多选筛选、TopN 并列序、坏行报行号、CSV 导出。

对外必须保持的契约（详见 `query-contract.md`）：

| 契约 | 位置 |
| --- | --- |
| 原生 CLI 输出 `qimu-report/v1` | `workspace/crates/pivot-cli`（参数与输出见契约第 5 节） |
| WASM 导出 | `contract_version / load_dims / load_csv / query / reset`，并保留 `scan_rows_csv`；优化版新增 `query_begin / query_step / query_cancel` 供分块与取消 |
| 报告 JSON | `qimu-report/v1`：`rows[].keys / net_minor / quantity / orders / line_count`、`totals`、`matched_rows`、`groups_total`、`truncated` 等 |
| 页面行为 | 上传、载入、维度与筛选多选、TopN、运行、进度、取消、导出 CSV，且导出与表一致 |

**允许**：任意内部数据结构与算法、任意新增内部模块、给 WASM 增加新导出、改页面内部实现（React 组件结构、Worker 协议）。
**不允许**：改坏 CLI 输出、改坏报告口径、删除 `scan_rows_csv` 导出、修改测试夹具/verifier/基线产物、把 36 万行样例的答案写死。

## 3. 验收与评分

- `verifier/run.sh`（在题包根目录执行）必须输出 `VERIFIER_OK`：Python 独立 oracle 与参考解 CLI、
  参考解 WASM（Node 适配层）、另一套独立实现 `verification/alt_b` 全量对拍通过；页面交互测试通过；性能达标。
- `verifier/run_mutants.sh` 必须输出 `MUTANTS_KILLED 8/8`：8 个错误变体（漏行、重复计数、并列序错、
  退款截零、缓存旧结果、导出与表不一致、硬编码样例、篡改基线/阈值）都要被 verifier 判 FAIL。
- `bash scripts/verify.sh` 必须输出 `REPRODUCIBLE`：干净构建后重复执行得到一致的黄金输出摘要。
- 性能契约（同机、同 36 万行数据、预热后交错 7 次取中位数，相对 SHA-256 锁定的原版只读 WASM）：
  - **首查**（载入 dims 与 CSV 之后，对空缓存的第一次 `query`）**≥ 8 倍**加速；
  - **切维**（已载入后换 group_by/filters/top_n 的第二次 `query`）**≥ 15 倍**加速；
  - 参考解载入（建索引）耗时中位数 ≤ 3000 ms。
- 不允许通过改慢/替换基线、改阈值、改 oracle 来“达标”；基线以 `verifier/baseline/SHA256SUMS` 锁定。

## 4. 初始 workspace 怎么跑

```bash
cd workspace
cargo test -p pivot-core            # 初始实现自带少量单元测试，全部通过
cargo run -p pivot-cli -- --csv data/sample_sales_1200.csv --dims data/dims.json --query ../verifier/fixtures/queries/q01.json
python tools/gen_sales.py --seed 12942 --rows 360000 --out build/sales_360k.csv
```

Web 预览、WASM 构建与完整 verifier 命令见题包根 `README.md`。

## 5. 提交要求

- 提交完整改动后的 `workspace/`（含新增源码、测试、页面）；锁文件 `Cargo.lock` 与 `package-lock.json` 一并提交。
- 参考实现放在 `solution/`（补丁 + 完整源码），但**评分只看公共接口的输出、交互与计时**，
  不比对源码结构；另一套内部布局完全不同的正确实现也必须能通过。
- 说明你的数据布局、缓存键、取消机制与验证命令；列出实测的性能数字（主机、数据、迭代方式）。
