"""Generate docs/methodology.tex from the model result files, so the numbers in the note always match the app.
Run: .venv/bin/python docs/build_methodology.py   (then compile with any LaTeX engine: pdflatex methodology.tex)"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "ml"))
from common import DATA  # noqa: E402


def js(name):
    raw = (DATA / name).read_text(); return json.loads(raw[raw.index("=") + 1:].strip().rstrip(";"))


F, C = js("forecast.js"), js("calibration.js")
m, eq = F["metrics"], C["equity"]
tex_escape = lambda s: s.replace("&", r"\&").replace("%", r"\%").replace("_", r"\_")
sector_rows = "\n".join(f"{tex_escape(s['name'])} & {s['n']} & {s['vol'][0]:.1f} & {s['vol'][1]:.1f}--{s['vol'][2]:.1f} \\\\" for s in sorted(C["sector"]["sectors"], key=lambda s: -s["vol"][0]))
r, mae, fw = m["rmseLogVol"], m["maeVolPts"], m["forward"]
name = {"naive": "Trailing volatility", "shrinkage": "Mean-reverting fit", "ridge": "Ridge regression", "mlp": "MLP ensemble"}
model_rows = "\n".join(f"{name[k]} & {r[k]:.4f} & {mae[k]:.2f} & {fw[k]:.4f} \\\\" for k in ("naive", "shrinkage", "ridge", "mlp"))

TEMPLATE = r"""\documentclass[11pt,a4paper]{article}
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage{lmodern,amsmath,amssymb,booktabs,xcolor}
\usepackage[margin=2.4cm]{geometry}
\usepackage[colorlinks=true,linkcolor=brand,urlcolor=brand]{hyperref}
\definecolor{brand}{HTML}{4F46E5}
\setlength{\parindent}{0pt}\setlength{\parskip}{0.55em}
\title{\textcolor{brand}{Meridian}: methodology note}
\author{Deterministic planning engine and offline models}
\date{Data snapshot @@ASOF@@}
\begin{document}
\maketitle

\section{Principles}
The plan is produced by explicit rules and a seeded simulation: the same inputs always give the same output. No generative model is involved.
Two statistical models, fitted offline and shown only as context, sit beside the plan (Sections~\ref{sec:vol} and~\ref{sec:bayes}); they never change an allocation.

\section{Projection engine}
Let $\mu$ be the expected annual return, $\sigma$ the annual volatility and $c$ the monthly contribution. Returns are lognormal with
\begin{equation}
\sigma_L^2=\ln\!\Big(1+\frac{\sigma^2}{(1+\mu)^2}\Big),\qquad
V_{t+1}=(V_t+c)\exp\!\Big(\frac{\ln(1+\mu)-\sigma_L^2/2}{12}+\frac{\sigma_L}{\sqrt{12}}\,z_t\Big),
\label{eq:mc}
\end{equation}
so that $\mathbb{E}[V]$ grows at exactly $\mu$ a year. The shocks $z_t$ come from a fixed $1500\times600$ matrix generated once by a seeded \texttt{mulberry32} stream with Box--Muller transforms; every horizon reads the same matrix, so results do not depend on the order of calls.
Percentiles are taken across paths each year and deflated by $(1+\pi)^{t}$ for inflation $\pi$.
A loan instalment is $E=P\,r(1+r)^n/\big((1+r)^n-1\big)$ with $r$ the monthly rate, and the deterministic path uses $V_{t+1}=V_t(1+r_m)+c(1+g)^{\lfloor t/12\rfloor}$, $r_m=(1+R)^{1/12}-1$, with yearly step-up $g$.

\section{Volatility outlook (PyTorch)}\label{sec:vol}
\textbf{Task.} Predict realised volatility over the next @@H@@ weeks from the previous @@L@@ weeks of log returns, for stocks the model has not seen.
\textbf{Data.} The 52 weekly closes already in the app, rebuilt from their 8-bit sparklines (@@NSTOCKS@@ test stocks held out of 3\,707; split by stock, so windows of one stock never straddle the split).
\textbf{Inputs.} Nine window statistics (trailing volatility at three scales, mean and maximum absolute return, cumulative return, drawdown, skew, kurtosis), log market cap and sector.
\textbf{Model.} A two-layer MLP with a Gaussian head, trained by negative log-likelihood
\begin{equation}
\mathcal{L}=\frac1N\sum_i\Big[\ell_i+\tfrac12\big((y_i-\mu_i)\,e^{-\ell_i}\big)^2\Big],
\end{equation}
where $y_i$ is log realised volatility; five seeds are averaged and early stopping uses a validation split.
An identical architecture in TensorFlow/Keras reaches the same held-out error, which rules out a library artefact.

\begin{table}[h]\centering
\begin{tabular}{lrrr}
\toprule
Model & RMSE (log vol) & MAE (vol pts) & RMSE forward in time \\
\midrule
@@MODELROWS@@
\bottomrule
\end{tabular}
\caption{Held-out results. ``Forward in time'' trains only on the earliest windows and tests on the latest window of held-out stocks.}
\end{table}

The ensemble lowers log-volatility error by @@IMP@@\% against trailing volatility on unseen stocks and by @@FIMP@@\% going forward in time; its 80\% interval covered @@COV@@\% of outcomes. Because all data span one year in one market regime, these figures say nothing about a different regime.

\section{Bayesian calibration (PyMC)}\label{sec:bayes}
\textbf{Equity-market risk.} Weekly log returns $r_w$ of an equal-weight basket of @@NIDX@@ world indices follow
$r_w\sim t_\nu(\mu,s)$ with $\nu=2+\mathrm{Gamma}(2,0.1)$; annual volatility is $s\sqrt{\nu/(\nu-2)}\sqrt{52}$.
Posterior median volatility is @@VOL@@\% (94\% interval @@VOLLO@@--@@VOLHI@@\%) against the @@ASSUMED@@\% used for planning, which is deliberately more cautious than the past year.
Tail heaviness is $\nu\approx @@NU@@$ (interval @@NULO@@--@@NUHI@@): one year of data cannot tell fat tails from a normal, so stress tests, not this fit, cover tail risk.

\textbf{Sector volatility.} With $y_i=\log\sqrt{\overline{r^2}}$ the realised weekly volatility of stock $i$ in sector $k(i)$,
\begin{equation}
\log\sigma_i\sim\mathcal{N}(\mu_{k(i)},\tau_{k(i)}),\qquad y_i\sim\mathcal{N}(\log\sigma_i,\mathrm{se}_i),\qquad \mathrm{se}_i^2=\frac{\kappa_i-1}{4n},
\end{equation}
where $\kappa_i$ is the stock's sample kurtosis (delta method) and $n=51$ weeks. The sampler used four chains with $\hat R\le @@RHAT@@$ and @@DIV@@ divergences.

\begin{table}[h]\centering
\begin{tabular}{lrrr}
\toprule
Sector & Stocks & Typical vol (\%) & 94\% interval \\
\midrule
@@SECTORROWS@@
\bottomrule
\end{tabular}
\caption{Typical annual volatility of a stock by sector (geometric mean, partial pooling).}
\end{table}

\section{Verification}
The maths (instalment, amortisation, compounding, debt payoff, Monte-Carlo percentiles, goal probability, stress loss) is re-implemented independently in C++17 and in NumPy and compared with values produced by the JavaScript engine: @@NGOLD@@ quantities agree to a relative error below $10^{-9}$ (observed $\le 2\times10^{-16}$). The same golden vectors run in the browser test page, together with checks on data repair, workbook integrity and report escaping.

\section{Limitations}
Past volatility is not a promise. Planning inputs are long-run estimates, not forecasts; the snapshot is a single day; the models above use one year of weekly data. This is an educational tool and not personal financial advice.
\end{document}
"""

vals = {
    "ASOF": F["asOf"], "H": F["horizonWeeks"], "L": F["windowWeeks"], "NSTOCKS": m["nStocksTest"], "MODELROWS": model_rows, "SECTORROWS": sector_rows,
    "IMP": f"{m['improvementVsNaive'] * 100:.0f}", "FIMP": f"{m['forwardImprovementVsNaive'] * 100:.0f}", "COV": f"{m['coverage80'] * 100:.0f}",
    "NIDX": eq["indices"], "VOL": f"{eq['annVol'][0]:.1f}", "VOLLO": f"{eq['annVol'][1]:.1f}", "VOLHI": f"{eq['annVol'][2]:.1f}", "ASSUMED": f"{eq['assumedVol']:.0f}",
    "NU": f"{eq['nu'][0]:.0f}", "NULO": f"{eq['nu'][1]:.1f}", "NUHI": f"{eq['nu'][2]:.0f}",
    "RHAT": f"{max(eq['diag']['maxRhat'], C['sector']['diag']['maxRhat']):.3f}", "DIV": eq["diag"]["divergences"] + C["sector"]["diag"]["divergences"],
    "NGOLD": len(json.loads((ROOT / "verify" / "golden.json").read_text())),
}
out = TEMPLATE
for k, v in vals.items():
    out = out.replace(f"@@{k}@@", str(v))
assert "@@" not in out, "unfilled placeholder"
(ROOT / "docs" / "methodology.tex").write_text(out)
print("wrote docs/methodology.tex,", len(out.splitlines()), "lines")
