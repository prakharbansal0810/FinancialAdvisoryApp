#!/usr/bin/env python3
"""
Meridian data pipeline
======================

Builds the static market snapshot the web app reads (app/data/*.js).

Why a pipeline instead of live calls?  The old app downloaded ~90 tickers from Yahoo on
every click (slow, flaky, tiny universe).  Here the heavy lifting is done once, offline:

  1. SCREEN   – ask Yahoo's screener for every listed company per exchange, then keep only
                the *relevant* ones: big enough, liquid enough, tradable, no duplicate
                listings, no penny stocks, at least ~1.5 years of history.
  2. FUNDAMENTALS – P/E, P/B, margins, ROE, growth, leverage, payout, dividend yield.
  3. PRICES   – 15 months of daily prices -> volatility, drawdown, beta, momentum, sparkline.
  4. SCORE    – six transparent factor scores (0-100): Value, Quality, Growth, Momentum,
                Low-volatility, Income.  Pure statistics, no machine learning, no AI.
  5. FUNDS    – a curated, *verified* list of ETFs (equity / bonds / gold / REIT / cash / crypto).
  6. WRITE    – compact columnar JS files (loadable by double-clicking index.html).

Usage
-----
    pip install -r pipeline/requirements.txt
    python pipeline/build_data.py                 # everything (≈ 20-30 min the first time)
    python pipeline/build_data.py --stage funds   # one stage only
    python pipeline/build_data.py --limit 40      # tiny dev build

Intermediate results are cached in pipeline/.cache so an interrupted run resumes.
"""
from __future__ import annotations

import argparse
import base64
import datetime as dt
import json
import logging
import math
import os
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pandas as pd
import yfinance as yf
from yfinance import EquityQuery as EQ

sys.path.insert(0, os.path.dirname(__file__))
from funds_catalog import FUNDS  # noqa: E402

logging.getLogger("yfinance").setLevel(logging.CRITICAL)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CACHE = os.path.join(os.path.dirname(__file__), ".cache")
OUT = os.path.join(ROOT, "app", "data")
os.makedirs(CACHE, exist_ok=True)
os.makedirs(OUT, exist_ok=True)

# ───────────────────────────── configuration ─────────────────────────────
# country -> (currency, exchanges, max stocks kept, min market-cap USD m, benchmark index)
COUNTRIES = {
    "US": ("USD", ["NMS", "NYQ", "NGM", "NCM", "ASE"], 1500, 2000, "^GSPC"),
    "IN": ("INR", ["NSI"], 700, 700, "^NSEI"),
    "GB": ("GBP", ["LSE"], 230, 1500, "^FTSE"),
    "DE": ("EUR", ["GER"], 150, 1500, "^GDAXI"),
    "FR": ("EUR", ["PAR"], 150, 1500, "^FCHI"),
    "NL": ("EUR", ["AMS"], 60, 1500, "^AEX"),
    "CH": ("CHF", ["EBS"], 80, 1500, "^SSMI"),
    "IT": ("EUR", ["MIL"], 60, 1500, "FTSEMIB.MI"),
    "ES": ("EUR", ["MCE"], 60, 1500, "^IBEX"),
    "SE": ("SEK", ["STO"], 90, 1500, "^OMX"),
    "DK": ("DKK", ["CPH"], 45, 1500, "^OMXC25"),
    "JP": ("JPY", ["JPX"], 330, 1500, "^N225"),
    "HK": ("HKD", ["HKG"], 240, 1500, "^HSI"),
    "AU": ("AUD", ["ASX"], 190, 1500, "^AXJO"),
    "CA": ("CAD", ["TOR"], 210, 1500, "^GSPTSE"),
    "SG": ("SGD", ["SES"], 45, 1000, "^STI"),
    "KR": ("KRW", ["KSC", "KOE"], 190, 1500, "^KS11"),
    "TW": ("TWD", ["TAI"], 190, 1500, "^TWII"),
    "BR": ("BRL", ["SAO"], 100, 1500, "^BVSP"),
}
MIN_ADV_USD = 2_000_000  # average daily traded value (3 months)
MIN_ADV_USD_US = 3_000_000
MIN_PRICE_USD = 1.5
MIN_HISTORY_DAYS = 400

SECTORS = [
    "Technology", "Financial Services", "Healthcare", "Consumer Cyclical", "Consumer Defensive",
    "Industrials", "Energy", "Utilities", "Real Estate", "Basic Materials", "Communication Services",
]

# values-based exclusion flags derived from Yahoo's industry names
EXCL = {"tobacco": 1, "alcohol": 2, "gambling": 4, "weapons": 8, "fossil": 16}


def exclusion_mask(industry: str | None) -> int:
    if not industry:
        return 0
    i = industry.lower()
    m = 0
    if "tobacco" in i:
        m |= EXCL["tobacco"]
    if "brewers" in i or "wineries" in i or "distillers" in i:
        m |= EXCL["alcohol"]
    if "gambling" in i or "casino" in i:
        m |= EXCL["gambling"]
    if "aerospace & defense" in i:
        m |= EXCL["weapons"]
    if i.startswith("oil & gas") or "coal" in i:
        m |= EXCL["fossil"]
    return m


# ───────────────────────────── helpers ─────────────────────────────
def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


def jdump(path, obj):
    with open(path, "w") as f:
        json.dump(obj, f, separators=(",", ":"), default=str)


def jload(path, default=None):
    if os.path.exists(path):
        with open(path) as f:
            return json.load(f)
    return default


def norm_name(n: str | None) -> str:
    if not n:
        return ""
    n = n.lower()
    n = re.sub(r"\b(class|cl)\s+[a-z]\b", "", n)
    n = re.sub(r"\b(inc|corp|corporation|ltd|limited|plc|ag|sa|nv|se|co|company|holdings?|group|the|adr|ads|ord|shs|spa|ab|as|asa|oyj)\b", "", n)
    return re.sub(r"[^a-z0-9]", "", n)


def clean(v, nd=2):
    """float -> rounded float or None (NaN / inf safe)."""
    try:
        if v is None:
            return None
        v = float(v)
        if math.isnan(v) or math.isinf(v):
            return None
        return round(v, nd)
    except Exception:
        return None


def retry(fn, tries=4, base=4.0):
    for k in range(tries):
        try:
            return fn()
        except Exception as e:  # noqa: BLE001
            msg = str(e).lower()
            if k == tries - 1:
                raise
            time.sleep(base * (3 ** k) if ("too many" in msg or "429" in msg) else 1.5 * (k + 1))


# ───────────────────────────── FX ─────────────────────────────
CURRENCIES = ["INR", "EUR", "GBP", "JPY", "HKD", "AUD", "CAD", "SGD", "KRW", "TWD", "BRL", "CHF",
              "SEK", "DKK", "NOK", "AED", "CNY", "NZD", "ZAR", "MXN", "SAR", "THB", "IDR", "MYR"]


def fetch_fx() -> dict:
    """USD per 1 unit of each currency."""
    path = os.path.join(CACHE, "fx.json")
    fx = {"USD": 1.0}
    tick = [f"USD{c}=X" for c in CURRENCIES]
    df = retry(lambda: yf.download(tick, period="10d", interval="1d", progress=False, auto_adjust=True, threads=True))
    close = df["Close"].ffill().iloc[-1]
    for c in CURRENCIES:
        v = close.get(f"USD{c}=X")
        if v and not math.isnan(v) and v > 0:
            fx[c] = 1.0 / float(v)
    if len(fx) < 8:
        fx = jload(path, fx)
    jdump(path, fx)
    return fx


# ───────────────────────────── stage 1: screen ─────────────────────────────
def stage_screen(fx: dict, limit: int | None, only: list[str] | None) -> list[dict]:
    rows: list[dict] = []
    today_ms = time.time() * 1000
    for cc, (cur, exs, cap, minmc, _bench) in COUNTRIES.items():
        if only and cc not in only:
            continue
        thr_local = minmc * 1e6 / fx[cur]
        q = EQ("and", [EQ("is-in", ["exchange", *exs]), EQ("gt", ["intradaymarketcap", thr_local])])
        got: list[dict] = []
        offset = 0
        want = int(cap * 2.2) if not limit else limit * 3
        while True:
            r = retry(lambda: yf.screen(q, offset=offset, size=250, sortField="intradaymarketcap", sortAsc=False))
            qs = r.get("quotes", [])
            got += qs
            if len(qs) < 250 or len(got) >= want:
                break
            offset += 250
            time.sleep(0.4)
        kept = []
        for x in got:
            try:
                cur_q = x.get("currency") or cur
                price = x.get("regularMarketPrice")
                mc = x.get("marketCap")
                if not price or not mc or x.get("quoteType") != "EQUITY":
                    continue
                if cur_q == "GBp":  # London quotes pence; marketCap is already in pounds
                    price, cur_q = price / 100.0, "GBP"
                if cur_q not in fx:
                    continue
                pu = price * fx[cur_q]
                mc_usd = mc * fx[cur_q]
                adv = (x.get("averageDailyVolume3Month") or 0) * pu
                ft = x.get("firstTradeDateMilliseconds") or 0
                if ft and (today_ms - ft) / 86400000 < MIN_HISTORY_DAYS:
                    continue
                if pu < MIN_PRICE_USD or mc_usd < minmc * 1e6 * 0.98:
                    continue
                if adv < (MIN_ADV_USD_US if cc == "US" else MIN_ADV_USD):
                    continue
                kept.append({
                    "s": x["symbol"], "n": (x.get("longName") or x.get("shortName") or x["symbol"]).strip(),
                    "x": x.get("fullExchangeName") or "", "c": cc, "u": cur_q, "mc": mc_usd / 1e6,
                    "p": price, "pu": pu, "adv": adv / 1e6,
                    "pe": x.get("trailingPE"), "fpe": x.get("forwardPE"), "pb": x.get("priceToBook"),
                    "dy": x.get("dividendYield"), "eps": x.get("epsTrailingTwelveMonths"),
                    "epsf": x.get("epsForward"), "w52": x.get("fiftyTwoWeekChangePercent"),
                })
            except Exception:  # noqa: BLE001
                continue
        log(f"screen {cc}: {len(got):5d} raw -> {len(kept):5d} pass filters")
        rows += kept
    # cross-listing de-dup: keep the listing with the highest traded value
    best: dict[str, dict] = {}
    for r in rows:
        k = norm_name(r["n"]) or r["s"]
        if k not in best or r["adv"] > best[k]["adv"]:
            best[k] = r
    rows = list(best.values())
    # per-country cap
    out = []
    for cc, (_cur, _exs, cap, *_r) in COUNTRIES.items():
        sub = sorted([r for r in rows if r["c"] == cc], key=lambda r: -r["mc"])
        out += sub[: (limit or cap)]
    log(f"screen total after de-dup & caps: {len(out)} (from {len(rows)})")
    return out


# ───────────────────────────── curated extras ─────────────────────────────
# (symbol, country, forced sector, forced industry) – e.g. Indian REIT units, which Yahoo does not screen as equities
EXTRAS = [
    ("EMBASSY.NS", "IN", "Real Estate", "REIT - Office"),
    ("MINDSPACE.NS", "IN", "Real Estate", "REIT - Office"),
    ("BIRET.NS", "IN", "Real Estate", "REIT - Office"),
    ("NXST.NS", "IN", "Real Estate", "REIT - Retail"),
]
EXTRA_META = {e[0]: (e[2], e[3]) for e in EXTRAS}


def stage_extras(fx: dict) -> list[dict]:
    rows = []
    for sym, cc, _sec, _ind in EXTRAS:
        try:
            i = retry(lambda: yf.Ticker(sym).info)
            cur = i.get("currency") or COUNTRIES[cc][0]
            price = i.get("currentPrice") or i.get("regularMarketPrice")
            mc = i.get("marketCap")
            if not price or not mc or cur not in fx:
                log(f"  extra {sym}: no price/market cap, skipped")
                continue
            adv = (i.get("averageVolume") or i.get("averageDailyVolume3Month") or 0) * price * fx[cur]
            rows.append({"s": sym, "n": i.get("longName") or sym, "x": i.get("fullExchangeName") or "NSE", "c": cc, "u": cur,
                         "mc": mc * fx[cur] / 1e6, "p": price, "pu": price * fx[cur], "adv": adv / 1e6,
                         "pe": i.get("trailingPE"), "fpe": i.get("forwardPE"), "pb": i.get("priceToBook"),
                         "dy": i.get("dividendYield"), "eps": i.get("trailingEps"), "epsf": i.get("forwardEps"), "w52": None})
            log(f"  extra {sym}: ok (mcap ${mc * fx[cur] / 1e9:.1f}B)")
        except Exception as e:  # noqa: BLE001
            log(f"  extra {sym}: failed ({str(e)[:60]})")
    return rows


# ───────────────────────────── stage 2: fundamentals ─────────────────────────────
INFO_KEYS = ["sector", "industry", "returnOnEquity", "profitMargins", "operatingMargins", "revenueGrowth",
             "earningsGrowth", "debtToEquity", "currentRatio", "beta", "payoutRatio", "dividendYield",
             "trailingEps", "forwardEps", "recommendationKey"]


def stage_info(symbols: list[str]) -> dict:
    path = os.path.join(CACHE, "info.json")
    cache = jload(path, {})
    todo = [s for s in symbols if s not in cache]
    log(f"fundamentals: {len(symbols)} symbols, {len(todo)} to fetch")
    done = 0

    def one(sym):
        try:
            inf = retry(lambda: yf.Ticker(sym).info)
            return sym, {k: inf.get(k) for k in INFO_KEYS}
        except Exception:  # noqa: BLE001
            return sym, None

    t0 = time.time()
    with ThreadPoolExecutor(6) as ex:
        for sym, d in ex.map(one, todo):
            cache[sym] = d or {}
            done += 1
            if done % 250 == 0:
                jdump(path, cache)
                log(f"  info {done}/{len(todo)}  ({done / (time.time() - t0):.1f}/s)")
    jdump(path, cache)
    return cache


# ───────────────────────────── stage 3: prices ─────────────────────────────
def spark(close: pd.Series, n=52):
    w = close.resample("W-FRI").last().dropna().tail(n)
    if len(w) < 12:
        return None, None, None
    lo, hi = float(w.min()), float(w.max())
    if hi <= lo:
        return None, None, None
    b = np.round((w.values - lo) / (hi - lo) * 255).astype(np.uint8).tobytes()
    return base64.urlsafe_b64encode(b).decode().rstrip("="), lo, hi


def price_metrics(close: pd.Series, bench_ret: pd.Series | None):
    close = close.dropna()
    if len(close) < 120:
        return None
    c = close.iloc[-253:] if len(close) >= 253 else close
    lr = np.log(c).diff().dropna()
    vol = float(lr.std() * math.sqrt(252))
    last = float(c.iloc[-1])

    def ret(n):
        return float(last / c.iloc[-1 - n] - 1) if len(c) > n else None

    r12 = float(last / c.iloc[0] - 1) if len(c) >= 200 else None
    r1, r3, r6 = ret(21), ret(63), ret(126)
    mom = float(c.iloc[-22] / c.iloc[0] - 1) if len(c) >= 200 else None
    dd = float((c / c.cummax() - 1).min())
    hi = float(last / c.max() - 1)
    ma = float(last / c.iloc[-200:].mean() - 1) if len(c) >= 150 else None
    beta = None
    if bench_ret is not None:
        sr = c.pct_change().dropna()
        j = pd.concat([sr, bench_ret], axis=1, join="inner").dropna()
        if len(j) >= 120 and j.iloc[:, 1].var() > 0:
            beta = float(np.cov(j.iloc[:, 0], j.iloc[:, 1])[0, 1] / j.iloc[:, 1].var())
    sp, lo, hi_ = spark(close)
    return dict(r1=r1, r3=r3, r6=r6, r12=r12, mom=mom, vol=vol, dd=dd, hi=hi, ma=ma, beta=beta, sp=sp, sl=lo, sh=hi_)


def download_closes(tickers: list[str], period: str, chunk=120) -> dict[str, pd.Series]:
    out: dict[str, pd.Series] = {}
    for i in range(0, len(tickers), chunk):
        part = tickers[i: i + chunk]
        try:
            df = retry(lambda: yf.download(part, period=period, interval="1d", auto_adjust=True,
                                           progress=False, threads=True, group_by="ticker"))
        except Exception as e:  # noqa: BLE001
            log("  download chunk failed:", str(e)[:80])
            continue
        for t in part:
            try:
                s = df[t]["Close"] if len(part) > 1 else df["Close"]
                s = s.dropna()
                if len(s):
                    out[t] = s
            except Exception:  # noqa: BLE001
                pass
        log(f"  prices {min(i + chunk, len(tickers))}/{len(tickers)}")
    return out


def stage_prices(rows: list[dict]) -> dict:
    path = os.path.join(CACHE, "prices.json")
    cache = jload(path, {})
    benches = sorted({c[4] for c in COUNTRIES.values()})
    bcl = download_closes(benches, "15mo", chunk=30)
    bench_ret = {b: s.pct_change().dropna() for b, s in bcl.items()}
    todo = [r["s"] for r in rows if r["s"] not in cache]
    log(f"prices: {len(rows)} symbols, {len(todo)} to fetch")
    cl = download_closes(todo, "15mo")
    bymap = {r["s"]: r for r in rows}
    for s, ser in cl.items():
        # London prices are in pence -> convert so sparkline is in pounds
        if bymap[s]["x"] in ("LSE",) or s.endswith(".L"):
            ser = ser / 100.0
        m = price_metrics(ser, bench_ret.get(COUNTRIES[bymap[s]["c"]][4]))
        cache[s] = m or {}
    jdump(path, cache)
    return cache


# ───────────────────────────── stage 4: scoring ─────────────────────────────
def pct_rank(s: pd.Series, higher=True, by=None) -> pd.Series:
    r = (s.groupby(by).rank(pct=True) if by is not None else s.rank(pct=True)) * 100
    return r if higher else 100 - r


def rank2(df: pd.DataFrame, col: str, higher=True) -> pd.Series:
    """Blend of rank within the same market and within the same sector (global)."""
    return 0.5 * pct_rank(df[col], higher, df["c"]) + 0.5 * pct_rank(df[col], higher, df["sector"])


def wavg(parts: list[tuple[pd.Series, float]]) -> pd.Series:
    num = sum((s.fillna(0) * w) for s, w in parts)
    den = sum((s.notna().astype(float) * w) for s, w in parts)
    return (num / den.replace(0, np.nan))


def score_factors(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    fin = df["sector"].isin(["Financial Services", "Real Estate"])
    pe_use = df["fpe"].where((df["fpe"] > 0) & (df["fpe"] < 250), df["pe"].where((df["pe"] > 0) & (df["pe"] < 250)))
    df["ep"] = 1.0 / pe_use
    df.loc[df["eps"].fillna(1) <= 0, "ep"] = 0.0  # loss-making -> worst earnings yield
    df["bp"] = 1.0 / df["pb"].where(df["pb"] > 0)
    # Value
    df["fV"] = wavg([(rank2(df, "ep"), 0.6), (rank2(df, "bp"), 0.4)])
    # Quality
    de = (df["de"].clip(0, 5)).where(~fin)
    cr = df["cr"].clip(0, 3).where(~fin)
    df["fQ"] = wavg([
        (rank2(df.assign(x=df["roe"].clip(-0.3, 0.6)), "x"), 0.35),
        (rank2(df.assign(x=df["pm"].clip(-0.2, 0.5)), "x"), 0.25),
        (rank2(df.assign(x=df["om"].clip(-0.2, 0.5)), "x"), 0.15),
        (rank2(df.assign(x=de), "x", higher=False), 0.15),
        (rank2(df.assign(x=cr), "x"), 0.10),
    ])
    # Growth
    feg = (df["epsf"] / df["eps"] - 1).where((df["eps"] > 0) & (df["epsf"].notna()))
    df["fG"] = wavg([
        (rank2(df.assign(x=df["rg"].clip(-0.3, 1.0)), "x"), 0.40),
        (rank2(df.assign(x=df["eg"].clip(-0.5, 1.5)), "x"), 0.30),
        (rank2(df.assign(x=feg.clip(-0.5, 1.5)), "x"), 0.30),
    ])
    # Momentum (12-1 and 6m)
    df["fM"] = wavg([(pct_rank(df["mom"], True, df["c"]), 0.6), (pct_rank(df["r6"], True, df["c"]), 0.4)])
    # Low volatility (absolute, global)
    df["fL"] = wavg([(pct_rank(df["vol"], False), 0.5), (pct_rank(df["beta"], False, df["c"]), 0.25),
                     (pct_rank(df["dd"], True), 0.25)])
    # Income (sustainable dividend yield)
    dy = df["dy"].fillna(0).clip(0, 30)
    # a yield above ~6% is more often a warning than a reward: the score falls as the yield climbs
    eff = pd.Series(np.where(dy <= 6, dy, np.maximum(0, 6 - 0.6 * (dy - 6))), index=df.index)
    base = pct_rank(eff.where(dy > 0), True)
    unsust = (df["po"].fillna(0) > 0.9) | (df["eps"].fillna(1) <= 0)
    df["fY"] = base.where(~unsust, base * 0.4).fillna(0)
    return df


# ───────────────────────────── stage 5: build stocks file ─────────────────────────────
STOCK_COLS = ["s", "n", "x", "c", "u", "sc", "in", "mc", "p", "pu", "adv", "pe", "fpe", "pb", "dy", "po", "roe",
              "pm", "om", "rg", "eg", "de", "cr", "r1", "r3", "r6", "r12", "mom", "vol", "dd", "beta", "hi", "ma",
              "fV", "fQ", "fG", "fM", "fL", "fY", "ex", "sl", "sh", "sp"]


def build_stocks(rows: list[dict], info: dict, prices: dict, asof: str):
    recs = []
    for r in rows:
        i = dict(info.get(r["s"]) or {})
        if r["s"] in EXTRA_META:
            i["sector"], i["industry"] = EXTRA_META[r["s"]]
        p = prices.get(r["s"]) or {}
        if not p or not i.get("sector"):
            continue
        sector = i.get("sector")
        if sector not in SECTORS:
            continue
        recs.append({
            **r, "sector": sector, "industry": i.get("industry") or "",
            "roe": i.get("returnOnEquity"), "pm": i.get("profitMargins"), "om": i.get("operatingMargins"),
            "rg": i.get("revenueGrowth"), "eg": i.get("earningsGrowth"),
            "de": (i["debtToEquity"] / 100.0) if i.get("debtToEquity") is not None else None,
            "cr": i.get("currentRatio"), "po": i.get("payoutRatio"),
            "dy": i.get("dividendYield") if i.get("dividendYield") is not None else r.get("dy"),
            "epsf": i.get("forwardEps") if i.get("forwardEps") is not None else r.get("epsf"),
            "eps": i.get("trailingEps") if i.get("trailingEps") is not None else r.get("eps"),
            "beta": p.get("beta") if p.get("beta") is not None else i.get("beta"),
            **{k: p.get(k) for k in ["r1", "r3", "r6", "r12", "mom", "vol", "dd", "hi", "ma", "sp", "sl", "sh"]},
        })
    df = pd.DataFrame(recs)
    for col in ["pe", "fpe", "pb", "dy", "po", "roe", "pm", "om", "rg", "eg", "de", "cr", "eps", "epsf", "beta",
                "r1", "r3", "r6", "r12", "mom", "vol", "dd", "hi", "ma"]:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    # sanity filters on obviously broken data
    df = df[df["vol"].notna() & (df["vol"] < 3.0)]
    df = df[df["sp"].notna()]
    df = score_factors(df)
    log(f"stocks scored: {len(df)}")

    ind_list = sorted(df["industry"].dropna().unique().tolist())
    ind_idx = {n: k for k, n in enumerate(ind_list)}
    sec_idx = {n: k for k, n in enumerate(SECTORS)}

    def pc(v):
        return clean(v * 100, 1) if pd.notna(v) else None

    out_rows = []
    for _, r in df.sort_values("mc", ascending=False).iterrows():
        # percent-scaled fields
        row = [
            r["s"], r["n"], r["x"], r["c"], r["u"], sec_idx[r["sector"]], ind_idx.get(r["industry"], -1),
            int(round(r["mc"])), clean(r["p"], 2 if r["p"] < 1000 else 0), clean(r["pu"], 3), clean(r["adv"], 1),
            clean(r["pe"], 1) if (pd.notna(r["pe"]) and 0 < r["pe"] < 1000) else None,
            clean(r["fpe"], 1) if (pd.notna(r["fpe"]) and 0 < r["fpe"] < 1000) else None,
            clean(r["pb"], 2) if (pd.notna(r["pb"]) and r["pb"] > 0) else None,
            clean(r["dy"], 2), pc(r["po"]), pc(r["roe"]), pc(r["pm"]), pc(r["om"]), pc(r["rg"]), pc(r["eg"]),
            clean(r["de"], 2), clean(r["cr"], 2),
            pc(r["r1"]), pc(r["r3"]), pc(r["r6"]), pc(r["r12"]), pc(r["mom"]), pc(r["vol"]), pc(r["dd"]),
            clean(r["beta"], 2), pc(r["hi"]), pc(r["ma"]),
            *[int(round(r[k])) if pd.notna(r[k]) else None for k in ["fV", "fQ", "fG", "fM", "fL", "fY"]],
            exclusion_mask(r["industry"]),
            clean(r["sl"], 3), clean(r["sh"], 3), r["sp"],
        ]
        out_rows.append(row)

    payload = {
        "asOf": asof, "cols": STOCK_COLS, "sectors": SECTORS, "industries": ind_list,
        "excl": EXCL, "rows": out_rows,
    }
    path = os.path.join(OUT, "stocks.js")
    with open(path, "w") as f:
        f.write("window.MERIDIAN_STOCKS=" + json.dumps(payload, separators=(",", ":"), allow_nan=False) + ";\n")
    log(f"wrote {path}  ({os.path.getsize(path) / 1e6:.2f} MB, {len(out_rows)} stocks)")
    by_c = df.groupby("c").size().sort_values(ascending=False)
    log("by country:", dict(by_c))


# ───────────────────────────── stage 6: funds ─────────────────────────────
FUND_COLS = ["s", "n", "ac", "rg", "st", "acc", "u", "p", "aum", "er", "y", "r1", "r3", "vol", "dd", "fam", "sl", "sh", "sp"]


def stage_funds(fx: dict, asof: str, limit: int | None):
    cat = FUNDS[:limit] if limit else FUNDS
    syms = [c[0] for c in cat]
    log(f"funds: verifying {len(syms)} catalogue entries")
    cl = download_closes(syms, "4y", chunk=60)

    def info(sym):
        try:
            i = retry(lambda: yf.Ticker(sym).info)
            return sym, i
        except Exception:  # noqa: BLE001
            return sym, {}

    with ThreadPoolExecutor(6) as ex:
        infos = dict(ex.map(info, [s for s in syms if s in cl]))
    rows = []
    for sym, ac, rg, st, acc in cat:
        ser = cl.get(sym)
        if ser is None or len(ser) < 250:
            log(f"  drop {sym}: no/short history")
            continue
        i = infos.get(sym, {})
        cur = i.get("currency") or "USD"
        scale = 100.0 if cur == "GBp" else 1.0
        if cur == "GBp":
            cur = "GBP"
        ser = ser / scale
        last = float(ser.iloc[-1])
        m = price_metrics(ser, None)
        if not m:
            continue
        r3 = float(last / ser.iloc[-min(len(ser), 756)] - 1) if len(ser) > 600 else None
        aum = i.get("totalAssets")
        aum_usd = (aum * fx.get(i.get("financialCurrency") or "USD", 1.0) / 1e6) if aum else None
        er = i.get("netExpenseRatio")
        if er is None:
            er = i.get("annualReportExpenseRatio")
            er = er * 100 if er is not None and er < 0.1 else er
        y = i.get("yield")
        y = (y * 100 if y is not None and y < 1 else y) if y is not None else None
        if y is None and i.get("dividendYield") is not None:
            y = i.get("dividendYield")
        rows.append([
            sym, (i.get("longName") or i.get("shortName") or sym), ac, rg, st, acc, cur, clean(last, 2),
            clean(aum_usd, 0), clean(er, 3), clean(y, 2),
            clean(m["r12"] * 100, 1) if m["r12"] is not None else None,
            clean(r3 * 100, 1) if r3 is not None else None,
            clean(m["vol"] * 100, 1), clean(m["dd"] * 100, 1), i.get("fundFamily") or "",
            clean(m["sl"], 3), clean(m["sh"], 3), m["sp"],
        ])
    path = os.path.join(OUT, "funds.js")
    payload = {"asOf": asof, "cols": FUND_COLS, "rows": rows}
    with open(path, "w") as f:
        f.write("window.MERIDIAN_FUNDS=" + json.dumps(payload, separators=(",", ":"), allow_nan=False) + ";\n")
    log(f"wrote {path} ({len(rows)} funds kept of {len(cat)})")


# ───────────────────────────── stage 7: market snapshot ─────────────────────────────
BENCH_SHOW = [
    ("^GSPC", "S&P 500", "US"), ("^IXIC", "Nasdaq", "US"), ("^NSEI", "Nifty 50", "IN"), ("^BSESN", "Sensex", "IN"),
    ("^FTSE", "FTSE 100", "GB"), ("^GDAXI", "DAX", "DE"), ("^N225", "Nikkei 225", "JP"), ("^HSI", "Hang Seng", "HK"),
    ("GC=F", "Gold", "WORLD"), ("BTC-USD", "Bitcoin", "WORLD"), ("^TNX", "US 10Y yield", "US"),
]


def stage_market(fx: dict, asof: str):
    cl = download_closes([b[0] for b in BENCH_SHOW], "2y", chunk=20)
    items = []
    for sym, name, cc in BENCH_SHOW:
        s = cl.get(sym)
        if s is None or len(s) < 200:
            continue
        m = price_metrics(s, None)
        last = float(s.iloc[-1])
        items.append({"id": sym, "name": name, "cc": cc, "last": clean(last, 2),
                      "r1": clean(m["r1"] * 100, 1) if m["r1"] is not None else None,
                      "r12": clean(m["r12"] * 100, 1) if m["r12"] is not None else None,
                      "vol": clean(m["vol"] * 100, 1), "sl": clean(m["sl"], 3), "sh": clean(m["sh"], 3), "sp": m["sp"]})
    payload = {"asOf": asof, "fx": {k: round(v, 6) for k, v in fx.items()}, "markets": items}
    path = os.path.join(OUT, "market.js")
    with open(path, "w") as f:
        f.write("window.MERIDIAN_MARKET=" + json.dumps(payload, separators=(",", ":"), allow_nan=False) + ";\n")
    log(f"wrote {path} ({len(items)} market lines)")


# ───────────────────────────── main ─────────────────────────────
def main():
    ap = argparse.ArgumentParser(description="Build Meridian market data")
    ap.add_argument("--stage", default="all", choices=["all", "stocks", "funds", "market"])
    ap.add_argument("--limit", type=int, default=None, help="max stocks per country (dev builds)")
    ap.add_argument("--country", nargs="*", help="restrict to these country codes")
    ap.add_argument("--refresh", action="store_true", help="ignore cached fundamentals / prices")
    a = ap.parse_args()

    if a.refresh:
        for f in ("info.json", "prices.json", "universe.json"):
            p = os.path.join(CACHE, f)
            if os.path.exists(p):
                os.remove(p)
    asof = dt.date.today().isoformat()
    fx = fetch_fx()
    log("fx:", {k: round(v, 4) for k, v in list(fx.items())[:6]}, "…")

    if a.stage in ("all", "market"):
        stage_market(fx, asof)
    if a.stage in ("all", "funds"):
        stage_funds(fx, asof, a.limit)
    if a.stage in ("all", "stocks"):
        upath = os.path.join(CACHE, "universe.json")
        rows = None if (a.limit or a.country) else jload(upath)
        if rows is None:
            rows = stage_screen(fx, a.limit, a.country)
            if not (a.limit or a.country):
                jdump(upath, rows)
        if not a.limit and not a.country:
            have = {r["s"] for r in rows}
            rows += [r for r in stage_extras(fx) if r["s"] not in have]
        info = stage_info([r["s"] for r in rows])
        prices = stage_prices(rows)
        build_stocks(rows, info, prices, asof)
    log("done")


if __name__ == "__main__":
    main()
