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
        <div className="lab-brand">TRADING <span>LAB</span></div>
        <div className="lab-topnote">PERSONAL TRADING RESEARCH PLATFORM</div>
      </header>
      {screen === 'home' ? (
        <section className="lab-home-content">
          <div className="lab-eyebrow">YOUR TRADING WORKSPACE</div>
          <h1>Trade the plan. Test the process.</h1>
          <p className="lab-lead">Choose an environment to get started. Your charts, simulated orders and trade history stay separate from real-money execution.</p>
          <div className="lab-mode-grid">
            <button className="lab-mode-card" onClick={() => setScreen('create')}>
              <span className="lab-mode-icon">↗</span>
              <span className="lab-mode-kicker">HISTORICAL MARKETS</span>
              <strong>Backtesting</strong>
              <span className="lab-mode-description">Create a session, load historical candles and practise with candle-by-candle market replay.</span>
              <span className="lab-mode-action">Create backtesting session <b>→</b></span>
            </button>
            <div className="lab-mode-card lab-mode-disabled">
              <span className="lab-mode-icon">◉</span>
              <span className="lab-mode-kicker">MARKET HOURS</span>
              <strong>Live Trading</strong>
              <span className="lab-mode-description">A separate paper-trading workspace for live market prices, with no real orders by default.</span>
              <span className="lab-coming">Coming next</span>
            </div>
          </div>
          <div className="lab-home-foot"><span>SIMULATION FIRST</span><span>NO BROKER CONNECTION</span><span>LOCAL PROJECT</span></div>
        </section>
      ) : (
        <section className="lab-session-wrap">
          <button className="lab-back" onClick={() => { setScreen('home'); setError(''); }}>← Back to Trading Lab</button>
          <div className="lab-session-heading">
            <div className="lab-eyebrow">BACKTESTING · NEW SESSION</div>
            <h1>Set up your session</h1>
            <p className="lab-lead">Choose the market, account size and historical dates. The chart workspace will use these settings for this session.</p>
          </div>
          <div className="lab-session-card">
            <div className="lab-field">
              <label htmlFor="session-market">Instrument</label>
              <select id="session-market" value={market} onChange={e => setMarket(e.target.value)}>
                {MARKETS.map(item => <option key={item.symbol} value={item.symbol}>{item.symbol} — {item.name}</option>)}
              </select>
              <small>Choose the futures market you want to study.</small>
            </div>
            <div className="lab-field">
              <label htmlFor="session-balance">Starting account balance (USD)</label>
              <input id="session-balance" type="number" min="1" step="100" value={startingBalance} onChange={e => setStartingBalance(e.target.value)} />
              <small>Your simulated account starts at this amount.</small>
            </div>
            <div className="lab-date-grid">
              <div className="lab-field">
                <label htmlFor="session-start">Start date</label>
                <input id="session-start" type="date" value={startDate} max={endDate || undefined} onChange={e => setStartDate(e.target.value)} />
              </div>
              <div className="lab-field">
                <label htmlFor="session-end">End date</label>
                <input id="session-end" type="date" value={endDate} min={startDate || undefined} onChange={e => setEndDate(e.target.value)} />
              </div>
            </div>
            <div className="lab-data-note"><span>DATA LIMIT</span><p>Sessions are currently limited to 5 calendar days. This keeps historical-data requests controlled while the session system is being built. You can also import your own CSV.</p></div>
            {error && <div className="lab-form-error">{error}</div>}
            <button className="lab-start-button" onClick={beginSession}>Start backtesting session <span>→</span></button>
          </div>
        </section>
      )}
    </main>
  );
}
