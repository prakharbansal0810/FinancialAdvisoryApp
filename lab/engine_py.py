"""NumPy port of Meridian's numeric kernels (EMI, compounding, debt payoff, seeded Monte-Carlo).

Bit-for-bit the same random stream as the JavaScript engine (mulberry32 + Box-Muller, float32 shocks), so the same
inputs give the same percentiles. verify/check_py.py compares it with the JS golden vectors; the Streamlit lab reuses it.
"""
from __future__ import annotations

import math
from functools import lru_cache

import numpy as np

PATHS, MAXM, SEED = 1500, 600, 20260101
M32 = 0xFFFFFFFF


def _mulberry32(seed: int):
    a = seed & M32
    while True:
        a = (a + 0x6D2B79F5) & M32
        t = ((a ^ (a >> 15)) * (1 | a)) & M32
        t = ((t + (((t ^ (t >> 7)) * (61 | t)) & M32)) & M32) ^ t
        yield ((t ^ (t >> 14)) & M32) / 4294967296.0


@lru_cache(maxsize=1)
def shocks() -> np.ndarray:
    """PATHS x MAXM standard normals, identical to the JS engine's float32 matrix."""
    g = _mulberry32(SEED)
    z = np.empty(PATHS * MAXM, dtype=np.float32)
    for i in range(z.size):
        u = next(g)
        while u == 0:
            u = next(g)
        v = next(g)
        while v == 0:
            v = next(g)
        z[i] = math.sqrt(-2.0 * math.log(u)) * math.cos(2.0 * math.pi * v)
    return z.reshape(PATHS, MAXM)


def emi(principal: float, rate_pct: float, months: int) -> float:
    if principal <= 0 or months <= 0:
        return 0.0
    r = rate_pct / 1200
    return principal / months if r == 0 else principal * r * (1 + r) ** months / ((1 + r) ** months - 1)


def amortize(principal, rate_pct, months, extra=0.0, lump=0.0):
    r, pay = rate_pct / 1200, emi(principal, rate_pct, months)
    bal, interest, t = max(0.0, principal - lump), 0.0, 0
    while bal > 0.5 and t < months + 1:
        i = bal * r
        princ = min(bal, pay + extra - i)
        if princ <= 0:
            break
        bal -= princ; interest += i; t += 1
    return {"pay": pay, "months": t, "interest": interest}


def future_value(initial, monthly, years, rate_pct, step_up_pct=0.0):
    r, su, v = (1 + rate_pct / 100) ** (1 / 12) - 1, step_up_pct / 100, initial
    for t in range(years * 12):
        v = v * (1 + r) + monthly * (1 + su) ** (t // 12)
    return v


def payoff(debts, budget, method="avalanche"):
    ds = [dict(d) for d in debts]
    budget = max(budget, sum(d["min"] for d in ds))
    month, interest = 0, 0.0
    while any(d["bal"] > 0.5 for d in ds) and month < 600:
        month += 1
        pool = budget
        for d in ds:
            if d["bal"] > 0:
                i = d["bal"] * d["rate"] / 1200; d["bal"] += i; interest += i
        for d in ds:
            if d["bal"] > 0:
                pay = min(d["bal"], d["min"]); d["bal"] -= pay; pool -= pay
        live = sorted((d for d in ds if d["bal"] > 0.5), key=(lambda d: d["bal"]) if method == "snowball" else (lambda d: -d["rate"]))
        for d in live:
            if pool <= 0:
                break
            pay = min(d["bal"], pool); d["bal"] -= pay; pool -= pay
    return {"months": month, "interest": interest}


PCTS = (0.10, 0.25, 0.50, 0.75, 0.90)


def simulate(initial, contrib, years, mu_pct, vol_pct, infl_pct):
    """Monthly lognormal paths. Returns {'nominal': {p: array(years)}, 'real': {...}, 'final': sorted array}."""
    years = int(min(MAXM // 12, max(1, round(years))))
    mu, vol, infl = mu_pct / 100, max(vol_pct, 0.01) / 100, infl_pct / 100
    s2 = math.log(1 + vol * vol / (1 + mu) ** 2)
    m, sd = (math.log(1 + mu) - 0.5 * s2) / 12, math.sqrt(s2 / 12)
    z = shocks()[:, : years * 12].astype(np.float64)
    vals = np.full(PATHS, float(initial))
    nominal = {p: [] for p in PCTS}; real = {p: [] for p in PCTS}; final = None
    for t in range(years * 12):
        vals = (vals + contrib) * np.exp(m + sd * z[:, t])
        if (t + 1) % 12 == 0:
            srt = np.sort(vals); defl = (1 + infl) ** ((t + 1) // 12)
            for p in PCTS:
                v = float(np.percentile(srt, p * 100)); nominal[p].append(v); real[p].append(v / defl)
            final = srt
    return {"nominal": {p: np.array(v) for p, v in nominal.items()}, "real": {p: np.array(v) for p, v in real.items()}, "final": final}


def prob_at_least(sim, target):
    f = sim["final"]
    return float((f.size - np.searchsorted(f, target, side="left")) / f.size)
