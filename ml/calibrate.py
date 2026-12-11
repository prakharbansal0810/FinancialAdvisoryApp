"""
Bayesian calibration with PyMC: does the data support the assumptions behind the projections?

A. Equity-market risk   Student-t model of weekly returns of an equal-weight basket of the world indices in the app.
                        Gives a credible range for annual volatility and for tail heaviness (nu), to compare with the
                        16% volatility and normal shocks the Monte-Carlo engine assumes.
B. Sector volatility    Hierarchical model: each stock's true volatility is drawn from its sector's distribution, and
                        its one-year realised volatility is a noisy measurement of it. Partial pooling gives sector
                        levels with credible intervals instead of raw averages.

Output      app/data/calibration.js   (display only)
Run         .venv/bin/python ml/calibrate.py
"""
from __future__ import annotations

import json
import time

import numpy as np
import pymc as pm
import arviz as az

from common import DATA, load_market, load_stocks, log_returns, weekly_prices

ASSUMED_EQUITY_VOL = 16.0     # engine/assumptions.js: baseline equity volatility, %
SQ52 = 52 ** 0.5
CI = (3, 97)                  # 94% equal-tailed interval, the ArviZ default level


def q(x, scale=1.0, nd=1):
    lo, mid, hi = np.percentile(x, [CI[0], 50, CI[1]])
    return [round(float(v) * scale, nd) for v in (mid, lo, hi)]


def equity_model(draws=1000, tune=1000):
    mk = load_market()["markets"]
    series = []
    for m in mk:
        p = weekly_prices({"sp": m.get("sp"), "sl": m.get("sl"), "sh": m.get("sh")})
        if p is not None:
            series.append(log_returns(p))
    R = np.array(series)                                   # indices x 51 weeks
    basket = R.mean(0)                                     # equal-weight global basket
    with pm.Model():
        mu = pm.Normal("mu", 0, 0.01)
        scale = pm.HalfNormal("scale", 0.05)
        nu = pm.Gamma("nu_m2", 2, 0.1) + 2                 # tails: nu>2, prior mean 22 (Juarez & Steel style)
        pm.StudentT("r", nu=nu, mu=mu, sigma=scale, observed=basket)
        pm.Deterministic("nu", nu)
        pm.Deterministic("ann_vol", scale * pm.math.sqrt(nu / (nu - 2)) * SQ52 * 100)
        pm.Deterministic("ann_ret", mu * 52 * 100)
        idata = pm.sample(draws=draws, tune=tune, chains=4, cores=4, target_accept=0.95, random_seed=11, progressbar=False)
    post = idata.posterior
    vol = post["ann_vol"].values.ravel(); nu = post["nu"].values.ravel()
    return {
        "indices": int(len(series)), "weeks": int(basket.size),
        "annVol": q(vol), "nu": q(nu, nd=1), "pNuBelow10": round(float((nu < 10).mean()), 3),
        "assumedVol": ASSUMED_EQUITY_VOL, "assumedInside": bool(np.percentile(vol, CI[0]) <= ASSUMED_EQUITY_VOL <= np.percentile(vol, CI[1])),
        "sampleVol": round(float(basket.std(ddof=1) * SQ52 * 100), 1), "idata": idata,
    }


def sector_model(draws=1000, tune=1500):
    stocks, meta = load_stocks()
    names = meta["sectors"]
    y, sec, se = [], [], []
    for s in stocks:
        p = weekly_prices(s)
        if p is None or s["sc"] is None or s["sc"] < 0:
            continue
        r = log_returns(p)
        m2 = np.mean(r ** 2)
        kurt = np.clip(np.mean(r ** 4) / m2 ** 2, 2.0, 30.0)
        y.append(np.log(np.sqrt(m2)))
        se.append(np.sqrt((kurt - 1) / (4 * len(r))))        # delta method: Var[log RMS] ~ (kurtosis - 1) / (4 n)
        sec.append(s["sc"])
    y, sec, se = np.array(y), np.array(sec), np.array(se); K = len(names)
    with pm.Model():
        mu_s = pm.Normal("mu_s", np.log(0.04), 1.0, shape=K)          # weekly log-vol level per sector (100+ stocks each: data dominates)
        tau = pm.HalfNormal("tau", 0.5, shape=K)
        logsig = pm.Normal("logsig", mu_s[sec], tau[sec], shape=len(y))   # centred: each stock's data is informative (noise << spread)
        pm.Normal("y", logsig, se, observed=y)                         # measurement noise is known per stock, so tau is identified
        pm.Deterministic("sector_vol", pm.math.exp(mu_s) * SQ52 * 100)
        idata = pm.sample(draws=draws, tune=tune, chains=4, cores=4, target_accept=0.95, random_seed=12, progressbar=False)
    post = idata.posterior
    sv = post["sector_vol"].values.reshape(-1, K); tau_s = post["tau"].values.reshape(-1, K)
    raw = [float(np.exp(np.mean(y[sec == k])) * SQ52 * 100) for k in range(K)]
    counts = [int((sec == k).sum()) for k in range(K)]
    sectors = [{"name": names[k], "n": counts[k], "vol": q(sv[:, k], nd=1), "spread": q(tau_s[:, k], nd=2), "rawMean": round(raw[k], 1)}
               for k in range(K) if counts[k] > 0]
    return {"stocks": int(len(y)), "sectors": sectors, "medianSE": round(float(np.median(se)), 3), "idata": idata}


def diagnostics(idata):
    div = int(idata.sample_stats["diverging"].values.sum())
    rhat = az.rhat(idata.posterior)
    ess = az.ess(idata.posterior)
    r_max = float(max(float(np.nanmax(v.values)) for v in rhat.data_vars.values()))
    for k, v in rhat.data_vars.items():
        if float(np.nanmax(v.values)) > 1.01:
            print(f"    r_hat > 1.01 in {k}: max {float(np.nanmax(v.values)):.3f}, ess min {float(np.nanmin(ess[k].values)):.0f}")
    e_min = float(min(float(np.nanmin(v.values)) for v in ess.data_vars.values()))
    return {"maxRhat": round(r_max, 3), "minEss": int(e_min), "divergences": div}


def main():
    t0 = time.time()
    eq = equity_model(); eq_d = diagnostics(eq.pop("idata")); print(f"A done {time.time() - t0:.0f}s", {k: eq[k] for k in ('annVol', 'nu', 'pNuBelow10', 'sampleVol')}, eq_d)
    sc = sector_model(); sc_d = diagnostics(sc.pop("idata")); print(f"B done {time.time() - t0:.0f}s", sc["medianSE"], sc_d)
    for s in sc["sectors"]:
        print(f"  {s['name']:<24} n={s['n']:<4} vol {s['vol'][0]:>5.1f}% [{s['vol'][1]:.1f}, {s['vol'][2]:.1f}]  raw {s['rawMean']}")
    out = {"asOf": load_stocks()[1]["asOf"], "equity": {**eq, "diag": eq_d}, "sector": {**sc, "diag": sc_d}}
    (DATA / "calibration.js").write_text("window.MERIDIAN_CALIB=" + json.dumps(out, separators=(",", ":")) + ";\n")
    print(f"wrote app/data/calibration.js in {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
