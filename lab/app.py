"""Meridian lab: the same data and maths as the web app, in Streamlit. Run: .venv/bin/streamlit run lab/app.py"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import streamlit as st

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE)); sys.path.insert(0, str(HERE.parent / "ml"))
import engine_py as E                      # noqa: E402
from common import DATA, load_stocks       # noqa: E402
from screener_xlsx import to_bytes         # noqa: E402

st.set_page_config(page_title="Meridian lab", page_icon="📈", layout="wide")


def read_js(name):
    p = DATA / name
    if not p.exists():
        return None
    raw = p.read_text(); return json.loads(raw[raw.index("=") + 1:].strip().rstrip(";"))


@st.cache_data
def universe() -> tuple[pd.DataFrame, str]:
    rows, meta = load_stocks(); fc = (read_js("forecast.js") or {}).get("f", {})
    df = pd.DataFrame(rows); df["sector"] = df["sc"].map(lambda i: meta["sectors"][i] if i is not None and i >= 0 else None)
    df["country"] = df["c"]; df["mc_b"] = df["mc"] / 1000.0 if df["mc"].median() > 1e6 else df["mc"]
    df["fvol"] = df["s"].map(lambda s: fc.get(s, [None])[0])
    return df, meta["asOf"]


@st.cache_resource
def warm():
    E.shocks(); return True


st.title("Meridian lab")
df, as_of = universe()
st.caption(f"{len(df):,} stocks · snapshot {as_of} · educational, not advice")
t1, t2, t3 = st.tabs(["Screener", "Projection", "Models"])

with t1:
    c1, c2, c3, c4 = st.columns(4)
    countries = c1.multiselect("Country", sorted(df["country"].dropna().unique()), default=[])
    sectors = c2.multiselect("Sector", sorted(df["sector"].dropna().unique()), default=[])
    max_vol = c3.slider("Max volatility %", 10, 120, 60)
    min_q = c4.slider("Min quality score", 0, 100, 50)
    f = df[(df["vol"].fillna(999) <= max_vol) & (df["fQ"].fillna(0) >= min_q)]
    if countries: f = f[f["country"].isin(countries)]
    if sectors: f = f[f["sector"].isin(sectors)]
    f = f.sort_values("fQ", ascending=False)
    st.write(f"**{len(f):,}** match")
    show = ["s", "n", "country", "sector", "mc_b", "pe", "dy", "roe", "r12", "vol", "fvol", "fQ", "fV", "fG", "fM"]
    st.dataframe(f[show].head(500), width="stretch", hide_index=True)
    if len(f):
        st.scatter_chart(f.head(500), x="vol", y="r12", color="sector", x_label="Volatility %", y_label="1-year return %")
        st.download_button("Download Excel", to_bytes(f.head(1000)), "meridian-screener.xlsx",
                           "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

with t2:
    a, b, c = st.columns(3)
    initial = a.number_input("Starting amount", 0, 10**9, 500_000, step=50_000)
    monthly = b.number_input("Monthly investing", 0, 10**7, 20_000, step=1_000)
    years = c.slider("Years", 1, 40, 20)
    d, e, g = st.columns(3)
    mu = d.slider("Expected return % a year", 2.0, 14.0, 9.0, 0.5)
    vol = e.slider("Volatility %", 4.0, 30.0, 14.0, 0.5)
    infl = g.slider("Inflation %", 0.0, 10.0, 5.0, 0.5)
    target = st.number_input("Goal (today's money)", 0, 10**10, 5_000_000, step=500_000)
    with st.spinner("Preparing the seeded random stream (once)"):
        warm()
    sim = E.simulate(initial, monthly, years, mu, vol, infl)
    fan = pd.DataFrame({f"{int(p * 100)}th": sim["real"][p] for p in E.PCTS}, index=range(1, years + 1))
    st.line_chart(fan, x_label="Year", y_label="Value in today's money")
    final_real = sim["final"] / (1 + infl / 100) ** years
    st.metric("Chance of reaching the goal", f"{(final_real >= target).mean():.0%}")
    st.caption("1,500 seeded paths, the same stream as the web app, so results match it exactly.")

with t3:
    fc, cb = read_js("forecast.js"), read_js("calibration.js")
    if fc:
        m = fc["metrics"]
        st.subheader("Volatility outlook")
        st.write(f"{fc['model']} · {fc['windowWeeks']}-week window → {fc['horizonWeeks']}-week horizon · {m['nStocksTest']} unseen stocks")
        st.dataframe(pd.DataFrame({"RMSE (log vol)": m["rmseLogVol"], "MAE (vol points)": m["maeVolPts"], "RMSE forward in time": {k: v for k, v in m["forward"].items() if k != "windows"}}).round(4))
        st.write(f"80% interval covered **{m['coverage80']:.0%}** of outcomes on unseen stocks.")
    if cb:
        eq = cb["equity"]
        st.subheader("Bayesian calibration (PyMC)")
        st.write(f"World equity volatility last year: **{eq['annVol'][0]}%** (94% range {eq['annVol'][1]}–{eq['annVol'][2]}%), plans assume {eq['assumedVol']}%. "
                 f"Tail heaviness ν = {eq['nu'][0]} (range {eq['nu'][1]}–{eq['nu'][2]}): one year cannot separate fat tails from a normal.")
        st.dataframe(pd.DataFrame([{"Sector": s["name"], "Stocks": s["n"], "Typical vol %": s["vol"][0], "Low": s["vol"][1], "High": s["vol"][2]} for s in cb["sector"]["sectors"]]), hide_index=True)
        st.caption(f"R̂ ≤ {max(eq['diag']['maxRhat'], cb['sector']['diag']['maxRhat'])}, divergences {eq['diag']['divergences'] + cb['sector']['diag']['divergences']}.")
