/* Meridian · app shell: state, persistence, router, theme, navigation */
(function (M) {
  'use strict';
  const U = M.util, C = M.cfg, UI = M.ui, E = M.engine, D = M.data;
  const ic = UI.icon, V = (M.views = M.views || {});

  /* ───────── state ───────── */
  const S = (M.state = { v: 1, profile: null, onboarded: false, goals: [], watch: [], holdings: {}, budget: null, settings: { theme: 'auto', assume: {} } });
  M.result = null;
  M.save = U.debounce(() => U.save({ v: S.v, profile: S.profile, onboarded: S.onboarded, goals: S.goals, watch: S.watch, holdings: S.holdings, budget: S.budget, settings: S.settings }), 150);
  M.recompute = () => { if (S.profile) M.result = E.run(S.profile, S.settings.assume); };
  M.loadSample = () => { if (!M.account.session()) M.account.startGuest(); S.profile = E.sampleProfile(S.profile ? S.profile.country : 'IN'); S.onboarded = true; M.recompute(); M.save(); };
  M.reset = () => { M.account.eraseAll(); location.hash = '#/welcome'; location.reload(); };

  function hydrate() {
    Object.assign(S, { profile: null, onboarded: false, goals: [], watch: [], holdings: {}, budget: null, settings: { theme: 'auto', assume: {} } });
    const d = U.load();
    if (d && d.profile) {
      Object.assign(S, d);
      S.settings = Object.assign({ theme: 'auto', assume: {} }, d.settings || {});
      S.profile = E.sanitizeProfile(d.profile); // forward-compatible and safe against corrupt data
      S.goals = Array.isArray(S.goals) ? S.goals.filter((g) => g && g.target > 0 && g.years >= 1) : [];
      S.watch = Array.isArray(S.watch) ? S.watch.filter((x) => typeof x === 'string') : [];
      if (!S.holdings || typeof S.holdings !== 'object') S.holdings = {};
    } else {
      S.profile = E.defaultProfile('IN');
    }
    M.recompute();
  }

  M.rehydrate = () => { hydrate(); applyTheme(); };

  /* ───────── theme ───────── */
  function applyTheme() {
    const t = S.settings.theme, r = document.documentElement;
    if (t === 'light' || t === 'dark') r.dataset.theme = t; else delete r.dataset.theme;
    const dark = t === 'dark' || (t === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelectorAll('[data-theme-toggle] .ic').forEach((el) => { el.outerHTML = ic(dark ? 'sun' : 'moon'); });
    const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = dark ? '#080c18' : '#f5f6f9';
  }
  M.applyTheme = applyTheme;
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-theme-toggle]')) return;
    const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
    S.settings.theme = dark ? 'light' : 'dark'; applyTheme(); M.save();
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-signout]')) return;
    M.account.signOut(); M.rehydrate(); M.go('#/welcome');
  });

  /* ───────── router ───────── */
  const NAV = [
    { id: 'overview', hash: '#/', label: 'Overview', icon: 'home' },
    { id: 'plan', hash: '#/plan', label: 'My plan', icon: 'pie' },
    { id: 'explore', hash: '#/explore', label: 'Explore', icon: 'search' },
    { id: 'goals', hash: '#/goals', label: 'Goals', icon: 'target' },
    { id: 'tools', hash: '#/tools', label: 'Tools', icon: 'grid' },
  ];
  M.go = (h) => { if (location.hash === h) route(); else location.hash = h; };
  M.refresh = () => route(true);

  function parse() {
    const h = (location.hash || '#/').replace(/^#\/?/, ''), parts = h.split('/').filter(Boolean);
    return { name: parts[0] || 'overview', params: parts.slice(1) };
  }
  let current = null;
  // Views bind listeners to their root. Swapping in a clean node each render stops handlers from piling up across routes.
  const fresh = (el) => { const n = el.cloneNode(false); el.replaceWith(n); return n; };

  function route(keepScroll) {
    const { name, params } = parse();
    let view = V[name];
    if (!view) { location.hash = '#/'; return; }
    const open = ['welcome', 'signup', 'signin'];
    if (!M.account.session()) { if (open.indexOf(name) < 0) { location.hash = '#/welcome'; return; } }
    else if (!S.onboarded && open.indexOf(name) < 0 && name !== 'start') { location.hash = '#/start/0'; return; }
    let app = document.getElementById('app');
    const prev = current; current = name + '/' + params.join('/');
    document.title = (view.title ? view.title + ' · ' : '') + 'Meridian';
    try {
      if (view.full) {
        app = fresh(app);
        app.innerHTML = view.render(params);
        view.mount && view.mount(app, params);
      } else {
        if (!app.querySelector('.main')) app.innerHTML = shell();
        app.querySelectorAll('.nav, .bottom a').forEach((a) => a.classList.toggle('on', a.dataset.nav === name));
        let main = fresh(app.querySelector('#view'));
        try {
          main.innerHTML = view.render(params);
          app.querySelector('.top .title').textContent = view.title || '';
          view.mount && view.mount(main, params);
        } catch (err) { crash(err, main); }
        if (!keepScroll || prev !== current) window.scrollTo(0, 0);
      }
    } catch (err) { crash(err, app); }
    applyTheme();
    UI.drawer.close();
  }

  function who() {
    const a = M.account.current(), name = a ? a.name : 'Guest', sub = a ? a.email : 'Not signed in · this device only';
    return `<div class="who">${UI.logo(name, a ? a.id : 'guest')}<div class="grow"><b>${U.esc(name)}</b><span>${U.esc(sub)}</span></div><button class="icon-btn" data-signout aria-label="Sign out" title="Sign out">${ic('logout')}</button></div>`;
  }

  /** a broken view must never take the app down: show a recoverable message instead of a blank page */
  function crash(err, host) {
    console.error('[Meridian]', err);
    host.innerHTML = `<div class="empty" style="padding:12vh 20px;text-align:center"><h2>Something went wrong</h2><p class="muted mt8">Your data is safe. Try again, or go back to the overview.</p><div class="row mt24" style="justify-content:center;gap:8px"><button class="btn primary" data-reload>Reload</button><a class="btn line" href="#/">Overview</a></div></div>`;
    const reload = host.querySelector('[data-reload]');
    if (reload) reload.addEventListener('click', () => location.reload());
  }
  let lastWarn = 0;
  const warn = () => { if (Date.now() - lastWarn > 4000) { lastWarn = Date.now(); UI.toast('Something went wrong. Your data is safe.'); } };
  window.addEventListener('error', (e) => { console.error('[Meridian]', e.error || e.message); warn(); });
  window.addEventListener('unhandledrejection', (e) => { console.error('[Meridian]', e.reason); warn(); });
  U.onSaveError = () => UI.toast('Couldn’t save: browser storage is full or blocked.');

  function shell() {
    const nav = NAV.map((n) => `<a class="nav" data-nav="${n.id}" href="${n.hash}">${ic(n.icon)}<span>${n.label}</span></a>`).join('');
    const bottom = NAV.map((n) => `<a data-nav="${n.id}" href="${n.hash}">${ic(n.icon)}<span>${n.label}</span></a>`).join('');
    const asOf = D.asOf ? new Date(D.asOf + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '–';
    return `<div class="app"><aside class="side" aria-label="Main">
        <a class="brand" href="#/">${UI.logoMark(30)}<span>Meridian</span></a>${nav}<div class="spacer"></div>
        <a class="nav" data-nav="profile" href="#/profile">${ic('user')}<span>Profile & settings</span></a>
        ${who()}
        <div class="side-foot"><b style="color:var(--ink)">Market data</b><br>as of ${asOf}<br>${D.stats.n.toLocaleString()} stocks · ${D.funds.length} funds</div></aside>
      <div class="main"><header class="top"><a class="brand" href="#/" style="padding:0;display:none" data-mobile-brand>${UI.logoMark(26)}</a><span class="title"></span><span class="grow"></span>
        <button class="icon-btn" data-theme-toggle aria-label="Toggle theme">${ic('moon')}</button><a class="icon-btn" href="#/profile" aria-label="Profile">${ic('user')}</a></header>
        <main class="page" id="view"></main></div>
      <nav class="bottom" aria-label="Main">${bottom}</nav></div>`;
  }

  /* ───────── boot ───────── */
  function boot() {
    if (!D.init()) {
      document.getElementById('app').innerHTML = `<div class="empty" style="padding-top:20vh"><h2>Market data not found</h2><p class="mt8">Run <code>python pipeline/build_data.py</code> to build <code>app/data/stocks.js</code>, then reload.</p></div>`;
      return;
    }
    M.account.init();
    hydrate();
    applyTheme();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
    window.addEventListener('hashchange', () => route());
    if (!location.hash) location.hash = S.onboarded ? '#/' : '#/welcome'; else route();
  }
  document.addEventListener('DOMContentLoaded', boot);
})((window.Meridian = window.Meridian || {}));
