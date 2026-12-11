"""
Volatility outlook: PyTorch MLP vs honest baselines, evaluated on stocks the model never saw.

Task        predict a stock's realised volatility over the next 13 weeks from its previous 26 weeks
Data        the 52 weekly closes already shipped with the app (3,707 stocks), rebuilt from the sparklines
Split       by STOCK (70/15/15), so overlapping windows of one stock never straddle train and test
Models      naive (trailing vol), shrinkage (a + b*trailing), ridge on 9 window features, MLP ensemble (PyTorch)
Output      app/data/forecast.js  (display only: nothing here changes a plan) and ml/_split.npz for the TF parity check

Run         .venv/bin/python ml/forecast.py
"""
from __future__ import annotations

import json
import time

import numpy as np
import torch
from torch import nn

from common import DATA, ROOT, load_stocks, log_returns, weekly_prices

L, H, ANN = 26, 13, 52 ** 0.5          # feature window, horizon (weeks), weekly -> annual
SEEDS = (0, 1, 2, 3, 4)
torch.set_num_threads(2)


def window_features(r: np.ndarray) -> np.ndarray:
    """9 numbers describing a 26-week window of log returns. Nothing from after the window is used."""
    eps = 1e-4
    rms = lambda x: np.sqrt(np.mean(x ** 2)) + eps
    cum = np.cumsum(r)
    dd = np.min(cum - np.maximum.accumulate(np.maximum(cum, 0)))
    z = (r - r.mean()) / (r.std() + eps)
    return np.array([
        np.log(rms(r)), np.log(rms(r[-13:])), np.log(rms(r[-6:])), np.log(np.mean(np.abs(r)) + eps),
        np.log(np.abs(r).max() + eps), cum[-1], dd, np.clip(np.mean(z ** 3), -5, 5), np.clip(np.mean(z ** 4) - 3, -5, 15),
    ])


def build():
    stocks, meta = load_stocks()
    X, Y, S, G, W = [], [], [], [], []
    live, live_sym = [], []
    sectors = max(s["sc"] for s in stocks) + 1
    for i, s in enumerate(stocks):
        p = weekly_prices(s)
        if p is None:
            continue
        r = log_returns(p)                                       # 51 weekly returns
        static = np.r_[np.log(max(s["mc"] or 1, 1)), np.eye(sectors)[s["sc"]]]
        for o in range(0, len(r) - L - H + 1):                   # offsets 0..12
            X.append(np.r_[window_features(r[o:o + L]), static])
            Y.append(np.log(np.sqrt(np.mean(r[o + L:o + L + H] ** 2)) + 1e-4))
            G.append(i); W.append(o)
        live.append(np.r_[window_features(r[-L:]), static]); live_sym.append(s["s"])
    return (np.array(X, np.float32), np.array(Y, np.float32), np.array(G), np.array(W),
            np.array(live, np.float32), live_sym, len(stocks), meta["asOf"])


def split_by_stock(G, n_stocks, seed=7):
    rng = np.random.default_rng(seed)
    order = rng.permutation(n_stocks)
    a, b = int(.70 * n_stocks), int(.85 * n_stocks)
    tr, va, te = set(order[:a]), set(order[a:b]), set(order[b:])
    f = lambda S: np.array([g in S for g in G])
    return f(tr), f(va), f(te)


class Net(nn.Module):
    def __init__(self, d):
        super().__init__()
        self.body = nn.Sequential(nn.Linear(d, 48), nn.GELU(), nn.Dropout(.10), nn.Linear(48, 24), nn.GELU())
        self.mu, self.ls = nn.Linear(24, 1), nn.Linear(24, 1)

    def forward(self, x):
        h = self.body(x)
        return self.mu(h).squeeze(-1), self.ls(h).squeeze(-1).clamp(-4, 1.5)


def fit_net(Xtr, ytr, Xva, yva, seed, epochs=300, patience=30):
    torch.manual_seed(seed); np.random.seed(seed)
    net = Net(Xtr.shape[1])
    opt = torch.optim.AdamW(net.parameters(), lr=3e-3, weight_decay=1e-2)
    xt, yt, xv, yv = map(torch.tensor, (Xtr, ytr, Xva, yva))
    nll = lambda mu, ls, y: (ls + 0.5 * ((y - mu) / ls.exp()) ** 2).mean()
    best, best_state, bad = 1e9, None, 0
    g = torch.Generator().manual_seed(seed)
    for ep in range(epochs):
        net.train()
        perm = torch.randperm(len(xt), generator=g)
        for k in range(0, len(perm), 512):
            idx = perm[k:k + 512]
            opt.zero_grad(); loss = nll(*net(xt[idx]), yt[idx]); loss.backward(); opt.step()
        net.eval()
        with torch.no_grad():
            v = nll(*net(xv), yv).item()
        if v < best - 1e-5:
            best, best_state, bad = v, {k: t.clone() for k, t in net.state_dict().items()}, 0
        else:
            bad += 1
            if bad >= patience:
                break
    net.load_state_dict(best_state)
    return net.eval(), ep + 1, best


def predict(nets, X):
    with torch.no_grad():
        outs = [n(torch.tensor(X)) for n in nets]
    mu = torch.stack([o[0] for o in outs])          # (seeds, n)
    var = torch.stack([(2 * o[1]).exp() for o in outs])
    m = mu.mean(0)
    # ensemble predictive variance = mean aleatoric + spread of means (epistemic)
    return m.numpy(), (var.mean(0) + mu.var(0, unbiased=False)).sqrt().numpy()


def ridge_fit(X, y, lam=3.0):
    A = np.c_[np.ones(len(X)), X]
    R = lam * np.eye(A.shape[1]); R[0, 0] = 0
    return np.linalg.solve(A.T @ A + R, A.T @ y)


ridge_pred = lambda w, X: np.c_[np.ones(len(X)), X] @ w
rmse = lambda a, b: float(np.sqrt(np.mean((a - b) ** 2)))


def main():
    t0 = time.time()
    X, Y, G, W, live, live_sym, n_stocks, as_of = build()
    tr, va, te = split_by_stock(G, n_stocks)
    mu_x, sd_x = X[tr].mean(0), X[tr].std(0) + 1e-6
    Z = ((X - mu_x) / sd_x).astype(np.float32)
    Zl = ((live - mu_x) / sd_x).astype(np.float32)
    print(f"{len(X):,} windows from {len(set(G)):,} stocks | train {tr.sum():,} val {va.sum():,} test {te.sum():,} windows")

    # baselines
    naive = X[:, 0]                                       # log trailing 26-week RMS
    ab = np.polyfit(naive[tr], Y[tr], 1)
    shrink = np.polyval(ab, naive)
    w_ridge = ridge_fit(Z[tr], Y[tr]); ridge = ridge_pred(w_ridge, Z)

    nets, epochs = [], []
    for s in SEEDS:
        n, ep, _ = fit_net(Z[tr], Y[tr], Z[va], Y[va], s)
        nets.append(n); epochs.append(ep)
    mu, sd = predict(nets, Z)

    z80 = 1.2816
    cover = float(np.mean(np.abs(Y[te] - mu[te]) <= z80 * sd[te]))
    res = {
        "naive": rmse(naive[te], Y[te]), "shrinkage": rmse(shrink[te], Y[te]),
        "ridge": rmse(ridge[te], Y[te]), "mlp": rmse(mu[te], Y[te]),
    }
    # the same errors in volatility points, which is what a reader cares about (annualised %, median stock)
    to_pct = lambda lv: np.exp(lv) * ANN * 100
    mae_pts = {k: float(np.mean(np.abs(to_pct(v[te]) - to_pct(Y[te])))) for k, v in
               {"naive": naive, "shrinkage": shrink, "ridge": ridge, "mlp": mu}.items()}
    best_name = min(("shrinkage", "ridge", "mlp"), key=lambda k: float(np.sqrt(np.mean(({"shrinkage": shrink, "ridge": ridge, "mlp": mu}[k][va] - Y[va]) ** 2))))
    print("test RMSE of log-vol:", {k: round(v, 4) for k, v in res.items()})
    print("test MAE (vol points):", {k: round(v, 2) for k, v in mae_pts.items()})
    print(f"80% interval coverage on held-out stocks: {cover:.1%}   epochs {epochs}   model chosen on validation: {best_name}")

    # forward-in-time check: train only on the earliest windows (offsets 0-2, targets end by week 41), test on the
    # latest window (offset 12, target weeks 39-51) of held-out stocks. Same-year data cannot say how a model
    # behaves in a different market regime, but this at least removes most of the calendar overlap.
    ftr, fva, fte = tr & (W <= 2), va & (W <= 2), te & (W == 12)
    fm, fs = X[ftr].mean(0), X[ftr].std(0) + 1e-6
    FZ = ((X - fm) / fs).astype(np.float32)
    fab = np.polyfit(X[ftr, 0], Y[ftr], 1)
    fw = ridge_fit(FZ[ftr], Y[ftr])
    fnets = [fit_net(FZ[ftr], Y[ftr], FZ[fva], Y[fva], s)[0] for s in SEEDS]
    fmu, _ = predict(fnets, FZ)
    fwd = {"windows": int(fte.sum()), "naive": rmse(X[fte, 0], Y[fte]), "shrinkage": rmse(np.polyval(fab, X[fte, 0]), Y[fte]),
           "ridge": rmse(ridge_pred(fw, FZ[fte]), Y[fte]), "mlp": rmse(fmu[fte], Y[fte])}
    print("forward-in-time test RMSE:", {k: (round(v, 4) if k != "windows" else v) for k, v in fwd.items()})

    # live forecast: latest 26 weeks -> next 13 weeks
    lm, ls = predict(nets, Zl)
    lr = ridge_pred(w_ridge, Zl); lsh = np.polyval(ab, live[:, 0])
    point = {"mlp": lm, "ridge": lr, "shrinkage": lsh}[best_name]
    spread = ls if best_name == "mlp" else np.full(len(point), float(np.std((Y[va] - {"ridge": ridge, "shrinkage": shrink}.get(best_name, mu)[va]))))
    f = {}
    for sym, m_, s_ in zip(live_sym, point, spread):
        f[sym] = [int(round(to_pct(m_))), int(round(to_pct(m_ - z80 * s_))), int(round(to_pct(m_ + z80 * s_)))]

    out = {
        "asOf": as_of, "horizonWeeks": H, "windowWeeks": L, "model": {"mlp": "MLP ensemble (PyTorch)", "ridge": "Ridge regression", "shrinkage": "Mean-reverting baseline"}[best_name],
        "metrics": {"nStocksTest": int(len(set(G[te]))), "rmseLogVol": {k: round(v, 4) for k, v in res.items()}, "maeVolPts": {k: round(v, 2) for k, v in mae_pts.items()},
                    "coverage80": round(cover, 3), "improvementVsNaive": round(1 - res[best_name] / res["naive"], 3),
                    "forward": {k: (round(v, 4) if k != "windows" else v) for k, v in fwd.items()}, "forwardImprovementVsNaive": round(1 - fwd[best_name] / fwd["naive"], 3)},
        "f": f,
    }
    (DATA / "forecast.js").write_text("window.MERIDIAN_FORECAST=" + json.dumps(out, separators=(",", ":")) + ";\n")
    np.savez_compressed(ROOT / "ml" / "_split.npz", Z=Z, Y=Y, tr=tr, va=va, te=te, mlp_rmse=res["mlp"], ridge_rmse=res["ridge"], naive_rmse=res["naive"])
    print(f"wrote app/data/forecast.js ({len(f):,} stocks, {(DATA / 'forecast.js').stat().st_size / 1024:.0f} KB) in {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
