# workspace — 初始慢速基线（给做题者的起点）

> 先读根目录 `../brief/task.md` 与 `../brief/query-contract.md`，以及三轮反馈 `../brief/feedback-r1.md` ~ `r3`。

## 结构

```
Cargo.toml / Cargo.lock / rust-toolchain.toml   Rust 1.83 工作区（3 个 crate）
crates/pivot-core/src/lib.rs                    CSV 解析与校验、查询校验、report/v1 聚合（慢：BTreeMap<String,_> + HashSet<String>，每次全量重解析）
crates/pivot-cli/src/main.rs                    原生 CLI（report/v1，退出码 0/2/3/4/5）
crates/pivot-wasm/src/lib.rs                    wasm-bindgen 导出：contract_version/load_dims/load_csv/query/reset/scan_rows_csv
web/                                            React 18 + Vite 5 页面；慢速 Worker 与 JS 聚合适配层
  src/engine/rules.js                           查询校验、报告整理、CSV 导出（可直接复用）
  src/engine/aggregate.js                       慢速适配层：每次 query 调 scan_rows_csv 并逐行 JSON.parse，JS Map/Set 聚合
  src/workers/pivot.worker.js                   同步 Worker：无进度、不能取消
  src/App.jsx                                   基础页面：上传、group_by、region/channel 多选、TopN、表格（无取消、无导出、无过期保护）
tools/gen_sales.py                              确定性合成数据：python tools/gen_sales.py --seed 12942 --rows 360000 --out build/sales_360k.csv
data/dims.json                                  维表（12 门店/4 区域/5 品类/3 渠道，全部虚构）
data/sample_sales_1200.csv                      1,200 行样例（seed 12942）
```

## 运行

```bash
cd workspace
cargo test -p pivot-core
cargo test
cargo build --release
./target/release/pivot-cli --csv data/sample_sales_1200.csv --dims data/dims.json --query ../verifier/fixtures/queries/q01.json
python tools/gen_sales.py --seed 12942 --rows 360000 --out build/sales_360k.csv
```

Windows 下二进制为 `target\\release\\pivot-cli.exe`。

## 已知慢点（也是要做的事）

1. `pivot-core::execute` / JS 适配层：**每次查询** `parse_rows` 整表（360k 行、每字段 String 分配）。
2. `scan_rows_csv`：每个合法行 `serde_json::to_string` 后跨 wasm-bindgen 调用 JS 回调（360k 次边界调用 + 360k 次 `JSON.parse`）。
3. JS 用 `keys.join('\u001f')` 的字符串键重建 `Map`，每查询新建 `Set` 统计去重订单。
4. Worker 同步计算，页面无进度、无取消、无导出；多个查询按顺序出结果，没有“只接受最新查询”的保护。

## 约束（不要破坏）

- `pivot-cli` 参数/输出/退出码、`qimu-report/v1` / `qimu-error/v1` 口径、`scan_rows_csv` 导出必须保持（见 query-contract.md §5/§6）。
- 不要修改 `../verifier/`（oracle、夹具、基线、变异体、阈值）——它们是判卷器；不要改慢/替换 `verifier/baseline`。
- 页面 DOM 约定见契约 §7（`data-testid`）。

## 提示

- 参考实现思路见 `../solution/README.md`，但评分只看公开输出/交互/计时，**任何满足契约的内部布局都可以**（`verification/alt_b` 就是一套纯 JS 行式实现，功能矩阵同样通过）。
- 性能门槛：360k 行下首查 ≥8×、已载入后切维 ≥15×（相对锁定的原版 WASM）；加载/建索引 ≤3000 ms。
