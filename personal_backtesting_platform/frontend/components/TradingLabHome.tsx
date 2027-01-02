'use client';

import { useState } from 'react';
import TradingWorkspace from './TradingWorkspace';

type Session = {
  mode: 'backtesting';
  market: string;
  startingBalance: number;
  startDate: string;
  endDate: string;
};

const MARKETS = [
  { symbol: 'NQ', name: 'Nasdaq 100 futures', detail: 'E-mini' },
  { symbol: 'MNQ', name: 'Micro Nasdaq futures', detail: 'Micro E-mini' },
  { symbol: 'ES', name: 'S&P 500 futures', detail: 'E-mini' },
  { symbol: 'MES', name: 'Micro S&P futures', detail: 'Micro E-mini' },
  { symbol: 'GC', name: 'Gold futures', detail: 'COMEX' },
  { symbol: 'MGC', name: 'Micro Gold futures', detail: 'Micro COMEX' },
];

export default function TradingLabHome() {
  const [screen, setScreen] = useState<'home' | 'create'>('home');
  const [session, setSession] = useState<Session | null>(null);
  const [market, setMarket] = useState('MNQ');
  const [startingBalance, setStartingBalance] = useState('10000');
  const [startDate, setStartDate] = useState('2026-12-30');
  const [endDate, setEndDate] = useState('2026-12-30');
  const [error, setError] = useState('');

  if (session) return <TradingWorkspace session={session} onExit={() => setSession(null)} />;

  function beginSession() {
    const balance = Number(startingBalance);
    if (!Number.isFinite(balance) || balance <= 0) {
      setError('Enter a starting balance greater than zero.');
      return;
    }
    if (!startDate || !endDate || endDate < startDate) {
      setError('Choose a valid date range. The end date must be on or after the start date.');
      return;
    }
    const days = Math.floor((Date.parse(endDate + 'T00:00:00Z') - Date.parse(startDate + 'T00:00:00Z')) / 86400000) + 1;
    if (days > 5) {
      setError('For the first version, a session is limited to 5 calendar days to control historical-data requests.');
      return;
    }
    setError('');
    setSession({ mode: 'backtesting', market, startingBalance: balance, startDate, endDate });
  }

  return (
    <main className="lab-home">
      <header className="lab-topbar">
        <div className="lab-brand"><span className="lab-brand-mark">T</span><span className="lab-brand-name">TRADING<span>LAB</span></span></div>
        <div className="lab-topbar-right"><span className="lab-system-indicator"><i /> LOCAL WORKSPACE</span><span className="lab-topnote">PERSONAL TRADING RESEARCH</span></div>
      </header>
      <div className="lab-app-frame">
        <aside className="lab-rail">
          <div className="lab-rail-label">WORKSPACE</div>
          <button className={screen === 'home' ? 'lab-rail-item active' : 'lab-rail-item'} onClick={() => {setScreen('home');setError('');}}><span>⌂</span> Overview</button>
          <button className={screen === 'create' ? 'lab-rail-item active' : 'lab-rail-item'} onClick={() => setScreen('create')}><span>◫</span> Backtesting</button>
          <div className="lab-rail-item disabled"><span>◉</span> Live trading <small>SOON</small></div>
          <div className="lab-rail-divider" />
          <div className="lab-rail-label">ANALYSIS</div>
          <div className="lab-rail-item disabled"><span>▤</span> Trade journal</div>
          <div className="lab-rail-item disabled"><span>⌁</span> Analytics</div>
          <div className="lab-rail-bottom"><div className="lab-avatar">TL</div><div><b>Trading Lab</b><small>Personal edition</small></div></div>
        </aside>
        {screen === 'home' ? (
          <section className="lab-home-content">
            <div className="lab-page-meta"><span>OVERVIEW</span><span className="lab-meta-line" /> <span>YOUR WORKSPACE</span></div>
            <div className="lab-hero">
              <div className="lab-eyebrow">TRADING RESEARCH WORKSPACE</div>
              <h1>Make every session<br/><em>count.</em></h1>
              <p className="lab-lead">A focused environment to study the markets, replay historical price action and refine your execution — without risking real capital.</p>
              <div className="lab-hero-actions"><button className="lab-primary-action" onClick={() => setScreen('create')}>Create a session <span>↗</span></button><span className="lab-hero-note"><i /> SIMULATION FIRST · NO LIVE ORDERS</span></div>
              <div className="lab-hero-graphic" aria-hidden="true"><div className="lab-graphic-grid"/><svg viewBox="0 0 500 210" preserveAspectRatio="none"><defs><linearGradient id="labLine" x1="0" x2="1"><stop offset="0" stopColor="#3f9f83" stopOpacity="0.1"/><stop offset="1" stopColor="#54d6ae" stopOpacity="0.95"/></linearGradient></defs><path d="M0 175 L42 159 L73 168 L111 124 L143 143 L177 101 L211 115 L246 73 L278 91 L314 54 L346 69 L383 34 L419 50 L460 18 L500 28" fill="none" stroke="url(#labLine)" strokeWidth="2.2"/><path d="M0 175 L42 159 L73 168 L111 124 L143 143 L177 101 L211 115 L246 73 L278 91 L314 54 L346 69 L383 34 L419 50 L460 18 L500 28 L500 210 L0 210Z" fill="#45b997" opacity=".055"/></svg><div className="lab-graphic-tag">MARKET STRUCTURE <b>●</b></div></div>
            </div>
            <div className="lab-section-heading"><div><span className="lab-section-kicker">GET STARTED</span><h2>Choose your workspace</h2></div><span className="lab-section-caption">SELECT AN ENVIRONMENT</span></div>
            <div className="lab-mode-grid">
              <button className="lab-mode-card" onClick={() => setScreen('create')}>
                <div className="lab-card-top"><span className="lab-mode-icon">↗</span><span className="lab-card-index">01 / RESEARCH</span></div>
                <span className="lab-mode-kicker">HISTORICAL MARKETS</span><strong>Backtesting</strong>
                <span className="lab-mode-description">Load historical candles, control the replay and test your decisions in a simulated trading environment.</span>
                <span className="lab-mode-action">Configure a session <b>↗</b></span>
              </button>
              <div className="lab-mode-card lab-mode-disabled">
                <div className="lab-card-top"><span className="lab-mode-icon muted-icon">◉</span><span className="lab-card-index">02 / SIMULATION</span></div>
                <span className="lab-mode-kicker">LIVE MARKET ENVIRONMENT</span><strong>Live trading</strong>
                <span className="lab-mode-description">A separate paper-trading workspace for live prices. Real broker orders will never be enabled by default.</span>
                <span className="lab-coming">In development <b>COMING SOON</b></span>
              </div>
            </div>
            <footer className="lab-home-foot"><span>TRADING LAB <b>·</b> PERSONAL EDITION</span><span>LOCAL PROJECT <b>·</b> SIMULATED EXECUTION</span></footer>
          </section>
        ) : (
          <section className="lab-session-wrap">
            <button className="lab-back" onClick={() => { setScreen('home'); setError(''); }}>← <span>Overview</span></button>
            <div className="lab-page-meta"><span>BACKTESTING</span><span className="lab-meta-line" /><span>SESSION CONFIGURATION</span></div>
            <div className="lab-session-heading"><div className="lab-eyebrow">01 — CONFIGURE YOUR ENVIRONMENT</div><h1>New backtesting<br/><em>session.</em></h1><p className="lab-lead">Define the market, account size and historical window for this research session.</p></div>
            <div className="lab-session-layout">
              <div className="lab-session-card">
                <div className="lab-form-section-title"><span>01</span><div><b>Market & account</b><small>Choose what you want to study.</small></div></div>
                <div className="lab-field"><label htmlFor="session-market">INSTRUMENT</label><select id="session-market" value={market} onChange={e => setMarket(e.target.value)}>{MARKETS.map(item => <option key={item.symbol} value={item.symbol}>{item.symbol} — {item.name}</option>)}</select><small>Futures markets available in the workspace.</small></div>
                <div className="lab-field"><label htmlFor="session-balance">STARTING BALANCE <span>USD</span></label><div className="lab-input-prefix"><b>$</b><input id="session-balance" type="number" min="1" step="100" value={startingBalance} onChange={e => setStartingBalance(e.target.value)} /></div><small>Your simulated account equity at the start of the session.</small></div>
                <div className="lab-form-divider" />
                <div className="lab-form-section-title"><span>02</span><div><b>Historical window</b><small>Select the dates for your replay.</small></div></div>
                <div className="lab-date-grid"><div className="lab-field"><label htmlFor="session-start">FROM</label><input id="session-start" type="date" value={startDate} max={endDate || undefined} onChange={e => setStartDate(e.target.value)} /></div><div className="lab-field"><label htmlFor="session-end">TO</label><input id="session-end" type="date" value={endDate} min={startDate || undefined} onChange={e => setEndDate(e.target.value)} /></div></div>
                <div className="lab-data-note"><span>DATA WINDOW <b>·</b> 5 DAY LIMIT</span><p>Historical sessions are currently limited to five calendar days. You can also import your own matching CSV data.</p></div>
                {error && <div className="lab-form-error">{error}</div>}
                <button className="lab-start-button" onClick={beginSession}>Launch backtesting workspace <span>↗</span></button>
              </div>
              <aside className="lab-session-aside"><div className="lab-aside-number">SESSION<br/>PREVIEW</div><div className="lab-preview-symbol">{market}<span>FUTURES</span></div><div className="lab-preview-row"><span>Starting balance</span><b>${(Number(startingBalance)||0).toLocaleString('en-US')} USD</b></div><div className="lab-preview-row"><span>Start date</span><b>{startDate || '—'}</b></div><div className="lab-preview-row"><span>End date</span><b>{endDate || '—'}</b></div><div className="lab-preview-divider"/><div className="lab-preview-foot"><i/> SIMULATED ENVIRONMENT<p>No real orders are placed. Your session uses historical market data and simulated execution.</p></div></aside>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
