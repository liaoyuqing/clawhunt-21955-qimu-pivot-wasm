# solution — 参考解

将 `solution/crates/`、`solution/web/` 覆盖到 `workspace/` 的对应位置即为提交版（`scripts/build.sh` 自动做同样的事，并装配 WASM 与 Web 构建）。

## 改了什么

| 文件 | 变化 |
| --- | --- |
| `crates/pivot-core/src/lib.rs` | 新增 `Index`（列式 + 字典）与 `Engine`；`execute_json` 改为建索引后查询；保留原有慢函数与全部公开类型/错误 payload |
| `crates/pivot-wasm/src/lib.rs` | 单例 `Engine`；保留 6 个既有导出，新增 `query_begin/query_step/query_cancel` |
| `crates/pivot-cli/src/main.rs` | 未改（继续调用 `execute_json`，行为/退出码不变） |
| `web/src/engine/pivot.js` | 新适配层：`query` 一次在 Rust 完成，只回传最终报告 JSON |
| `web/src/workers/pivot.worker.js` | `query_begin` → 每 512 行 `query_step` + `await setTimeout(0)` 让出事件循环（小分块提高取消响应性）；`cancel` 与新 `run` 通过 generation 终止旧循环 |
| `web/src/App.jsx` | 全量维度/筛选多选、TopN、进度、取消、导出、错误展示；`runIdRef` 丢弃过期回调 |
| `web/src/engine/rules.js` | 与 workspace 相同（复用 `reportToCsv` 与查询校验） |

## 核心设计

1. **一次解析建索引**：`load_csv` 时整表解析、校验；维度值字典编码为 u16（store/region/category/channel/month），订单号 intern 成 u32 id（`order_map`）。列存：5 个维度列、订单列、net/qty 两个 i64 列。
2. **过滤位图缓存**：每个 (维度, 排序后的筛选值集合) 生成 64-bit 位图并缓存，组合过滤只是对位图做 AND；空筛选数组得到全零位图。
3. **稠密分组**：分组数 = 各分组维度基数之积（最大 12×4×5×3×12=8640）；用混合进制 gid 直接索引 `net/qty/lines` 数组与每组的 `HashSet<u32>` 订单集合；最终只输出非空组。
4. **分块与取消**：`begin_run` 建立运行态与合并位图，`step_run(max_rows)` 每次推进物理行游标；`query_cancel` 丢弃运行态。Worker 在两次 step 之间 `setTimeout(0)`，使 cancel / 新 run 消息得以处理；generation 自增让被顶替的 run 自行终止且不写结果。
5. **结果缓存**：按查询 JSON 原文缓存报告字符串（LRU 上限 8）；`query_begin` 命中时 `cached=true`，一次 `query_step(0)` 立即返回。
6. **页面过期保护**：每次 run 分配新 id；`onmessage` 忽略 `id !== runIdRef.current` 的 progress / result / cancelled / error。

## 实测（本机 Windows，日志见 ../verification/logs/）

- 360k 行、查询 q01 首查：基线中位数 935.69 ms → 参考解 17.84 ms（52.46×）；
- 已载入后切维（q02）：820.42 ms → 9.63 ms（85.19×）；
- `load_csv` 建索引中位数 254.86 ms（预算 3000 ms）；
- 功能黄金矩阵参考 CLI / 参考 WASM / alt_b 各 153 例全过；8/8 变异体被杀；页面 6 项通过。

（重跑 `verifier/run.sh` 会用实测值刷新 `verification/logs/`。）
