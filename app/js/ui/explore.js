/* Meridian · Explore: search & screen the whole stock/fund universe, scored against *your* profile. Also owns the asset drawer. */
(function (M) {
  'use strict';
  const U = M.util, C = M.cfg, UI = M.ui, D = M.data, E = M.engine, CH = UI.charts;
  const ic = UI.icon, esc = U.esc, V = (M.views = M.views || {});

  const F = { cmp: [], tab: 'stocks', q: '', region: 'all', sector: 'all', fitOnly: false, sort: 'fit', dir: -1, shown: 50 };
  let scored = null, scoredFor = null;

  function universe() {
    const r = M.result;
    if (scored && scoredFor === r) return scored;
    scored = E.scoreUniverse({ W: r.plan.W, k: r.plan.k, buckets: r.plan.regionW });
    scoredFor = r;
    return scored;
  }
  const watch = () => M.state.watch;
  const isW = (s) => watch().indexOf(s) >= 0;
  function toggleWatch(s) { const w = watch(), i = w.indexOf(s); if (i >= 0) w.splice(i, 1); else w.push(s); M.save(); }

  const val = (c) => (c.o[F.sort] == null ? -Infinity * F.dir : c.o[F.sort]);
  const COLS = [['fit', 'Fit'], ['mc', 'Market cap'], ['pe', 'P/E'], ['dy', 'Yield'], ['r12', '1Y'], ['vol', 'Volatility']];

  function stockRows(m) {
    let rows = universe().filter((c) => {
      const o = c.o;
      if (F.fitOnly && c.why) return false;
      if (F.region !== 'all' && o.bucket !== F.region) return false;
      if (F.sector !== 'all' && o.sector !== F.sector) return false;
      if (F.q) { const q = F.q.toLowerCase(); if (o.s.toLowerCase().indexOf(q) < 0 && o.n.toLowerCase().indexOf(q) < 0) return false; }
      return true;
    });
    rows.sort((a, b) => (F.sort === 'fit' ? (b.fit - a.fit) * -F.dir : (val(a) - val(b)) * F.dir));
    const total = rows.length;
    rows = rows.slice(0, F.shown);
    const body = rows.map((c) => {
      const o = c.o;
      return `<tr data-open="${esc(o.s)}" style="cursor:pointer" ${c.why ? `title="${esc(c.why)}"` : ''}><td style="width:68px;white-space:nowrap"><button class="star ${isW(o.s) ? 'on' : ''}" data-star="${esc(o.s)}" aria-label="Watchlist">${ic('star')}</button><button class="star ${F.cmp.indexOf(o.s) >= 0 ? 'on' : ''}" data-cmp="${esc(o.s)}" aria-label="Compare" title="Compare">${ic('compare')}</button></td>
        <td><div class="row" style="gap:10px;align-items:center">${UI.logo(o.n, o.s)}<div><div class="bold">${esc(o.n)}</div><div class="tiny faint">${U.flag(o.c)} ${esc(o.s)} · ${esc(o.sector || '')}</div></div></div></td>
        <td class="r">${c.why ? `<span class="tiny faint">Not for you</span>` : UI.fitBadge(c.fit)}</td><td class="r num">${U.mcap(o.mc)}</td><td class="r num">${o.pe != null ? o.pe.toFixed(1) : '–'}</td><td class="r num">${o.dy ? o.dy.toFixed(1) + '%' : '–'}</td>
        <td class="r num ${o.r12 >= 0 ? 'pos' : 'neg'}">${o.r12 != null ? U.spct(o.r12) : '–'}</td><td class="r num">${o.vol != null ? o.vol.toFixed(0) + '%' : '–'}</td><td class="r hide-sm">${CH.spark(D.spark(o), { w: 70, h: 24 })}</td></tr>`;
    }).join('');
    return { total, shown: rows.length, body };
  }

  function fundRows() {
    const fs = D.funds.filter((f) => !F.q || f.s.toLowerCase().indexOf(F.q.toLowerCase()) >= 0 || f.n.toLowerCase().indexOf(F.q.toLowerCase()) >= 0);
    return fs.map((f) => `<tr data-open="${esc(f.s)}" style="cursor:pointer"><td style="width:36px"><button class="star ${isW(f.s) ? 'on' : ''}" data-star="${esc(f.s)}" aria-label="Watchlist">${ic('star')}</button></td>
      <td><div class="row" style="gap:10px;align-items:center">${UI.logo(f.n, f.s)}<div><div class="bold">${esc(f.n)}</div><div class="tiny faint">${esc(f.s)} · ${esc(f.ac)} · ${esc(f.st)}</div></div></div></td>
      <td class="r num">${f.er != null ? f.er.toFixed(2) + '%' : '–'}</td><td class="r num">${f.aum ? U.money(f.aum, 'USD', { compact: true }) : '–'}</td><td class="r num">${f.y ? f.y.toFixed(1) + '%' : '–'}</td>
      <td class="r num ${f.r1 >= 0 ? 'pos' : 'neg'}">${f.r1 != null ? U.spct(f.r1) : '–'}</td><td class="r num">${f.r3 != null ? U.spct(f.r3) : '–'}</td><td class="r num">${f.vol != null ? f.vol.toFixed(0) + '%' : '–'}</td></tr>`).join('');
  }

  function table() {
    if (F.tab === 'funds') return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>Fund / ETF</th><th class="r">Fee</th><th class="r">AUM</th><th class="r">Yield</th><th class="r">1Y</th><th class="r">3Y p.a.</th><th class="r">Volatility</th></tr></thead><tbody>${fundRows()}</tbody></table></div>`;
    if (F.tab === 'watch') {
      const items = watch().map((s) => D.bySymbol[s]).filter(Boolean);
      if (!items.length) return '<div class="empty"><h3>No watchlist yet</h3><p class="small muted mt8">Star a stock or fund to save it.</p></div>';
      return `<div class="list">${items.map((o) => `<button class="item" style="width:100%;text-align:left;background:none;border:0;align-items:center;cursor:pointer" data-open="${esc(o.s)}">${UI.logo(o.n, o.s)}<div class="grow"><div class="t" style="font-size:14.5px">${esc(o.n)}</div><div class="tiny faint">${esc(o.s)}</div></div>${CH.spark(D.spark(o), { w: 80, h: 28 })}<div class="right"><div class="bold num">${U.money(D.priceIn(o, M.result.A.cur), M.result.A.cur)}</div><div class="tiny ${o.r12 >= 0 ? 'pos' : 'neg'}">${o.r12 != null ? U.spct(o.r12) : ''}</div></div></button>`).join('')}</div>`;
    }
    const s = stockRows();
    const head = `<th></th><th>Company</th>${COLS.map(([k, l]) => `<th class="r" data-sort="${k}" style="cursor:pointer">${l}${F.sort === k ? (F.dir < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('')}<th class="r hide-sm">1Y chart</th>`;
    return `<div class="tbl-wrap"><table class="tbl"><thead><tr>${head}</tr></thead><tbody>${s.body || '<tr><td colspan="9" class="empty small">No matches. Try loosening a filter.</td></tr>'}</tbody></table></div>
      <div class="row between mt16"><span class="small muted">Showing ${s.shown.toLocaleString()} of ${s.total.toLocaleString()}</span>${s.shown < s.total ? '<button class="btn line sm" data-more>Show 50 more</button>' : ''}</div>`;
  }

  /* ───────── compare ───────── */
  const tray = () => (F.cmp.length ? `<div class="compare-tray"><span class="small">${F.cmp.length} selected</span><button class="btn white" data-compare ${F.cmp.length < 2 ? 'disabled' : ''}>Compare</button><button class="btn glass" data-cmp-clear>Clear</button></div>` : '');
  const METRICS = [
    ['Market cap', (o) => U.mcap(o.mc), null], ['P/E', (o) => (o.pe != null ? o.pe.toFixed(1) : '–'), (o) => (o.pe > 0 ? -o.pe : null)], ['Dividend yield', (o) => (o.dy ? o.dy.toFixed(1) + '%' : '–'), (o) => o.dy],
    ['ROE', (o) => (o.roe != null ? o.roe.toFixed(0) + '%' : '–'), (o) => o.roe], ['Revenue growth', (o) => (o.rg != null ? o.rg.toFixed(0) + '%' : '–'), (o) => o.rg], ['Debt / equity', (o) => (o.de != null ? o.de.toFixed(2) : '–'), (o) => (o.de != null ? -o.de : null)],
    ['1-year return', (o) => (o.r12 != null ? U.spct(o.r12) : '–'), (o) => o.r12], ['Volatility', (o) => (o.vol != null ? o.vol.toFixed(0) + '%' : '–'), (o) => (o.vol != null ? -o.vol : null)], ['Max drawdown', (o) => (o.dd != null ? o.dd.toFixed(0) + '%' : '–'), (o) => o.dd], ['Beta', (o) => (o.beta != null ? o.beta.toFixed(2) : '–'), (o) => (o.beta != null ? -Math.abs(o.beta) : null)],
  ];
  function openCompare() {
    const r = M.result, os = F.cmp.map((s) => D.bySymbol[s]).filter(Boolean);
    const fits = os.map((o) => E.fit(o, r.plan.W, r.plan.k)), bestFit = Math.max(...fits);
    const head = os.map((o) => `<th class="r cmp-h"><div class="cmp-logo">${UI.logo(o.n, o.s)}</div><div class="cmp-n">${esc(o.n)}</div><div class="cmp-s">${esc(o.s)}</div></th>`).join('');
    const rows = [`<tr><td>Fit for you</td>${fits.map((f) => `<td class="r num ${f === bestFit ? 'pos bold' : ''}">${Math.round(f)}</td>`).join('')}</tr>`].concat(METRICS.map(([l, fmt, score]) => {
      const sc = score ? os.map(score) : [], best = score && sc.filter((x) => x != null).length > 1 ? Math.max(...sc.filter((x) => x != null)) : null;
      return `<tr><td>${l}</td>${os.map((o, i) => `<td class="r num ${best != null && sc[i] === best ? 'pos bold' : ''}">${fmt(o)}</td>`).join('')}</tr>`;
    }));
    UI.modal.open(`<div><div class="row between"><h2>Compare</h2><button class="icon-btn" data-close aria-label="Close">${ic('x')}</button></div><div class="tbl-wrap mt16"><table class="tbl cmp-tbl"><thead><tr><th></th>${head}</tr></thead><tbody>${rows.join('')}</tbody></table></div><p class="tiny faint mt16">Green marks the best value in each row.</p></div>`);
  }

  /* ───────── volatility outlook (precomputed by ml/forecast.py; display only) ───────── */
  function outlook(o) {
    const F = window.MERIDIAN_FORECAST, f = F && F.f && F.f[o.s];
    if (!f) return '';
    const CB = window.MERIDIAN_CALIB, sec = CB && CB.sector && CB.sector.sectors.filter((x) => x.name === o.sector)[0];
    const max = Math.max(80, Math.ceil(f[2] / 10) * 10), pc = (v) => Math.min(100, Math.max(0, (v / max) * 100));
    return `<div class="outlook mt24"><div class="row between" style="align-items:baseline"><span class="small bold">Volatility outlook</span><span class="num bold">${f[0]}%</span></div>
      <div class="range" role="img" aria-label="Expected ${f[0]} percent, likely range ${f[1]} to ${f[2]} percent"><i style="left:${pc(f[1])}%;width:${Math.max(2, pc(f[2]) - pc(f[1]))}%"></i><b style="left:${pc(f[0])}%"></b></div>
      <div class="tiny faint mt8">Next 3 months · likely ${f[1]}–${f[2]}%${sec ? ` · ${esc(sec.name)} typical ${Math.round(sec.vol[0])}%` : ''}</div></div>`;
  }

  /* ───────── asset drawer ───────── */
  UI.openAsset = function (sym) {
    const o = D.bySymbol[sym]; if (!o) return;
    const r = M.result, cur = r.A.cur, isStock = o.sc != null;
    const m = (x, op) => U.money(x, cur, op);
    let fit = '', factors = '', why = '';
    if (isStock) {
      const f = E.fit(o, r.plan.W, r.plan.k), wn = E.whyNot(o, r.plan.k, r.plan.regionW);
      const rs = (E.reasons(o, r.plan.W, 3) || []).map((x) => (typeof x === 'string' ? x : x.text || x.label || '')), fl = (E.flags(o) || []).map((x) => (typeof x === 'string' ? x : x.text || x.label || ''));
      fit = wn ? UI.note('warn', 'alert', esc(wn)) : UI.note('good', 'check', `Fit score <b>${Math.round(f)}</b> for your profile.`);
      why = `${rs.length ? `<div class="stack gap8 mt16">${rs.map((x) => `<div class="small">✓ ${esc(x)}</div>`).join('')}</div>` : ''}${fl.length ? `<div class="stack gap8 mt16">${fl.map((x) => `<div class="small" style="color:var(--warn)">⚠ ${esc(x)}</div>`).join('')}</div>` : ''}`;
      factors = (C.FACTORS || []).map((x) => `<div class="factor-row"><span>${esc(x.label)} ${UI.tipIcon(x.label)}</span><div class="meter"><i style="width:${o[x.id] == null ? 0 : o[x.id]}%"></i></div><b class="num">${o[x.id] == null ? '–' : Math.round(o[x.id])}</b></div>`).join('');
    }
    const stat = (l, v) => `<div class="stat"><div class="l">${l}</div><div class="v" style="font-size:16px">${v}</div></div>`;
    const stats = isStock
      ? [stat('Market cap', U.mcap(o.mc)), stat('P/E', o.pe != null ? o.pe.toFixed(1) : '–'), stat('Dividend yield', o.dy ? o.dy.toFixed(1) + '%' : '–'), stat('ROE', o.roe != null ? o.roe.toFixed(0) + '%' : '–'), stat('Debt / equity', o.de != null ? o.de.toFixed(2) : '–'), stat('Volatility', o.vol != null ? o.vol.toFixed(0) + '%' : '–'), stat('Max drawdown', o.dd != null ? o.dd.toFixed(0) + '%' : '–'), stat('Beta', o.beta != null ? o.beta.toFixed(2) : '–')]
      : [stat('Fee', o.er != null ? o.er.toFixed(2) + '%' : '–'), stat('AUM', o.aum ? U.money(o.aum, 'USD', { compact: true }) : '–'), stat('Yield', o.y ? o.y.toFixed(1) + '%' : '–'), stat('Volatility', o.vol != null ? o.vol.toFixed(0) + '%' : '–'), stat('1Y', o.r1 != null ? U.spct(o.r1) : '–'), stat('3Y p.a.', o.r3 != null ? U.spct(o.r3) : '–')];
    const html = `<div class="row between" style="padding:20px 24px 0"><span class="eyebrow">${isStock ? 'Stock' : 'Fund / ETF'}</span><button class="icon-btn" data-close aria-label="Close">${ic('x')}</button></div>
      <div style="padding:8px 24px 32px"><div class="row" style="gap:14px;align-items:center">${UI.logo(o.n, o.s)}<div class="grow"><h2 style="margin:0">${esc(o.n)}</h2><div class="small muted">${isStock ? U.flag(o.c) + ' ' : ''}${esc(o.s)}${isStock ? ' · ' + esc(o.sector || '') + (o.industry ? ' · ' + esc(o.industry) : '') : ' · ' + esc(o.fam || '')}</div></div><button class="star ${isW(o.s) ? 'on' : ''}" data-star-d="${esc(o.s)}" aria-label="Watchlist">${ic('star')}</button></div>
        <div class="row between mt16" style="align-items:baseline"><span class="big num" style="font-size:34px">${U.money(D.priceIn(o, cur), cur)}</span><span class="${o.r12 >= 0 || o.r1 >= 0 ? 'pos' : 'neg'} bold num">${isStock && o.r12 != null ? U.spct(o.r12) + ' · 1Y' : o.r1 != null ? U.spct(o.r1) + ' · 1Y' : ''}</span></div>
        <div class="mt16">${CH.spark(D.spark(o), { w: 460, h: 110 })}<div class="tiny faint mt8">52 weeks · data as of ${D.asOf}</div></div>
        ${fit ? `<div class="mt16">${fit}</div>` : ''}${why}
        <div class="grid g2 mt24" style="gap:12px">${stats.join('')}</div>
        ${isStock ? outlook(o) : ''}
        ${factors ? `<h3 class="mt24">Factor profile</h3><p class="small muted">0–100, relative to the whole screened universe.</p><div class="stack gap8 mt16">${factors}</div>` : ''}
        ${isStock ? `<div class="mt24 small muted">Suggested position: <b>${m(r.plan.capital * 0.04, { compact: true })}</b> or less — about 4% of what you’re investing this year keeps any single stock from hurting.</div>` : ''}
        ${UI.disclaimer()}</div>`;
    UI.drawer.open(html, (el) => UI.on(el, 'click', '[data-star-d]', (e, b) => { toggleWatch(b.dataset.starD); b.classList.toggle('on'); UI.toast(isW(o.s) ? 'Added to watchlist' : 'Removed from watchlist'); }));
  };

  V.explore = {
    title: 'Explore',
    render() {
      const r = M.result, regs = Object.keys(C.REGIONS);
      const tabs = [['stocks', `Stocks · ${D.stats.n.toLocaleString()}`], ['funds', `Funds & ETFs · ${D.funds.length}`], ['watch', `Watchlist · ${watch().length}`]];
      return `<div class="head"><div><h1>Explore</h1><p>${D.stats.n.toLocaleString()} stocks · ${D.funds.length} funds · scored for you</p></div></div>
        <div class="row wrap" style="gap:8px">${tabs.map(([k, l]) => `<button class="chip ${F.tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
        <div class="filters mt16" ${F.tab === 'watch' ? 'hidden' : ''}><input class="input search" id="xq" placeholder="Search name or ticker" value="${esc(F.q)}" aria-label="Search">
          ${F.tab === 'stocks' ? `<select class="sel" id="xr" aria-label="Region"><option value="all">All regions</option>${regs.map((k) => `<option value="${k}" ${F.region === k ? 'selected' : ''}>${esc(C.REGIONS[k].label || k)}</option>`).join('')}</select>
          <select class="sel" id="xs" aria-label="Sector"><option value="all">All sectors</option>${D.sectors.map((s) => `<option ${F.sector === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
          <label class="row small" style="gap:6px"><input type="checkbox" id="xf" ${F.fitOnly ? 'checked' : ''}> Fits me only</label>` : ''}</div>
        <div class="card mt16 flush" id="xt">${table()}</div><div id="xtray">${tray()}</div>${UI.disclaimer()}`;
    },
    mount(root) {
      const redo = () => { root.querySelector('#xt').innerHTML = table(); };
      const paintTray = () => { root.querySelector('#xtray').innerHTML = tray(); };
      UI.on(root, 'click', '[data-cmp]', (e, el) => {
        e.stopPropagation(); const s = el.dataset.cmp, i = F.cmp.indexOf(s);
        if (i >= 0) F.cmp.splice(i, 1); else if (F.cmp.length >= 3) return UI.toast('Compare up to 3'); else F.cmp.push(s);
        el.classList.toggle('on', F.cmp.indexOf(s) >= 0); paintTray();
      });
      UI.on(root, 'click', '[data-compare]', openCompare);
      UI.on(root, 'click', '[data-cmp-clear]', () => { F.cmp = []; paintTray(); redo(); });
      UI.on(root, 'click', '[data-tab]', (e, el) => { F.tab = el.dataset.tab; F.shown = 50; M.refresh(); });
      UI.on(root, 'click', '[data-star]', (e, el) => { e.stopPropagation(); toggleWatch(el.dataset.star); el.classList.toggle('on'); });
      UI.on(root, 'click', '[data-sort]', (e, el) => { const k = el.dataset.sort; if (F.sort === k) F.dir = -F.dir; else { F.sort = k; F.dir = k === 'pe' || k === 'vol' ? 1 : -1; } redo(); });
      UI.on(root, 'click', '[data-more]', () => { F.shown += 50; redo(); });
      UI.on(root, 'click', '[data-open]', (e, el) => { if (!e.target.closest('[data-star],[data-cmp]')) UI.openAsset(el.dataset.open); });
      const q = root.querySelector('#xq'); q && q.addEventListener('input', U.debounce(() => { F.q = q.value; F.shown = 50; redo(); }, 120));
      const bind = (id, key, fn) => { const el = root.querySelector(id); el && el.addEventListener('change', () => { F[key] = fn ? fn(el) : el.value; F.shown = 50; redo(); }); };
      bind('#xr', 'region'); bind('#xs', 'sector'); bind('#xf', 'fitOnly', (el) => el.checked);
    },
  };
})((window.Meridian = window.Meridian || {}));
