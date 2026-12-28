import React, { useEffect, useMemo, useRef, useState } from 'react';
import { reportToCsv } from './engine/rules.js';

const DIMS = ['store', 'region', 'category', 'channel', 'month'];
const MONTHS = [];
for (let y = 2024; y <= 2025; y++) for (let m = 1; m <= 12; m++) MONTHS.push(y + '-' + String(m).padStart(2, '0'));
const STEP_ROWS = 4096;

export default function App() {
  const workerRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [dims, setDims] = useState(null);
  const [loadStatus, setLoadStatus] = useState('尚未载入数据');
  const [loaded, setLoaded] = useState(false);
  const [groupBy, setGroupBy] = useState(['region', 'category']);
  const [filters, setFilters] = useState({});
  const [topNEnabled, setTopNEnabled] = useState(true);
  const [topN, setTopN] = useState(5);
  const [orderBy, setOrderBy] = useState('net_minor');
  const [direction, setDirection] = useState('desc');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null);
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState('空闲');
  const loadIdRef = useRef(0);
  const runIdRef = useRef(0);

  useEffect(() => {
    const worker = new Worker(new URL('./workers/pivot.worker.js', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onmessage = (ev) => {
      const msg = ev.data;
      if (msg.type === 'ready') setReady(true);
      else if (msg.type === 'fatal') { setError(msg.error); setStatus('错误：' + msg.error.error); }
      else if (msg.type === 'loaded' && msg.id === loadIdRef.current) {
        setLoaded(true);
        setLoadStatus(msg.rows > 0 ? '已载入 ' + msg.rows + ' 行' : '已载入（存在坏行或未统计行数）');
      } else if (msg.type === 'load_error' && msg.id === loadIdRef.current) {
        setLoaded(false);
        setError(msg.error);
        setLoadStatus('载入失败：' + msg.error.error);
      } else if (msg.id !== runIdRef.current) {
        // stale message from an older query: never touch the page
      } else if (msg.type === 'progress') {
        setProgress({ scanned: msg.scanned, total: msg.total });
      } else if (msg.type === 'result') {
        setReport(msg.report);
        setError(null);
        setRunning(false);
        setProgress(null);
        setStatus('完成');
      } else if (msg.type === 'cancelled') {
        setRunning(false);
        setProgress(null);
        setStatus('已取消');
      } else if (msg.type === 'error') {
        setError(msg.error);
        setRunning(false);
        setProgress(null);
        setStatus('错误：' + msg.error.error);
      }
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
    setLoaded(false);
    setStatus('载入中…');
    const id = ++loadIdRef.current;
    file.arrayBuffer().then((buf) => workerRef.current.postMessage({ type: 'load', id, bytes: buf }, [buf]));
  }

  function toggleGroup(d) {
    setGroupBy((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : cur.concat([d])));
  }
  function toggleFilter(dim, value) {
    setFilters((cur) => {
      const list = cur[dim] || [];
      const next = list.includes(value) ? list.filter((v) => v !== value) : list.concat([value]);
      return { ...cur, [dim]: next };
    });
  }

  function buildQuery() {
    const q = { contract: 'qimu-pivot-query/v1', group_by: groupBy };
    const f = {};
    for (const d of DIMS) if (filters[d] && filters[d].length) f[d] = filters[d];
    if (Object.keys(f).length) q.filters = f;
    if (topNEnabled) { q.top_n = Number(topN); q.order_by = orderBy; q.direction = direction; }
    return q;
  }

  function runQuery() {
    if (groupBy.length === 0) { setStatus('错误：bad_query'); setError({ error: 'bad_query', message: 'group_by must not be empty' }); return; }
    const id = ++runIdRef.current;
    setRunning(true);
    setError(null);
    setProgress({ scanned: 0, total: 0 });
    setStatus('计算中…');
    workerRef.current.postMessage({ type: 'run', id, queryJson: JSON.stringify(buildQuery()), stepRows: STEP_ROWS });
  }

  function cancelQuery() {
    workerRef.current.postMessage({ type: 'cancel', id: runIdRef.current });
  }

  function exportCsv() {
    if (!report) return;
    const csv = reportToCsv(report);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'qimu-pivot-report.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const options = useMemo(() => {
    if (!dims) return {};
    const regions = Array.from(new Set(dims.stores.map((s) => s.region)));
    return {
      store: dims.stores.map((s) => s.code),
      region: regions,
      category: dims.categories.map((c) => c.code),
      channel: dims.channels.map((c) => c.code),
      month: MONTHS,
    };
  }, [dims]);

  const pct = progress && progress.total > 0 ? Math.min(100, Math.round((progress.scanned / progress.total) * 100)) : 0;

  return (
    <div className="app">
      <h1>栖木便利 · 营业透视</h1>
      <div className="sub">Rust + WASM 本地分析 · 参考解：一次建索引、列式缓冲、过滤位图与查询缓存、Worker 分块可取消。</div>

      <div className="panel">
        <h2>1. 载入数据</h2>
        <input type="file" accept=".csv,text/csv" data-testid="csv-file" onChange={onFile} disabled={!ready} />
        <div className="status" data-testid="load-status">{ready ? loadStatus : '初始化中…'}</div>
      </div>

      <div className="panel">
        <h2>2. 查询条件</h2>
        <div className="row">
          <div className="group">
            <div className="label">分组维度（group_by）</div>
            {DIMS.map((d) => (
              <label className="check" key={d}>
                <input type="checkbox" data-testid={'gb-' + d} checked={groupBy.includes(d)} onChange={() => toggleGroup(d)} />{d}
              </label>
            ))}
          </div>
          {DIMS.map((d) => (
            <div className="group" key={d}>
              <div className="label">{d} 筛选（多选）</div>
              {(options[d] || []).map((v) => (
                <label className="check" key={v}>
                  <input type="checkbox" data-testid={'flt-' + d + '-' + v} checked={(filters[d] || []).includes(v)} onChange={() => toggleFilter(d, v)} />{v}
                </label>
              ))}
            </div>
          ))}
          <div className="group">
            <div className="label">TopN</div>
            <label className="check"><input type="checkbox" data-testid="topn-enabled" checked={topNEnabled} onChange={() => setTopNEnabled(!topNEnabled)} />启用</label>
            <input type="number" min="1" data-testid="top-n" value={topN} onChange={(e) => setTopN(e.target.value)} />
            <select data-testid="order-by" value={orderBy} onChange={(e) => setOrderBy(e.target.value)}>
              <option value="net_minor">net_minor</option>
              <option value="quantity">quantity</option>
              <option value="orders">orders</option>
            </select>
            <select data-testid="direction" value={direction} onChange={(e) => setDirection(e.target.value)}>
              <option value="desc">desc</option>
              <option value="asc">asc</option>
            </select>
          </div>
        </div>
        <div style={{ marginTop: 10, display: 'flex', gap: 8, alignItems: 'center' }}>
          <button data-testid="run" onClick={runQuery} disabled={!ready || !loaded || running || groupBy.length === 0}>运行查询</button>
          <button data-testid="cancel" className="secondary" onClick={cancelQuery} disabled={!running}>取消</button>
          <button data-testid="export" className="secondary" onClick={exportCsv} disabled={!report}>导出 CSV</button>
        </div>
        <div className="status" data-testid="query-status">{status}</div>
        <div className="bar" data-testid="progress" data-scanned={progress ? progress.scanned : 0} data-total={progress ? progress.total : 0} style={{ visibility: running ? 'visible' : 'hidden' }}>
          <div style={{ width: pct + '%' }} />
        </div>
        {running && progress && (
          <div className="status mono" data-testid="progress-text">已扫描 {progress.scanned} / {progress.total} 行</div>
        )}
        {error && (
          <div className="status error" data-testid="error">
            错误：{error.error}{error.message ? ' · ' + error.message : ''}
            {error.bad_rows && error.bad_rows.length > 0 && (
              <div className="mono">
                {error.bad_rows.slice(0, 30).map((b) => '第 ' + b.line + ' 行 ' + b.code).join('；')}
                {error.bad_rows.length > 30 ? ' …共 ' + error.bad_rows.length + ' 条' : ''}
              </div>
            )}
          </div>
        )}
      </div>

      {report && (
        <div className="panel">
          <h2>3. 结果</h2>
          <div className="totals mono" data-testid="totals">
            合计 net_minor={report.totals.net_minor} quantity={report.totals.quantity} orders={report.totals.orders} line_count={report.totals.line_count}
            {' '}· 匹配行 {report.matched_rows} · 分组 {report.groups_total}{report.truncated ? ' · 已截断' : ''}
          </div>
          <table data-testid="result-table">
            <thead>
              <tr>{report.dimensions.map((d) => <th key={d}>{d}</th>)}<th>net_minor</th><th>quantity</th><th>orders</th><th>line_count</th></tr>
            </thead>
            <tbody>
              {report.rows.map((row, i) => (
                <tr key={i} data-testid="result-row">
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
