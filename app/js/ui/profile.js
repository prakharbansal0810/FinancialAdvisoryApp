/* Meridian · Profile & settings: every answer is editable, plus planning assumptions, theme, backup and reset */
(function (M) {
  'use strict';
  const U = M.util, C = M.cfg, UI = M.ui, E = M.engine, D = M.data;
  const ic = UI.icon, esc = U.esc, V = (M.views = M.views || {});

  const ASSUME = [
    ['infl', 'Inflation', '% a year', 'inflation'], ['cash', 'Cash / savings rate', '% a year', 'cash'], ['bond', 'Bonds & deposits return', '% a year', 'bonds'],
    ['gold', 'Gold return', '% a year', 'gold'], ['re', 'Real estate return', '% a year', 'real estate'], ['crypto', 'Crypto return', '% a year', 'crypto'],
    ['eqAdj', 'Equity return adjustment', '± % a year', 'expected return'], ['swr', 'Safe withdrawal rate', '% of corpus', 'safe withdrawal rate'], ['highDebt', '“Costly debt” threshold', '% interest', 'high-interest debt'],
  ];

  /* ───────── models card: reads the files written by ml/forecast.py and ml/calibrate.py ───────── */
  function models() {
    const F = window.MERIDIAN_FORECAST, C = window.MERIDIAN_CALIB;
    if (!F && !C) return '';
    const tile = (v, l) => `<div class="stat"><div class="v" style="font-size:20px">${v}</div><div class="l" style="text-transform:none;letter-spacing:0;margin-top:4px">${l}</div></div>`;
    const t = [];
    if (F) { const m = F.metrics; t.push(tile(`${Math.round(m.improvementVsNaive * 100)}%`, `lower volatility error than last quarter's vol on unseen stocks; ${Math.round(m.forwardImprovementVsNaive * 100)}% going forward in time`)); }
    if (C) { const e = C.equity; t.push(tile(`${Math.round(e.annVol[0])}%`, `world equity volatility last year (${Math.round(e.annVol[1])}–${Math.round(e.annVol[2])}%), vs ${e.assumedVol}% assumed in plans`)); }
    t.push(tile('17 / 17', 'engine values reproduced by independent C++ and Python code'));
    const sec = C && C.sector.sectors.slice().sort((a, b) => b.vol[0] - a.vol[0]);
    const max = sec ? Math.ceil(Math.max.apply(null, sec.map((x) => x.vol[2])) / 10) * 10 : 0, pc = (v) => (v / max) * 100;
    const rows = sec ? sec.map((x) => `<div class="mrow"><span>${esc(x.name)}</span><div class="range"><i style="left:${pc(x.vol[1])}%;width:${Math.max(1.5, pc(x.vol[2]) - pc(x.vol[1]))}%;opacity:.55"></i><b style="left:${pc(x.vol[0])}%"></b></div><span class="num">${x.vol[0].toFixed(0)}%</span></div>`).join('') : '';
    return `<div class="card mt24"><div class="card-head"><div><h3>Models</h3><p>Fitted offline, shown for context, never used to pick your plan</p></div></div>
      <div class="grid g3">${t.join('')}</div>
      ${rows ? `<h4 class="mt24" style="margin-bottom:4px">Typical stock volatility by sector</h4><div class="tiny faint">Bayesian estimate with 94% range</div><div class="mt8">${rows}</div>` : ''}
      <p class="tiny faint mt16">${F ? esc(F.model) + ' · ' : ''}${C ? `PyMC · R̂ ≤ ${Math.max(C.equity.diag.maxRhat, C.sector.diag.maxRhat).toFixed(2)}, ${C.equity.diag.divergences + C.sector.diag.divergences} divergences · ` : ''}one year of data: a guide, not a forecast.</p></div>`;
  }

  function assumptions() {
    const A = E.assumptions(M.state.profile, {}), cur = M.state.settings.assume || {};
    return ASSUME.map(([k, l, suf, tip]) => `<label class="stack gap8"><span class="small muted">${l} ${C.GLOSSARY[tip] ? UI.tipIcon(tip) : ''}</span><div class="input"><input data-as="${k}" inputmode="decimal" placeholder="${A[k]}" value="${U.isNum(cur[k]) ? cur[k] : ''}" aria-label="${esc(l)}"><span class="suf">${suf}</span></div></label>`).join('');
  }

  function accountCard() {
    const a = M.account.current();
    if (!a) return `<div class="card mt16"><div class="card-head"><div><h3>Account</h3><p>Guest profile</p></div><a class="btn primary sm" href="#/signup">Create account</a></div><p class="small muted">Keeps your current plan.</p></div>`;
    return `<div class="card mt16"><div class="card-head"><div><h3>Account</h3><p>Local to this browser</p></div><button class="btn line sm" data-signout>${ic('logout')} Sign out</button></div>
      <div class="grid g2"><label class="stack gap8"><span class="small muted">Name</span><div class="input"><input data-acc="name" value="${esc(a.name)}" autocomplete="name"></div></label>
      <label class="stack gap8"><span class="small muted">Email</span><div class="input"><input data-acc="email" type="email" value="${esc(a.email)}" autocomplete="email"></div></label></div>
      <div class="row wrap mt16" style="gap:8px"><button class="btn primary sm" data-acc-save>Save changes</button>${M.account.hasPasscode ? `<button class="btn line sm" data-pass-set>${a.hash ? 'Change passcode' : 'Add a passcode'}</button>${a.hash ? '<button class="btn ghost sm" data-pass-clear>Remove passcode</button>' : ''}` : ''}<button class="btn ghost sm" data-acc-del style="color:var(--neg);margin-left:auto">Delete this account</button></div></div>`;
  }

  V.profile = {
    title: 'Profile & settings',
    render() {
      const p = M.state.profile, th = M.state.settings.theme;
      const TITLES = { you: 'About you', flow: 'Monthly cash flow', cap: 'Savings & capital', goal: 'Your goal', risk: 'Risk comfort', pref: 'Preferences' };
      const groups = UI.STEPS.map((st) => `<div class="card mt16"><div class="card-head"><div><h3>${esc(TITLES[st.id] || st.title)}</h3></div></div><div class="stack gap24" data-qs="${st.id}">${UI.renderStepQs(st, p)}</div></div>`).join('');
      return `<div class="head"><div><h1>Profile &amp; settings</h1><p>Edit any answer; the plan updates instantly.</p></div>
        <div class="row"><a class="btn primary" href="#/plan">See updated plan ${ic('arrowR')}</a></div></div>
        ${accountCard()}${groups}
        <div class="card mt24"><div class="card-head"><div><h3>Assumptions</h3><p>Blank uses country defaults</p></div><button class="link small" data-clear-as>Reset all</button></div><div class="grid g3">${assumptions()}</div>
          <p class="tiny faint mt16">Long-run planning estimates, not forecasts.</p></div>
        <div class="grid g2 mt24">
          <div class="card"><div class="card-head"><div><h3>Appearance</h3></div></div><div class="seg" role="group" aria-label="Theme">${['auto', 'light', 'dark'].map((t) => `<button class="${th === t ? 'on' : ''}" data-th="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div></div>
          <div class="card"><div class="card-head"><div><h3>Market data</h3></div></div><p class="small muted">${D.stats.n.toLocaleString()} stocks · ${Object.keys(D.stats.countries).length} markets · ${D.funds.length} funds · snapshot <b>${esc(D.asOf || '–')}</b></p>
            <p class="tiny faint mt8">Refresh: <code>python pipeline/build_data.py</code></p></div></div>
        ${models()}
        <div class="card mt24"><div class="card-head"><div><h3>Your data</h3><p>Saved only in this browser</p></div></div>
          <div class="row wrap" style="gap:8px"><button class="btn line" data-export>${ic('download')} Export backup</button><label class="btn line" style="cursor:pointer">${ic('upload')} Import backup<input type="file" accept="application/json,.json" data-import hidden></label><button class="btn line" data-sample>Load sample profile</button><button class="btn ghost" data-reset style="color:var(--neg)">${ic('trash')} Erase everything</button></div></div>
        ${UI.disclaimer()}`;
    },
    mount(root) {
      UI.bindQuestions(root, (field, rerender) => {
        M.recompute(); M.save();
        if (rerender) M.refresh();
      });
      UI.on(root, 'click', '[data-acc-save]', () => {
        const n = root.querySelector('[data-acc="name"]').value.trim(), em = root.querySelector('[data-acc="email"]').value.trim().toLowerCase();
        if (n.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return UI.toast('Enter a name and a valid email');
        if (M.account.list().some((x) => x.email === em && x.id !== M.account.current().id)) return UI.toast('That email is used by another account here');
        M.account.update({ name: n, email: em }); UI.toast('Account updated');
      });
      const askPass = (title, cb) => UI.modal.open(`<form style="padding:24px" data-pf><h2>${title}</h2><p class="small muted mt8">At least 6 characters. It can’t be recovered if forgotten.</p><div class="input mt16"><input type="password" autocomplete="new-password" aria-label="Passcode"></div><div class="row mt24" style="justify-content:flex-end;gap:8px"><button type="button" class="btn line" data-close>Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`, (mod) => mod.querySelector('[data-pf]').addEventListener('submit', async (e) => { e.preventDefault(); try { await cb(mod.querySelector('input').value); UI.modal.close(); M.refresh(); UI.toast('Passcode saved'); } catch (ex) { UI.toast(ex.message); } }));
      UI.on(root, 'click', '[data-pass-set]', () => askPass('Set a passcode', (v) => M.account.setPasscode(v)));
      UI.on(root, 'click', '[data-pass-clear]', async () => { await M.account.setPasscode(''); M.refresh(); UI.toast('Passcode removed'); });
      UI.on(root, 'click', '[data-acc-del]', () => UI.modal.open(`<div style="padding:24px"><h2>Delete this account?</h2><p class="muted mt8">Your plan, goals and watchlist on this device are erased. Other accounts are not affected. This can’t be undone.</p><div class="row mt24" style="justify-content:flex-end;gap:8px"><button class="btn line" data-close>Cancel</button><button class="btn primary" data-confirm style="background:var(--neg)">Delete</button></div></div>`, (mod) => mod.querySelector('[data-confirm]').addEventListener('click', () => { UI.modal.close(); M.account.removeCurrent(); M.rehydrate(); M.go('#/welcome'); })));
      UI.on(root, 'click', '[data-th]', (e, el) => { M.state.settings.theme = el.dataset.th; M.applyTheme(); M.save(); root.querySelectorAll('[data-th]').forEach((b) => b.classList.toggle('on', b === el)); });
      root.addEventListener('input', (e) => {
        const el = e.target.closest('[data-as]'); if (!el) return;
        const v = parseFloat(el.value), a = M.state.settings.assume = M.state.settings.assume || {};
        if (isFinite(v)) a[el.dataset.as] = v; else delete a[el.dataset.as];
        M.recompute(); M.save();
      });
      UI.on(root, 'click', '[data-clear-as]', () => { M.state.settings.assume = {}; M.recompute(); M.save(); M.refresh(); UI.toast('Assumptions reset to defaults'); });
      UI.on(root, 'click', '[data-export]', () => { U.download('meridian-backup.json', JSON.stringify({ app: 'meridian', v: M.state.v, profile: M.state.profile, goals: M.state.goals, watch: M.state.watch, holdings: M.state.holdings, settings: M.state.settings }, null, 2)); UI.toast('Backup downloaded'); });
      const inp = root.querySelector('[data-import]');
      inp.addEventListener('change', () => {
        const f = inp.files[0]; if (!f) return;
        const rd = new FileReader();
        rd.onload = () => {
          try {
            const d = JSON.parse(rd.result);
            if (!d || !d.profile || typeof d.profile.income !== 'number') throw new Error('bad file');
            M.state.profile = E.sanitizeProfile(d.profile);
            M.state.goals = Array.isArray(d.goals) ? d.goals : []; M.state.watch = Array.isArray(d.watch) ? d.watch : []; M.state.holdings = d.holdings || {};
            M.state.settings = Object.assign({ theme: 'auto', assume: {} }, d.settings || {}); M.state.onboarded = true;
            M.recompute(); M.save(); M.applyTheme(); M.refresh(); UI.toast('Backup restored');
          } catch (err) { UI.toast('That file isn’t a Meridian backup'); }
        };
        rd.readAsText(f);
      });
      UI.on(root, 'click', '[data-sample]', () => { M.loadSample(); M.refresh(); UI.toast('Sample profile loaded'); });
      UI.on(root, 'click', '[data-reset]', () => {
        UI.modal.open(`<div style="padding:24px"><h2>Erase everything?</h2><p class="muted mt8">This deletes every account, answer, goal, watchlist and holding stored in this browser. It can’t be undone. Export a backup first if you might want them.</p><div class="row mt24" style="justify-content:flex-end;gap:8px"><button class="btn line" data-close>Cancel</button><button class="btn primary" data-confirm style="background:var(--neg)">Erase</button></div></div>`, (mod) => mod.querySelector('[data-confirm]').addEventListener('click', M.reset));
      });
    },
  };
})((window.Meridian = window.Meridian || {}));
