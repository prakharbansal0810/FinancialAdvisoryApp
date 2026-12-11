/* Meridian · Goals: the main goal's fan chart, what-if sliders, financial-independence number, and extra goals */
(function (M) {
  'use strict';
  const U = M.util, C = M.cfg, UI = M.ui, E = M.engine, CH = UI.charts;
  const ic = UI.icon, esc = U.esc, V = (M.views = M.views || {});

  const W = { real: true, monthly: null, stepUp: null, years: null, mu: 0 }; // what-if state (this session only)
  const tone = (v) => (v >= 70 ? 'var(--pos)' : v >= 45 ? 'var(--c3)' : 'var(--neg)');

  /** the main goal with what-if overrides applied */
  function scenario(r) {
    const { A, plan, goal, p } = r;
    const years = W.years || goal.years;
    const g2 = Object.assign({}, goal, { years, targetNominal: goal.targetReal * Math.pow(1 + A.infl / 100, years) });
    const run2 = Object.assign({}, r, { goal: g2 });
    const opts = { monthly: W.monthly == null ? undefined : W.monthly, stepUp: W.stepUp == null ? p.stepUp || 0 : W.stepUp, mu: plan.stats.mu + W.mu };
    return { run2, opts, proj: E.projectPlan(run2, opts), years };
  }

  /** a sensible mix for a stand-alone goal, by how far away it is */
  function mixFor(r, years) {
    const { A, plan } = r, eqCap = Math.min(plan.weights.equity || 0, E.horizonCap(years)), f = plan.weights.equity ? eqCap / plan.weights.equity : 0;
    if (years <= 2) return { mu: A.cash, vol: 1.5, eq: 0 };
    return { mu: A.bond + f * (plan.stats.mu - A.bond), vol: 3 + f * (plan.stats.vol - 3), eq: Math.round(eqCap) };
  }
  function goalStats(r, g) {
    const { A } = r, mix = mixFor(r, g.years), target = g.target * Math.pow(1 + A.infl / 100, g.years);
    const run = (monthly) => E.simulate({ initial: g.saved || 0, contrib: [monthly], years: g.years, mu: mix.mu, vol: mix.vol, infl: A.infl });
    const prob = run(g.monthly || 0).probAtLeast(target);
    let lo = 0, hi = Math.max(target / (g.years * 12), 1) * 2, need = 0;
    if (run(0).probAtLeast(target) < 0.7) { for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (run(mid).probAtLeast(target) >= 0.7) hi = mid; else lo = mid; } need = hi; }
    return { mix, prob, need, target };
  }

  function mainBlock(r) {
    const { A, an, plan, goal } = r, cur = A.cur, m = (x, o) => U.money(x, cur, o);
    const { proj, years, run2, opts } = scenario(r);
    const sim = proj.sim, key = W.real ? 'real' : 'nominal', S = sim[key], fmt = (x) => m(x, { compact: true });
    const last = S[0.5].length - 1, target = W.real ? goal.targetReal : goal.targetReal * Math.pow(1 + A.infl / 100, years);
    const prob = proj.prob;
    const chart = CH.fan({ years: sim.years, p10: S[0.1], p25: S[0.25], p50: S[0.5], p75: S[0.75], p90: S[0.9], invested: W.real ? sim.invested.map((v, i) => v / Math.pow(1 + A.infl / 100, i)) : sim.invested, target: goal.targetReal > 0 ? target : 0, fmt, fmtY: fmt, label: 'Projected portfolio value' });
    const base = W.monthly == null ? an.monthly.invest : W.monthly, maxM = Math.max(base * 3, an.income * 0.5, 1000);
    const slider = (id, label, v, min, max, step, show) => `<div><div class="row between small"><span class="muted">${label}</span><b data-show="${id}">${show}</b></div><input type="range" class="range mt8" data-w="${id}" min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${label}"></div>`;
    const rows = sim.years.map((y, i) => `<tr><td>${y === 0 ? 'Today' : 'Year ' + y}</td><td class="r num">${m(sim.invested[i], { compact: true })}</td><td class="r num">${fmt(S[0.1][i])}</td><td class="r num bold">${fmt(S[0.5][i])}</td><td class="r num">${fmt(S[0.9][i])}</td></tr>`).join('');
    return `<div class="grid g-main">
      <div class="card"><div class="card-head"><div><h3>${esc(goal.goal.label)}</h3><p>${years} yrs · ${(plan.stats.mu + W.mu).toFixed(1)}% a year</p></div>
        <div class="seg" role="group" aria-label="Value basis"><button class="${W.real ? 'on' : ''}" data-real="1">Real</button><button class="${!W.real ? 'on' : ''}" data-real="0">Nominal</button></div></div>
        ${chart}<div class="legend mt8"><span class="k"><i class="sw" style="background:var(--c1)"></i>Typical</span><span class="k"><i class="sw" style="background:var(--c1);opacity:.35"></i>Likely range</span><span class="k"><i class="sw" style="background:var(--ink-3)"></i>What you put in</span></div>
        <details class="mt16"><summary class="small bold" style="cursor:pointer">View as a table</summary><div class="tbl-wrap mt8"><table class="tbl"><thead><tr><th>When</th><th class="r">You put in</th><th class="r">Poor case</th><th class="r">Typical</th><th class="r">Good case</th></tr></thead><tbody>${rows}</tbody></table></div></details></div>
      <div class="stack gap16">
        <div class="card">${prob != null ? `<div class="row" style="gap:20px;align-items:center">${CH.ring(prob * 100, { size: 104, stroke: 10, text: Math.round(prob * 100) + '%', sub: 'odds', label: 'Probability of reaching goal', color: tone(prob * 100) })}<div><div class="small muted">Target</div><div class="mid">${m(goal.targetReal, { compact: true })}</div><div class="tiny faint mt8">today’s money</div></div></div>
          <div class="stack gap8 mt16" data-req><div class="small muted">Monthly needed</div>${reqRows(run2, opts, m)}</div>`
          : `<div class="stat"><div class="l">Typical outcome in ${years} yrs</div><div class="v">${m(S[0.5][last])}</div><div class="s">today’s money</div></div><div class="mt16">${UI.note('info', 'target', 'Add a target in Profile to see your odds.')}</div>`}</div>
        <div class="card"><div class="card-head"><div><h3>What if</h3></div><button class="link small" data-reset>Reset</button></div>
          <div class="stack gap16">${slider('monthly', 'Invest per month', base, 0, Math.round(maxM), Math.max(1, Math.round(maxM / 100)), m(base, { compact: true }))}
          ${slider('stepUp', 'Raise it every year by', W.stepUp == null ? (r.p.stepUp || 0) : W.stepUp, 0, 15, 1, (W.stepUp == null ? (r.p.stepUp || 0) : W.stepUp) + '%')}
          ${slider('years', 'Years to goal', years, 1, 40, 1, years + ' yrs')}
          <div><div class="small muted">Returns</div><div class="seg mt8" role="group" aria-label="Return scenario"><button class="${W.mu < 0 ? 'on' : ''}" data-mu="-2">−2%</button><button class="${W.mu === 0 ? 'on' : ''}" data-mu="0">Base</button><button class="${W.mu > 0 ? 'on' : ''}" data-mu="2">+2%</button></div></div></div></div></div></div>`;
  }

  function reqRows(run2, opts, m) {
    if (!(run2.goal.targetNominal > 0)) return '';
    return [0.5, 0.7, 0.9].map((c) => {
      const v = E.requiredMonthly(run2, c, { stepUp: opts.stepUp, mu: opts.mu });
      return `<div class="row between"><span class="small">${Math.round(c * 100)}% confidence</span><b class="num">${v === Infinity ? 'Not reachable' : v === 0 ? 'Already on track' : m(v, { compact: true })}</b></div>`;
    }).join('');
  }

  function fiBlock(r) {
    const { A, an, plan } = r, m = (x, o) => U.money(x, A.cur, o);
    const corpus = (an.expenses * 12) / (A.swr / 100), stepUp = r.p.stepUp || 0;
    const yrs = E.yearsToTarget(an.waterfall.investNow, an.monthly.invest, (y) => corpus * Math.pow(1 + A.infl / 100, y), plan.stats.mu, stepUp);
    return `<div class="card mt24"><div class="card-head"><div><h3>Financial independence</h3></div></div>
      <div class="grid g3"><div class="stat"><div class="l">Your number ${UI.tipIcon('safe withdrawal rate')}</div><div class="v">${m(corpus, { compact: true })}</div><div class="s">${m(an.expenses)}/mo × 12 ÷ ${A.swr}%</div></div>
      <div class="stat"><div class="l">At your current pace</div><div class="v">${yrs == null ? '60+ years' : yrs < 1 ? 'Under a year' : yrs.toFixed(1) + ' years'}</div><div class="s">median path</div></div>
      <div class="stat"><div class="l">Age then</div><div class="v">${yrs == null ? '–' : Math.round(r.p.age + yrs)}</div><div class="s">now ${r.p.age}</div></div></div></div>`;
  }

  function extraBlock(r) {
    const { A } = r, m = (x, o) => U.money(x, A.cur, o), gs = M.state.goals;
    const cards = gs.map((g) => {
      const s = goalStats(r, g), pr = Math.round(s.prob * 100);
      return `<div class="card"><div class="card-head"><div><h3>${esc(g.name)}</h3><p>${m(g.target, { compact: true })} in ${g.years} yr${g.years > 1 ? 's' : ''} · ${s.mix.eq}% equity mix</p></div><div class="row" style="gap:4px"><button class="icon-btn" data-edit="${g.id}" aria-label="Edit">${ic('edit')}</button><button class="icon-btn" data-del="${g.id}" aria-label="Delete">${ic('trash')}</button></div></div>
        <div class="row" style="gap:16px;align-items:center">${CH.ring(pr, { size: 84, stroke: 9, text: pr + '%', label: 'Probability', color: tone(pr) })}<div class="small"><div class="muted">Saving ${m(g.monthly || 0, { compact: true })}/mo, ${m(g.saved || 0, { compact: true })} saved</div>
          <div class="mt8">${s.need > 0 ? `Save about <b>${m(s.need, { compact: true })}</b>/mo for 70% odds` : '<b class="pos">On track at 70%+ odds</b>'}</div></div></div></div>`;
    }).join('');
    return `<div class="row between mt32"><div><h2>Other goals</h2></div><button class="btn primary sm" data-add>${ic('plus')} Add goal</button></div>
      <div class="grid g3 mt16">${cards || '<div class="card empty small" style="grid-column:1/-1">No other goals yet. Add a holiday, car or school fees.</div>'}</div>`;
  }

  function goalForm(g, cur) {
    const f = (id, label, val, pre, suf) => `<label class="stack gap8"><span class="small muted">${label}</span><div class="input">${pre ? `<span class="pre">${pre}</span>` : ''}<input data-g="${id}" inputmode="decimal" value="${esc(val)}">${suf ? `<span class="suf">${suf}</span>` : ''}</div></label>`;
    const sym = U.symbol(cur);
    return `<div style="padding:24px"><div class="row between"><h2>${g ? 'Edit goal' : 'Add a goal'}</h2><button class="icon-btn" data-close aria-label="Close">${ic('x')}</button></div>
      <div class="stack gap16 mt16">${f('name', 'What is it for?', g ? g.name : '', '', '')}${f('target', 'How much will it cost (today’s money)?', g ? g.target : '', sym, '')}${f('years', 'In how many years?', g ? g.years : 3, '', 'years')}${f('saved', 'Already set aside', g ? g.saved : 0, sym, '')}${f('monthly', 'Saving per month', g ? g.monthly : 0, sym, '')}</div>
      <div class="row mt24" style="justify-content:flex-end;gap:8px"><button class="btn line" data-close>Cancel</button><button class="btn primary" data-save>Save goal</button></div></div>`;
  }

  V.goals = {
    title: 'Goals',
    render() {
      const r = M.result;
      return `<div class="head"><div><h1>Goals</h1><p>Ranges, not promises</p></div></div>
        <div id="gmain">${mainBlock(r)}</div>${fiBlock(r)}${extraBlock(r)}${UI.disclaimer()}`;
    },
    mount(root) {
      const r = () => M.result, cur = () => r().A.cur;
      const repaint = () => { root.querySelector('#gmain').innerHTML = mainBlock(r()); };
      UI.on(root, 'click', '[data-real]', (e, el) => { W.real = el.dataset.real === '1'; repaint(); });
      UI.on(root, 'click', '[data-mu]', (e, el) => { W.mu = +el.dataset.mu; repaint(); });
      UI.on(root, 'click', '[data-reset]', () => { W.monthly = W.stepUp = W.years = null; W.mu = 0; repaint(); });
      const upd = U.debounce(() => repaint(), 220);
      root.addEventListener('input', (e) => {
        const el = e.target.closest('[data-w]'); if (!el) return;
        const v = +el.value, id = el.dataset.w; W[id] = v;
        const sh = root.querySelector(`[data-show="${id}"]`); if (sh) sh.textContent = id === 'monthly' ? U.money(v, cur(), { compact: true }) : id === 'stepUp' ? v + '%' : v + ' yrs';
        upd();
      });
      const open = (g) => UI.modal.open(goalForm(g, cur()), (mod) => {
        mod.querySelector('[data-save]').addEventListener('click', () => {
          const v = {}; mod.querySelectorAll('[data-g]').forEach((i) => { v[i.dataset.g] = i.value; });
          const t = U.parseMoney(v.target), yrs = Math.round(+v.years);
          if (!v.name.trim() || !(t > 0) || !(yrs >= 1)) { UI.toast('Add a name, a cost and a number of years'); return; }
          const rec = { id: g ? g.id : 'g' + Date.now(), name: v.name.trim(), target: t, years: Math.min(yrs, 50), saved: U.parseMoney(v.saved) || 0, monthly: U.parseMoney(v.monthly) || 0 };
          if (g) Object.assign(g, rec); else M.state.goals.push(rec);
          M.save(); UI.modal.close(); M.refresh();
        });
      });
      UI.on(root, 'click', '[data-add]', () => open(null));
      UI.on(root, 'click', '[data-edit]', (e, el) => open(M.state.goals.find((g) => g.id === el.dataset.edit)));
      UI.on(root, 'click', '[data-del]', (e, el) => { M.state.goals = M.state.goals.filter((g) => g.id !== el.dataset.del); M.save(); M.refresh(); UI.toast('Goal removed'); });
    },
  };
})((window.Meridian = window.Meridian || {}));
