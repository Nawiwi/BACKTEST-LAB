'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries, ColorType, createChart, type IChartApi, type ISeriesApi,
  type MouseEventParams, type Time, type UTCTimestamp, type IPriceLine,
} from 'lightweight-charts';

type Candle = { time: UTCTimestamp; open: number; high: number; low: number; close: number; volume?: number };
type Trade = { id: number; side: 'LONG' | 'SHORT'; entry: number; stop: number; target: number; hasStop: boolean; hasTarget: boolean; entryTime: number; status: 'PENDING' | 'OPEN' | 'WIN' | 'LOSS' | 'CANCELLED'; orderType: 'MARKET' | 'LIMIT' | 'STOP'; exit?: number; exitTime?: number; pnl?: number; pnlDollars?: number; market: string; dollarsPerPoint: number; contracts: number; tickSize: number };
type Market = { symbol: string; name: string; dollarsPerPoint: number; tickSize: number; note: string };
const MARKETS: Market[] = [
  { symbol: 'NQ', name: 'NASDAQ 100 Futures', dollarsPerPoint: 20, tickSize: 0.25, note: 'E-mini Nasdaq-100' },
  { symbol: 'MNQ', name: 'Micro Nasdaq Futures', dollarsPerPoint: 2, tickSize: 0.25, note: 'Micro E-mini Nasdaq-100' },
  { symbol: 'GC', name: 'Gold Futures', dollarsPerPoint: 100, tickSize: 0.1, note: 'COMEX Gold · $100 per $1.00 move' },
  { symbol: 'MGC', name: 'Micro Gold Futures', dollarsPerPoint: 10, tickSize: 0.1, note: 'Micro Gold · $10 per $1.00 move' },
  { symbol: 'ES', name: 'S&P 500 Futures', dollarsPerPoint: 50, tickSize: 0.25, note: 'E-mini S&P 500' },
  { symbol: 'MES', name: 'Micro S&P Futures', dollarsPerPoint: 5, tickSize: 0.25, note: 'Micro E-mini S&P 500' },
];
type Tf = { label: string; seconds: number };
const TIMEFRAMES: Tf[] = [
  { label: '1m', seconds: 60 }, { label: '2m', seconds: 120 }, { label: '5m', seconds: 300 },
  { label: '15m', seconds: 900 }, { label: '30m', seconds: 1800 }, { label: '1H', seconds: 3600 },
  { label: '4H', seconds: 14400 }, { label: '1D', seconds: 86400 },
];
type TradingSession = { mode: 'backtesting'; market: string; startingBalance: number; startDate: string; endDate: string };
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

export default function TradingWorkspace({ session, onExit }: { session?: TradingSession; onExit?: () => void }) {
  const chartHost = useRef<HTMLDivElement>(null);
  const autoLoadStarted = useRef(false);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeries = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const priceLines = useRef<IPriceLine[]>([]);
  const tradesRef = useRef<Trade[]>([]);
  const previewRef = useRef<{ active: boolean; entry: number; stop: number; target: number; tickSize: number; orderType: 'MARKET' | 'LIMIT' | 'STOP' }>({ active: false, entry: 0, stop: 0, target: 0, tickSize: 0.01, orderType: 'MARKET' });
  const dragRef = useRef<{ tradeId: number | 'preview'; level: 'entry' | 'stop' | 'target' } | null>(null);
  const previewHasStopRef = useRef(true);
  const previewHasTargetRef = useRef(true);
  const [sourceCandles, setSourceCandles] = useState<Candle[]>([]);
  const [timeframe, setTimeframe] = useState('1m');
  const [marketSymbol, setMarketSymbol] = useState(session?.market || 'NQ');
  const [contracts, setContracts] = useState('1');
  const [message, setMessage] = useState('Import historical candles to begin.');
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState('');
  const [replayIndex, setReplayIndex] = useState(0);
  const [replayOn, setReplayOn] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [replayMode, setReplayMode] = useState(false);
  const [crosshair, setCrosshair] = useState<Candle | null>(null);
  const [side, setSide] = useState<'LONG' | 'SHORT'>('LONG');
  const [orderType, setOrderType] = useState<'MARKET' | 'LIMIT' | 'STOP'>('MARKET');
  const [previewEntry, setPreviewEntry] = useState<number | null>(null);
  const [previewStop, setPreviewStop] = useState<number | null>(null);
  const [previewTarget, setPreviewTarget] = useState<number | null>(null);
  const [stopPoints, setStopPoints] = useState('10');
  const [targetPoints, setTargetPoints] = useState('20');
  const [previewHasStop, setPreviewHasStop] = useState(true);
  const [previewHasTarget, setPreviewHasTarget] = useState(true);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [nextTradeId, setNextTradeId] = useState(1);

  const selectedTf = TIMEFRAMES.find(t => t.label === timeframe) || TIMEFRAMES[0];
  const selectedMarket = MARKETS.find(m => m.symbol === marketSymbol) || MARKETS[0];
  tradesRef.current = trades;
  const baseInterval = useMemo(() => {
    const diffs = sourceCandles.slice(1).map((c, i) => Number(c.time) - Number(sourceCandles[i].time)).filter(n => n > 0 && n < 7 * 86400).sort((a, b) => a - b);
    return diffs.length ? diffs[Math.floor(diffs.length / 2)] : 60;
  }, [sourceCandles]);
  const candles = useMemo(() => aggregateCandles(sourceCandles, selectedTf.seconds), [sourceCandles, selectedTf.seconds]);
  const visibleCandles = useMemo(() => replayMode && candles.length ? candles.slice(0, Math.max(1, replayIndex + 1)) : candles, [candles, replayMode, replayIndex]);
  const currentCandle = visibleCandles.length ? visibleCandles[visibleCandles.length - 1] : null;
  const defaultEntryOffset = orderType === 'LIMIT' ? (side === 'LONG' ? -1 : 1) : orderType === 'STOP' ? (side === 'LONG' ? 1 : -1) : 0;
  const draftEntry = previewEntry ?? ((currentCandle?.close ?? 0) + defaultEntryOffset * selectedMarket.tickSize);
  const draftStop = previewStop ?? (side === 'LONG' ? draftEntry - Number(stopPoints || 0) : draftEntry + Number(stopPoints || 0));
  const draftTarget = previewTarget ?? (side === 'LONG' ? draftEntry + Number(targetPoints || 0) : draftEntry - Number(targetPoints || 0));
  previewRef.current = { active: replayMode && !!currentCandle, entry: draftEntry, stop: draftStop, target: draftTarget, tickSize: selectedMarket.tickSize, orderType };
  previewHasStopRef.current = previewHasStop;
  previewHasTargetRef.current = previewHasTarget;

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
    const host = chartHost.current;
    const findDraggedLine = (y: number) => {
      const series = candleSeries.current;
      if (!series) return null;
      let nearest: { tradeId: number | 'preview'; level: 'entry' | 'stop' | 'target'; distance: number } | null = null;
      const preview = previewRef.current;
      if (preview.active) {
        for (const level of ['entry', 'stop', 'target'] as const) {
          if (level === 'stop' && !previewHasStopRef.current) continue;
          if (level === 'target' && !previewHasTargetRef.current) continue;
          const price = level === 'entry' ? preview.entry : level === 'stop' ? preview.stop : preview.target;
          const coordinate = series.priceToCoordinate(price);
          if (coordinate !== null) { const distance = Math.abs(coordinate - y); if (distance <= 10) nearest = { tradeId: 'preview', level, distance }; }
        }
      }
      for (const trade of tradesRef.current) {
        if (trade.status !== 'OPEN' && trade.status !== 'PENDING') continue;
        for (const level of ['entry', 'stop', 'target'] as const) {
          if (level === 'entry' && trade.status !== 'PENDING') continue;
          if (level === 'stop' && !trade.hasStop) continue;
          if (level === 'target' && !trade.hasTarget) continue;
          const price = level === 'entry' ? trade.entry : level === 'stop' ? trade.stop : trade.target;
          const coordinate = series.priceToCoordinate(price);
          if (coordinate === null) continue;
          const distance = Math.abs(coordinate - y);
          if (distance <= 10 && (!nearest || distance < nearest.distance)) nearest = { tradeId: trade.id, level, distance };
        }
      }
      return nearest;
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!host) return;
      const rect = host.getBoundingClientRect();
      const hit = findDraggedLine(event.clientY - rect.top);
      if (!hit) return;
      dragRef.current = { tradeId: hit.tradeId, level: hit.level };
      host.setPointerCapture(event.pointerId);
      event.preventDefault();
      event.stopPropagation();
    };
    const onPointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      const series = candleSeries.current;
      if (!drag || !series || !host) return;
      const rect = host.getBoundingClientRect();
      const rawPrice = series.coordinateToPrice(event.clientY - rect.top);
      if (rawPrice === null) return;
      const tick = drag.tradeId === 'preview' ? (previewRef.current.tickSize || 0.01) : (tradesRef.current.find(t => t.id === drag.tradeId)?.tickSize || 0.01);
      const rounded = Math.round(rawPrice / tick) * tick;
      if (drag.tradeId === 'preview') {
        if (drag.level === 'entry' && previewRef.current.orderType !== 'MARKET') {
          // Freeze the current SL/TP prices the first time entry is moved, so they
          // no longer recalculate from the entry's default distance.
          if (previewStop === null) setPreviewStop(Number(previewRef.current.stop.toFixed(4)));
          if (previewTarget === null) setPreviewTarget(Number(previewRef.current.target.toFixed(4)));
          setPreviewEntry(Number(rounded.toFixed(4)));
        }
        if (drag.level === 'stop' && previewHasStopRef.current) setPreviewStop(Number(rounded.toFixed(4)));
        if (drag.level === 'target' && previewHasTargetRef.current) setPreviewTarget(Number(rounded.toFixed(4)));
        event.preventDefault(); return;
      }
      setTrades(old => old.map(trade => {
        if (trade.id !== drag.tradeId || (trade.status !== 'OPEN' && trade.status !== 'PENDING')) return trade;
        const rounded = Math.round(rawPrice / trade.tickSize) * trade.tickSize;
        const minimumGap = trade.tickSize;
        if (drag.level === 'entry' && trade.status === 'PENDING') {
          // Moving a pending entry does not move its independently editable stop or target.
          return { ...trade, entry: Number(rounded.toFixed(4)) };
        }
        if (drag.level === 'entry') return trade;
        if (drag.level === 'stop' && trade.hasStop) {
          const stop = trade.side === 'LONG' ? Math.min(rounded, trade.entry - minimumGap) : Math.max(rounded, trade.entry + minimumGap);
          return { ...trade, stop: Number(stop.toFixed(4)) };
        }
        if (!trade.hasTarget) return trade;
        const target = trade.side === 'LONG' ? Math.max(rounded, trade.entry + minimumGap) : Math.min(rounded, trade.entry - minimumGap);
        return { ...trade, target: Number(target.toFixed(4)) };
      }));
      event.preventDefault();
    };
    const onPointerUp = () => { dragRef.current = null; };
    host?.addEventListener('pointerdown', onPointerDown);
    host?.addEventListener('pointermove', onPointerMove);
    host?.addEventListener('pointerup', onPointerUp);
    host?.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('resize', resize);
    return () => { window.removeEventListener('resize', resize); host?.removeEventListener('pointerdown', onPointerDown); host?.removeEventListener('pointermove', onPointerMove); host?.removeEventListener('pointerup', onPointerUp); host?.removeEventListener('pointercancel', onPointerUp); chart.remove(); chartRef.current = null; candleSeries.current = null; };
  }, []);

  useEffect(() => {
    candleSeries.current?.setData(visibleCandles);
    if (chartRef.current && visibleCandles.length) chartRef.current.timeScale().fitContent();
  }, [visibleCandles]);

  // Render editable entry/stop/target levels for every open simulated position.
  useEffect(() => {
    const series = candleSeries.current;
    if (!series) return;
    for (const line of priceLines.current) series.removePriceLine(line);
    priceLines.current = [];
    for (const trade of trades) {
      if (trade.status !== 'OPEN' && trade.status !== 'PENDING') continue;
      const unrealized = currentCandle && trade.status === 'OPEN' ? (trade.side === 'LONG' ? currentCandle.close - trade.entry : trade.entry - currentCandle.close) * trade.dollarsPerPoint * trade.contracts : null;
      const pnlLabel = unrealized === null ? '' : ` · ${unrealized >= 0 ? '+' : ''}${unrealized.toFixed(2)}`;
      priceLines.current.push(series.createPriceLine({ price: trade.entry, color: '#8da2ba', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: `#${trade.id} ${trade.status === 'PENDING' ? 'PENDING' : 'ENTRY'}${pnlLabel} · drag` }));
      if (trade.hasStop) priceLines.current.push(series.createPriceLine({ price: trade.stop, color: '#ed6572', lineWidth: 2, lineStyle: 0, axisLabelVisible: true, title: `#${trade.id} STOP · drag` }));
      if (trade.hasTarget) priceLines.current.push(series.createPriceLine({ price: trade.target, color: '#2acb91', lineWidth: 2, lineStyle: 0, axisLabelVisible: true, title: `#${trade.id} TARGET · drag` }));
    }
    if (replayMode && currentCandle) {
      priceLines.current.push(series.createPriceLine({ price: draftEntry, color: '#d5deeb', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: `${orderType} ENTRY PREVIEW · drag` }));
      if (previewHasStop) priceLines.current.push(series.createPriceLine({ price: draftStop, color: '#ed6572', lineWidth: 2, lineStyle: 2, axisLabelVisible: true, title: 'PREVIEW STOP · drag' }));
      if (previewHasTarget) priceLines.current.push(series.createPriceLine({ price: draftTarget, color: '#2acb91', lineWidth: 2, lineStyle: 2, axisLabelVisible: true, title: 'PREVIEW TARGET · drag' }));
    }
    return () => { for (const line of priceLines.current) series.removePriceLine(line); priceLines.current = []; };
  }, [trades, visibleCandles, replayMode, currentCandle, draftEntry, draftStop, draftTarget, orderType, previewHasStop, previewHasTarget]);

  useEffect(() => { setReplayOn(false); setReplayIndex(Math.max(0, candles.length - 1)); }, [timeframe, sourceCandles.length]);
  useEffect(() => { setPreviewEntry(null); setPreviewStop(null); setPreviewTarget(null); }, [side, orderType, stopPoints, targetPoints, currentCandle?.time]);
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
      if (t.status === 'PENDING') {
        const touched = t.orderType === 'LIMIT'
          ? (t.side === 'LONG' ? currentCandle.low <= t.entry : currentCandle.high >= t.entry)
          : (t.side === 'LONG' ? currentCandle.high >= t.entry : currentCandle.low <= t.entry);
        return touched ? { ...t, status: 'OPEN' as const, entryTime: Number(currentCandle.time) } : t;
      }
      if (t.status !== 'OPEN' || Number(currentCandle.time) <= t.entryTime) return t;
      const stopHit = t.hasStop && (t.side === 'LONG' ? currentCandle.low <= t.stop : currentCandle.high >= t.stop);
      const targetHit = t.hasTarget && (t.side === 'LONG' ? currentCandle.high >= t.target : currentCandle.low <= t.target);
      if (!stopHit && !targetHit) return t;
      const exit = stopHit ? t.stop : t.target;
      const pnl = t.side === 'LONG' ? exit - t.entry : t.entry - exit;
      const pnlDollars = pnl * t.dollarsPerPoint * t.contracts;
      return { ...t, status: pnl >= 0 ? 'WIN' : 'LOSS', exit, exitTime: Number(currentCandle.time), pnl, pnlDollars };
    }));
  }, [replayIndex, replayMode]);

  async function importCsv(file?: File) {
    if (!file) return;
    setBusy(true); setMessage('Importing and validating CSV…');
    const body = new FormData(); body.append('file', file);
    try {
      const response = await fetch(`${API}/api/import-csv`, { method: 'POST', body });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.detail || `CSV import failed (HTTP ${response.status}).`);
      const imported = payload.candles as Candle[];
      const sessionStart = session ? Date.parse(`${session.startDate}T00:00:00Z`) / 1000 : -Infinity;
      const sessionEnd = session ? Date.parse(`${session.endDate}T00:00:00Z`) / 1000 + 86400 : Infinity;
      const inRange = imported.filter(c => Number(c.time) >= sessionStart && Number(c.time) < sessionEnd);
      if (!inRange.length) throw new Error('This CSV has no candles inside the selected session date range.');
      setSourceCandles(inRange); setFileName(file.name); setReplayMode(false); setReplayOn(false);
      setReplayIndex(inRange.length - 1); setTrades([]);
      setMessage(`Loaded ${inRange.length.toLocaleString()} candles from ${file.name}, filtered to this session.`);
    } catch (error) {
      if (error instanceof TypeError && error.message.toLowerCase().includes('fetch')) {
        setMessage(`Could not connect to Backtest Lab's data service at ${API}. Make sure the backend is running on port 8000, then try importing again.`);
      } else {
        setMessage(error instanceof Error ? error.message : 'CSV import failed. Check that the backend is running.');
      }
    } finally { setBusy(false); }
  }


async function loadMassiveData() {
  if (marketSymbol !== 'MNQ') { setMessage('Massive historical loading is currently configured for MNQ only. Import a matching CSV for the other instruments.'); return; }
  const firstDay = session?.startDate || '2026-12-30';
  const lastDay = session?.endDate || firstDay;
  const dayCount = Math.floor((Date.parse(lastDay + 'T00:00:00Z') - Date.parse(firstDay + 'T00:00:00Z')) / 86400000) + 1;
  if (dayCount < 1 || dayCount > 5) { setMessage('Massive loading is limited to 5 calendar days per session.'); return; }
  setBusy(true); setMessage(`Loading MNQ historical candles for ${firstDay} to ${lastDay}…`);
  try {
    const combined: Candle[] = [];
    const day = new Date(firstDay + 'T00:00:00Z'); const finalDay = new Date(lastDay + 'T00:00:00Z');
    while (day <= finalDay) {
      const date = day.toISOString().slice(0, 10);
      const response = await fetch(`${API}/api/market-data/massive?ticker=MNQH7&date=${date}&limit=1000`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail || `Massive request failed for ${date}.`);
      combined.push(...(payload.candles as Candle[])); day.setUTCDate(day.getUTCDate() + 1);
    }
    const unique = [...new Map(combined.map(c => [Number(c.time), c])).values()].sort((x, y) => Number(x.time) - Number(y.time));
    if (!unique.length) throw new Error('No historical MNQ candles were returned for these dates.');
    setSourceCandles(unique); setFileName(`Massive · MNQH7 · ${firstDay} to ${lastDay}`);
    setReplayMode(false); setReplayOn(false); setReplayIndex(unique.length - 1); setTrades([]);
    setMessage(`Loaded ${unique.length.toLocaleString()} MNQ candles from Massive for this session.`);
  } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not load Massive data.'); }
  finally { setBusy(false); }
}


  useEffect(() => {
    if (!session || marketSymbol !== 'MNQ' || autoLoadStarted.current) return;
    autoLoadStarted.current = true;
    void loadMassiveData();
  }, [session, marketSymbol]);


  const startReplay = useCallback(() => {
    if (candles.length < 2) { setMessage('Import at least two candles before starting replay.'); return; }
    setReplayMode(true); setReplayOn(false); setReplayIndex(0); setTrades([]); setMessage('Replay started from the first candle. Future candles are hidden.');
  }, [candles.length]);

  function placeTrade() {
    if (!currentCandle || !replayMode) { setMessage('Start replay and reveal a candle before placing a simulated trade.'); return; }
    const stopDist = Number(stopPoints), targetDist = Number(targetPoints);
    if ((previewHasStop && !(stopDist > 0)) || (previewHasTarget && !(targetDist > 0))) { setMessage('Enabled stop-loss and take-profit distances must be greater than zero.'); return; }
    const entry = orderType === 'MARKET' ? currentCandle.close : draftEntry;
    if (orderType === 'LIMIT' && (side === 'LONG' ? entry >= currentCandle.close : entry <= currentCandle.close)) { setMessage('A limit order must be below the current price for a long, or above it for a short.'); return; }
    if (orderType === 'STOP' && (side === 'LONG' ? entry <= currentCandle.close : entry >= currentCandle.close)) { setMessage('A stop order must be above the current price for a long, or below it for a short.'); return; }
    const contractCount = Math.max(1, Math.floor(Number(contracts) || 1));
    const stop = draftStop;
    const target = draftTarget;
    const validLevels = (!previewHasStop || (side === 'LONG' ? stop < entry : stop > entry)) && (!previewHasTarget || (side === 'LONG' ? target > entry : target < entry));
    if (!validLevels) { setMessage('Check that the stop and target are on the correct sides of your entry.'); return; }
    const trade: Trade = { id: nextTradeId, side, entry, stop, target, hasStop: previewHasStop, hasTarget: previewHasTarget, entryTime: Number(currentCandle.time), status: orderType === 'MARKET' ? 'OPEN' : 'PENDING', orderType, market: marketSymbol, dollarsPerPoint: selectedMarket.dollarsPerPoint, contracts: contractCount, tickSize: selectedMarket.tickSize };
    setTrades(old => [trade, ...old]); setNextTradeId(id => id + 1); setMessage(orderType === 'MARKET' ? `${side} simulated at ${entry.toFixed(2)}.` : `${orderType} ${side} order placed at ${entry.toFixed(2)} and waiting for a replay fill.`);
  }

  const closedTrades = trades.filter(t => t.status === 'WIN' || t.status === 'LOSS');
  const openTrades = trades.filter(t => t.status === 'OPEN');
  const pendingTrades = trades.filter(t => t.status === 'PENDING');
  const wins = closedTrades.filter(t => t.status === 'WIN').length;
  const totalPnl = closedTrades.reduce((sum, t) => sum + (t.pnl || 0), 0);
  const totalDollars = closedTrades.reduce((sum, t) => sum + (t.pnlDollars || 0), 0);
  const previewContracts = Math.max(1, Math.floor(Number(contracts) || 1));
  const previewRisk = previewHasStop ? Math.abs(draftEntry - draftStop) * selectedMarket.dollarsPerPoint * previewContracts : 0;
  const previewReward = previewHasTarget ? Math.abs(draftTarget - draftEntry) * selectedMarket.dollarsPerPoint * previewContracts : 0;
  const ohlc = crosshair || currentCandle;

  return (
    <main className="shell">
      <header className="topbar"><div className="brand">TRADING <span>LAB</span></div><div className="toolbar"><div className="status">BACKTEST SESSION · SIMULATED ORDERS ONLY</div>{onExit && <button className="btn" onClick={onExit}>End session</button>}</div></header>
      <div className="layout">
        <aside className="sidebar">
          <div className="navtitle">Workspace</div><div className="navitem active">▥ Chart & Replay</div><div className="navitem">◈ Strategy Tester <small>Coming next</small></div><div className="navitem">▤ Trade Journal <small>Coming next</small></div><div className="navitem">⌁ Analytics <small>Coming next</small></div>
          <div className="navtitle" style={{marginTop:28}}>Markets</div><div className="navitem active">{marketSymbol} · {selectedMarket.name}</div><div className="muted">NQ · MNQ · GC · MGC · ES · MES</div>
          <div className="navtitle" style={{marginTop:28}}>Data source</div><div className="muted">CSV import · Historical only</div>
        </aside>
        <section className="content">
          {session && <div className="session-summary"><div><strong>{marketSymbol} BACKTEST SESSION</strong><br/><span>{session.startDate} → {session.endDate} · Starting balance ${session.startingBalance.toLocaleString()} USD</span></div><div><span>SIMULATED EQUITY</span><div className="session-equity">${(session.startingBalance + totalDollars).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})} USD</div></div></div>}
          <div className="heading"><div><h1>Chart & Replay</h1><div className="sub">Historical charting and candle-by-candle simulation</div></div><div className="toolbar"><label className="market-select">Market<select value={marketSymbol} onChange={e => {setMarketSymbol(e.target.value);setSourceCandles([]);setFileName('');setReplayMode(false);setReplayOn(false);setTrades([]);setMessage(`Selected ${e.target.value}. Import a matching historical CSV to chart this market.`);}}>{MARKETS.map(m => <option key={m.symbol} value={m.symbol}>{m.symbol}</option>)}</select></label><label className="filelabel">{busy ? 'Importing…' : 'Import CSV'}<input type="file" accept=".csv,text/csv" disabled={busy} onChange={e => importCsv(e.target.files?.[0])}/></label><button className="btn" onClick={loadMassiveData} disabled={busy}>{busy ? 'Loading…' : 'Load Massive Data'}</button><button className="btn" onClick={() => {setSourceCandles([]);setFileName('');setReplayMode(false);setReplayOn(false);setTrades([]);setMessage('Chart cleared. Import another CSV file.');}}>Clear chart</button></div></div>

          <div className="panel chartpanel">
            <div className="panelhead"><div><div className="symbol">{selectedMarket.name} <span className="muted">· {marketSymbol} · {timeframe} · Historical data</span></div><div className="muted">{fileName || 'No data loaded'} · {candles.length.toLocaleString()} candles</div></div><div className="ohlc">{ohlc ? <><span>O <b>{ohlc.open.toFixed(2)}</b></span><span>H <b>{ohlc.high.toFixed(2)}</b></span><span>L <b>{ohlc.low.toFixed(2)}</b></span><span>C <b>{ohlc.close.toFixed(2)}</b></span></> : <span>OHLC —</span>}</div></div>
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
            <div className="section-title">Simulated trade ticket <span className="muted">Replay only · draggable pre-trade levels</span></div>
            <div className="trade-controls"><label>Order type<select className="control-select" value={orderType} onChange={e => setOrderType(e.target.value as 'MARKET' | 'LIMIT' | 'STOP')}><option value="MARKET">Market</option><option value="LIMIT">Limit</option><option value="STOP">Stop</option></select></label><div className="side-toggle"><button className={side === 'LONG' ? 'side-long active' : 'side-long'} onClick={() => setSide('LONG')}>Long</button><button className={side === 'SHORT' ? 'side-short active' : 'side-short'} onClick={() => setSide('SHORT')}>Short</button></div><label>Stop distance (points)<input type="number" min="0.01" step="0.25" value={stopPoints} onChange={e => setStopPoints(e.target.value)}/></label><label>Target distance (points)<input type="number" min="0.01" step="0.25" value={targetPoints} onChange={e => setTargetPoints(e.target.value)}/></label><label>Contracts<input type="number" min="1" step="1" value={contracts} onChange={e => setContracts(e.target.value)}/></label><label className="toggle-control"><input type="checkbox" checked={previewHasStop} onChange={e => setPreviewHasStop(e.target.checked)}/> Stop Loss</label><label className="toggle-control"><input type="checkbox" checked={previewHasTarget} onChange={e => setPreviewHasTarget(e.target.checked)}/> Take Profit</label><button className="btn primary place-btn" onClick={placeTrade} disabled={!replayMode || !currentCandle}>Place simulated trade</button></div><div className="risk-preview"><span>Entry <b>{draftEntry ? draftEntry.toFixed(2) : '—'}</b></span><span>Estimated risk <b>{previewHasStop ? `${previewRisk.toFixed(2)}` : 'No SL'}</b></span><span>Potential reward <b>{previewHasTarget ? `${previewReward.toFixed(2)}` : 'No TP'}</b></span><span>R:R <b>{previewHasStop && previewHasTarget && Number(stopPoints) > 0 ? `1:${(Number(targetPoints) / Number(stopPoints)).toFixed(2)}` : '—'}</b></span><span className="muted">{selectedMarket.note}</span></div>
            <div className="trade-stats"><div><small>Pending</small><b>{pendingTrades.length}</b></div><div><small>Open</small><b>{openTrades.length}</b></div><div><small>Trades</small><b>{trades.length}</b></div><div><small>Win rate</small><b>{closedTrades.length ? `${(wins / closedTrades.length * 100).toFixed(1)}%` : '—'}</b></div><div><small>Net points</small><b className={totalPnl >= 0 ? 'positive' : 'negative'}>{closedTrades.length ? money(totalPnl) : '—'}</b></div><div><small>Net P/L (USD)</small><b className={totalDollars >= 0 ? 'positive' : 'negative'}>{closedTrades.length ? `${money(totalDollars)}` : '—'}</b></div></div>
            <div className="table-wrap"><table><thead><tr><th>Side</th><th>Entry</th><th>Stop</th><th>Target</th><th>Status</th><th>Result (pts)</th><th>Result (USD)</th><th>Actions</th></tr></thead><tbody>{trades.length ? trades.map(t => <tr key={t.id}><td className={t.side === 'LONG' ? 'positive' : 'negative'}>{t.side} {t.market} ×{t.contracts}</td><td>{t.entry.toFixed(2)}</td><td>{t.hasStop ? t.stop.toFixed(2) : 'OFF'}</td><td>{t.hasTarget ? t.target.toFixed(2) : 'OFF'}</td><td><span className={`status-badge status-${t.status.toLowerCase()}`}>{t.status === 'OPEN' ? 'IN TRADE' : t.status}</span>{t.status === 'PENDING' ? <small className="muted"> · {t.orderType}</small> : ''}</td><td>{t.pnl === undefined ? '—' : money(t.pnl)}</td><td>{t.pnlDollars === undefined ? '—' : `${money(t.pnlDollars)}`}</td><td className="action-cell">{t.status === 'PENDING' ? <><button className="btn small-action" onClick={() => setTrades(old => old.map(item => item.id === t.id ? { ...item, hasStop: !item.hasStop } : item))}>{t.hasStop ? 'Disable SL' : 'Enable SL'}</button><button className="btn small-action" onClick={() => setTrades(old => old.map(item => item.id === t.id ? { ...item, hasTarget: !item.hasTarget } : item))}>{t.hasTarget ? 'Disable TP' : 'Enable TP'}</button><button className="btn small-action" onClick={() => setTrades(old => old.map(item => item.id === t.id ? { ...item, status: 'CANCELLED' } : item))}>Cancel order</button></> : t.status === 'OPEN' ? <><button className="btn small-action" onClick={() => setTrades(old => old.map(item => item.id === t.id ? { ...item, hasStop: !item.hasStop } : item))}>{t.hasStop ? 'Disable SL' : 'Enable SL'}</button><button className="btn small-action" onClick={() => setTrades(old => old.map(item => item.id === t.id ? { ...item, hasTarget: !item.hasTarget } : item))}>{t.hasTarget ? 'Disable TP' : 'Enable TP'}</button><button className="btn small-action close-action" onClick={() => { const price = currentCandle?.close ?? t.entry; const pnl = t.side === 'LONG' ? price - t.entry : t.entry - price; const pnlDollars = pnl * t.dollarsPerPoint * t.contracts; setTrades(old => old.map(item => item.id === t.id ? { ...item, status: pnl >= 0 ? 'WIN' : 'LOSS', exit: price, exitTime: currentCandle ? Number(currentCandle.time) : item.entryTime, pnl, pnlDollars } : item)); }}>Close trade</button></> : '—'}</td></tr>) : <tr><td colSpan={8} className="empty">No simulated trades yet. Start replay to preview and place one.</td></tr>}</tbody></table></div>
          </div>
          <div className="metrics"><div className="metric"><div className="metriclabel">Loaded candles</div><div className="metricvalue">{candles.length.toLocaleString()}</div></div><div className="metric"><div className="metriclabel">Selected timeframe</div><div className="metricvalue">{timeframe}</div></div><div className="metric"><div className="metriclabel">Trades taken</div><div className="metricvalue">{trades.length}</div></div><div className="metric"><div className="metriclabel">Win rate</div><div className="metricvalue">{closedTrades.length ? `${(wins / closedTrades.length * 100).toFixed(1)}%` : '—'}</div></div></div>
          <div className="muted footnote">Research and simulation only. No live order execution or live market feed is connected yet. Select a market and import a matching historical CSV. Source interval is approximately {baseInterval >= 3600 ? `${(baseInterval / 3600).toFixed(1)} hours` : `${Math.round(baseInterval / 60)} minutes`}. Smaller timeframes are disabled because lower-resolution candles cannot be reconstructed from larger candles.</div>
        </section>
      </div>
    </main>
  );
}
