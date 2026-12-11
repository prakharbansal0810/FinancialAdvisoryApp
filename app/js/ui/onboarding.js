/* Meridian · welcome screen + onboarding wizard with a live "snapshot" panel */
(function (M) {
  'use strict';
  const U = M.util, C = M.cfg, UI = M.ui, E = M.engine, D = M.data, CH = UI.charts;
  const ic = UI.icon, esc = U.esc;
  const V = (M.views = M.views || {});

  /* ───────── welcome ───────── */
  V.welcome = {
    full: true,
    render() {
      const has = M.state.onboarded;
      const demo = E.run(E.sampleProfile('IN'));
      const w = demo.plan.weights, cur = demo.A.cur;
      const items = C.ASSET_ORDER.filter((k) => w[k] > 0).map((k) => ({ label: C.ASSETS[k].short, value: w[k], color: C.ASSETS[k].color, display: w[k] + '%' }));
      const nS = D.stats.n || 0, nF = D.funds.length;
      return `<div class="welcome">
        <div class="w-top"><a class="brand" href="#/welcome" style="padding:0">${UI.logoMark(32)}<span>Meridian</span></a>
          <div class="row"><button class="icon-btn" data-theme-toggle aria-label="Toggle theme">${ic('moon')}</button>${has ? `<a class="btn line" href="#/">Open my plan</a>` : `<a class="btn line" href="#/signin">Sign in</a>`}</div></div>
        <div class="w-hero">
          <div>
            <span class="badge brand">${ic('shield', 'tiny')} Rule-based · transparent · private</span>
            <h1 class="mt16">Your money, <em>planned.</em></h1>
            <p class="lead">20 questions. A plan with exact picks, amounts and reasons.</p>
            <div class="row wrap mt24"><a class="btn primary lg" href="${M.account.session() ? '#/start/0' : '#/signup'}">${M.account.session() ? 'Build my plan' : 'Create free account'} ${ic('arrowR')}</a><button class="btn line lg" data-sample>See a sample plan</button></div>
            <p class="small faint mt16">Free · 3 minutes · stays on your device${M.account.session() ? '' : ` · <a class="link" href="#/signin">Sign in</a>`}</p>
          </div>
          <div class="w-art"><div class="hero stack gap16">
            <div class="row between"><span class="eyebrow">Sample plan</span><span class="badge" style="background:rgba(255,255,255,.14);color:#fff">Score ${demo.an.score10}/10</span></div>
            <div class="row" style="gap:24px;align-items:center">${CH.donut(items, { size: 150, thickness: 20, center: w.equity + '%', sub: 'equity', label: 'Sample allocation' })}
              <div class="stack gap8 grow">${items.slice(0, 5).map((i) => `<div class="row between small"><span class="row" style="gap:8px"><i class="dot" style="background:${i.color}"></i>${esc(i.label)}</span><b>${i.display}</b></div>`).join('')}</div></div>
            <hr class="sep" style="border-color:rgba(255,255,255,.12);margin:4px 0">
            <div class="row between"><div class="stat"><div class="l">Expected return</div><div class="v">${demo.plan.stats.mu.toFixed(1)}%</div></div><div class="stat"><div class="l">Typical bad year</div><div class="v">${U.spct(demo.plan.stats.bad, 0)}</div></div><div class="stat"><div class="l">Picks scored</div><div class="v">${nS.toLocaleString()}</div></div></div>
          </div></div>
        </div>
        <div class="w-feats">
          <div class="card"><div class="ico">${ic('user')}</div><h3>Personal</h3><p class="muted small">Income, debts, goals and risk shape every pick.</p></div>
          <div class="card"><div class="ico">${ic('layers')}</div><h3>Explained</h3><p class="muted small">Every pick shows its scores and reasons. No AI.</p></div>
          <div class="card"><div class="ico">${ic('target')}</div><h3>Safety first</h3><p class="muted small">Emergency fund and costly debt come before investing.</p></div>
        </div>
        <div class="w-feats" style="padding-top:0"><p class="tiny faint" style="grid-column:1/-1">${esc(C.DISCLAIMER)}</p></div>
      </div>`;
    },
    mount(root) {
      UI.on(root, 'click', '[data-sample]', () => { M.loadSample(); UI.toast('Sample profile loaded. Make it yours in Profile.'); M.go('#/'); });
    },
  };

  /* ───────── snapshot panel ───────── */
  function snapshot(p) {
    const r = M.result, a = r.an, w = r.plan.weights, m = UI.m;
    const items = C.ASSET_ORDER.filter((k) => w[k] > 0).map((k) => ({ label: C.ASSETS[k].short, value: w[k], color: C.ASSETS[k].color, display: w[k] + '%' }));
    const split = (v) => (a.income > 0 ? U.clamp((v / a.income) * 100, 0, 100) : 0);
    const em = U.clamp((a.emMonths / a.emTarget) * 100, 0, 100);
    return `<div class="eyebrow">Your snapshot</div><p class="small muted" style="margin:6px 0 20px">Updates as you answer.</p>
      <div class="stack gap24">
        <div><div class="row between small"><span class="muted">Where your income goes</span><b>${m(a.income)}</b></div>
          <div class="alloc-bar mt8" style="height:10px"><i style="width:${split(a.expenses)}%;background:var(--c1)"></i><i style="width:${split(a.emi)}%;background:var(--c3)"></i><i style="width:${split(Math.max(0, a.surplus))}%;background:var(--c2)"></i></div>
          <div class="legend mt8"><span class="k"><i class="sw" style="background:var(--c1)"></i>Living ${U.pct(split(a.expenses), 0)}</span>${a.emi ? `<span class="k"><i class="sw" style="background:var(--c3)"></i>Loans ${U.pct(split(a.emi), 0)}</span>` : ''}<span class="k"><i class="sw" style="background:var(--c2)"></i>Left ${a.surplus > 0 ? U.pct(split(a.surplus), 0) : '0%'}</span></div></div>
        <div><div class="row between small"><span class="muted">Emergency fund ${UI.tipIcon('emergency fund')}</span><b>${a.emMonths.toFixed(1)} of ${a.emTarget} months</b></div><div class="mt8">${UI.meter(em, em >= 85 ? 'good' : em >= 40 ? 'warn' : 'bad')}</div></div>
        <div class="row" style="gap:18px">${CH.ring(a.health, { size: 92, stroke: 9, sub: '/100', label: 'Financial health', color: a.health >= 65 ? 'var(--pos)' : a.health >= 45 ? 'var(--c3)' : 'var(--neg)' })}
          <div><div class="small muted">Financial health</div><div class="mid">${a.healthBand}</div><div class="tiny faint mt8">Savings, buffer, debt and stability</div></div></div>
        <div class="card sub tight"><div class="row between small"><span class="muted">Risk profile ${UI.tipIcon('risk score')}</span><span class="badge brand">${a.score10}/10</span></div><div class="mid" style="margin:4px 0 8px">${a.band.label}</div>
          <div class="small muted">Capacity <b style="float:right;color:var(--ink)">${Math.round(a.capacity)}</b></div>${UI.meter(a.capacity)}
          <div class="small muted mt8">Comfort <b style="float:right;color:var(--ink)">${Math.round(a.tolerance)}</b></div>${UI.meter(a.tolerance)}</div>
        <div><div class="small muted" style="margin-bottom:8px">Plan preview</div>${CH.allocBar(items)}<div class="legend mt8">${items.map((i) => `<span class="k"><i class="sw" style="background:${i.color}"></i>${esc(i.label)} <b style="color:var(--ink)">${i.display}</b></span>`).join('')}</div></div>
      </div>`;
  }

  /* ───────── wizard ───────── */
  V.start = {
    full: true,
    render(params) {
      const n = U.clamp(parseInt(params[0] || '0', 10) || 0, 0, UI.STEPS.length - 1), step = UI.STEPS[n], p = M.state.profile;
      const last = n === UI.STEPS.length - 1;
      return `<div class="ob">
        <div class="ob-main">
          <div class="ob-bar"><a class="brand" href="#/welcome" style="padding:0">${UI.logoMark(28)}</a>
            <div class="ob-progress" role="progressbar" aria-valuemin="1" aria-valuemax="${UI.STEPS.length}" aria-valuenow="${n + 1}">${UI.STEPS.map((s, i) => `<i class="${i < n ? 'done' : i === n ? 'cur' : ''}"></i>`).join('')}</div>
            <span class="small faint num">${n + 1} / ${UI.STEPS.length}</span><button class="icon-btn" data-theme-toggle aria-label="Toggle theme">${ic('moon')}</button></div>
          <div class="ob-body"><div class="eyebrow">Step ${n + 1}</div><h1 class="mt8">${esc(step.title)}</h1>${step.lead ? `<p class="lead">${esc(step.lead)}</p>` : ''}
            <div class="ob-q" data-qs>${UI.renderStepQs(step, p)}</div></div>
          <div class="ob-foot"><button class="btn ghost" data-back>${ic('arrowL')} Back</button>
            <button class="btn primary lg" data-next>${last ? 'Build my plan' : 'Continue'} ${ic(last ? 'check' : 'arrowR')}</button></div>
        </div>
        <aside class="ob-side" data-snap>${snapshot(p)}</aside></div>`;
    },
    mount(root, params) {
      const n = U.clamp(parseInt(params[0] || '0', 10) || 0, 0, UI.STEPS.length - 1), qs = root.querySelector('[data-qs]'), snap = root.querySelector('[data-snap]');
      const redraw = U.debounce(() => { M.recompute(); snap.innerHTML = snapshot(M.state.profile); }, 30);
      UI.bindQuestions(root, (field, rerender) => {
        M.recompute(); M.save();
        if (rerender) { qs.innerHTML = UI.renderStepQs(UI.STEPS[n], M.state.profile); snap.innerHTML = snapshot(M.state.profile); } else redraw();
      });
      const next = () => {
        if (n < UI.STEPS.length - 1) return M.go('#/start/' + (n + 1));
        finish();
      };
      root.querySelector('[data-next]').addEventListener('click', next);
      root.querySelector('[data-back]').addEventListener('click', () => (n === 0 ? M.go('#/welcome') : M.go('#/start/' + (n - 1))));
      root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); next(); } });
      window.scrollTo(0, 0);
    },
  };

  function finish() {
    const steps = ['Checking your cash flow and safety net', 'Measuring your risk capacity and comfort', `Screening ${D.stats.n.toLocaleString()} stocks across ${Object.keys(D.stats.countries).length} markets`, 'Building and stress-testing your portfolio'];
    const el = UI.el(`<div class="loading" role="status"><div style="text-align:center"><div class="spin" style="margin:0 auto"></div><h2 class="mt24">Building your plan</h2><ul>${steps.map((s) => `<li>${ic('check')}<span>${esc(s)}</span></li>`).join('')}</ul></div></div>`);
    document.body.appendChild(el);
    const lis = el.querySelectorAll('li');
    lis.forEach((li, i) => setTimeout(() => li.classList.add('on'), 250 + i * 420));
    M.state.onboarded = true; M.recompute(); M.save();
    setTimeout(() => { el.remove(); M.go('#/'); }, 250 + steps.length * 420 + 350);
  }
})((window.Meridian = window.Meridian || {}));
