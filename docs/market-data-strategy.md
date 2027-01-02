# Trading Lab market data strategy

## Goal
Keep Trading Lab usable without subscriptions, paid APIs, or mandatory cloud services. Historical data should be stored locally on the user's computer and remain available offline after it has been imported.

## Important distinction
Free to view does not automatically mean free to download, redistribute, bundle, or use commercially. Every provider adapter must record its source and permitted use. Do not scrape another backtesting website or bundle its private data.

## Data-source policy
1. Prefer datasets with an explicit open licence that permits the intended use.
2. Support user-owned broker/platform CSV exports as a universal route.
3. Support provider downloads only where the provider's terms permit the intended personal or commercial use.
4. Never make a paid subscription or API key mandatory.
5. Never describe delayed, sampled, CFD, forex, or synthetic data as exchange-traded CME futures data.
6. For any source whose terms are personal-use-only or unclear, keep it out of public bundled datasets and clearly label any optional personal-use workflow.

## Market priorities
- First: NQ, MNQ, ES, MES, GC and MGC, because these are the user's priority futures markets.
- Next: major forex pairs and crypto, where public historical data is more readily accessible.
- Later: equities and additional futures when a clearly permitted source is available.

## Futures data reality
High-quality, long-history, one-minute CME futures data is generally licensed. Free websites may have negotiated data rights, collected their own archive, or restrict data to playback inside their own website. Trading Lab must not assume it can reuse another site's data. Free samples are useful for development but may have no redistribution licence.

## Initial free sources to evaluate
- User-provided CSV exports: primary universal source; users control their own source rights.
- Exchange/public crypto APIs and downloadable datasets: candidate source for crypto, subject to each provider's terms and rate limits.
- Openly licensed forex datasets: candidate source, subject to checking whether redistribution and commercial use are allowed.
- Public daily stock/index datasets: candidate for higher-timeframe research, not a substitute for intraday futures.
- MarketParquet free sample: useful for private development/testing only after checking current terms; its published free-sample terms do not grant a general redistribution licence. Do not bundle it in a public Trading Lab release.
- Yahoo Finance/yfinance: personal/research-oriented access; do not use as a public redistribution backend or promise commercial rights.

## Local data library design
Store imported/downloaded data under a user data directory outside the source-code repository. Keep metadata for each dataset:
- market symbol and exact contract/series identity
- asset class and provider/source
- source timeframe and timezone
- first/last timestamp and candle count
- adjustment/roll method (or unknown)
- licence/usage note and import date

Normalise timestamps to UTC internally while preserving the source timezone in metadata. Validate OHLC values, sort chronologically, deduplicate by timestamp and contract identity, and never silently combine different contracts or adjustment bases. Build higher timeframes from lower-timeframe candles only when the source resolution supports it.

## Implementation order
1. Build persistent local data-library storage and a dataset catalogue.
2. Improve CSV import so the user can select market, contract, timeframe and timezone; save imports into the library rather than only loading them temporarily.
3. Add safe provider adapters one at a time, starting with sources that have explicit permitted use and no required paid key.
4. Add dataset selection/loading to the chart and display source, contract, timezone, date range and resolution.
5. Improve chart navigation and replay performance for large histories.
6. Add automated data-quality checks for gaps, duplicates, malformed candles, timezone shifts and contract rolls.

## User-facing honesty
Always show whether data is historical, delayed or live; identify the provider; show the date range and resolution; and disclose missing volume, spread, tick sequence, order-book and contract-roll limitations. No dataset should be marketed as tick-accurate when it contains only OHLC bars.
