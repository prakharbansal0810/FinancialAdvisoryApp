/* Meridian · engine: Monte-Carlo projections, goals, required savings, stress tests */
(function (M) {
  'use strict';
  const U = M.util, C = M.cfg;
  const E = (M.engine = M.engine || {});

  /* ───────── seeded shock matrix, cached so repeated simulations are instant & reproducible ───────── */
  // One fixed-size shock matrix (paths × 600 months), generated once from a fixed seed. Because the layout never changes,
  // results are identical regardless of which horizon was simulated first (earlier versions re-strided the cache).
  const PATHS = 1500, MAXM = 600;
  let Z = null;
  function shocks() {
    if (Z) return Z;
    const rand = U.rng(20260101);
    Z = new Float32Array(PATHS * MAXM);
    for (let i = 0; i < Z.length; i++) Z[i] = U.randn(rand);
    return Z;
  }
  E.MC = { PATHS, MAXM, seed: 20260101 };

  /**
   * simulate({ initial, contrib:[monthly amounts], years, mu, vol, infl })
   * returns percentile bands (nominal & real) at each year-end, plus the sorted final nominal values.
   * Lognormal monthly returns calibrated so the *arithmetic* annual mean equals mu.
   */
  E.simulate = function (o) {
    const years = Math.min(MAXM / 12, Math.max(1, Math.round(o.years))), months = years * 12;
    const mu = o.mu / 100, vol = Math.max(o.vol, 0.01) / 100;
    const s2 = Math.log(1 + (vol * vol) / ((1 + mu) * (1 + mu)));
    const m = (Math.log(1 + mu) - 0.5 * s2) / 12, sd = Math.sqrt(s2 / 12);
    const z = shocks(), stride = MAXM;
    const infl = (o.infl || 0) / 100;
    const vals = new Float64Array(PATHS).fill(o.initial);
    const yearVals = [];
    let invested = o.initial;
    const investedAt = [o.initial];
    for (let t = 0; t < months; t++) {
      const c = o.contrib[t] != null ? o.contrib[t] : o.contrib[o.contrib.length - 1] || 0;
      invested += c;
      for (let i = 0; i < PATHS; i++) vals[i] = (vals[i] + c) * Math.exp(m + sd * z[i * stride + t]);
      if ((t + 1) % 12 === 0) { yearVals.push(Float64Array.from(vals).sort()); investedAt.push(invested); }
    }
    const pts = [0.1, 0.25, 0.5, 0.75, 0.9];
    const out = { years: [0], invested: investedAt, nominal: {}, real: {}, finalSorted: yearVals[yearVals.length - 1] };
    pts.forEach((p) => { out.nominal[p] = [o.initial]; out.real[p] = [o.initial]; });
    yearVals.forEach((arr, y) => {
      out.years.push(y + 1);
      const deflate = Math.pow(1 + infl, y + 1);
      pts.forEach((p) => {
        const v = U.percentile(arr, p);
        out.nominal[p].push(v);
        out.real[p].push(v / deflate);
      });
    });
    out.probAtLeast = (nominalTarget) => {
      const a = out.finalSorted;
      let lo = 0, hi = a.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (a[mid] < nominalTarget) lo = mid + 1; else hi = mid; }
      return (a.length - lo) / a.length;
    };
    out.deflator = Math.pow(1 + infl, years);
    return out;
  };

  /** monthly contribution schedule: base amount stepping up yearly, with extra buckets unlocking later */
  E.schedule = function (an, years, stepUp, base) {
    const months = Math.round(years * 12), su = (stepUp || 0) / 100;
    const m = an.monthly, out = new Array(months);
    const b0 = base != null ? base : m.invest;
    for (let t = 0; t < months; t++) {
      let c = b0;
      if (base == null) {
        if (m.monthsToSafe && t >= m.monthsToSafe) c += m.toSafety;
        if (m.toDebt && isFinite(m.monthsToDebtFree) && t >= m.monthsToDebtFree) c += m.toDebt;
      }
      out[t] = c * Math.pow(1 + su, Math.floor(t / 12));
    }
    return out;
  };

  /* ───────── goals ───────── */
  E.goalInfo = function (p, A, an, plan) {
    const g = C.GOALS[p.goal] || C.GOALS.wealth;
    const years = Math.max(1, Math.round(p.horizon || g.horizon));
    let targetReal = p.target > 0 ? p.target : 0, derived = false, corpusNote = '';
    if (p.goal === 'retire' && !targetReal) { targetReal = (an.expenses * 12) / (A.swr / 100); derived = true; corpusNote = `Estimated from your expenses of ${U.money(an.expenses, A.cur)}/month and a ${A.swr}% sustainable withdrawal rate.`; }
    if (p.goal === 'income' && p.target > 0) { targetReal = (p.target * 12) / (A.swr / 100); derived = true; corpusNote = `A portfolio of this size can pay ${U.money(p.target, A.cur)}/month at a ${A.swr}% withdrawal rate.`; }
    if (p.goal === 'retire' && p.target > 0) corpusNote = 'Your own target.';
    const deflator = Math.pow(1 + A.infl / 100, years);
    return { goal: g, years, targetReal, targetNominal: targetReal * deflator, derived, corpusNote, deflator };
  };

  E.projectPlan = function (run, opts) {
    opts = opts || {};
    const { p, A, an, plan, goal } = run;
    const stepUp = opts.stepUp != null ? opts.stepUp : p.stepUp || 0;
    const mu = opts.mu != null ? opts.mu : plan.stats.mu, vol = opts.vol != null ? opts.vol : plan.stats.vol;
    const sim = E.simulate({ initial: an.waterfall.investNow, contrib: E.schedule(an, goal.years, stepUp, opts.monthly), years: goal.years, mu, vol, infl: A.infl });
    const prob = goal.targetNominal > 0 ? sim.probAtLeast(goal.targetNominal) : null;
    return { sim, prob, stepUp, mu, vol };
  };

  /** smallest starting monthly amount that reaches the goal with the given confidence (binary search) */
  E.requiredMonthly = function (run, confidence, opts) {
    const { A, an, plan, goal, p } = run;
    opts = opts || {};
    if (!(goal.targetNominal > 0)) return null;
    const stepUp = opts.stepUp != null ? opts.stepUp : p.stepUp || 0;
    const mu = opts.mu != null ? opts.mu : plan.stats.mu, vol = opts.vol != null ? opts.vol : plan.stats.vol;
    const ok = (m) => E.simulate({ initial: an.waterfall.investNow, contrib: E.schedule(an, goal.years, stepUp, m), years: goal.years, mu, vol, infl: A.infl }).probAtLeast(goal.targetNominal) >= confidence;
    let lo = 0, hi = Math.max(an.income * 2, goal.targetNominal / (goal.years * 12) * 2, 1000);
    if (ok(0)) return 0;
    if (!ok(hi)) return Infinity;
    for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
    return hi;
  };

  /** deterministic compounding for simple tools */
  E.fv = function (initial, monthly, years, rate, stepUp) {
    const r = Math.pow(1 + rate / 100, 1 / 12) - 1, su = (stepUp || 0) / 100;
    let v = initial;
    const path = [v];
    for (let t = 0; t < years * 12; t++) {
      v = v * (1 + r) + monthly * Math.pow(1 + su, Math.floor(t / 12));
      if ((t + 1) % 12 === 0) path.push(v);
    }
    return { final: v, path };
  };

  /** years until a target is reached on the median path (null if never within 60y) */
  E.yearsToTarget = function (initial, monthly, targetNominalFn, rate, stepUp) {
    const r = Math.pow(1 + rate / 100, 1 / 12) - 1, su = (stepUp || 0) / 100;
    let v = initial;
    for (let t = 0; t < 60 * 12; t++) {
      v = v * (1 + r) + monthly * Math.pow(1 + su, Math.floor(t / 12));
      if (v >= targetNominalFn(Math.floor(t / 12) + 1)) return (t + 1) / 12;
    }
    return null;
  };

  /* ───────── stress testing ───────── */
  E.stress = function (weights, total) {
    return C.SCENARIOS.map((s) => {
      let pctLoss = 0;
      Object.keys(weights).forEach((k) => { pctLoss += ((weights[k] || 0) / 100) * (s.shock[k] || 0); });
      return Object.assign({}, s, { pct: pctLoss, amount: (total * pctLoss) / 100 });
    });
  };
  /** years the portfolio would take to regain a fall of `pct`% at expected return `mu`% */
  E.recoveryYears = (pct, mu) => (pct >= 0 ? 0 : mu <= 0 ? Infinity : Math.log(1 / (1 + pct / 100)) / Math.log(1 + mu / 100));

  /* ───────── rebalancing ───────── */
  E.rebalance = function (current, targetPct, newMoney) {
    const ids = C.ASSET_ORDER, total = U.sum(ids.map((k) => current[k] || 0)) + (newMoney || 0);
    const rows = ids.map((k) => {
      const cur = current[k] || 0, tgt = ((targetPct[k] || 0) / 100) * total;
      return { id: k, current: cur, curPct: total ? (cur / (total - (newMoney || 0) || 1)) * 100 : 0, target: tgt, targetPct: targetPct[k] || 0, diff: tgt - cur };
    });
    const have = U.sum(rows.map((r) => r.current));
    rows.forEach((r) => { r.curPct = have ? (r.current / have) * 100 : 0; r.drift = r.curPct - r.targetPct; });
    // contribute-only: direct new money to the under-weight classes in proportion to their shortfall
    const short = rows.map((r) => Math.max(0, r.diff));
    const sh = U.sum(short);
    rows.forEach((r, i) => { r.buy = newMoney > 0 && sh > 0 ? Math.min(short[i], (short[i] / sh) * newMoney) : 0; });
    const used = U.sum(rows.map((r) => r.buy));
    if (newMoney > 0 && used < newMoney - 1 && sh > 0) { const k = newMoney / used; rows.forEach((r) => { r.buy *= k; }); }
    return { rows, total, have, maxDrift: Math.max(0, ...rows.map((r) => Math.abs(r.drift))) };
  };

  /* ───────── loans & debt ───────── */
  E.emi = function (P, annualRate, months) {
    if (P <= 0 || months <= 0) return 0;
    const r = annualRate / 1200;
    return r === 0 ? P / months : (P * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
  };
  E.amortize = function (P, annualRate, months, extraMonthly, lump) {
    const r = annualRate / 1200, pay = E.emi(P, annualRate, months);
    let bal = Math.max(0, P - (lump || 0)), interest = 0, t = 0;
    const rows = [];
    while (bal > 0.5 && t < months + 1) {
      const i = bal * r, princ = Math.min(bal, pay + (extraMonthly || 0) - i);
      if (princ <= 0) break;
      bal -= princ; interest += i; t++;
      rows.push({ m: t, interest: i, principal: princ, balance: bal });
    }
    return { pay, months: t, interest, total: interest + P - (lump || 0), rows };
  };
  /** multi-debt payoff. strategy: 'avalanche' | 'snowball'. budget = total monthly money for debts */
  E.payoff = function (debts, budget, strategy) {
    const ds = debts.map((d) => ({ ...d, bal: d.balance })).filter((d) => d.bal > 0);
    const minTotal = U.sum(ds.map((d) => d.min));
    if (budget < minTotal) budget = minTotal;
    let month = 0, interest = 0;
    const order = [], timeline = [];
    while (ds.some((d) => d.bal > 0.5) && month < 600) {
      month++;
      let pool = budget;
      ds.forEach((d) => { if (d.bal > 0) { const i = (d.bal * d.rate) / 1200; d.bal += i; interest += i; } });
      ds.forEach((d) => { if (d.bal > 0) { const pay = Math.min(d.bal, d.min); d.bal -= pay; pool -= pay; } });
      const live = ds.filter((d) => d.bal > 0.5).sort((a, b) => (strategy === 'snowball' ? a.bal - b.bal : b.rate - a.rate));
      for (const d of live) { if (pool <= 0) break; const pay = Math.min(d.bal, pool); d.bal -= pay; pool -= pay; }
      ds.forEach((d) => { if (d.bal <= 0.5 && !d.done) { d.done = month; order.push({ name: d.name, month }); } });
      timeline.push(U.sum(ds.map((d) => Math.max(0, d.bal))));
    }
    return { months: month, interest, order, timeline };
  };
})((window.Meridian = window.Meridian || {}));
