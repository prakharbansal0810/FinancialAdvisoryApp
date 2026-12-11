"""Compare the NumPy port (lab/engine_py.py) with golden values produced by the JavaScript engine.
Run: .venv/bin/python verify/check_py.py"""
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "lab"))
import engine_py as E

g = json.loads((ROOT / "verify" / "golden.json").read_text())
am = E.amortize(1_000_000, 9.5, 240, 5000, 100_000)
debts = [{"bal": 200000, "rate": 24, "min": 6000}, {"bal": 800000, "rate": 9, "min": 9000}, {"bal": 50000, "rate": 14, "min": 2500}]
av, sn = E.payoff(debts, 25000, "avalanche"), E.payoff(debts, 25000, "snowball")
s20 = E.simulate(500_000, 20_000, 20, 9, 14, 5)
s5 = E.simulate(100_000, 5_000, 5, 6, 10, 3)
got = {
    "emi": E.emi(1_000_000, 9.5, 240), "amort_pay": am["pay"], "amort_months": am["months"], "amort_interest": am["interest"],
    "fv_final": E.future_value(100_000, 20_000, 15, 9, 5),
    "payoff_av_months": av["months"], "payoff_av_interest": av["interest"], "payoff_sn_months": sn["months"], "payoff_sn_interest": sn["interest"],
    "sim20_p10_real": s20["real"][0.1][-1], "sim20_p50_real": s20["real"][0.5][-1], "sim20_p90_real": s20["real"][0.9][-1],
    "sim20_p50_nominal": s20["nominal"][0.5][-1], "sim20_prob": E.prob_at_least(s20, 14_000_000),
    "sim5_p50_nominal": s5["nominal"][0.5][-1], "sim5_p10_nominal": s5["nominal"][0.1][-1],
    "stress_gfc": 0.60 * -50 + 0.25 * 5 + 0.10 * 25 + 0.05 * 1,
}
bad = 0
for k, v in g.items():
    rel = abs(got[k] - v) / max(1.0, abs(v)); ok = rel < 1e-6; bad += not ok
    print(f"{'PASS' if ok else 'FAIL'}  {k:<20} js={v:<22.10g} python={got[k]:<22.10g} rel.err={rel:.2e}")
print(f"\n{'FAILED' if bad else 'OK'}: {len(g)} checks, {bad} failed")
sys.exit(1 if bad else 0)
