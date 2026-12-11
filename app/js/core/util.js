/* Meridian · core utilities (no dependencies) */
(function (M) {
  'use strict';
  const U = (M.util = {});

  U.$ = (s, r) => (r || document).querySelector(s);
  U.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  U.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.sum = (arr) => arr.reduce((a, b) => a + b, 0);
  U.isNum = (x) => typeof x === 'number' && isFinite(x);
  U.num = (x, d) => (U.isNum(+x) && x !== '' && x !== null ? +x : d === undefined ? 0 : d);
  U.debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  U.uid = () => Math.random().toString(36).slice(2, 9);

  /* ───────── seeded randomness (deterministic Monte-Carlo) ───────── */
  U.rng = (seed) => {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  U.randn = (rand) => {
    let u = 0, v = 0;
    while (u === 0) u = rand();
    while (v === 0) v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  U.percentile = (sorted, p) => {
    if (!sorted.length) return 0;
    const i = (sorted.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
  };

  /* ───────── number & money formatting ───────── */
  const SYM = { USD: '$', INR: '₹', EUR: '€', GBP: '£', JPY: '¥', AUD: 'A$', CAD: 'C$', SGD: 'S$', AED: 'AED ', CHF: 'CHF ', HKD: 'HK$', KRW: '₩', TWD: 'NT$', BRL: 'R$', SEK: 'kr ', DKK: 'kr ', NOK: 'kr ', CNY: '¥' };
  U.symbol = (cur) => (SYM[cur] !== undefined ? SYM[cur] : cur + ' ');
  const nf = {};
  function fmt(locale, d) {
    const k = locale + d;
    return nf[k] || (nf[k] = new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d }));
  }
  U.locale = (cur) => (cur === 'INR' ? 'en-IN' : 'en-US');
  U.fmtNum = (x, d = 0, cur) => (U.isNum(x) ? fmt(U.locale(cur), d).format(x) : '–');

  /** Money. opts.compact → ₹1.2 Cr / $3.4M ; opts.d → decimals (default 0) */
  U.money = (x, cur, opts) => {
    if (!U.isNum(x)) return '–';
    opts = opts || {};
    const s = U.symbol(cur), neg = x < 0 ? '−' : '', a = Math.abs(x);
    if (opts.compact !== false && (opts.compact || a >= 1e5)) {
      if (cur === 'INR') {
        if (a >= 1e7) return neg + s + trim(a / 1e7) + ' Cr';
        if (a >= 1e5) return neg + s + trim(a / 1e5) + ' L';
        if (a >= 1e3) return neg + s + trim(a / 1e3) + 'K';
      } else {
        if (a >= 1e12) return neg + s + trim(a / 1e12) + 'T';
        if (a >= 1e9) return neg + s + trim(a / 1e9) + 'B';
        if (a >= 1e6) return neg + s + trim(a / 1e6) + 'M';
        if (a >= 1e3) return neg + s + trim(a / 1e3) + 'K';
      }
    }
    return neg + s + fmt(U.locale(cur), opts.d || 0).format(a);
  };
  function trim(v) {
    const d = v >= 100 ? 0 : v >= 10 ? 1 : 2;
    return String(+v.toFixed(d));
  }
  U.pct = (x, d = 1) => (U.isNum(x) ? (+x).toFixed(d) + '%' : '–');
  U.spct = (x, d = 1) => (U.isNum(x) ? (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(d) + '%' : '–');
  U.compactNum = (x) => {
    if (!U.isNum(x)) return '–';
    const a = Math.abs(x);
    if (a >= 1e6) return trim(x / 1e6) + 'T';
    if (a >= 1e3) return trim(x / 1e3) + 'B';
    return Math.round(x) + 'M';
  }; // market-cap in USD millions
  U.mcap = (mUsd) => '$' + U.compactNum(mUsd);
  U.years = (m) => (m < 12 ? Math.round(m) + ' mo' : (m / 12).toFixed(m % 12 === 0 ? 0 : 1) + ' yrs');
  U.months = (m) => {
    if (!U.isNum(m)) return '–';
    if (m < 1) return '< 1 month';
    if (m < 24) return Math.round(m) + (Math.round(m) === 1 ? ' month' : ' months');
    return (m / 12).toFixed(1).replace(/\.0$/, '') + ' years';
  };
  /** nice rounding for suggested money values */
  U.nice = (x) => {
    if (!U.isNum(x) || x === 0) return 0;
    const m = Math.pow(10, Math.floor(Math.log10(Math.abs(x))) - 1);
    return Math.round(x / m) * m;
  };
  /** parse user-typed money ("1,20,000", "1.5L", "2cr", "3k", "2m") */
  U.parseMoney = (str) => {
    if (typeof str === 'number') return str;
    let s = String(str || '').toLowerCase().replace(/[,\s₹$€£]/g, '');
    if (!s) return 0;
    let mult = 1;
    if (/cr(ore)?$/.test(s)) { mult = 1e7; s = s.replace(/cr(ore)?$/, ''); }
    else if (/(l|lac|lakh)$/.test(s)) { mult = 1e5; s = s.replace(/(lakh|lac|l)$/, ''); }
    else if (/k$/.test(s)) { mult = 1e3; s = s.slice(0, -1); }
    else if (/m$/.test(s)) { mult = 1e6; s = s.slice(0, -1); }
    else if (/b$/.test(s)) { mult = 1e9; s = s.slice(0, -1); }
    const v = parseFloat(s);
    return isFinite(v) ? v * mult : 0;
  };

  /* ───────── storage ───────── */
  let KEY = null; // set by M.account once a session (account or guest) is chosen; nothing is saved before that
  U.useKey = (k) => { KEY = k; };
  U.save = (obj) => { if (!KEY) return true; try { localStorage.setItem(KEY, JSON.stringify(obj)); return true; } catch (e) { if (U.onSaveError) U.onSaveError(e); return false; } };
  U.load = () => { if (!KEY) return null; try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
  U.wipe = () => { if (!KEY) return; try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } };

  /* ───────── misc ───────── */
  U.flag = (iso) => (iso && iso.length === 2 ? String.fromCodePoint(...iso.toUpperCase().split('').map((c) => 127397 + c.charCodeAt(0))) : '🌐');
  U.download = (name, text, type) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(text instanceof Blob ? text : new Blob([text], { type: type || 'application/json' }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  U.initials = (name) => String(name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  /** deterministic tiny string hash → number */
  U.hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
})((window.Meridian = window.Meridian || {}));
