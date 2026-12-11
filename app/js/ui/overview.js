/* Meridian · Overview: the one-screen answer to "where do I stand and what should I do next?" */
(function (M) {
  'use strict';
  const U = M.util, C = M.cfg, UI = M.ui, D = M.data, CH = UI.charts;
  const ic = UI.icon, esc = U.esc, V = (M.views = M.views || {});

  const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

  UI.allocItems = (w, opts) => C.ASSET_ORDER.filter((k) => w[k] > 0).map((k) => ({ id: k, label: C.ASSETS[k].short, value: w[k], color: C.ASSETS[k].color, display: w[k] + '%' + (opts && opts.amount ? ' · ' + U.money(opts.amount * w[k] / 100, opts.cur) : '') }));

  function toneColor(v) { return v >= 70 ? 'var(--pos)' : v >= 45 ? 'var(--c3)' : 'var(--neg)'; }

  function pickRows(r) {
    const I = r.plan.instruments, rows = [];
    I.stocks.slice(0, 4).forEach((s) => rows.push({ sym: s.o.s, name: s.o.n, sub: `${U.flag(s.o.c)} ${s.o.s} · ${s.badge}`, pct: s.pct, fit: s.fit }));
    I.equityFunds.slice(0, 6 - rows.length).forEach((f) => rows.push({ sym: f.fund.s, name: f.fund.n, sub: `${f.fund.s} · ${f.role === 'core' ? 'Core fund' : 'Profile tilt'}`, pct: f.pct }));
    return rows.slice(0, 6);
  }

  V.overview = {
    title: 'Overview',
    render() {
      const r = M.result, { p, A, an, plan, goal, proj } = r, cur = A.cur, m = (x, o) => U.money(x, cur, o);
      const sim = proj.sim, last = sim.years.length - 1;
      const med = sim.real[0.5][last], lo = sim.real[0.1][last], hi = sim.real[0.9][last];
      const investable = an.waterfall.investNow + an.monthly.invest * 12 > 0;
      const items = UI.allocItems(plan.weights);
      const prob = proj.prob;
      const ringCol = prob == null ? 'var(--brand)' : toneColor(prob * 100);
      const critical = an.actions.filter((a) => a.tone === 'critical').length;

      const hero = investable ? `
        <div class="stack gap16"><span class="eyebrow">Projected value</span>
          <div><div class="hero-num num">${m(med)}</div><p class="muted mt8">In <b style="color:#fff">${goal.years} years</b>, today’s money · range ${m(lo, { compact: true })} – ${m(hi, { compact: true })}</p></div>
          <div class="row wrap" style="gap:8px"><span class="badge" style="background:rgba(255,255,255,.14);color:#fff">${an.band.label} · ${an.score10}/10</span><span class="badge" style="background:rgba(255,255,255,.14);color:#fff">${plan.stats.mu.toFixed(1)}% expected / yr</span>${prob != null ? `<span class="badge" style="background:rgba(255,255,255,.14);color:#fff">${Math.round(prob * 100)}% chance of your goal</span>` : ''}</div>
          <div class="row wrap mt8"><a class="btn white" href="#/plan">View plan ${ic('arrowR')}</a><a class="btn glass" href="#/goals">Scenarios</a></div></div>`
        : `<div class="stack gap16"><span class="eyebrow">Start here</span><div><div class="hero-num">Foundations first</div><p class="muted mt8">${an.surplus < 0 ? `Spending exceeds income by ${m(-an.surplus)} a month.` : 'Nothing to invest yet.'} Your portfolio appears once the basics are covered.</p></div><div class="row"><a class="btn white" href="#/plan">Funding order ${ic('arrowR')}</a></div></div>`;

      const health = `<div class="card"><div class="card-head"><div><h3>Financial health</h3></div><a class="link small" href="#/profile">Edit</a></div>
        <div class="row" style="gap:20px;align-items:center">${CH.ring(an.health, { size: 104, stroke: 10, sub: '/100', label: 'Financial health score', color: toneColor(an.health) })}<div><div class="mid">${an.healthBand}</div><p class="small muted mt8">${critical ? `${critical} to fix first` : 'On solid ground'}</p></div></div>
        <div class="stack gap12 mt16">${an.healthParts.map((x) => `<div><div class="row between small"><span class="muted">${esc(x.label)}</span><b>${esc(x.value)}</b></div><div class="mt8">${UI.meter(x.ratio * 100, x.tone === 'good' ? 'good' : x.tone === 'ok' ? '' : x.tone)}</div></div>`).join('')}</div></div>`;

      const risk = `<div class="card"><div class="card-head"><div><h3>Risk profile ${UI.tipIcon('risk score')}</h3></div></div>
        <div class="row" style="align-items:baseline;gap:8px"><span class="big" style="font-size:44px">${an.score10}</span><span class="muted">/ 10</span><span class="badge brand" style="margin-left:auto">${an.band.label}</span></div>
        <p class="small muted mt8">${esc(an.band.blurb)}</p>
        <div class="stack gap12 mt16"><div><div class="row between small"><span class="muted">Capacity ${UI.tipIcon('risk capacity')}</span><b>${Math.round(an.capacity)}</b></div><div class="mt8">${UI.meter(an.capacity)}</div></div>
          <div><div class="row between small"><span class="muted">Tolerance ${UI.tipIcon('risk tolerance')}</span><b>${Math.round(an.tolerance)}</b></div><div class="mt8">${UI.meter(an.tolerance)}</div></div></div>
        <p class="small faint mt16">${esc(an.riskNote)}</p></div>`;

      const gl = goal.goal, goalCard = `<div class="card"><div class="card-head"><div><h3>${esc(gl.label)}</h3><p>${goal.years} yrs · ${plan.stats.mu.toFixed(1)}% a year</p></div><a class="link small" href="#/goals">Open</a></div>
        ${prob != null ? `<div class="row" style="gap:20px;align-items:center">${CH.ring(prob * 100, { size: 104, stroke: 10, text: Math.round(prob * 100) + '%', sub: 'odds', label: 'Probability of reaching goal', color: toneColor(prob * 100) })}<div><div class="small muted">Target</div><div class="mid">${m(goal.targetReal, { compact: true })}</div><div class="tiny faint mt8">today’s money</div></div></div>
          ${prob < 0.6 ? `<div class="mt16">${UI.note('warn', 'alert', `Below 60%. About <b>${m((M.engine.requiredMonthly && M.engine.requiredMonthly(r, 0.7)) || 0, { compact: true })}</b>/mo reaches 70%.`)}</div>` : `<div class="mt16">${UI.note('good', 'check', 'On track.')}</div>`}`
          : `<div class="stat"><div class="l">Typical in ${goal.years} yrs</div><div class="v">${m(med, { compact: true })}</div><div class="s">${m(lo, { compact: true })} – ${m(hi, { compact: true })}</div></div><div class="mt16">${UI.note('info', 'target', 'Add a target in Profile to see your odds.')}</div>`}</div>`;

      const steps = an.actions.slice(0, 5).map((a) => `<div class="item ${a.tone}"><div class="bubble">${ic(a.tone === 'critical' ? 'alert' : a.tone === 'warn' ? 'alert' : a.tone === 'good' ? 'check' : 'info')}</div><div class="grow"><div class="t">${esc(a.title)}</div><div class="b">${esc(a.body)}</div>${a.route ? `<a class="link small" href="${a.route}" style="display:inline-block;margin-top:6px">${esc(a.cta)} →</a>` : ''}</div></div>`).join('');

      const picks = pickRows(r).map((x) => `<button class="item" style="width:100%;text-align:left;background:none;border:0;align-items:center;cursor:pointer" data-open="${esc(x.sym)}">${UI.logo(x.name, x.sym)}<div class="grow"><div class="t" style="font-size:14.5px">${esc(x.name)}</div><div class="tiny faint">${esc(x.sub)}</div></div><div class="right"><div class="bold num">${x.pct.toFixed(1)}%</div><div class="tiny faint">${m(plan.capital * x.pct / 100, { compact: true })}</div></div></button>`).join('');

      const mk = D.markets.filter((x) => ['^GSPC', '^NSEI', '^FTSE', '^N225', 'GC=F', 'BTC-USD'].includes(x.id)).map((x) => `<div class="card tight"><div class="row between"><span class="small muted">${esc(x.name)}</span>${CH.spark(D.spark(x), { w: 64, h: 24 })}</div><div class="bold num mt8" style="font-size:17px">${U.fmtNum(x.last, x.last < 100 ? 2 : 0)}</div><div class="small ${x.r12 >= 0 ? 'pos' : 'neg'} num">${U.spct(x.r12)} <span class="faint">1y</span></div></div>`).join('');

      return `<div class="head"><div><h1>${greeting()}${M.account.firstName() ? ', ' + esc(M.account.firstName()) : ''}</h1><p>${an.band.label} · ${goal.years}-year plan · data ${D.asOf}</p></div>
        <div class="row"><a class="btn line" href="#/profile">Edit</a></div></div>
        <section class="hero"><div class="grid" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:32px;align-items:center">${hero}
          <div class="stack gap16" style="align-items:center">${CH.donut(items, { size: 210, thickness: 24, center: plan.weights.equity + '%', sub: 'in equities', label: 'Recommended allocation' })}<div class="legend" style="justify-content:center;color:rgba(255,255,255,.75)">${items.map((i) => `<span class="k"><i class="sw" style="background:${i.color}"></i>${esc(i.label)} ${i.value}%</span>`).join('')}</div></div></div></section>
        <div class="grid g3 mt24">${health}${risk}${goalCard}</div>
        <div class="grid g-main mt24">
          <div class="card"><div class="card-head"><div><h3>Next steps</h3></div></div><div class="list">${steps}</div></div>
          <div class="card"><div class="card-head"><div><h3>Top picks</h3></div><a class="link small" href="#/plan">All</a></div><div class="list">${picks || '<div class="empty small">Picks appear once you can invest.</div>'}</div></div></div>
        <div class="row between mt32"><h2>Markets</h2><span class="small faint">1-year change</span></div>
        <div class="grid g3 mt16" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">${mk}</div>
        ${UI.disclaimer()}`;
    },
    mount(root) {
      UI.on(root, 'click', '[data-open]', (e, el) => UI.openAsset(el.dataset.open));
    },
  };
})((window.Meridian = window.Meridian || {}));
