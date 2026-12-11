# Meridian: a deterministic financial planner

Answer 20 questions; get **how much to invest, where, and why**: a safety-first funding order, an asset allocation, specific stocks / funds / REITs / gold / bonds, and honest projections.

**Rule-based, private, offline.** The plan comes from transparent rules and a seeded simulation, so the same answers always give the same plan. There is no generative AI and no live API. Your data stays in your browser (`localStorage`).

## Run it

```bash
python3 -m http.server 8765 --directory app      # then open http://localhost:8765
```

No build step, no dependencies; it also works offline.

## Accounts

The first screen offers **Create free account**, **Sign in**, **See a sample plan** and **Continue as guest**. Meridian has no server, so accounts are **local to the browser**: several people can share a device, each with their own plan. The optional passcode is hashed (PBKDF2) and only keeps casual visitors out; it is not encryption and cannot be recovered. Clearing browser data erases accounts, so use *Profile → Export backup*.

## What is in it

| Screen | What it does |
|---|---|
| **Onboarding** | 6 short steps, 20 inputs: age, country, income, expenses, loans, savings, goal, horizon, reaction to a 20% fall, regions, asset classes, exclusions. |
| **Overview** | One headline number, health score, risk profile, goal odds, next steps, top picks. |
| **My plan** | Funding order, allocation, exact instruments with amounts, fit scores and reasons. Export to **Excel**, **LaTeX** or print. |
| **Explore** | 3,707 pre-filtered stocks and 151 funds scored for you. Watchlist, **compare up to 3**, detail drawer with factor profile and a 3-month volatility outlook. |
| **Goals** | Monte-Carlo fan chart (1,500 seeded paths), goal probability, monthly amount needed, what-ifs. |
| **Tools** | Budget, SIP, loan & EMI, debt payoff, rebalance, historic stress test. |
| **Profile** | Edit answers, assumptions, theme, backup/restore, and a **Models** card showing how the numbers were checked. |

## How the recommendations work

1. **Health**: savings rate, emergency fund, debt load, stability.
2. **Risk** = the lower-weighted blend of capacity and tolerance.
3. **Equity share** = `15 + 0.75 × risk`, capped by horizon; gold, real estate, crypto (gated) and cash follow.
4. **Stocks**: hard gates (size, volatility, profitability, exclusions, regions), then six factor scores weighted for your profile; sector caps.
5. **Funds**: low-cost core plus a profile tilt, limited to what you can buy from your country.
6. **Projections**: seeded Monte-Carlo with editable assumptions.

## Exports

- **Excel** (`js/core/xlsx.js`, no libraries): four sheets (Summary, Allocation, Holdings, Projection) with live formulas; blue cells are editable and the rest recalculates.
- **LaTeX** (`js/core/report.js`): a plain `article` report with escaped text and ASCII-safe currency; compile with any engine.

## Models and lab (Python, optional)

The web app needs none of this; these files were produced offline and are only shown for context. They never change a plan.

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements-lab.txt
.venv/bin/python ml/forecast.py        # PyTorch volatility outlook  -> app/data/forecast.js
.venv/bin/python ml/calibrate.py       # PyMC calibration            -> app/data/calibration.js
.venv/bin/python ml/parity_tf.py       # TensorFlow reproduces the PyTorch result
.venv/bin/streamlit run lab/app.py     # screener, projection and model report
```

| Model | Result |
|---|---|
| Volatility outlook (MLP ensemble, 26-week window → next 13 weeks) | 18.5% lower log-volatility error than trailing volatility on **unseen stocks**; **9.4%** when trained on early windows and tested on the latest (forward in time). 80% interval covers 84%. |
| World equity volatility (PyMC, Student-t) | 11.8% (94% interval 9.5–15.2%) against the 16% used for planning, which is deliberately more cautious. Tail heaviness ν is not identifiable from one year. |
| Sector volatility (PyMC, hierarchical) | Typical stock volatility per sector with credible intervals; R̂ ≤ 1.008, 0 divergences. |

Limits: all data cover one year of weekly prices in one market regime, so none of this says how a different regime behaves.

## Verification

```bash
bash verify/run_all.sh
```

| Check | What it proves |
|---|---|
| `tests/engine.test.html` (28 tests, serve the project root) | allocation, risk, debt, determinism, Monte-Carlo, data repair, xlsx integrity, LaTeX escaping, golden vectors |
| `verify/cpp/meridian_check.cpp` | C++17 re-implementation matches the JS engine on 17 values (≤ 2e-16) |
| `verify/check_py.py` | NumPy port (`lab/engine_py.py`) matches the same 17 values |
| `verify/check_lab.py` | Streamlit lab renders and reacts; Excel screener round-trips |
| `verify/check_xlsx.py <file>` | every formula in an exported plan recalculates to the cached value in an independent engine |
| `ml/parity_tf.py` | TensorFlow and PyTorch reach the same held-out error |

## Skills map

| Skill | Where it is used |
|---|---|
| Python | Data pipeline, models, lab, verification |
| JavaScript | The whole app: engine, UI, Excel writer, report generator |
| PyTorch | Volatility forecaster (`ml/forecast.py`) |
| TensorFlow | Independent re-implementation of that model (`ml/parity_tf.py`) |
| PyMC | Bayesian calibration (`ml/calibrate.py`) |
| Streamlit | Interactive lab (`lab/app.py`) |
| Excel | Plan workbook with live formulas; openpyxl screener workbook (`lab/screener_xlsx.py`) |
| LaTeX | Plan report export; methodology note (`docs/methodology.tex`, generated by `docs/build_methodology.py`) |
| C++ | Cross-check kernels (`verify/cpp/`) |
| Java, MATLAB | Not used: nothing in this project needs them, and neither runtime is installed to test against. |

`docs/methodology.tex` and the plan's `.tex` export were checked structurally but **not compiled** (no TeX engine was available).

## Refreshing the market data

```bash
pip install -r pipeline/requirements.txt
python pipeline/build_data.py            # everything, or --stage stocks|funds|market
```

Then re-run `ml/forecast.py` and `ml/calibrate.py` so the model files match the new snapshot.

## Important

Meridian is an educational planning tool, **not a licensed financial adviser**. Output is based on historical data and simple assumptions; markets can fall and past performance does not guarantee future results. Check taxes, fees and product availability before acting. The original Streamlit prototype (`FinancialAdvisorApp`) is left untouched.
