from __future__ import annotations

from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from typing import Any
import os
import json
import urllib.request
import urllib.parse
import time as time_module
import urllib.error
from datetime import datetime, timedelta

import pandas as pd
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

app = FastAPI(title="Backtest Lab API", version="0.1.0")
load_dotenv(Path(__file__).resolve().parent / ".env")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[],
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

REQUIRED = {"time", "open", "high", "low", "close"}

def parse_time(value: Any) -> int:
    if pd.isna(value):
        raise ValueError("Empty timestamp")
    if isinstance(value, (int, float)):
        # Treat large values as milliseconds, otherwise seconds.
        numeric = float(value)
        return int(numeric / 1000 if numeric > 10_000_000_000 else numeric)
    parsed = pd.to_datetime(value, utc=True, errors="raise")
    return int(parsed.timestamp())

@app.get("/api/health")
def health():
    return {"status": "ok", "service": "Backtest Lab API"}

@app.get("/api/sample-data")
def sample_data():
    """Return bundled sample NQ candles without requiring a CSV upload."""
    sample_path = Path(__file__).resolve().parents[1] / "sample_data" / "sample_nq.csv"
    if not sample_path.is_file():
        raise HTTPException(status_code=404, detail="Bundled sample_nq.csv was not found. Re-download the complete project ZIP.")
    try:
        df = pd.read_csv(sample_path)
        df["time"] = df["time"].apply(parse_time)
        for col in ["open", "high", "low", "close"]:
            df[col] = pd.to_numeric(df[col], errors="raise")
        if "volume" not in df.columns:
            df["volume"] = 0
        df["volume"] = pd.to_numeric(df["volume"], errors="coerce").fillna(0)
        df = df.sort_values("time").drop_duplicates(subset=["time"], keep="last")
        candles = [{"time": int(row.time), "open": float(row.open), "high": float(row.high), "low": float(row.low), "close": float(row.close), "volume": float(row.volume)} for row in df.itertuples(index=False)]
        if len(candles) < 2:
            raise ValueError("Sample dataset must contain at least two candles.")
        return {"filename": "sample_nq.csv", "count": len(candles), "candles": candles}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Could not load bundled sample data: {exc}") from exc

@app.post("/api/import-csv")
async def import_csv(file: UploadFile = File(...)):
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a .csv file.")
    raw = await file.read()
    if len(raw) > 50 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="CSV is larger than the 50 MB starter limit.")
    try:
        df = pd.read_csv(BytesIO(raw))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not read CSV: {exc}") from exc

    # Normalise common vendor column names.
    aliases = {
        "timestamp": "time", "datetime": "time", "date": "time",
        "o": "open", "h": "high", "l": "low", "c": "close", "v": "volume",
    }
    df.columns = [str(c).strip().lower() for c in df.columns]
    df = df.rename(columns={c: aliases.get(c, c) for c in df.columns})
    missing = REQUIRED - set(df.columns)
    if missing:
        raise HTTPException(
            status_code=400,
            detail="Missing required columns: " + ", ".join(sorted(missing)) +
                   ". Required: time, open, high, low, close. Optional: volume."
        )

    try:
        df["time"] = df["time"].apply(parse_time)
        for col in ["open", "high", "low", "close"]:
            df[col] = pd.to_numeric(df[col], errors="raise")
        if "volume" in df.columns:
            df["volume"] = pd.to_numeric(df["volume"], errors="coerce").fillna(0)
        else:
            df["volume"] = 0
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid time or price value: {exc}") from exc

    df = df.dropna(subset=["time", "open", "high", "low", "close"])
    df = df.sort_values("time").drop_duplicates(subset=["time"], keep="last")
    valid = (
        (df["high"] >= df[["open", "close", "low"]].max(axis=1)) &
        (df["low"] <= df[["open", "close", "high"]].min(axis=1)) &
        (df[["open", "high", "low", "close"]] > 0).all(axis=1)
    )
    df = df.loc[valid]
    if df.empty:
        raise HTTPException(status_code=400, detail="No valid OHLC candles found in this CSV.")

    candles = [
        {
            "time": int(row.time),
            "open": float(row.open),
            "high": float(row.high),
            "low": float(row.low),
            "close": float(row.close),
            "volume": float(row.volume),
        }
        for row in df.itertuples(index=False)
    ]
    return {"filename": file.filename, "count": len(candles), "candles": candles}



@app.get("/api/market-data/massive")
def massive_market_data(
    ticker: str = "MNQH7",
    date: str = "2026-12-30",
    start_date: str | None = None,
    end_date: str | None = None,
    limit: int = 5000
):
    api_key = os.getenv("MASSIVE_API_KEY")

    if not api_key:
        raise HTTPException(status_code=500, detail="Massive API key is not configured.")

    if limit < 1 or limit > 5000:
        raise HTTPException(status_code=400, detail="Limit must be between 1 and 5000.")

    try:
        range_start = datetime.strptime(start_date or date, "%Y-%m-%d")
        range_end = datetime.strptime(end_date, "%Y-%m-%d") + timedelta(days=1) if end_date else range_start + timedelta(days=1)
        day_count = (range_end.date() - range_start.date()).days
        if day_count < 1 or day_count > 31:
            raise HTTPException(status_code=400, detail="Massive date range must be between 1 and 31 calendar days.")

        params = urllib.parse.urlencode({
            "resolution": "1min",
            "window_start.gte": range_start.strftime("%Y-%m-%d"),
            "window_start.lt": range_end.strftime("%Y-%m-%d"),
            "limit": limit,
            "sort": "window_start.asc"
        })

        url = f"https://api.massive.com/futures/v1/aggs/{ticker}?{params}"

        candles = []
        pages = 0
        max_pages = 20

        while url and pages < max_pages:
            request = urllib.request.Request(
                url,
                headers={"Authorization": f"Bearer {api_key}"}
            )

            # Massive may briefly rate-limit requests. Respect Retry-After when
            # provided, otherwise wait progressively before retrying the same page.
            for attempt in range(4):
                try:
                    with urllib.request.urlopen(request, timeout=30) as response:
                        data = json.loads(response.read())
                    break
                except urllib.error.HTTPError as http_error:
                    if http_error.code != 429 or attempt == 3:
                        raise
                    retry_after = http_error.headers.get("Retry-After")
                    try:
                        wait_seconds = float(retry_after) if retry_after else 5 * (attempt + 1)
                    except (TypeError, ValueError):
                        wait_seconds = 5 * (attempt + 1)
                    time_module.sleep(min(max(wait_seconds, 1), 30))

            for candle in data.get("results", []):
                candles.append({
                    "time": int(candle["window_start"] // 1_000_000_000),
                    "open": float(candle["open"]),
                    "high": float(candle["high"]),
                    "low": float(candle["low"]),
                    "close": float(candle["close"]),
                    "volume": float(candle.get("volume", 0))
                })

            url = data.get("next_url")
            pages += 1

        candles.sort(key=lambda candle: candle["time"])

        return {
            "ticker": ticker,
            "date": date,
            "start_date": range_start.strftime("%Y-%m-%d"),
            "end_date": (range_end - timedelta(days=1)).strftime("%Y-%m-%d"),
            "count": len(candles),
            "candles": candles,
            "has_more": bool(url)
        }

    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Massive data request failed: {exc}"
        ) from exc

