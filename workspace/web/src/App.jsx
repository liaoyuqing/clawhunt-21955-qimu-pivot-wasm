import React, { useEffect, useMemo, useRef, useState } from 'react';

const MONTHS = [];
for (let y = 2024; y <= 2025; y++) for (let m = 1; m <= 12; m++) MONTHS.push(y + '-' + String(m).padStart(2, '0'));

export default function App() {
  const workerRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [dims, setDims] = useState(null);
  const [loadStatus, setLoadStatus] = useState('尚未载入数据');
  const [groupBy, setGroupBy] = useState(['region', 'category']);
  const [filterRegion, setFilterRegion] = useState([]);
  const [filterChannel, setFilterChannel] = useState([]);
  const [topNEnabled, setTopNEnabled] = useState(true);
  const [topN, setTopN] = useState(5);
  const [orderBy, setOrderBy] = useState('net_minor');
  const [direction, setDirection] = useState('desc');
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const loadIdRef = useRef(0);
  const runIdRef = useRef(0);

  useEffect(() => {
    const worker = new Worker(new URL('./workers/pivot.worker.js', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onmessage = (ev) => {
      const msg = ev.data;
      if (msg.type === 'ready') setReady(true);
      else if (msg.type === 'loaded' && msg.id === loadIdRef.current) setLoadStatus('已载入（慢速基线：每次查询都会重新解析）');
      else if (msg.type === 'result') { setReport(msg.report); setRunning(false); }
      else if (msg.type === 'error') { setError(msg.error); setRunning(false); }
    };
    fetch(import.meta.env.BASE_URL + 'dims.json')
      .then((r) => r.json())
      .then((d) => { setDims(d); worker.postMessage({ type: 'init', dimsJson: JSON.stringify(d) }); })
      .catch((e) => setError({ error: 'bad_dims', message: String(e) }));
    return () => worker.terminate();
  }, []);

  function onFile(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setReport(null);
    setError(null);
    const id = ++loadIdRef.current;
    file.arrayBuffer().then((buf) => workerRef.current.postMessage({ type: 'load', id, bytes: buf }, [buf]));
  }

  function toggle(list, setList, value) {
    setList(list.includes(value) ? list.filter((v) => v !== value) : list.concat([value]));
  }

  function runQuery() {
    const id = ++runIdRef.current;
    const q = { contract: 'qimu-pivot-query/v1', group_by: groupBy };
    const filters = {};
    if (filterRegion.length) filters.region = filterRegion;
    if (filterChannel.length) filters.channel = filterChannel;
    if (Object.keys(filters).length) q.filters = filters;
    if (topNEnabled) { q.top_n = Number(topN); q.order_by = orderBy; q.direction = direction; }
    setRunning(true);
    setError(null);
    setReport(null);
    workerRef.current.postMessage({ type: 'run', id, queryJson: JSON.stringify(q) });
  }

  const regionOptions = useMemo(() => (dims ? Array.from(new Set(dims.stores.map((s) => s.region))) : []), [dims]);

  return (
    <div className="app">
      <h1>栖木便利 · 营业透视（初始慢速实现）</h1>
      <div className="sub">Rust + WASM 本地分析 · 初始 workspace：结果正确，但每次查询重新解析整表并逐行跨边界传 JSON。</div>

      <div className="panel">
        <h2>1. 载入数据</h2>
        <input type="file" accept=".csv,text/csv" onChange={onFile} />
        <div className="status">{ready ? loadStatus : '初始化中…'}</div>
      </div>

      <div className="panel">
        <h2>2. 查询条件</h2>
        <div className="row">
          <div className="group">
            <div className="label">分组维度（group_by）</div>
            {['store', 'region', 'category', 'channel', 'month'].map((d) => (
              <label className="check" key={d}>
                <input type="checkbox" checked={groupBy.includes(d)} onChange={() => toggle(groupBy, setGroupBy, d)} />{d}
              </label>
            ))}
          </div>
          <div className="group">
            <div className="label">区域筛选（多选）</div>
            {regionOptions.map((r) => (
              <label className="check" key={r}>
                <input type="checkbox" checked={filterRegion.includes(r)} onChange={() => toggle(filterRegion, setFilterRegion, r)} />{r}
              </label>
            ))}
          </div>
          <div className="group">
            <div className="label">渠道筛选（多选）</div>
            {dims && dims.channels.map((c) => (
              <label className="check" key={c.code}>
                <input type="checkbox" checked={filterChannel.includes(c.code)} onChange={() => toggle(filterChannel, setFilterChannel, c.code)} />{c.name}
              </label>
            ))}
          </div>
          <div className="group">
            <div className="label">TopN</div>
            <label className="check"><input type="checkbox" checked={topNEnabled} onChange={() => setTopNEnabled(!topNEnabled)} />启用</label>
            <input type="number" min="1" value={topN} onChange={(e) => setTopN(e.target.value)} />
            <select value={orderBy} onChange={(e) => setOrderBy(e.target.value)}>
              <option value="net_minor">net_minor</option>
              <option value="quantity">quantity</option>
              <option value="orders">orders</option>
            </select>
            <select value={direction} onChange={(e) => setDirection(e.target.value)}>
              <option value="desc">desc</option>
              <option value="asc">asc</option>
            </select>
          </div>
        </div>
        <div style={{ marginTop: 10 }}>
          <button onClick={runQuery} disabled={!ready || running || groupBy.length === 0}>{running ? '计算中…' : '运行查询'}</button>
        </div>
        {error && <div className="status error">错误：{error.error}{error.message ? ' · ' + error.message : ''}</div>}
      </div>

      {report && (
        <div className="panel">
          <h2>3. 结果</h2>
          <div className="totals mono">
            合计 net_minor={report.totals.net_minor} quantity={report.totals.quantity} orders={report.totals.orders} line_count={report.totals.line_count}
            {' '}· 匹配行 {report.matched_rows} · 分组 {report.groups_total}{report.truncated ? ' · 已截断' : ''}
          </div>
          <table>
            <thead>
              <tr>{report.dimensions.map((d) => <th key={d}>{d}</th>)}<th>net_minor</th><th>quantity</th><th>orders</th><th>line_count</th></tr>
            </thead>
            <tbody>
              {report.rows.map((row, i) => (
                <tr key={i}>
                  {row.keys.map((k, j) => <td key={j}>{k}</td>)}
                  <td>{row.net_minor}</td><td>{row.quantity}</td><td>{row.orders}</td><td>{row.line_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
