# qimu 查询与报告契约（v1）

本契约是评测的唯一口径。实现可自由改变内部结构，但必须满足这里定义的全部可观察行为。

## 1. 输入

### 1.1 维表 dims.json

```json
{
  "contract": "qimu-dims/v1",
  "stores": [{"code": "S01", "name": "人民广场店", "region": "华东"}],
  "categories": [{"code": "C01", "name": "饮料"}],
  "channels": [{"code": "app", "name": "自有应用"}]
}
```
约束：三张表非空；code（以及 store 的 region）非空；同一张表内 code 唯一。
`contract` 字段若出现必须等于 `qimu-dims/v1`。违者报 `bad_dims`。

五个可用维度（字符串名固定）：

| 维度名 | 取值来源 |
| --- | --- |
| `store` | 行的 `store_code` |
| `region` | 行的 `store_code` 在 dims.stores 中对应的 `region` |
| `category` | 行的 `category_code` |
| `channel` | 行的 `channel` |
| `month` | 行的 `month`（`YYYY-MM`） |

### 1.2 销售明细 CSV

- 表头固定为一行、恰好 7 列、顺序固定：
  `order_id,store_code,category_code,channel,month,net_minor,quantity`
- 文件可为 UTF-8，允许开头有 BOM（EF BB BF，不计入任何字段）。
- 换行允许 LF 或 CRLF；最后一行可以没有换行。**空行**（记录中没有任何字符的行）跳过，不算坏行。
- 字段可用双引号包裹（RFC 4180）：引号内的逗号、换行、`""` 表示的字面引号均合法；
  未加引号的字段中不得出现双引号。引号不配对等语法问题计为坏行 `E_FIELDS`（行号为该记录起始的物理行号）。
- 行校验顺序（一条坏行只报它命中的第一个错误码）：

  | 顺序 | 条件 | 错误码 |
  | --- | --- | --- |
  | 1 | 列数 ≠ 7，或引号/UTF-8 语法错误 | `E_FIELDS` |
  | 2 | `order_id` 为空、含 U+0000–U+001F 控制字符、或长度 > 64 字符 | `E_ORDER_ID` |
  | 3 | `store_code` 不在 dims.stores | `E_STORE` |
  | 4 | `category_code` 不在 dims.categories | `E_CATEGORY` |
  | 5 | `channel` 不在 dims.channels | `E_CHANNEL` |
  | 6 | `month` 不匹配 `^[0-9]{4}-(0[1-9]|1[0-2])$` | `E_MONTH` |
  | 7 | `net_minor` 不是 `^-?[0-9]{1,10}$` 或绝对值 > 1 000 000 000 | `E_NET_MINOR` |
  | 8 | `quantity` 同上 | `E_QUANTITY` |

- **行号** = 该记录第一个字符所在的物理行号（从 1 起，表头为第 1 行，引号内换行也计入物理行）。
- 坏行：只要存在任何坏行，查询失败，payload 中按行号升序列出**全部**坏行 `{line, code}`。
- 完全相同的订单行允许重复（同一 `order_id` 多行是正常业务：一个订单多个商品/退款），不得去重行。

### 1.3 查询 JSON

```json
{
  "contract": "qimu-pivot-query/v1",
  "group_by": ["region", "category"],
  "filters": {"region": ["华东"], "channel": ["app", "mini"]},
  "top_n": 5,
  "order_by": "net_minor",
  "direction": "desc"
}
```

- `contract` 若出现必须等于 `qimu-pivot-query/v1`。未知字段忽略。
- `group_by`：非空、无重复、取值属于五个维度名。顺序即输出 `keys` 的顺序。
- `filters`：键属于五个维度名；值是与该维度**取值相等**的字符串数组。
  同一维度内多个值之间为 OR，不同维度之间为 AND。值为空数组表示“没有行能匹配”。
  筛选 `region` 时匹配由 store 推导出的区域。
- `order_by`：可选，取值 `net_minor` / `quantity` / `orders`；出现时按该指标排序。
- `direction`：仅在 `order_by` 出现时允许；`desc`（默认）或 `asc`。
- `top_n`：可选，必须与 `order_by` 同时出现；整数 1..1_000_000；按排序结果截取前 N 行。
- 无 `order_by` 时：按 `keys` 各元素升序排序（逐元素比较：Unicode 标量值 / UTF-8 字节序）。
- 有 `order_by` 时：先按指标排序（`desc` 降序 / `asc` 升序）；**指标相同按 `keys` 升序**（与 `direction` 无关）。
- TopN 是硬截断：并列占据第 N 位的组不会额外并入；`truncated = groups_total > 返回行数`。
- 查询非法报 `bad_query`（payload 的 `message` 文案不限）。

## 2. 语义

- 只统计通过筛选的行；每行贡献 `net_minor`（整数分，可为负）、`quantity`（整数件，可为负）、`1` 到 `line_count`。
- 每组 `orders` = 该组内 `order_id` 的**不同取值个数**（COUNT DISTINCT，整数）；同一订单多行只算一次。
- 合计 `totals` 覆盖**全部匹配行**（不受 TopN 截断影响）：`net_minor`、`quantity` 求和，
  `line_count` 为行数，`orders` 为全部匹配行的去重订单数（跨组合并去重）。
- `matched_rows` = 匹配行数；`groups_total` = 匹配行的分组数（截断前）。
- 单行 `|net_minor|`、`|quantity|` ≤ 1 000 000 000；数据规模 ≤ 1 000 000 行。此范围内所有合计在 ±10^15 内，
  可用 JS safe integer 精确表示。

## 3. 报告 JSON —— `qimu-report/v1`

成功查询返回一个 JSON 对象（字段顺序不限，比较时按语义）：

```json
{
  "contract": "qimu-report/v1",
  "dimensions": ["region", "category"],
  "rows": [
    {"keys": ["华东", "C01"], "net_minor": 128500, "quantity": 96, "orders": 41, "line_count": 57}
  ],
  "matched_rows": 1200,
  "groups_total": 20,
  "top_n": 5,
  "order_by": "net_minor",
  "direction": "desc",
  "totals": {"net_minor": 9342100, "quantity": 8120, "orders": 76431, "line_count": 1200},
  "truncated": true
}
```
- `dimensions` 等于查询的 `group_by`（顺序一致）。
- `top_n` / `order_by` 未设置时为 `null`；`direction` 未设置时为 `"desc"`（仅回显，无排序含义）。
- `rows` 按第 1.3 节规则排序/截断；没有匹配行时 `rows: []`、`totals` 全 0、`groups_total: 0`、`truncated: false`。
- 所有数值必须是 JSON 整数（不带小数点/指数）。

## 4. 错误 JSON —— `qimu-error/v1`

```json
{"contract": "qimu-error/v1", "error": "bad_rows", "bad_rows": [{"line": 12, "code": "E_MONTH"}], "message": "可选"}
```
错误类型：`bad_dims`、`bad_header`、`bad_rows`（必带按行号升序的 `bad_rows`）、`bad_query`、`io`（仅 CLI）。

CLI 退出码：成功 0；`bad_header`/`bad_rows` 2；`bad_query` 3；`bad_dims` 4；`io` 5。
失败时 stdout 只输出一行错误 JSON；成功时 stdout 只输出一行报告 JSON。诊断信息写 stderr（可为空）。

## 5. 原生 CLI（`report/v1`，必须保留）

```
pivot-cli --csv <path> --dims <path> (--query <query.json> | --query-json <json>)
pivot-cli --version        # 输出 report/v1
```
输出与退出码见第 3、4 节。

## 6. WASM 导出（必须保留）

模块由 `workspace/crates/pivot-wasm` 构建（wasm-bindgen，包名 `pivot_wasm`）。

| 导出 | 签名 | 说明 |
| --- | --- | --- |
| `contract_version()` | `() -> String` | 固定返回 `qimu-pivot-wasm/v1` |
| `load_dims(dims_json)` | `(&str) -> Result<(), JsValue>` | 失败时 Err 为 `bad_dims` payload 字符串 |
| `load_csv(bytes)` | `(&[u8]) -> Result<u32, JsValue>` | 语法/表头错误可在此报 `bad_header`/`bad_dims`；返回已知合法行数（未知时 0）。坏行允许推迟到查询时报 |
| `query(query_json)` | `(&str) -> Result<String, JsValue>` | 一次算完；成功返回报告 JSON 字符串；失败 Err 为错误 payload 字符串（`bad_rows`/`bad_query`/...） |
| `reset()` | `() -> ()` | 清空已载入数据 |
| `scan_rows_csv(bytes, on_row)` | `(&[u8], &Function) -> Result<(), JsValue>` | 旧逐行接口：校验全部行后按文件顺序对每个合法行调用 `on_row(row_json_string)`；有坏行时 Err 为 `bad_rows` payload 且不调用任何回调。行 JSON 字段：`order_id, store_code, region, category_code, channel, month, net_minor, quantity` |

优化版**新增**（工作区初始版本没有）：

| 导出 | 签名 | 说明 |
| --- | --- | --- |
| `query_begin(query_json)` | `(&str) -> Result<String, JsValue>` | 开始一次可分块查询，返回 `{"total_rows": N, "matched_hint": ..., "cached": bool}` 的 JSON（字段至少含 `total_rows` 与 `cached`；cached=true 表示结果缓存命中，下一次 `query_step` 立即返回报告） |
| `query_step(max_rows)` | `(u32) -> Result<String, JsValue>` | 处理至多 `max_rows` 行（`0` 表示处理到结束）。未完成返回 `{"done": false, "scanned": n, "total_rows": N}`；完成返回 `{"done": true, "scanned": n, "total_rows": N, "report": {...}}` |
| `query_cancel()` | `() -> ()` | 丢弃当前分块查询状态，不产生错误 |

- 任何阶段的错误都用 `qimu-error/v1` payload 字符串作为 Err。
- `scan_rows_csv` 必须仍然正确（可用新索引实现，只需观察行为一致）。
- WASM 实例是单线程、单实例状态（thread_local）；在同一个 Worker 内串行使用。

## 7. 页面行为（reference web app）

`workspace/web` 是 React + Vite 应用，构建后由静态服务器提供。必须满足：

1. 选择本地 CSV 文件后载入，展示载入状态（行数或错误）。
2. 维度多选（5 个维度中任意非空子集）、筛选多选（5 个维度各自可多选，维度内 OR、维度间 AND）。
3. 可选 TopN（数字 + `order_by` + `direction`）。
4. 运行后在结果表中显示每组的 keys 与四项指标，以及合计；表格内容与导出 CSV 均须等于报告 JSON。
5. 运行时显示进度（已完成扫描行数 / 总行数），可随时取消；取消后不显示旧结果。
6. 任何时刻最多只有最新一次查询的结果能写入页面；旧查询（被取消或被新查询顶替）的回调不得覆盖新结果。
7. 导出 CSV：列为 `<group_by 维度名...>,net_minor,quantity,orders,line_count`，首行表头，每行一组，顺序与报告 `rows` 一致；UTF-8、LF；字段按 RFC 4180 需要时加引号。
8. 错误（坏行/坏表头/坏查询）在页面上可见，不静默吞掉。

页面上的 DOM 约定（自动化测试使用，提交时必须保留）：文件输入 `[data-testid="csv-file"]`，
载入状态 `[data-testid="load-status"]`，运行按钮 `[data-testid="run"]`，取消按钮 `[data-testid="cancel"]`，
进度 `[data-testid="progress"]`，查询状态 `[data-testid="query-status"]`，结果表 `[data-testid="result-table"]`，
数据行 `[data-testid="result-row"]`，导出按钮 `[data-testid="export"]`，错误 `[data-testid="error"]`，
合计 `[data-testid="totals"]`，维度复选框 `[data-testid="gb-<维度名>"]`，筛选复选框 `[data-testid="flt-<维度名>-<值>"]`，
TopN 复选框 `[data-testid="topn-enabled"]`、数字 `[data-testid="top-n"]`、`[data-testid="order-by"]`、`[data-testid="direction"]`。
