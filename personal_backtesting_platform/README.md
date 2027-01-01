# Backtest Lab — Version 0.2

This milestone adds a multi-timeframe historical chart, candle-by-candle replay, and a basic manual simulated trade ticket.

## Start locally (Windows)

### Backend (first Command Prompt)
```bat
cd backend
.venv\Scripts\activate
uvicorn main:app --reload --port 8000
```
If this is the first run, create the environment and install dependencies:
```bat
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

### Frontend (second Command Prompt)
```bat
cd frontend
npm run dev
```
Open http://localhost:3000.

## Included in this version
- CSV OHLCV import and validation through the local FastAPI service.
- Interactive candlestick chart with zooming, scrolling and crosshair OHLC readout.
- Timeframe buttons: 1m, **2m**, 5m, 15m, 30m, 1H, 4H, 1D.
- Timeframe aggregation from imported candles.
- Candle replay: restart, play, pause, step backward/forward, seek slider and speed selection.
- Future candles are hidden during replay.
- Manual simulated long/short trades with point-based stop and target distances.
- Basic trade outcomes, win rate and net points.
- Conservative same-candle fill assumption: if both stop and target are inside one candle, stop is assumed to fill first.

## Important limitations
- This is a development milestone, not a finished trading platform.
- Timeframe aggregation can combine source candles into larger intervals. It cannot create authentic smaller candles than the source data. For example, 1-minute CSV data can be aggregated into 2-minute candles, but 5-minute data cannot be converted into real 2-minute candles.
- Replay timestamps are displayed using your browser's local timezone. CSV timestamps are normalized to UTC by the API.
- Simulated P/L is in raw price points, not dollars. Contract multipliers, commissions, slippage, partial exits, and advanced fill logic are not included yet.
- The Strategy Tester, saved strategy rules, journal, analytics, market data integrations, and cloud deployment are future milestones.
- No live order execution is included.
