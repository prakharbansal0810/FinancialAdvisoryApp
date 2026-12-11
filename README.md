# Meridian

**A personal financial planner that starts from the person, not the market.**

Answer 20 questions about your income, debts, savings, goals and nerves. Meridian tells you what to do with your money in order: build a safety net, clear costly debt, then invest, and shows exactly what to buy, how much, and why. It runs entirely in your browser, with no account server, no tracking and no generative AI.

<p align="center">
  <img src="docs/img/welcome.jpg" alt="Meridian welcome screen" width="760">
</p>

> **Live:** <https://prakharbansal0810.github.io/FinancialAdvisoryApp/> · 32 people used it before this public launch. See [Project history](#project-history) and [Deployment](docs/DEPLOYMENT.md).
> **Not financial advice.** Meridian is an educational planning tool, not a licensed adviser. See [Risks and open items](#risks-and-open-items).

---

## Contents

- [The problem](#the-problem)
- [What Meridian does](#what-meridian-does)
- [Who it is for](#who-it-is-for)
- [Product tour](#product-tour)
- [Business overview](#business-overview)
- [Run it locally](#run-it-locally)
- [Deploy it](#deploy-it)
- [How the recommendations work](#how-the-recommendations-work)
- [Architecture and repository layout](#architecture-and-repository-layout)
- [Models and the Python lab](#models-and-the-python-lab-optional)
- [Verification](#verification)
- [Refreshing the market data](#refreshing-the-market-data)
- [Technology](#technology)
- [Limitations](#limitations)
- [Project history](#project-history)
- [Author](#author)

---

## The problem

Most free tools answer the wrong question. Stock screeners and "top picks" lists look only at the market, so a 22-year-old with a student loan and a 50-year-old paying school fees receive the same tips. Generic risk questionnaires return a pie chart, but they never ask about the 18% credit card balance or the three months of expenses you have not saved yet.

What people actually need to know is **what to do with the next rupee, dollar or pound, and in what order.** That depends far more on their own situation than on this week's market.

## What Meridian does

1. **Understands the person first.** About 20 inputs across six short steps: age, country, income, expenses, loans, savings, goal, time horizon, how you would react to a 20% fall, regions you can invest in, and exclusions.
2. **Puts money in the right order.** Starter safety net, then emergency fund, then costly debt, then investing. Investing is the last step, not the first.
3. **Chooses an allocation** across equity, bonds, gold, real estate, crypto (gated) and cash, sized to your capacity and tolerance for risk.
4. **Names the instruments.** Every stock and fund gets a fit score for *you* with its reasons. 3,707 pre-filtered stocks and 151 funds are scored against your profile.
5. **Shows ranges, not promises.** A seeded Monte-Carlo simulation (1,500 paths) gives a likely range, the odds of reaching your goal, and the monthly amount needed to improve them.
6. **Hands you the work.** Export the plan to Excel (live formulas), LaTeX or print.

**Deterministic and explainable.** The same answers always produce the same plan. Every recommendation traces back to a rule or a score you can read. There is no generative AI and no live data call.

**Private by construction.** There is no server and no database. Answers stay in the browser's `localStorage`; the app makes no network requests after loading. Accounts are local to the device so several people can share one computer.

## Who it is for

| Audience | What they get |
|---|---|
| First-time and early-career investors with a salary, maybe a loan, and no adviser | A clear sequence of steps and a starter portfolio they can understand |
| Households choosing between paying down debt and investing | The funding order makes the trade-off explicit |
| Fee-only advisers, teachers and financial-wellness programmes *(possible future use)* | A transparent baseline plan to start a conversation |

Plans are tuned to ten home profiles (India, United States, United Kingdom, Eurozone, Canada, Australia, Singapore, UAE, Japan, and other/USD), including the tax-advantaged accounts people actually use there: EPF/PPF/NPS in India, 401(k)/IRA in the US, ISA/SIPP in the UK, TFSA/RRSP in Canada, superannuation in Australia, CPF in Singapore, NISA/iDeCo in Japan. Stocks come from 19 countries, with currency conversion across 25 currencies.

## Product tour

| | |
|---|---|
| ![Overview](docs/img/overview.jpg) **Overview.** One headline number, health score, risk profile, goal odds and next steps. | ![My plan](docs/img/plan.jpg) **My plan.** Funding order, allocation and exact instruments with amounts. Export to Excel, LaTeX or print. |
| ![Explore](docs/img/explore.jpg) **Explore.** 3,707 stocks and 151 funds scored for you. Watchlist, compare up to three, factor profile and volatility outlook. | ![Goals](docs/img/goals.jpg) **Goals.** Fan chart of likely outcomes, probability of reaching the goal, and what-if scenarios. |

Also included: **Tools** (budget, SIP, loan and EMI, debt payoff, rebalance, historic stress test) and **Profile** (edit answers and assumptions, light/dark theme, backup and restore, and a Models card showing how the numbers were checked).

---

## Business overview

### How it differs

| Typical alternatives | Limitation | Meridian |
|---|---|---|
| Screeners and "top stocks" lists | Rank assets with no knowledge of the user | Starts from the user's income, debts, goals and risk |
| One-size risk questionnaires | Output a generic split; ignore debt and emergency fund | Funding order comes before any investing advice |
| Robo-advisers | Need an account, KYC and custody of your money | Holds no money and needs no sign-up; the plan is yours to act on anywhere |
| Spreadsheets and calculators | Do one calculation at a time | One connected plan: health, risk, allocation, picks, projection |

### Business model

Nothing is monetised today. Options under consideration, none implemented:

| Option | Who pays | Notes |
|---|---|---|
| Free core, paid "Pro" (household plans, extra scenarios, richer reports) | Individuals | Keeps the planner free for the people who need it most |
| White-label or licence | Fee-only advisers, employers, colleges | Reuses the transparent engine; adds branding and bulk use |
| Education partnerships | Institutions | Fits the explainable, no-AI design |

**Guardrails.** No commissions or sponsored placement in rankings, no advertising trackers, no sale of data. The last is structural: user data never leaves the device, so there is none to sell.

**Cost structure.** A static site has no servers or databases to run, so marginal cost per user is close to zero. The real costs are licensed market data, legal and compliance review, and keeping the data snapshot fresh.

### Traction

32 people used Meridian before its public launch on GitHub Pages in December 2026. It is now open to anyone at the URL above, with no sign-up.

### Risks and open items

1. **Regulation.** Personalised investment advice is licensed in many countries (for example, investment advisers in India register with SEBI). Meridian presents itself as educational. Get legal advice before charging for it or marketing it as advice.
2. **Market-data licensing.** The snapshot is built from Yahoo Finance through `yfinance`, which is intended for personal use. Before any commercial use, move to a licensed data provider.
3. **Data freshness.** Prices are a static snapshot (currently 11 Dec 2026). It needs a scheduled refresh; see [Refreshing the market data](#refreshing-the-market-data).
4. **Accounts are device-local.** There is no sync across devices, and clearing browser data erases accounts (Profile has *Export backup*). Cross-device sync would need a backend and is the largest product change on the roadmap.
5. **Model limits.** The statistical models use one year of weekly data from one market regime.

### Roadmap (proposed)

- **Launch:** public hosting and domain, legal review, licensed data feed, scheduled data refresh, in-app feedback.
- **Next:** optional encrypted sync, couple and household plans, deeper country tax rules, rebalance reminders, more languages.
- **Later:** adviser workspace, embeddable widget.

---

## Run it locally

You need **Python 3** only to serve the files. There is no build step, no `npm install` and no dependencies, and the app works offline.

```bash
git clone https://github.com/prakharbansal0810/FinancialAdvisoryApp.git
cd FinancialAdvisoryApp
python3 -m http.server 8765 --directory app
```

Then open <http://localhost:8765>. On Windows use `py -m http.server 8765 --directory app`. Any static file server works equally well.

First screen: **Create free account**, **Sign in**, **See a sample plan** (fastest way to look around) or **Continue as guest**.

> Serve the app over `http://localhost` or HTTPS. Some browsers disable the Web Crypto API for plain files, in which case optional passcodes are unavailable (leave the passcode blank, or serve the app).

**Accounts.** Meridian has no server, so accounts are local to the browser. The optional passcode is hashed (PBKDF2, 150,000 iterations) and only keeps casual visitors out. It is not encryption and cannot be recovered.

## Deploy it

**Live deployment:** <https://prakharbansal0810.github.io/FinancialAdvisoryApp/>, served by GitHub Pages. The workflow in `.github/workflows/pages.yml` publishes `app/` on every push to `main`, usually within a minute.

The deployable unit is the `app/` folder: static files, about 1.5 MB (0.7 MB gzipped), no backend, no environment variables, no secrets.

| Option | Best for | Guide |
|---|---|---|
| **GitHub Pages** | Fastest first launch; a ready-made workflow is included | [Deployment: option A](docs/DEPLOYMENT.md#option-a-github-pages) |
| **Netlify, Cloudflare Pages, Vercel** | Custom domain and security headers | [option B](docs/DEPLOYMENT.md#option-b-netlify-cloudflare-pages-or-vercel) |
| **Docker and nginx** | Your own server or cluster | [option C](docs/DEPLOYMENT.md#option-c-docker-and-nginx) |

The [deployment guide](docs/DEPLOYMENT.md) also covers security headers, caching, the data-refresh runbook, rollback and a launch checklist.

---

## How the recommendations work

1. **Health.** Savings rate, emergency fund, debt load and income stability.
2. **Risk** is the lower-weighted blend of capacity (what you can afford to lose) and tolerance (what you can stomach).
3. **Equity share** = `15 + 0.75 × risk`, capped by time horizon. Gold, real estate, crypto (gated) and cash follow.
4. **Stocks.** Hard gates first (size, volatility, profitability, exclusions, regions), then six factor scores (value, quality, growth, momentum, low volatility, income) weighted for your profile, with sector caps.
5. **Funds.** A low-cost core plus a profile tilt, limited to what you can buy from your country.
6. **Projections.** Seeded Monte-Carlo with editable assumptions; results are ranges.

```mermaid
flowchart LR
  A["20 answers"] --> B["Health and risk"]
  B --> C["Funding order: safety net, costly debt, invest"]
  C --> D["Asset allocation"]
  D --> E["Score 3,707 stocks and 151 funds"]
  E --> F["Plan and Monte-Carlo range"]
  F --> G["Excel, LaTeX, print"]
```

## Architecture and repository layout

A no-build web app: vanilla JavaScript on a single global namespace (`window.Meridian`), hash routing, SVG charts, system fonts, `localStorage` for state. Market data ships as static JS files so the page works from any file host.

```
app/                  the deployable site
  index.html
  css/styles.css
  data/               market snapshot (stocks, funds, markets) + model outputs
  js/core/            utils, config, accounts, data loader, Excel writer, LaTeX report
  js/engine/          risk, allocation, screener, Monte-Carlo projection (deterministic)
  js/ui/              onboarding, overview, plan, explore, goals, tools, profile
pipeline/             builds the market snapshot (Python)
ml/                   offline models: PyTorch, TensorFlow parity, PyMC calibration
lab/                  Streamlit lab: screener, projection, model report
verify/               cross-language checks (C++17, NumPy, Excel recalculation)
tests/                browser test page (28 tests)
docs/                 deployment guide, methodology note, screenshots
deploy/               Dockerfile and nginx config
FinancialAdvisorApp   the original Streamlit prototype, kept as it was
```

## Models and the Python lab (optional)

The web app needs none of this. These files were produced offline and are shown for context; they never change a plan.

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements-lab.txt
.venv/bin/python ml/forecast.py        # PyTorch volatility outlook  -> app/data/forecast.js
.venv/bin/python ml/calibrate.py       # PyMC calibration            -> app/data/calibration.js
.venv/bin/python ml/parity_tf.py       # TensorFlow reproduces the PyTorch result
.venv/bin/streamlit run lab/app.py     # screener, projection and model report
.venv/bin/streamlit run FinancialAdvisorApp   # the original prototype
```

| Model | Result |
|---|---|
| Volatility outlook (MLP ensemble, 26-week window to next 13 weeks) | 18.5% lower log-volatility error than trailing volatility on **unseen stocks**; **9.4%** when trained on early windows and tested on the latest (forward in time). The 80% interval covers 84%. |
| World equity volatility (PyMC, Student-t) | 11.8% (94% interval 9.5–15.2%) against the 16% used for planning, which is deliberately more cautious. Tail heaviness is not identifiable from one year. |
| Sector volatility (PyMC, hierarchical) | Typical stock volatility per sector with credible intervals; R̂ ≤ 1.008, 0 divergences. |

## Verification

```bash
bash verify/run_all.sh                 # needs the .venv above and clang++
python3 -m http.server 8766            # then open http://localhost:8766/tests/engine.test.html
```

| Check | What it proves |
|---|---|
| `tests/engine.test.html` (28 tests, serve the project root) | allocation, risk, debt, determinism, Monte-Carlo, data repair, xlsx integrity, LaTeX escaping, golden vectors |
| `verify/cpp/meridian_check.cpp` | a C++17 re-implementation matches the JS engine on 17 values (≤ 2e-16) |
| `verify/check_py.py` | a NumPy port (`lab/engine_py.py`) matches the same 17 values |
| `verify/check_lab.py` | the Streamlit lab renders and reacts; the Excel screener round-trips |
| `verify/check_xlsx.py <file>` | every formula in an exported plan recalculates to its cached value in an independent engine |
| `ml/parity_tf.py` | TensorFlow and PyTorch reach the same held-out error |

## Refreshing the market data

```bash
pip install -r pipeline/requirements.txt
python pipeline/build_data.py            # everything (about 20–30 min), or --stage stocks|funds|market
```

Then re-run `ml/forecast.py` and `ml/calibrate.py` so the model files match the new snapshot, and redeploy. See the [runbook](docs/DEPLOYMENT.md#refreshing-data-in-production).

## Technology

| Area | Used for |
|---|---|
| JavaScript | The whole app: engine, UI, Excel writer, report generator |
| Python | Data pipeline, models, lab, verification |
| PyTorch | Volatility forecaster (`ml/forecast.py`) |
| TensorFlow | Independent re-implementation of that model (`ml/parity_tf.py`) |
| PyMC | Bayesian calibration (`ml/calibrate.py`) |
| Streamlit | Interactive lab (`lab/app.py`) |
| Excel | Plan workbook with live formulas; openpyxl screener workbook (`lab/screener_xlsx.py`) |
| LaTeX | Plan report export; methodology note (`docs/methodology.tex`, generated by `docs/build_methodology.py`) |
| C++ | Cross-check kernels (`verify/cpp/`) |

## Limitations

- All market data cover one year of weekly prices in one regime, so none of the statistics say how a different regime behaves.
- `docs/methodology.tex` and the plan's `.tex` export were checked structurally but **not compiled** (no TeX engine was available when they were written).
- The Excel export was verified with an independent formula engine, not opened in Microsoft Excel.
- Tax treatment is described, not calculated. Check taxes, fees and product availability before acting.

## Project history

The original Streamlit prototype (`FinancialAdvisorApp`) was developed in **April 2025**. Meridian, the web app that grew out of it, was built in **December 2026**, and the code was moved to GitHub then so it could be hosted publicly. The commit dates in this repository show when the code was committed here, not when the prototype was first written.

## Disclaimer

Meridian is an educational planning tool, **not a licensed financial adviser**. Output is based on historical data and simple assumptions. Markets can fall, and past performance does not guarantee future results.

## Author

**Prakhar Bansal** is the sole author of Meridian: product design, the planning engine and interface, the market-data pipeline, the statistical models, the verification suite and this documentation.

Copyright © Prakhar Bansal. No open-source licence has been granted; all rights reserved.
