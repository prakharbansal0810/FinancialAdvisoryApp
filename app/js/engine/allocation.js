/* Meridian · engine: asset allocation, regional split, fund selection, and the run() orchestrator */
(function (M) {
  'use strict';
  const U = M.util, C = M.cfg, D = M.data;
  const E = (M.engine = M.engine || {});

  E.horizonCap = (h) => (h <= 1 ? 5 : h <= 2 ? 12 : h <= 3 ? 25 : h <= 5 ? 45 : h <= 7 ? 60 : h <= 10 ? 75 : 100);

  /* ───────── regional split of the equity sleeve ───────── */
  E.regionWeights = function (p, A) {
    const home = A.homeBucket, sel = new Set(p.regions && p.regions.length ? p.regions : ['global']);
    const BK = ['NA', 'EU', 'APAC', 'IN', 'EM'];
    const explicit = {};
    BK.forEach((b) => { if (sel.has(b)) explicit[b] = true; });
    if (sel.has('home') && home) explicit[home] = true;
    const global = sel.has('global') || !Object.keys(explicit).length;
    const baseExp = { NA: 50, EU: 20, APAC: 15, IN: 12, EM: 8 }, baseGlob = { NA: 56, EU: 19, APAC: 14, IN: 5, EM: 6 };
    let w = {};
    BK.forEach((b) => {
      let v = explicit[b] ? baseExp[b] : 0;
      if (global) v = Math.max(v, baseGlob[b]);
      if (v && b === home) v *= A.country.homeBias;
      if (v) w[b] = v;
    });
    let tot = U.sum(Object.values(w));
    Object.keys(w).forEach((b) => { w[b] /= tot; });
    Object.keys(w).forEach((b) => { if (w[b] < 0.04) delete w[b]; });
    tot = U.sum(Object.values(w));
    Object.keys(w).forEach((b) => { w[b] /= tot; });
    return w;
  };

  /* round to integers that sum to 100 (largest remainder) */
  function round100(obj) {
    const ids = Object.keys(obj), tot = U.sum(ids.map((k) => obj[k])) || 1;
    const raw = ids.map((k) => (obj[k] / tot) * 100), fl = raw.map(Math.floor);
    let left = 100 - U.sum(fl);
    raw.map((v, i) => [v - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left-- > 0) fl[i]++; });
    const out = {};
    ids.forEach((k, i) => { out[k] = fl[i]; });
    return out;
  }

  /* ───────── fund ranking ───────── */
  // missing data is treated as neutral, never as a penalty (Indian ETFs, for instance, publish no expense ratio on Yahoo)
  function sizeScore(f) { return f.aum ? U.clamp(Math.log10(f.aum + 1) - 2, 0, 3) : 1; }
  function costScore(f) { return -(f.er == null ? 0.3 : f.er) * 12; }

  function equityPref(p, an) {
    const t = an.risk / 100, inc = p.style === 'income' || p.goal === 'income', gro = p.style === 'growth';
    return { broad: 3, intl: 2.6, quality: 1.2 + (t < 0.5 ? 0.5 : 0), lowvol: t < 0.35 ? 2.6 : 0.2, dividend: inc || t < 0.3 ? 2.7 : 0.4, growth: gro || t > 0.7 ? 2.4 : 0.3, momentum: t > 0.75 ? 1.7 : -0.5, value: 0.9, smallcap: t > 0.8 ? 1.2 : -1.5, midcap: t > 0.6 ? 1 : -0.8, tech: -1.5, healthcare: -2, financials: -2, utilities: -2, staples: -2 };
  }

  function candidates(ac, A, filter) {
    const acc = A.country.access;
    return D.funds.filter((f) => f.ac === ac && acc.indexOf(f.acc) >= 0 && (!filter || filter(f)));
  }
  const accRank = (f, A) => A.country.access.indexOf(f.acc);

  function rank(list, pref, A, extra) {
    return list.map((f) => ({ f, s: (pref[f.st] != null ? pref[f.st] : 0) + costScore(f) + sizeScore(f) + (f.u === A.cur ? 0.6 : 0) - accRank(f, A) * 0.35 + (extra ? extra(f) : 0) }))
      .sort((a, b) => b.s - a.s).map((x) => x.f);
  }

  function fundsForBucket(b, p, an, A) {
    const tags = C.REGIONS[b].funds;
    const pref = equityPref(p, an);
    let list = candidates('equity', A, (f) => tags.indexOf(f.rg) >= 0);
    let substitute = false;
    if (!list.length) { // e.g. a UK investor can't buy a US-listed India ETF: fall back to broad EM / ex-US, flag it
      list = candidates('equity', A, (f) => ['EM', 'EXUS'].indexOf(f.rg) >= 0 && f.st === 'broad');
      substitute = true;
    }
    const ranked = rank(list, pref, A);
    const broad = ranked.filter((f) => f.st === 'broad' || f.st === 'intl')[0] || ranked[0];
    const tiltC = ranked.filter((f) => f !== broad && f.st !== 'broad' && f.st !== 'intl' && (pref[f.st] || 0) >= 2)[0];
    const alts = ranked.filter((f) => f !== broad && f !== tiltC).slice(0, 2);
    return { core: broad, tilt: tiltC, alts, substitute };
  }

  /** non-equity sleeves: strongly prefer instruments listed in the investor's home market (no FX, no remittance friction) */
  function simplePick(ac, p, an, A, prefMap, filter) {
    const home = A.country.access[0];
    const list = rank(candidates(ac, A, filter), prefMap || {}, A, (f) => (f.acc === home ? 8 : 0));
    return { pick: list[0] || null, alts: list.slice(1, 3) };
  }

  /* ───────── REIT picks from the stock universe ───────── */
  /** REITs: best liquid, steady name in each selected region, home region first (REIT units often lack yield data → neutral) */
  function reitPicks(p, an, A, regionW, k) {
    const home = A.homeBucket;
    const W = { fV: 0.1, fQ: 0.0, fG: 0.0, fM: 0.0, fL: 0.45, fY: 0.45 };
    const kk = Object.assign({}, k, { minMcap: 1500, maxVol: 40, minQ: 0, minL: 0, needProfit: false, minDY: 0, maxDY: 10, maxFromHigh: -45 });
    const bk = {};
    Object.keys(regionW).forEach((b) => { bk[b] = 1; });
    const score = (o) => W.fV * (o.fV == null ? 50 : o.fV) + W.fL * (o.fL == null ? 50 : o.fL) + W.fY * (o.dy != null ? o.fY : 55) + U.clamp(2.5 * (Math.log10(o.mc) - 3.5), -3, 5) + (o.bucket === home ? 8 : 0);
    const all = D.stocks.filter((o) => o.sector === 'Real Estate' && /REIT/i.test(o.industry) && o.adv >= 0.5 && !E.whyNot(o, kk, bk)).map((o) => ({ o, fit: score(o) }));
    const order = Object.keys(regionW).sort((a, b) => (b === home) - (a === home) || regionW[b] - regionW[a]);
    const out = [];
    order.forEach((b) => {
      if (out.length >= 3) return;
      const best = all.filter((c) => c.o.bucket === b).sort((x, y) => y.fit - x.fit)[0];
      if (best) out.push(best);
    });
    if (out.length < 2) all.sort((x, y) => y.fit - x.fit).forEach((c) => { if (out.length < 3 && out.indexOf(c) < 0) out.push(c); });
    return out.map((c) => Object.assign(c, { reasons: E.reasons(c.o, W, 2), flags: E.flags(c.o), badge: 'REIT' }));
  }

  /* ───────── the plan ───────── */
  E.buildPlan = function (p, A, an) {
    const sel = new Set(p.assets || []);
    const h = Math.max(0.5, p.horizon || 10), r = an.risk, t = r / 100;
    const co = A.country, cur = A.cur;
    const equityOK = sel.has('funds') || sel.has('stocks');
    const notes = [];

    /* — asset-class weights (percent) — */
    let Eq = equityOK ? U.clamp(15 + 0.75 * r, 5, 92) : 0;
    const cap = E.horizonCap(h);
    if (Eq > cap) { notes.push({ k: 'equity', text: `Equity is capped at ${cap}% because your goal is only ${h < 2 ? 'about a year' : Math.round(h) + ' years'} away: short horizons can’t absorb a market fall.` }); Eq = cap; }
    if (p.goal === 'safety' && Eq > 30) { Eq = 30; notes.push({ k: 'equity', text: 'Equity is held to 30% because you chose to protect your capital.' }); }
    let G = sel.has('gold') ? U.clamp(3 + (100 - r) * 0.07 + co.goldTilt, 2, 16) : 0;
    let RE = sel.has('realestate') && h >= 4 ? U.clamp(3 + r * 0.07, 3, 10) * (p.home === 'own' ? 0.5 : 1) : 0;
    if (sel.has('realestate') && p.home === 'own') notes.push({ k: 'realestate', text: 'Real estate is halved because your home already gives you a large property exposure.' });
    if (sel.has('realestate') && h < 4) notes.push({ k: 'realestate', text: 'Real estate is skipped: property is slow to sell and too volatile for goals under 4 years.' });
    let Cr = 0;
    if (sel.has('crypto')) {
      const eligible = r >= 55 && p.experience >= 1 && !an.highCost && an.emMonths >= Math.min(3, an.emTarget);
      if (eligible) Cr = U.clamp((r - 50) / 10, 0.5, 5);
      else notes.push({ k: 'crypto', text: 'Crypto is held at 0% for now: it needs a higher risk score, some investing experience, an emergency fund and no costly debt first.' });
    }
    let K = h <= 1 ? 25 : h <= 3 ? 10 : h <= 5 ? 5 : 3;
    if (p.goal === 'safety') K += 5;
    let B = 100 - Eq - G - RE - Cr - K;
    if (B < 0) { Eq += B; B = 0; }
    if (!sel.has('bonds')) { K += B; B = 0; if (K > 12) notes.push({ k: 'cash', text: 'You excluded bonds, so the stabiliser in your plan is cash.' }); }
    const weights = round100({ equity: Eq, bonds: B, gold: G, realestate: RE, crypto: Cr, cash: K });

    /* — equity sleeve: funds vs stocks, region split — */
    const regionW = E.regionWeights(p, A);
    let stockShare = 0;
    if (sel.has('stocks') && sel.has('funds')) stockShare = p.experience === 0 ? 0.15 : p.experience === 1 ? 0.3 : 0.45;
    else if (sel.has('stocks')) stockShare = 1;
    const W = E.factorWeights(p, an), k = E.constraints(p, an);

    const w = an.waterfall, m = an.monthly;
    const capital = w.investNow + 12 * m.invest;
    const capitalUSD = D.toUSD(capital, cur);
    const sizingUSD = Math.max(capitalUSD, 3000);
    let sleeveUSD = (sizingUSD * weights.equity * stockShare) / 100;
    if (sleeveUSD < 1500 && sel.has('funds') && stockShare > 0 && stockShare < 1) {
      stockShare = 0; sleeveUSD = 0;
      notes.push({ k: 'equity', text: 'Individual stocks are skipped for now: at this size, broad funds diversify better. Revisit when you invest more.' });
    }
    const N = stockShare > 0 ? U.clamp(Math.round(sleeveUSD / 2000), 5, 20) : 0;

    const eq = E.equityStats(regionW, A);
    const cls = E.classStats(A, eq);
    cls._infl = A.infl;
    const stats = E.portfolioStats(weights, cls);
    Object.assign(stats, E.yearRange(stats.mu, stats.vol));

    /* — instruments — */
    const eqPct = weights.equity;
    const fundPct = eqPct * (1 - stockShare), stockPct = eqPct * stockShare;
    const buckets = Object.keys(regionW).sort((a, b) => regionW[b] - regionW[a]);
    const equityFunds = [];
    if (sel.has('funds') && fundPct > 0) {
      buckets.forEach((b, i) => {
        const fb = fundsForBucket(b, p, an, A), bw = (fundPct * regionW[b]);
        if (!fb.core) return;
        const hasTilt = fb.tilt && i < 2 && bw >= 6;
        equityFunds.push({ fund: fb.core, bucket: b, role: 'core', pct: hasTilt ? bw * 0.7 : bw, alts: fb.alts, substitute: fb.substitute });
        if (hasTilt) equityFunds.push({ fund: fb.tilt, bucket: b, role: 'tilt', pct: bw * 0.3, alts: [], substitute: false });
      });
    }
    let stocks = [];
    if (N > 0 && stockPct > 0) {
      stocks = E.pickStocks({ p, an, W, k, regionW, N, sleeveUSD }).map((s) => Object.assign(s, { pct: stockPct * s.weight }));
    }

    const bondsPref = h <= 3 ? { short: 3, gov: 2, liquid: 1.5, agg: 1, tips: 0.5, corp: 0, long: -2, hy: -2 } : { agg: 3, gov: 2, tips: A.infl > 3 ? 2 : 1.2, corp: 1, short: 0.4, long: t > 0.4 ? 0.6 : -0.5, hy: t > 0.7 ? 0.3 : -1.5 };
    const bondFunds = simplePick('bonds', p, an, A, bondsPref);
    const goldFunds = simplePick('gold', p, an, A, { physical: 3, miners: -2 });
    const reFunds = simplePick('realestate', p, an, A, { reit: 2 }, (f) => f.rg !== 'EXUS' || p.regions.indexOf('global') >= 0);
    const cryptoFunds = simplePick('crypto', p, an, A, { btc: 3, eth: 1 });
    const cashFunds = simplePick('cash', p, an, A, { liquid: 2 });
    const reits = weights.realestate > 0 ? reitPicks(p, an, A, regionW, k) : [];

    const catalogFor = (cls2) => { const c = C.CATALOG[cls2]; return c[p.country] || c.DEFAULT; };

    return {
      weights, regionW, stockShare, N, sleeveUSD, capital, capitalUSD, capitalLow: capitalUSD < 3000, notes,
      W, k, stats, cls, eq,
      instruments: {
        equityFunds, stocks,
        bonds: { funds: bondFunds, catalog: catalogFor('bonds') },
        gold: { funds: goldFunds, catalog: catalogFor('gold') },
        realestate: { funds: reFunds, reits, catalog: catalogFor('realestate') },
        crypto: { funds: cryptoFunds, catalog: catalogFor('crypto') },
        cash: { funds: cashFunds, catalog: catalogFor('cash') },
      },
    };
  };

  /* ───────── orchestrator ───────── */
  E.run = function (p, overrides) {
    const A = E.assumptions(p, overrides);
    const an = E.analyze(p, A);
    const plan = E.buildPlan(p, A, an);
    const goal = E.goalInfo ? E.goalInfo(p, A, an, plan) : null;
    const out = { p, A, an, plan, goal };
    if (E.projectPlan) out.proj = E.projectPlan(out);
    return out;
  };
})((window.Meridian = window.Meridian || {}));
