/* Meridian · engine: factor weights, eligibility filters, fit scoring and stock selection.
 * 100% deterministic: the same profile always produces the same list, and every pick carries its reasons. */
(function (M) {
  'use strict';
  const U = M.util, C = M.cfg, D = M.data;
  const E = (M.engine = M.engine || {});

  const FK = ['fV', 'fQ', 'fG', 'fM', 'fL', 'fY'];
  const CONS = { fV: 0.12, fQ: 0.3, fG: 0.03, fM: 0.05, fL: 0.33, fY: 0.17 };
  const AGGR = { fV: 0.06, fQ: 0.26, fG: 0.28, fM: 0.28, fL: 0.07, fY: 0.05 };

  /** factor weights implied by the person's risk level, style, goal and horizon (sum = 1) */
  E.factorWeights = function (p, an) {
    const t = an.risk / 100, w = {};
    FK.forEach((k) => { w[k] = U.lerp(CONS[k], AGGR[k], t); });
    const add = (k, v) => { w[k] = Math.max(0, w[k] + v); };
    if (p.style === 'income') { add('fY', 0.2); add('fG', -0.08); add('fM', -0.08); }
    if (p.style === 'growth') { add('fG', 0.1); add('fY', -0.05); add('fL', -0.05); }
    if (p.goal === 'income') { add('fY', 0.15); add('fG', -0.07); add('fM', -0.08); }
    if (p.goal === 'safety') { add('fL', 0.12); add('fQ', 0.05); add('fM', -0.1); add('fG', -0.07); }
    if (p.horizon <= 5) { add('fL', 0.08); add('fM', -0.04); add('fG', -0.04); }
    const tot = U.sum(FK.map((k) => w[k])) || 1;
    FK.forEach((k) => { w[k] /= tot; });
    return w;
  };

  /** hard filters for a profile: the "would I be comfortable explaining this holding?" gate */
  E.constraints = function (p, an) {
    const t = an.risk / 100;
    const mask = (p.values || []).reduce((m, id) => m | ((C.VALUES.find((v) => v.id === id) || {}).flag || 0), 0);
    const income = p.style === 'income' || p.goal === 'income';
    return {
      t,
      minMcap: t < 0.35 ? 15000 : t < 0.65 ? 8000 : 2000, // USD millions
      maxVol: 20 + 38 * t,
      minQ: t < 0.5 ? 50 : t < 0.75 ? 40 : 30,
      minL: t < 0.35 ? 45 : t < 0.55 ? 30 : 0,
      needProfit: t < 0.75,
      minDY: income ? 1.0 : 0,
      maxDY: income ? 9 : 12, // above this a yield is usually a warning, not a reward
      maxFromHigh: t < 0.6 ? -45 : -70,
      mask,
    };
  };

  /** returns null if the stock is eligible, else a short human reason */
  E.whyNot = function (o, k, buckets) {
    if (k.mask & o.ex) return 'Matches a sector you chose to exclude';
    if (buckets && !buckets[o.bucket]) return 'Outside the regions you selected';
    if (o.mc < k.minMcap) return `Smaller than your size floor (${U.mcap(k.minMcap)})`;
    if (o.vol != null && o.vol > k.maxVol) return `Volatility ${o.vol.toFixed(0)}% is above your ${k.maxVol.toFixed(0)}% ceiling`;
    if (o.fQ != null && o.fQ < k.minQ) return `Quality score ${o.fQ} is below your minimum (${k.minQ})`;
    if (o.fL != null && o.fL < k.minL) return `Not stable enough for your risk level`;
    if (k.needProfit && !(o.pm > 0)) return 'Not consistently profitable';
    if (o.dy != null && o.dy > k.maxDY) return `Dividend yield ${o.dy.toFixed(0)}% looks like a yield trap`;
    if (k.minDY && !(o.dy >= k.minDY)) return 'Yield below your income threshold';
    if (k.minDY && o.po != null && o.po > 95) return 'Dividend payout looks unsustainable';
    if (o.hi != null && o.hi < k.maxFromHigh) return 'Trading far below its 52-week high';
    return null;
  };

  const CYCLICAL = /^(Marine Shipping|Oil & Gas (Drilling|E&P|Equipment & Services)|Steel|Thermal Coal|Coking Coal|Aluminum|Copper|Gold|Silver|Other (Industrial Metals & Mining|Precious Metals & Mining)|Uranium|Agricultural Inputs|Lumber & Wood Production)/;

  /** raw factor blend (0-100) */
  E.factorScore = (o, W) => {
    let s = 0;
    for (let i = 0; i < FK.length; i++) { const v = o[FK[i]]; s += W[FK[i]] * (v == null ? 40 : v); }
    return s;
  };
  /**
   * Fit = factor blend adjusted for suitability. The adjustments are what stop a "balanced" profile from being
   * handed a small, volatile, commodity-driven company just because its last two years looked great.
   */
  E.fit = (o, W, k) => {
    let s = E.factorScore(o, W);
    if (!k || k.t == null) return s;
    const t = k.t;
    s += U.clamp(2.5 * (Math.log10(Math.max(o.mc, 1)) - 3.9), -4, 5); // prefer larger, better-known companies
    if (o.vol != null) s -= 1.1 * Math.max(0, o.vol - (16 + 26 * t)); // volatility beyond your comfort
    if (o.dy != null && o.dy > 8) s -= (o.dy - 8) * 1.5; // yield-trap territory
    if (CYCLICAL.test(o.industry || '')) s -= 8 * (1 - t); // commodity-linked earnings swing widely
    return s;
  };

  /* ───────── explanations ───────── */
  const f1 = (x) => (x == null ? '–' : x.toFixed(1));
  const f0 = (x) => (x == null ? '–' : x.toFixed(0));
  const REASON = {
    fQ: (o) => `Quality ${o.fQ}/100 · ROE ${f0(o.roe)}%, profit margin ${f0(o.pm)}%${o.de != null && o.sector !== 'Financial Services' ? `, debt/equity ${o.de.toFixed(1)}` : ''}`,
    fV: (o) => `Value ${o.fV}/100 · P/E ${f1(o.fpe || o.pe)}${D.stats.medPE ? ` vs ${f1(D.stats.medPE)} median` : ''}${o.pb ? `, P/B ${f1(o.pb)}` : ''}`,
    fG: (o) => `Growth ${o.fG}/100 · revenue ${o.rg == null ? '–' : (o.rg > 0 ? '+' : '') + f0(o.rg) + '%'}, earnings ${o.eg == null ? '–' : (o.eg > 0 ? '+' : '') + f0(o.eg) + '%'}`,
    fM: (o) => `Momentum ${o.fM}/100 · ${o.mom > 0 ? '+' : ''}${f0(o.mom)}% over 12 months (ex latest month)`,
    fL: (o) => `Stability ${o.fL}/100 · volatility ${f0(o.vol)}% (typical ${f0(D.stats.medVol)}%), worst drawdown ${f0(o.dd)}%`,
    fY: (o) => `Income ${o.fY}/100 · yield ${o.dy != null ? o.dy.toFixed(1) : '–'}%${o.po != null ? `, ${f0(o.po)}% payout` : ''}`,
  };

  E.reasons = function (o, W, n) {
    return FK.map((k) => ({ k, c: W[k] * ((o[k] == null ? 40 : o[k]) - 50) }))
      .filter((x) => x.c > 0).sort((a, b) => b.c - a.c).slice(0, n || 2).map((x) => REASON[x.k](o));
  };

  E.flags = function (o) {
    const f = [];
    if (o.vol != null && o.vol > 45) f.push('High volatility');
    if (o.dd != null && o.dd < -35) f.push(`Fell ${Math.abs(o.dd).toFixed(0)}% from peak this year`);
    if (o.pe != null && o.pe > 45) f.push('Expensive vs earnings');
    if (o.de != null && o.de > 2.5 && o.sector !== 'Financial Services' && o.sector !== 'Real Estate') f.push('High debt');
    if (o.eg != null && o.eg < -25) f.push('Earnings declining');
    if (o.po != null && o.po > 90 && o.dy > 0) f.push('Payout stretched');
    if (o.hi != null && o.hi < -35) f.push('Well below 52-wk high');
    if (o.adv != null && o.adv < 5) f.push('Thinly traded');
    return f;
  };

  E.badge = function (o) {
    if (o.fY >= 75 && o.dy >= 2) return 'Dividend payer';
    if (o.fQ >= 75 && o.fG >= 55) return 'Quality compounder';
    if (o.fL >= 78) return 'Defensive';
    if (o.fM >= 85) return 'Momentum leader';
    if (o.fV >= 78) return 'Value pick';
    if (o.fG >= 78) return 'Growth';
    if (o.fQ >= 75) return 'High quality';
    return 'Balanced fit';
  };

  /** score the whole universe against a profile (used by Explore and by the picker) */
  E.scoreUniverse = function (ctx) {
    const { W, k, buckets } = ctx;
    return D.stocks.map((o) => ({ o, fit: E.fit(o, W, k), why: E.whyNot(o, k, buckets) }));
  };

  function capWeights(w, cap) {
    let x = w.slice();
    for (let it = 0; it < 12; it++) {
      let over = 0, free = 0;
      x = x.map((v) => { if (v > cap) { over += v - cap; return cap; } return v; });
      x.forEach((v) => { if (v < cap) free += v; });
      if (over < 1e-9 || free <= 0) break;
      x = x.map((v) => (v < cap ? v + (over * v) / free : v));
    }
    const t = U.sum(x) || 1;
    return x.map((v) => v / t);
  }

  /**
   * Select N stocks for the stock sleeve.
   * ctx: { p, an, W, k, regionW:{bucket:weight}, N, sleeveUSD }
   */
  E.pickStocks = function (ctx) {
    const { W, k, regionW, N, sleeveUSD } = ctx;
    const buckets = {};
    Object.keys(regionW).forEach((b) => { buckets[b] = regionW[b]; });
    const posUSD = sleeveUSD / N;
    const scored = [];
    D.stocks.forEach((o) => {
      if (E.whyNot(o, k, buckets)) return;
      let fit = E.fit(o, W, k), note = null;
      if (o.pu > posUSD * 3) return; // can't even buy one share sensibly
      if (o.pu > posUSD) { fit -= 6; note = 'One share costs more than the target position, so you may need fractional shares.'; }
      scored.push({ o, fit, note });
    });
    scored.sort((a, b) => b.fit - a.fit || b.o.mc - a.o.mc);

    const chosen = [], used = new Set(), secCount = {}, indCount = {};
    const secCap = Math.max(2, Math.ceil(N * 0.3)), indCap = 2;
    const tryAdd = (c) => {
      if (used.has(c.o.s)) return false;
      if ((secCount[c.o.sector] || 0) >= secCap) return false;
      if (c.o.industry && (indCount[c.o.industry] || 0) >= indCap) return false;
      chosen.push(c); used.add(c.o.s);
      secCount[c.o.sector] = (secCount[c.o.sector] || 0) + 1;
      if (c.o.industry) indCount[c.o.industry] = (indCount[c.o.industry] || 0) + 1;
      return true;
    };
    // region quotas first
    const bs = Object.keys(regionW).sort((a, b) => regionW[b] - regionW[a]);
    bs.forEach((b) => {
      const q = regionW[b] >= 0.08 ? Math.max(1, Math.round(N * regionW[b])) : Math.round(N * regionW[b]);
      let got = 0;
      for (const c of scored) { if (got >= q || chosen.length >= N) break; if (c.o.bucket === b && tryAdd(c)) got++; }
    });
    for (const c of scored) { if (chosen.length >= N) break; tryAdd(c); }

    // sizing: score- and risk-aware weights, aligned to regional targets
    const raw = chosen.map((c) => Math.pow(c.fit / 100, 2) / Math.sqrt(Math.max(c.o.vol || 25, 10) / 20));
    const byB = {};
    chosen.forEach((c, i) => { (byB[c.o.bucket] = byB[c.o.bucket] || []).push(i); });
    const tw = U.sum(Object.keys(byB).map((b) => regionW[b] || 0)) || 1;
    let w = raw.slice();
    Object.keys(byB).forEach((b) => {
      const idx = byB[b], s = U.sum(idx.map((i) => raw[i])) || 1, target = (regionW[b] || 0) / tw;
      idx.forEach((i) => { w[i] = (raw[i] / s) * target; });
    });
    w = capWeights(w, U.clamp(1.8 / Math.max(chosen.length, 1), 0.07, 0.2));
    return chosen.map((c, i) => Object.assign({}, c, {
      weight: w[i], reasons: E.reasons(c.o, W, 2), flags: E.flags(c.o), badge: E.badge(c.o),
    })).sort((a, b) => b.weight - a.weight);
  };
})((window.Meridian = window.Meridian || {}));
