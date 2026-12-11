/* Meridian · engine: capital-market assumptions & portfolio statistics */
(function (M) {
  'use strict';
  const U = M.util, C = M.cfg;
  const E = (M.engine = M.engine || {});

  /** Effective planning assumptions for a profile = country defaults + user overrides (all in %). */
  E.assumptions = function (p, overrides) {
    const co = C.COUNTRIES[p.country] || C.COUNTRIES.OTHER;
    const o = overrides || {};
    const pick = (k, d) => (U.isNum(o[k]) ? o[k] : d);
    const A = {
      country: co, cur: p.currency || co.cur, homeBucket: co.bucket,
      infl: pick('infl', co.infl), cash: pick('cash', co.cash), bond: pick('bond', co.bond),
      gold: pick('gold', co.gold), re: pick('re', co.re), crypto: pick('crypto', C.CRYPTO_RET),
      eqAdj: pick('eqAdj', 0), swr: pick('swr', co.swr), highDebt: pick('highDebt', co.highDebt),
    };
    A.overridden = Object.keys(o).filter((k) => U.isNum(o[k]));
    return A;
  };

  /** expected return / vol of the equity sleeve for given regional weights (in home-currency terms) */
  E.equityStats = function (regionW, A) {
    // an investor whose home currency inflates faster than USD tends to see foreign assets gain in local terms
    const drift = A.cur === 'USD' || A.cur === 'AED' ? 0 : 0.6 * Math.max(0, A.infl - 2.5);
    let mu = 0, vol = 0, tot = 0;
    Object.keys(regionW).forEach((b) => {
      const w = regionW[b], r = C.REGIONS[b];
      if (!r || !w) return;
      mu += w * (r.ret + A.eqAdj + (b !== A.homeBucket ? drift : 0));
      vol += w * r.vol;
      tot += w;
    });
    if (!tot) return { mu: 7.5 + A.eqAdj, vol: 16 };
    return { mu: mu / tot, vol: (vol / tot) * 0.93 }; // 0.93: diversification across regions
  };

  /** per-asset-class expected return & volatility given an equity sleeve */
  E.classStats = function (A, eq) {
    return {
      cash: { mu: A.cash, vol: C.VOL.cash },
      bonds: { mu: A.bond, vol: C.VOL.bonds },
      equity: eq,
      gold: { mu: A.gold, vol: C.VOL.gold },
      realestate: { mu: A.re, vol: C.VOL.realestate },
      crypto: { mu: A.crypto, vol: C.VOL.crypto },
    };
  };

  /** portfolio expected return (arithmetic) & volatility from weights (0-100 or 0-1; normalised) */
  E.portfolioStats = function (weights, cls) {
    const ids = C.CORR_ORDER;
    const w = ids.map((id) => weights[id] || 0);
    const tot = U.sum(w) || 1;
    const x = w.map((v) => v / tot);
    let mu = 0;
    ids.forEach((id, i) => { mu += x[i] * cls[id].mu; });
    let v = 0;
    for (let i = 0; i < ids.length; i++) for (let j = 0; j < ids.length; j++) v += x[i] * x[j] * C.CORR[i][j] * cls[ids[i]].vol * cls[ids[j]].vol;
    const vol = Math.sqrt(Math.max(v, 0));
    return { mu, vol, real: ((1 + mu / 100) / (1 + (cls._infl || 0) / 100) - 1) * 100 };
  };

  /** 95%-ish "bad year" and "good year" (≈ 1.65σ one-sided for 5% / 95%) */
  E.yearRange = (mu, vol) => ({ bad: mu - 1.645 * vol, good: mu + 1.645 * vol });
})((window.Meridian = window.Meridian || {}));
