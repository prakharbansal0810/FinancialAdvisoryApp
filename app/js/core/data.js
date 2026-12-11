/* Meridian · market data layer: decodes the compact snapshot written by pipeline/build_data.py */
(function (M) {
  'use strict';
  const U = M.util, C = M.cfg;
  const D = (M.data = { ready: false, stocks: [], funds: [], markets: [], asOf: null, sectors: [], industries: [], fx: {}, stats: {}, bySymbol: {} });

  // fallback FX (USD per 1 unit) used only if market.js is missing
  const FX_FALLBACK = { USD: 1, INR: 0.0108, EUR: 1.083, GBP: 1.295, JPY: 0.0062, HKD: 0.1277, AUD: 0.65, CAD: 0.72, SGD: 0.75, KRW: 0.00072, TWD: 0.031, BRL: 0.18, CHF: 1.1, SEK: 0.095, DKK: 0.145, AED: 0.2723 };

  function decode(block) {
    if (!block) return [];
    const cols = block.cols;
    return block.rows.map((r) => {
      const o = {};
      for (let i = 0; i < cols.length; i++) o[cols[i]] = r[i];
      return o;
    });
  }

  D.init = function () {
    const S = window.MERIDIAN_STOCKS, F = window.MERIDIAN_FUNDS, K = window.MERIDIAN_MARKET;
    D.fx = Object.assign({}, FX_FALLBACK, (K && K.fx) || {});
    D.markets = (K && K.markets) || [];
    D.asOf = (S && S.asOf) || (K && K.asOf) || null;
    if (S) {
      D.sectors = S.sectors;
      D.industries = S.industries;
      D.stocks = decode(S);
      D.stocks.forEach((o, i) => {
        o.i = i;
        o.sector = D.sectors[o.sc];
        o.industry = o['in'] >= 0 ? D.industries[o['in']] : '';
        o.bucket = C.COUNTRY_BUCKET[o.c] || 'EM';
        D.bySymbol[o.s] = o;
      });
    }
    D.funds = decode(F);
    D.funds.forEach((f) => { f.cls = f.ac; D.bySymbol[f.s] = f; });
    D.stats = universeStats();
    D.ready = D.stocks.length > 0;
    return D.ready;
  };

  function median(arr) {
    const a = arr.filter(U.isNum).sort((x, y) => x - y);
    return a.length ? a[Math.floor(a.length / 2)] : null;
  }
  function universeStats() {
    const st = { n: D.stocks.length, countries: {}, buckets: {} };
    D.stocks.forEach((s) => { st.countries[s.c] = (st.countries[s.c] || 0) + 1; st.buckets[s.bucket] = (st.buckets[s.bucket] || 0) + 1; });
    st.medVol = median(D.stocks.map((s) => s.vol));
    st.medPE = median(D.stocks.map((s) => s.pe));
    st.medDY = median(D.stocks.filter((s) => s.dy > 0).map((s) => s.dy));
    st.medROE = median(D.stocks.map((s) => s.roe));
    return st;
  }

  /* ───────── currency ───────── */
  D.rate = (cur) => D.fx[cur] || FX_FALLBACK[cur] || 1; // USD per 1 unit
  D.convert = (amount, from, to) => (from === to ? amount : (amount * D.rate(from)) / D.rate(to));
  D.toUSD = (amount, cur) => amount * D.rate(cur);
  D.fromUSD = (usd, cur) => usd / D.rate(cur);

  /* ───────── sparklines (52 weekly closes, 8-bit scaled between sl and sh) ───────── */
  D.spark = function (o) {
    if (o._sp) return o._sp;
    if (!o.sp || o.sl == null || o.sh == null) return (o._sp = []);
    let b64 = o.sp.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64), out = new Array(bin.length), rng = o.sh - o.sl;
    for (let i = 0; i < bin.length; i++) out[i] = o.sl + (bin.charCodeAt(i) / 255) * rng;
    return (o._sp = out);
  };

  /** display price for a stock/fund in the user's currency */
  D.priceIn = (o, cur) => D.convert(o.p, o.u, cur);
})((window.Meridian = window.Meridian || {}));
