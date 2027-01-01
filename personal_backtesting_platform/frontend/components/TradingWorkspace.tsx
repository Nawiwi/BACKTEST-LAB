'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries, ColorType, createChart, type IChartApi, type ISeriesApi,
  type MouseEventParams, type Time, type UTCTimestamp,
} from 'lightweight-charts';

type Candle = { time: UTCTimestamp; open: number; high: number; low: number; close: number; volume?: number };
type Trade = { id: number; side: 'LONG' | 'SHORT'; entry: number; stop: number; target: number; entryTime: number; status: 'OPEN' | 'WIN' | 'LOSS'; exit?: number; exitTime?: number; pnl?: number };
type Tf = { label: string; seconds: number };
const TIMEFRAMES: Tf[] = [
  { label: '1m', seconds: 60 }, { label: '2m', seconds: 120 }, { label: '5m', seconds: 300 },
  { label: '15m', seconds: 900 }, { label: '30m', seconds: 1800 }, { label: '1H', seconds: 3600 },
  { label: '4H', seconds: 14400 }, { label: '1D', seconds: 86400 },
];
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
const money = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}`;

function aggregateCandles(source: Candle[], seconds: number): Candle[] {
  if (seconds === 60) return source;
  const groups = new Map<number, Candle>();
  for (const c of source) {
    const bucket = Math.floor(Number(c.time) / seconds) * seconds;
    const old = groups.get(bucket);
    if (!old) groups.set(bucket, { ...c, time: bucket as UTCTimestamp });
    else groups.set(bucket, { ...old, high: Math.max(old.high, c.high), low: Math.min(old.low, c.low), close: c.close, volume: (old.volume || 0) + (c.volume || 0) });
  }
  return [...groups.values()].sort((a, b) => Number(a.time) - Number(b.time));
}

export default function TradingWorkspace() {
  const chartHost = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeries = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const [sourceCandles, setSourceCandles] = useState<Candle[]>([]);
  const [timeframe, setTimeframe] = useState('1m');
  const [message, setMessage] = useState('Import historical candles to begin.');
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState('');
  const [replayIndex, setReplayIndex] = useState(0);
  const [replayOn, setReplayOn] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [replayMode, setReplayMode] = useState(false);
  const [crosshair, setCrosshair] = useState<Candle | null>(null);
  const [side, setSide] = useState<'LONG' | 'SHORT'>('LONG');
  const [stopPoints, setStopPoints] = useState('10');
  const [targetPoints, setTargetPoints] = useState('20');
  const [trades, setTrades] = useState<Trade[]>([]);
  const [nextTradeId, setNextTradeId] = useState(1);

  const selectedTf = TIMEFRAMES.find(t => t.label === timeframe) || TIMEFRAMES[0];
  const baseInterval = useMemo(() => {
    const diffs = sourceCandles.slice(1).map((c, i) => Number(c.time) - Number(sourceCandles[i].time)).filter(n => n > 0 && n < 7 * 86400).sort((a, b) => a - b);
    return diffs.length ? diffs[Math.floor(diffs.length / 2)] : 60;
  }, [sourceCandles]);
  const candles = useMemo(() => aggregateCandles(sourceCandles, selectedTf.seconds), [sourceCandles, selectedTf.seconds]);
  const visibleCandles = useMemo(() => replayMode && candles.length ? candles.slice(0, Math.max(1, replayIndex + 1)) : candles, [candles, replayMode, replayIndex]);
  const currentCandle = visibleCandles.length ? visibleCandles[visibleCandles.length - 1] : null;

  useEffect(() => {
    if (!chartHost.current) return;
    const chart = createChart(chartHost.current, {
      width: chartHost.current.clientWidth, height: 430,
      layout: { background: { type: ColorType.Solid, color: '#0d1420' }, textColor: '#aeb9c8', attributionLogo: false },
      grid: { vertLines: { color: '#182333' }, horzLines: { color: '#182333' } },
      rightPriceScale: { borderColor: '#263448' },
      timeScale: { borderColor: '#263448', timeVisible: true, secondsVisible: false, rightOffset: 5 },
      crosshair: { mode: 0, vertLine: { color: '#718096', labelBackgroundColor: '#344256' }, horzLine: { color: '#718096', labelBackgroundColor: '#344256' } },
      handleScroll: true, handleScale: true,
    });
    chartRef.current = chart;
    candleSeries.current = chart.addSeries(CandlestickSeries, {
      upColor: '#21b887', downColor: '#e35d6a', borderUpColor: '#21b887', borderDownColor: '#e35d6a', wickUpColor: '#21b887', wickDownColor: '#e35d6a',
    });
    chart.subscribeCrosshairMove((param: MouseEventParams<Time>) => {
      if (!param.time || !param.seriesData.size) { setCrosshair(null); return; }
      const datum = param.seriesData.get(candleSeries.current!) as (Candle | undefined);
      if (datum) setCrosshair(datum);
    });
    const resize = () => chart.applyOptions({ width: chartHost.current?.clientWidth ?? 800 });
    window.addEventListener('resize', resize);
    return () => { window.removeEventListener('resize', resize); chart.remove(); chartRef.current = null; candleSeries.current = null; };
  }, []);

  useEffect(() => {
    candleSeries.current?.setData(visibleCandles);
    if (chartRef.current && visibleCandles.length) chartRef.current.timeScale().fitContent();
  }, [visibleCandles]);

  useEffect(() => { setReplayOn(false); setReplayIndex(Math.max(0, candles.length - 1)); }, [timeframe, sourceCandles.length]);
  useEffect(() => {
    if (!replayOn || !replayMode) return;
    const timer = window.setInterval(() => setReplayIndex(i => {
      if (i >= candles.length - 1) { setReplayOn(false); return i; }
      return i + 1;
    }), Math.max(40, 700 / speed));
    return () => window.clearInterval(timer);
  }, [replayOn, replayMode, speed, candles.length]);

  // Resolve open simulated trades against each newly revealed candle. If both levels
  // are touched in one OHLC candle, stop-loss is assumed first (conservative fill rule).
  useEffect(() => {
    if (!replayMode || !currentCandle) return;
    setTrades(old => old.map(t => {
      if (t.status !== 'OPEN' || Number(currentCandle.time) <= t.entryTime) return t;
      const stopHit = t.side === 'LONG' ? currentCandle.low <= t.stop : currentCandle.high >= t.stop;
      const targetHit = t.side === 'LONG' ? currentCandle.high >= t.target : currentCandle.low <= t.target;
      if (!stopHit && !targetHit) return t;
      const exit = stopHit ? t.stop : t.target;
      const pnl = t.side === 'LONG' ? exit - t.entry : t.entry - exit;
      return { ...t, status: pnl >= 0 ? 'WIN' : 'LOSS', exit, exitTime: Number(currentCandle.time), pnl };
    }));
  }, [replayIndex, replayMode]);

  async function importCsv(file?: File) {
    if (!file) return;
    setBusy(true); setMessage('Importing and validating CSV…');
    const body = new FormData(); body.append('file', file);
    try {
      const response = await fetch(`${API}/api/import-csv`, { method: 'POST', body });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail || 'CSV import failed');
      const imported = payload.candles as Candle[];
      setSourceCandles(imported); setFileName(file.name); setReplayMode(false); setReplayOn(false);
      setReplayIndex(imported.length - 1); setTrades([]);
      setMessage(`Loaded ${payload.count.toLocaleString()} candles from ${file.name}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not connect to the local data service.');
    } finally { setBusy(false); }
  }

  const startReplay = useCallback(() => {
    if (candles.length < 2) { setMessage('Import at least two candles before starting replay.'); return; }
    setReplayMode(true); setReplayOn(false); setReplayIndex(0); setTrades([]); setMessage('Replay started from the first candle. Future candles are hidden.');
  }, [candles.length]);

  function placeTrade() {
    if (!currentCandle || !replayMode) { setMessage('Start replay and reveal a candle before placing a simulated trade.'); return; }
    const stopDist = Number(stopPoints), targetDist = Number(targetPoints);
    if (!(stopDist > 0 && targetDist > 0)) { setMessage('Stop and target distances must both be greater than zero.'); return; }
    const entry = currentCandle.close;
    const trade: Trade = { id: nextTradeId, side, entry, stop: side === 'LONG' ? entry - stopDist : entry + stopDist, target: side === 'LONG' ? entry + targetDist : entry - targetDist, entryTime: Number(currentCandle.time), status: 'OPEN' };
    setTrades(old => [trade, ...old]); setNextTradeId(id => id + 1); setMessage(`${side} simulated at ${entry.toFixed(2)}.`);
  }

  const closedTrades = trades.filter(t => t.status !== 'OPEN');
  const wins = closedTrades.filter(t => t.status === 'WIN').length;
  const totalPnl = closedTrades.reduce((sum, t) => sum + (t.pnl || 0), 0);
  const ohlc = crosshair || currentCandle;

  return (
    <main className="shell">
      <header className="topbar"><div className="brand">BACKTEST <span>LAB</span></div><div className="status">LOCAL WORKSPACE · HISTORICAL DATA</div></header>
      <div className="layout">
        <aside className="sidebar">
          <div className="navtitle">Workspace</div><div className="navitem active">▥ Chart & Replay</div><div className="navitem">◈ Strategy Tester <small>Coming next</small></div><div className="navitem">▤ Trade Journal <small>Coming next</small></div><div className="navitem">⌁ Analytics <small>Coming next</small></div>
          <div className="navtitle" style={{marginTop:28}}>Markets</div><div className="navitem active">NASDAQ · NQ / MNQ</div><div className="navitem">Crypto</div><div className="navitem">Forex</div><div className="navitem">US Stocks</div><div className="navitem">Gold</div>
          <div className="navtitle" style={{marginTop:28}}>Data source</div><div className="muted">CSV import · Historical</div>
        </aside>
        <section className="content">
          <div className="heading"><div><h1>Chart & Replay</h1><div className="sub">Historical charting and candle-by-candle simulation</div></div><div className="toolbar"><label className="filelabel">{busy ? 'Importing…' : 'Import CSV'}<input type="file" accept=".csv,text/csv" disabled={busy} onChange={e => importCsv(e.target.files?.[0])}/></label><button className="btn" onClick={() => {setSourceCandles([]);setFileName('');setReplayMode(false);setReplayOn(false);setTrades([]);setMessage('Chart cleared. Import another CSV file.');}}>Clear chart</button></div></div>
          <div className="panel chartpanel">
            <div className="panelhead"><div><div className="symbol">NASDAQ Futures <span className="muted">· {timeframe} · CSV / Historical</span></div><div className="muted">{fileName || 'No data loaded'} · {candles.length.toLocaleString()} candles</div></div><div className="ohlc">{ohlc ? <><span>O <b>{ohlc.open.toFixed(2)}</b></span><span>H <b>{ohlc.high.toFixed(2)}</b></span><span>L <b>{ohlc.low.toFixed(2)}</b></span><span>C <b>{ohlc.close.toFixed(2)}</b></span></> : <span>OHLC —</span>}</div></div>
            <div className="timeframes">{TIMEFRAMES.map(tf => <button key={tf.label} title={tf.seconds < baseInterval ? 'Your imported data is too coarse to create this timeframe.' : `Show ${tf.label} candles`} disabled={tf.seconds < baseInterval} className={`tf ${timeframe === tf.label ? 'selected' : ''}`} onClick={() => setTimeframe(tf.label)}>{tf.label}</button>)}</div>
            <div ref={chartHost} className="chart" />
            <div className={message.toLowerCase().includes('could not') || message.toLowerCase().includes('invalid') || message.toLowerCase().includes('must') ? 'error' : 'message'}>{message}</div>
          </div>
          <div className="panel replay-panel">
            <div className="section-title">Market replay <span className={`pill ${replayMode ? 'live' : ''}`}>{replayMode ? 'REPLAY MODE' : 'NOT STARTED'}</span></div>
            <div className="replay-buttons"><button className="btn" onClick={startReplay} disabled={candles.length < 2}>Restart replay</button><button className="btn" onClick={() => setReplayIndex(i => Math.max(0, i - 1))} disabled={!replayMode || replayIndex <= 0}>◀ Step back</button><button className="btn primary" onClick={() => { if (!replayMode) { setReplayMode(true); setReplayIndex(0); setTrades([]); setReplayOn(true); setMessage('Replay started. Future candles are hidden.'); } else setReplayOn(v => !v); }} disabled={candles.length < 2}>{replayOn ? 'Ⅱ Pause' : '▶ Play'}</button><button className="btn" onClick={() => setReplayIndex(i => Math.min(candles.length - 1, i + 1))} disabled={!replayMode || replayIndex >= candles.length - 1}>Step forward ▶</button><label className="speed-label">Speed <select value={speed} onChange={e => setSpeed(Number(e.target.value))}><option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option><option value={8}>8×</option></select></label></div>
            <input className="replay-range" type="range" min="0" max={Math.max(0, candles.length - 1)} value={replayMode ? replayIndex : Math.max(0, candles.length - 1)} disabled={!replayMode || !candles.length} onChange={e => {setReplayOn(false);setReplayIndex(Number(e.target.value));}} />
            <div className="range-labels"><span>{replayMode ? `${replayIndex + 1} / ${candles.length} candles revealed` : 'Start replay to hide future candles'}</span><span>{currentCandle ? new Date(Number(currentCandle.time) * 1000).toLocaleString() : '—'}</span></div>
          </div>
          <div className="panel trade-panel">
            <div className="section-title">Simulated trade ticket <span className="muted">Replay only · point-based distances</span></div>
            <div className="trade-controls"><div className="side-toggle"><button className={side === 'LONG' ? 'side-long active' : 'side-long'} onClick={() => setSide('LONG')}>Long</button><button className={side === 'SHORT' ? 'side-short active' : 'side-short'} onClick={() => setSide('SHORT')}>Short</button></div><label>Stop distance (points)<input type="number" min="0.01" step="0.25" value={stopPoints} onChange={e => setStopPoints(e.target.value)}/></label><label>Target distance (points)<input type="number" min="0.01" step="0.25" value={targetPoints} onChange={e => setTargetPoints(e.target.value)}/></label><button className="btn primary place-btn" onClick={placeTrade} disabled={!replayMode || !currentCandle}>Place simulated trade</button></div>
            <div className="trade-stats"><div><small>Trades</small><b>{trades.length}</b></div><div><small>Win rate</small><b>{closedTrades.length ? `${(wins / closedTrades.length * 100).toFixed(1)}%` : '—'}</b></div><div><small>Net points</small><b className={totalPnl >= 0 ? 'positive' : 'negative'}>{closedTrades.length ? money(totalPnl) : '—'}</b></div><div><small>Open</small><b>{trades.filter(t => t.status === 'OPEN').length}</b></div></div>
            <div className="table-wrap"><table><thead><tr><th>Side</th><th>Entry</th><th>Stop</th><th>Target</th><th>Status</th><th>Result (pts)</th></tr></thead><tbody>{trades.length ? trades.map(t => <tr key={t.id}><td className={t.side === 'LONG' ? 'positive' : 'negative'}>{t.side}</td><td>{t.entry.toFixed(2)}</td><td>{t.stop.toFixed(2)}</td><td>{t.target.toFixed(2)}</td><td>{t.status}</td><td>{t.pnl === undefined ? '—' : money(t.pnl)}</td></tr>) : <tr><td colSpan={6} className="empty">No simulated trades yet. Start replay to place one.</td></tr>}</tbody></table></div>
          </div>
          <div className="metrics"><div className="metric"><div className="metriclabel">Loaded candles</div><div className="metricvalue">{candles.length.toLocaleString()}</div></div><div className="metric"><div className="metriclabel">Selected timeframe</div><div className="metricvalue">{timeframe}</div></div><div className="metric"><div className="metriclabel">Trades taken</div><div className="metricvalue">{trades.length}</div></div><div className="metric"><div className="metriclabel">Win rate</div><div className="metricvalue">{closedTrades.length ? `${(wins / closedTrades.length * 100).toFixed(1)}%` : '—'}</div></div></div>
          <div className="muted footnote">Research and simulation only. No live order execution. Source interval is approximately {baseInterval >= 3600 ? `${(baseInterval / 3600).toFixed(1)} hours` : `${Math.round(baseInterval / 60)} minutes`}. Smaller timeframes are disabled because lower-resolution candles cannot be reconstructed from larger candles.</div>
        </section>
      </div>
    </main>
  );
}
