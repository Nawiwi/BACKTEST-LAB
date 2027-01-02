'use client';

import { useState } from 'react';
import TradingWorkspace from './TradingWorkspace';

type Session = { mode: 'backtesting'; market: string; startingBalance: number; startDate: string; endDate: string };

const MARKETS = [
  { symbol: 'NQ', name: 'Nasdaq 100 futures' },
  { symbol: 'MNQ', name: 'Micro Nasdaq futures' },
  { symbol: 'ES', name: 'S&P 500 futures' },
  { symbol: 'MES', name: 'Micro S&P futures' },
  { symbol: 'GC', name: 'Gold futures' },
  { symbol: 'MGC', name: 'Micro Gold futures' },
];

const WATCHLIST = [
  { symbol: 'NQ', name: 'E-mini Nasdaq 100', type: 'INDEX FUTURES' },
  { symbol: 'MNQ', name: 'Micro E-mini Nasdaq', type: 'INDEX FUTURES' },
  { symbol: 'ES', name: 'E-mini S&P 500', type: 'INDEX FUTURES' },
  { symbol: 'GC', name: 'Gold', type: 'COMEX FUTURES' },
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
        <div className="lab-brand"><span className="lab-brand-mark">TL</span><span className="lab-brand-name">TRADING<span>LAB</span></span></div>
        <div className="lab-topbar-right"><span className="lab-system-indicator"><i /> LOCAL WORKSPACE</span><span className="lab-topnote">BACKTESTING · REPLAY · ANALYTICS</span><span className="tl-user-chip">TL</span></div>
      </header>
      <div className="lab-app-frame">
        <aside className="lab-rail">
          <div className="lab-rail-label">WORKSPACE</div>
          <button className={screen === 'home' ? 'lab-rail-item active' : 'lab-rail-item'} onClick={() => { setScreen('home'); setError(''); }}><span>▦</span> Dashboard</button>
          <button className={screen === 'create' ? 'lab-rail-item active' : 'lab-rail-item'} onClick={() => setScreen('create')}><span>◫</span> Backtesting</button>
          <div className="lab-rail-item disabled"><span>◉</span> Live trading <small>SOON</small></div>
          <div className="lab-rail-divider" />
          <div className="lab-rail-label">ANALYSIS</div>
          <div className="lab-rail-item disabled"><span>▤</span> Trade journal</div>
          <div className="lab-rail-item disabled"><span>⌁</span> Analytics</div>
          <div className="lab-rail-item disabled"><span>⚙</span> Settings</div>
          <div className="lab-rail-bottom"><div className="lab-avatar">TL</div><div><b>Trading Lab</b><small>Personal edition</small></div></div>
        </aside>

        {screen === 'home' ? (
          <section className="tl-dashboard">
            <div className="tl-dashboard-head">
              <div><div className="tl-breadcrumb">WORKSPACE <span>/</span> DASHBOARD</div><h1>Dashboard</h1><p>Your trading workspace at a glance.</p></div>
              <button className="tl-new-session" onClick={() => setScreen('create')}><span>＋</span> New backtest</button>
            </div>

            <div className="tl-stat-grid">
              <article className="tl-stat-card"><div className="tl-stat-label">TOTAL SESSIONS <span>↗</span></div><div className="tl-stat-value">—</div><div className="tl-stat-foot">No sessions created yet</div></article>
              <article className="tl-stat-card"><div className="tl-stat-label">TOTAL TRADES <span>⌁</span></div><div className="tl-stat-value">—</div><div className="tl-stat-foot">Trade count will appear here</div></article>
              <article className="tl-stat-card"><div className="tl-stat-label">WIN RATE <span>◷</span></div><div className="tl-stat-value">—<small>%</small></div><div className="tl-stat-foot">Based on closed trades</div></article>
              <article className="tl-stat-card"><div className="tl-stat-label">NET P&amp;L <span>↗</span></div><div className="tl-stat-value">—</div><div className="tl-stat-foot">Across your backtesting sessions</div></article>
            </div>

            <div className="tl-main-grid">
              <div className="tl-primary-column">
                <div className="tl-section-head"><div><span className="tl-overline">GET STARTED</span><h2>Your workspaces</h2></div><span className="tl-muted-label">SELECT AN ENVIRONMENT</span></div>
                <div className="tl-workspace-grid">
                  <button className="tl-workspace-card tl-backtest-card" onClick={() => setScreen('create')}>
                    <div className="tl-card-topline"><span className="tl-card-icon">↗</span><span className="tl-card-code">01 / HISTORICAL</span></div>
                    <div className="tl-card-title">Backtesting</div>
                    <p>Replay historical futures data, practise execution and review every decision in a simulated environment.</p>
                    <div className="tl-card-bottom"><span>Configure a session</span><b>→</b></div>
                  </button>
                  <div className="tl-workspace-card tl-paper-card">
                    <div className="tl-card-topline"><span className="tl-card-icon">◉</span><span className="tl-card-code">02 / LIVE MARKET</span></div>
                    <div className="tl-card-title">Paper trading</div>
                    <p>Practise against live market prices with simulated orders. Broker connectivity is not enabled.</p>
                    <div className="tl-card-bottom"><span>In development</span><b className="tl-soon">COMING SOON</b></div>
                  </div>
                </div>

                <div className="tl-section-head tl-recent-heading"><div><span className="tl-overline">YOUR ACTIVITY</span><h2>Recent sessions</h2></div><button className="tl-text-button" onClick={() => setScreen('create')}>Create session <span>→</span></button></div>
                <div className="tl-table-panel">
                  <div className="tl-table-head"><span>SESSION</span><span>MARKET</span><span>DATE RANGE</span><span>STATUS</span><span></span></div>
                  <div className="tl-empty-row"><span className="tl-empty-icon">▤</span><b>No backtesting sessions yet</b><p>Create your first session to see its history and results here.</p><button onClick={() => setScreen('create')}>Create your first session <span>→</span></button></div>
                </div>
              </div>

              <aside className="tl-side-column">
                <div className="tl-panel tl-account-panel">
                  <div className="tl-panel-heading"><div><span className="tl-overline">ACCOUNT</span><h3>Performance overview</h3></div><span className="tl-panel-menu">•••</span></div>
                  <div className="tl-account-balance">—</div><div className="tl-balance-caption">No account data yet</div>
                  <div className="tl-chart-placeholder"><div className="tl-chart-y"><span>—</span><span>—</span><span>—</span></div><svg viewBox="0 0 320 105" preserveAspectRatio="none" aria-hidden="true"><path d="M0 80 H320 M0 48 H320 M0 16 H320" className="tl-chart-gridline" /><path d="M0 78 L320 78" className="tl-chart-empty-line" /></svg></div>
                  <div className="tl-chart-caption"><span>START</span><span>PERFORMANCE WILL APPEAR AFTER TRADING</span></div>
                </div>
                <div className="tl-panel tl-activity-panel">
                  <div className="tl-panel-heading"><div><span className="tl-overline">LATEST</span><h3>Recent activity</h3></div><span className="tl-activity-count">0</span></div>
                  <div className="tl-activity-empty"><span>◷</span><div><b>Nothing to report</b><p>Your session launches and completed trades will show up here.</p></div></div>
                </div>
              </aside>
            </div>

            <div className="tl-bottom-grid">
              <div className="tl-panel tl-watch-panel">
                <div className="tl-panel-heading"><div><span className="tl-overline">MARKETS</span><h3>Market watch</h3></div><span className="tl-live-note"><i /> REFERENCE LIST</span></div>
                <div className="tl-watch-list">{WATCHLIST.map((item) => <div className="tl-watch-row" key={item.symbol}><span className="tl-watch-symbol">{item.symbol}</span><span className="tl-watch-name">{item.name}<small>{item.type}</small></span><span className="tl-watch-price">—</span></div>)}</div>
                <div className="tl-watch-foot">Prices are not connected on this dashboard.</div>
              </div>
              <div className="tl-panel tl-quick-panel">
                <div className="tl-panel-heading"><div><span className="tl-overline">PLATFORM</span><h3>Workspace status</h3></div></div>
                <div className="tl-status-row"><span>Backtesting workspace</span><b><i /> Available</b></div>
                <div className="tl-status-row"><span>Market replay</span><b><i /> Available</b></div>
                <div className="tl-status-row"><span>Paper trading</span><b className="tl-status-soon">In development</b></div>
                <div className="tl-status-row"><span>Live broker orders</span><b className="tl-status-disabled">Not connected</b></div>
              </div>
            </div>
            <footer className="tl-dashboard-footer"><span>TRADING LAB <b>·</b> PERSONAL EDITION</span><span>SIMULATED EXECUTION <b>·</b> NO LIVE ORDERS</span></footer>
          </section>
        ) : (
          <section className="lab-session-wrap">
            <button className="lab-back" onClick={() => { setScreen('home'); setError(''); }}>← <span>Dashboard</span></button>
            <div className="lab-page-meta"><span>BACKTESTING</span><span className="lab-meta-line" /><span>SESSION CONFIGURATION</span></div>
            <div className="lab-session-heading"><div className="lab-eyebrow">01 — CONFIGURE YOUR ENVIRONMENT</div><h1>New backtesting<br/><em>session.</em></h1><p className="lab-lead">Define the market, account size and historical window for this research session.</p></div>
            <div className="lab-session-layout">
              <div className="lab-session-card">
                <div className="lab-form-section-title"><span>01</span><div><b>Market &amp; account</b><small>Choose what you want to study.</small></div></div>
                <div className="lab-field"><label htmlFor="session-market">INSTRUMENT</label><select id="session-market" value={market} onChange={e => setMarket(e.target.value)}>{MARKETS.map(item => <option key={item.symbol} value={item.symbol}>{item.symbol} — {item.name}</option>)}</select><small>Futures markets available in the workspace.</small></div>
                <div className="lab-field"><label htmlFor="session-balance">STARTING BALANCE <span>USD</span></label><div className="lab-input-prefix"><b>$</b><input id="session-balance" type="number" min="1" step="100" value={startingBalance} onChange={e => setStartingBalance(e.target.value)} /></div><small>Your simulated account equity at the start of the session.</small></div>
                <div className="lab-form-divider" />
                <div className="lab-form-section-title"><span>02</span><div><b>Historical window</b><small>Select the dates for your replay.</small></div></div>
                <div className="lab-date-grid"><div className="lab-field"><label htmlFor="session-start">FROM</label><input id="session-start" type="date" value={startDate} max={endDate || undefined} onChange={e => setStartDate(e.target.value)} /></div><div className="lab-field"><label htmlFor="session-end">TO</label><input id="session-end" type="date" value={endDate} min={startDate || undefined} onChange={e => setEndDate(e.target.value)} /></div></div>
                <div className="lab-data-note"><span>DATA WINDOW <b>·</b> 5 DAY LIMIT</span><p>Historical sessions are currently limited to five calendar days. You can also import your own matching CSV data.</p></div>
                {error && <div className="lab-form-error">{error}</div>}
                <button className="lab-start-button" onClick={beginSession}>Launch backtesting workspace <span>↗</span></button>
              </div>
              <aside className="lab-session-aside"><div className="lab-aside-number">SESSION<br/>PREVIEW</div><div className="lab-preview-symbol">{market}<span>FUTURES</span></div><div className="lab-preview-row"><span>Starting balance</span><b>${Number(startingBalance || 0).toLocaleString("en-US")}</b></div><div className="lab-preview-row"><span>Start date</span><b>{startDate || '—'}</b></div><div className="lab-preview-row"><span>End date</span><b>{endDate || '—'}</b></div><div className="lab-preview-divider" /><div className="lab-preview-foot"><i /> SIMULATED ENVIRONMENT<p>No real orders are placed. Your session uses historical market data and simulated execution.</p></div></aside>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
 + (Number(startingBalance) || 0).toLocaleString('en-US') + ' USD'}</b></div><div className="lab-preview-row"><span>Start date</span><b>{startDate || '—'}</b></div><div className="lab-preview-row"><span>End date</span><b>{endDate || '—'}</b></div><div className="lab-preview-divider" /><div className="lab-preview-foot"><i /> SIMULATED ENVIRONMENT<p>No real orders are placed. Your session uses historical market data and simulated execution.</p></div></aside>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
