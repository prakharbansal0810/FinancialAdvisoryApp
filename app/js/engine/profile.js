/* Meridian · engine: profile defaults, financial-health diagnostics, risk profiling, funding waterfall */
(function (M) {
  'use strict';
  const U = M.util, C = M.cfg;
  const E = (M.engine = M.engine || {});

  const MONEY_FIELDS = ['income', 'expenses', 'debtPayments', 'debtBalance', 'emergency', 'lumpSum', 'monthlyInvest', 'target'];
  E.MONEY_FIELDS = MONEY_FIELDS;

  /** sensible, country-scaled defaults so every question starts answered */
  E.defaultProfile = function (country) {
    const co = C.COUNTRIES[country] || C.COUNTRIES.IN;
    const inc = co.income, n = U.nice;
    return {
      age: 32, country: country || 'IN', currency: co.cur, employment: 'salaried', dependents: 0,
      income: inc, expenses: n(inc * 0.55), debtPayments: 0, debtRate: 0, debtBalance: 0,
      emergency: n(inc * 0.55 * 3), lumpSum: n(inc * 4), monthlyInvest: n(inc * 0.2), home: 'rent',
      goal: 'wealth', horizon: 15, target: 0,
      reaction: 50, experience: 1, style: 'balanced',
      regions: ['home', 'global'], assets: ['funds', 'stocks', 'bonds', 'gold', 'realestate'], values: [],
      stepUp: 5,
    };
  };

  /** a worked example used by "Try a sample profile" */
  E.sampleProfile = function (country) {
    const p = E.defaultProfile(country || 'IN');
    const co = C.COUNTRIES[p.country], k = co.income / 100000;
    Object.assign(p, {
      age: 34, employment: 'salaried', dependents: 1, income: U.nice(co.income * 1.3), expenses: U.nice(co.income * 0.62),
      debtPayments: U.nice(co.income * 0.18), debtRate: 7, debtBalance: U.nice(co.income * 18), emergency: U.nice(co.income * 1.9),
      lumpSum: U.nice(co.income * 14), monthlyInvest: U.nice(co.income * 0.25), home: 'rent',
      goal: 'retire', horizon: 24, target: U.nice(co.income * 110), reaction: 50, experience: 1, style: 'balanced',
      regions: ['home', 'NA', 'global'], assets: ['funds', 'stocks', 'bonds', 'gold', 'realestate'], values: [],
    });
    void k;
    return p;
  };

  /** Make any stored / imported profile safe to compute with: right types, sane ranges, known ids. Never throws. */
  E.sanitizeProfile = function (raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    const country = C.COUNTRIES[raw.country] ? raw.country : 'IN';
    const base = E.defaultProfile(country), p = Object.assign({}, base, raw);
    p.country = country;
    const num = (k, lo, hi, int) => { let v = Number(p[k]); if (!isFinite(v)) v = base[k]; v = U.clamp(v, lo, hi); p[k] = int ? Math.round(v) : v; };
    num('age', 18, 90, true); num('dependents', 0, 8, true); num('horizon', 1, 50, true); num('experience', 0, 2, true);
    num('reaction', 0, 100); num('stepUp', 0, 20); num('debtRate', 0, 60);
    E.MONEY_FIELDS.forEach((k) => num(k, 0, 1e13));
    const pick = (list, v, d) => (list.some((x) => x.id === v) ? v : d);
    p.employment = pick(C.EMPLOYMENT, p.employment, base.employment);
    p.home = pick(C.HOME, p.home, base.home);
    p.style = pick(C.STYLE, p.style, base.style);
    p.goal = C.GOALS[p.goal] ? p.goal : base.goal;
    p.currency = typeof p.currency === 'string' && p.currency.length === 3 ? p.currency : base.currency;
    const ids = (arr, list, d) => { const ok = (Array.isArray(arr) ? arr : []).filter((x) => list.some((o) => o.id === x)); return ok.length || d === null ? ok : d.slice(); };
    p.regions = ids(p.regions, C.REGION_CHOICES, base.regions);
    p.assets = ids(p.assets, C.ASSET_CHOICES, base.assets);
    p.values = ids(p.values, C.VALUES, null);
    p._t = p._t && typeof p._t === 'object' ? p._t : {};
    return p;
  };

  /** convert all money fields when the user switches currency */
  E.convertProfile = function (p, from, to) {
    const out = Object.assign({}, p, { currency: to });
    MONEY_FIELDS.forEach((f) => { if (U.isNum(p[f]) && p[f]) out[f] = U.nice(M.data.convert(p[f], from, to)); });
    return out;
  };

  function piece(x, pts) {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); }
    }
    return pts[pts.length - 1][1];
  }
  E.piece = piece;

  const band = (s) => (s >= 80 ? 'Excellent' : s >= 65 ? 'Strong' : s >= 50 ? 'Fair' : s >= 35 ? 'Needs work' : 'At risk');
  const tone = (ratio) => (ratio >= 0.85 ? 'good' : ratio >= 0.6 ? 'ok' : ratio >= 0.35 ? 'warn' : 'bad');

  E.RISK_BANDS = [
    { max: 20, id: 'conservative', label: 'Conservative', blurb: 'Protect capital first.' },
    { max: 40, id: 'mod-conservative', label: 'Moderately conservative', blurb: 'Mostly stable, some growth.' },
    { max: 60, id: 'balanced', label: 'Balanced', blurb: 'Growth and stability, evenly.' },
    { max: 80, id: 'growth', label: 'Growth', blurb: 'Growth-led; big swings are acceptable.' },
    { max: 101, id: 'aggressive', label: 'Aggressive', blurb: 'Maximum growth; deep dips are acceptable.' },
  ];

  /**
   * analyze(profile, assumptions) → everything we know about the person *before* choosing investments.
   */
  E.analyze = function (p, A) {
    const co = A.country, cur = A.cur, $ = (x) => U.money(x, cur);
    const emp = C.EMPLOYMENT.find((e) => e.id === p.employment) || C.EMPLOYMENT[0];
    const income = Math.max(0, p.income), exp = Math.max(0, p.expenses), emi = Math.max(0, p.debtPayments || 0);
    const deps = U.clamp(p.dependents || 0, 0, 8);
    const surplus = income - exp - emi;
    const savingsRate = income > 0 ? surplus / income : 0;
    const dti = income > 0 ? emi / income : 0;
    const burn = Math.max(1, exp + emi);
    const emMonths = p.emergency / burn;
    const emTarget = Math.round(U.clamp(emp.months + Math.min(deps, 4) * 0.5, 3, 12));
    const highCost = emi > 0 && (p.debtRate || 0) >= A.highDebt;

    /* ── financial health (0-100) ── */
    const parts = [];
    {
      const r = U.clamp(savingsRate / 0.25, 0, 1);
      parts.push({ id: 'savings', label: 'Savings rate', max: 30, score: Math.round(30 * r), ratio: r,
        value: U.pct(savingsRate * 100, 0), detail: surplus < 0 ? `You spend ${$(-surplus)} more than you earn each month.` : `You keep ${U.pct(savingsRate * 100, 0)} of income. 20%+ is the benchmark.` });
    }
    {
      const r = U.clamp(emMonths / emTarget, 0, 1);
      parts.push({ id: 'buffer', label: 'Emergency fund', max: 30, score: Math.round(30 * r), ratio: r,
        value: emMonths.toFixed(1) + ' mo', detail: `${emMonths.toFixed(1)} months of costs saved. Your target is ${emTarget} months (${$(emTarget * burn)}).` });
    }
    {
      let r = emi > 0 ? 1 - U.clamp((dti - 0.1) / 0.3, 0, 1) : 1;
      if (highCost) r *= 0.6;
      parts.push({ id: 'debt', label: 'Debt load', max: 25, score: Math.round(25 * r), ratio: r,
        value: emi > 0 ? U.pct(dti * 100, 0) : 'None', detail: emi > 0 ? `Loan payments take ${U.pct(dti * 100, 0)} of income${highCost ? `, and your costliest loan charges ${p.debtRate}%: that is a guaranteed cost you should clear first` : ''}.` : 'No loan payments: a strong position.' });
    }
    {
      const r = (10 * emp.stab) / 100 / 15 + (5 * (1 - Math.min(deps, 4) / 6)) / 15;
      parts.push({ id: 'stability', label: 'Income stability', max: 15, score: Math.round(15 * r), ratio: r,
        value: emp.label, detail: `${emp.label} income${deps ? ` supporting ${deps} dependant${deps > 1 ? 's' : ''}` : ''}.` });
    }
    parts.forEach((x) => { x.tone = tone(x.ratio); });
    const health = Math.round(U.sum(parts.map((x) => x.score)));

    /* ── risk capacity (what you can afford) ── */
    const h = Math.max(0.5, p.horizon || 10);
    const cap = {
      horizon: piece(h, [[0, 0], [1, 0], [3, 20], [5, 40], [7, 60], [10, 75], [15, 90], [20, 100]]),
      age: piece(p.age, [[18, 100], [30, 100], [40, 80], [50, 60], [60, 35], [70, 15], [90, 10]]),
      income: emp.stab,
      buffer: 100 * U.clamp(emMonths / emTarget, 0, 1),
      dependants: U.clamp(100 - 18 * deps, 20, 100),
      debt: U.clamp(100 - dti * 160 - (highCost ? 20 : 0), 0, 100),
    };
    const capacity = 0.35 * cap.horizon + 0.2 * cap.age + 0.15 * cap.income + 0.15 * cap.buffer + 0.1 * cap.dependants + 0.05 * cap.debt;

    /* ── risk tolerance (what you can stomach) ── */
    const styleScore = { growth: 100, balanced: 50, income: 15 }[p.style] != null ? { growth: 100, balanced: 50, income: 15 }[p.style] : 50;
    const tolerance = 0.7 * p.reaction + 0.2 * (p.experience * 50) + 0.1 * styleScore;

    const lo = Math.min(capacity, tolerance), avg = (capacity + tolerance) / 2;
    const risk = U.clamp(0.6 * lo + 0.4 * avg, 2, 98);
    const bandObj = E.RISK_BANDS.find((b) => risk < b.max);
    const score10 = U.clamp(Math.ceil(risk / 10), 1, 10);

    // what limits risk capacity the most?
    const labels = { horizon: 'a short time horizon', age: 'your stage of life', income: 'variable income', buffer: 'a thin emergency fund', dependants: 'dependants relying on you', debt: 'heavy loan payments' };
    const weakest = Object.keys(cap).sort((a, b) => cap[a] - cap[b])[0];
    let riskNote;
    if (capacity - tolerance >= 15) riskNote = `You could afford more risk than you’re comfortable with. We follow your comfort level.`;
    else if (tolerance - capacity >= 15) riskNote = `You’re comfortable with risk, but ${labels[weakest]} limits what you can afford to lose.`;
    else riskNote = `Your comfort and your capacity are aligned.`;

    /* ── funding waterfall: safety → costly debt → full buffer → invest ── */
    const starter = Math.min(3, emTarget) * burn;
    let lump = Math.max(0, p.lumpSum || 0);
    const toStarter = Math.min(lump, Math.max(0, starter - p.emergency)); lump -= toStarter;
    const toDebt = highCost ? Math.min(lump, p.debtBalance || 0) : 0; lump -= toDebt;
    const fullTarget = emTarget * burn;
    const toBuffer = Math.min(lump, Math.max(0, fullTarget - (p.emergency + toStarter))); lump -= toBuffer;
    const investNow = lump;

    const avail = Math.max(0, Math.min(p.monthlyInvest || 0, surplus));
    const overcommit = (p.monthlyInvest || 0) > Math.max(0, surplus) + 1;
    let m = avail;
    const gapAfter = Math.max(0, fullTarget - (p.emergency + toStarter + toBuffer));
    const monthlyToSafety = gapAfter > 0 ? Math.min(m * 0.6, gapAfter / 9) : 0; m -= monthlyToSafety;
    const debtLeft = Math.max(0, (p.debtBalance || 0) - toDebt);
    let monthlyToDebt = 0;
    if (highCost && debtLeft > 0) { monthlyToDebt = m * ((p.debtRate || 0) >= A.highDebt * 1.4 ? 1 : 0.5); m -= monthlyToDebt; }
    const monthlyInvest = m;
    const monthsToSafe = monthlyToSafety > 0 ? Math.ceil(gapAfter / monthlyToSafety) : 0;
    let monthsToDebtFree = 0;
    if (monthlyToDebt > 0) {
      const r = (p.debtRate || 0) / 1200, pay = emi + monthlyToDebt;
      monthsToDebtFree = r * debtLeft >= pay ? Infinity : r > 0 ? Math.ceil(-Math.log(1 - (r * debtLeft) / pay) / Math.log(1 + r)) : Math.ceil(debtLeft / pay);
    }
    const termCover = deps > 0 ? Math.max(10 * income * 12, p.debtBalance || 0) : (p.debtBalance || 0);

    /* ── prioritised actions ── */
    const actions = [];
    if (surplus < 0) actions.push({ id: 'deficit', tone: 'critical', title: 'Spending exceeds income', body: `Short by ${$(-surplus)} a month. Fix cash flow before investing.`, route: '#/tools/budget', cta: 'Open budget' });
    else if (overcommit) actions.push({ id: 'overcommit', tone: 'warn', title: 'Investing more than you can spare', body: `Surplus is ${$(surplus)}; you planned ${$(p.monthlyInvest)}. Plan sized to ${$(avail)}.`, route: '#/profile', cta: 'Adjust' });
    if (emMonths < Math.min(3, emTarget)) actions.push({ id: 'starter', tone: 'critical', title: 'Build your safety net', body: `${emMonths.toFixed(1)} months saved. Aim for ${Math.min(3, emTarget)} (${$(starter)}) in cash or a liquid fund.`, route: '#/plan', cta: 'See funding order' });
    if (highCost) actions.push({ id: 'debt', tone: 'critical', title: `Clear the ${p.debtRate}% loan first`, body: `Repaying it is a guaranteed ${p.debtRate}% return.${monthsToDebtFree && isFinite(monthsToDebtFree) ? ` Debt-free in about ${U.months(monthsToDebtFree)}.` : ''}`, route: '#/tools/debt', cta: 'Plan payoff' });
    if (emMonths >= Math.min(3, emTarget) && emMonths < emTarget) actions.push({ id: 'buffer', tone: 'warn', title: `Extend emergency fund to ${emTarget} months`, body: `Target ${$(fullTarget)}; ${$(gapAfter + toBuffer)} to go.`, route: '#/plan', cta: 'See plan' });
    if (deps > 0 || (p.debtBalance || 0) > 0) actions.push({ id: 'insurance', tone: 'info', title: 'Check life & health cover', body: `Term cover of about ${$(termCover)} is a common rule of thumb.`, route: null });
    if (co.accounts && co.accounts[0]) actions.push({ id: 'wrapper', tone: 'info', title: 'Use tax-advantaged accounts', body: co.accounts[0] + '.', route: null });
    if (monthlyInvest + investNow > 0) actions.push({ id: 'invest', tone: 'good', title: `Invest ${investNow > 0 ? $(investNow) + ' now and ' : ''}${$(monthlyInvest)} every month`, body: 'Automate it.', route: '#/plan', cta: 'View my plan' });
    actions.push({ id: 'review', tone: 'info', title: 'Review yearly', body: 'Rebalance when any class drifts 5+ points.', route: '#/tools/rebalance', cta: 'Rebalance tool' });

    return {
      cur, income, expenses: exp, emi, surplus, savingsRate, dti, burn, emMonths, emTarget, highCost, deps,
      health, healthBand: band(health), healthParts: parts,
      cap, capacity, tolerance, risk, score10, band: bandObj, riskNote, weakest,
      waterfall: { starter, toStarter, toDebt, toBuffer, investNow, fullTarget },
      monthly: { avail, overcommit, toSafety: monthlyToSafety, toDebt: monthlyToDebt, invest: monthlyInvest, monthsToSafe, monthsToDebtFree },
      termCover, actions,
    };
  };
})((window.Meridian = window.Meridian || {}));
