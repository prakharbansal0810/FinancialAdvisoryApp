/* Meridian · Tools: budget, loan & EMI, debt payoff, rebalance, stress test, SIP calculator. Each is a small deterministic calculator. */
(function (M) {
  'use strict';
  const U = M.util, C = M.cfg, UI = M.ui, E = M.engine, CH = UI.charts;
  const ic = UI.icon, esc = U.esc, V = (M.views = M.views || {});

  const TOOLS = [
    { id: 'budget', icon: 'wallet', t: 'Budget', d: '50/30/20 check' },
    { id: 'sip', icon: 'trend', t: 'SIP calculator', d: 'Growth with step-ups' },
    { id: 'loan', icon: 'calc', t: 'Loan & EMI', d: 'Prepay or invest?' },
    { id: 'debt', icon: 'flame', t: 'Debt payoff', d: 'Avalanche vs snowball' },
    { id: 'rebalance', icon: 'scale', t: 'Rebalance', d: 'Back to target' },
    { id: 'stress', icon: 'bolt', t: 'Stress test', d: 'Five historic crashes' },
  ];
  const T = {}; // each tool: { render(r, s) → html, out(r, s) → html (re-rendered on input), defaults(r) → state }
  const ST = {}; // per-tool session state

  const sym = () => U.symbol(M.result.A.cur);
  const money = (x, o) => U.money(x, M.result.A.cur, o);
  const field = (id, label, val, o) => { o = o || {}; return `<label class="stack gap8"><span class="small muted">${label}${o.tip ? ' ' + UI.tipIcon(o.tip) : ''}</span><div class="input">${o.pre ? `<span class="pre">${o.pre}</span>` : ''}<input data-f="${id}" inputmode="decimal" value="${esc(val)}" aria-label="${esc(label)}">${o.suf ? `<span class="suf">${o.suf}</span>` : ''}</div></label>`; };
  const mf = (id, label, val, o) => field(id, label, val, Object.assign({ pre: sym() }, o));
  const num = (s, k) => { const v = U.parseMoney(String(s[k])); return isFinite(v) ? v : 0; };
  const stat = (l, v, s, cls) => `<div class="stat"><div class="l">${l}</div><div class="v ${cls || ''}">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;

  /* ───────── budget ───────── */
  T.budget = {
    defaults: (r) => ({ income: r.an.income, needs: r.an.expenses, debt: r.p.debtPayments }),
    render: (r, s) => `<div class="grid g3">${mf('income', 'Monthly take-home', s.income)}${mf('needs', 'Living expenses', s.needs, { tip: 'emergency fund' })}${mf('debt', 'Loan EMIs', s.debt)}</div><div class="mt24" data-out></div>`,
    out(r, s) {
      const inc = num(s, 'income'), ex = num(s, 'needs'), db = num(s, 'debt'), save = inc - ex - db;
      if (inc <= 0) return UI.note('info', 'info', 'Enter your monthly income to see the split.');
      const rate = (save / inc) * 100, rows = [['Needs', 50, ex + db, 'var(--c1)'], ['Wants', 30, null, 'var(--c3)'], ['Save & invest', 20, Math.max(save, 0), 'var(--c2)']];
      const tgtInvest = U.nice(inc * 0.2);
      return `<div class="grid g3">${stat('Saving rate', rate.toFixed(0) + '%', rate >= 20 ? 'Meets the 20% guide' : 'Guide: 20%+', rate >= 20 ? 'pos' : rate < 0 ? 'neg' : '')}${stat('Left each month', money(save), 'after expenses and EMIs', save < 0 ? 'neg' : '')}${stat('20% target', money(inc * 0.2), 'to save and invest')}</div>
        <div class="stack gap12 mt24">${rows.map(([n, g, v, col]) => `<div><div class="row between small"><span><b>${n}</b> <span class="muted">· guide ${g}% = ${money(inc * g / 100, { compact: true })}</span></span><b class="num">${v == null ? '–' : money(v, { compact: true }) + ' (' + Math.round((v / inc) * 100) + '%)'}</b></div><div class="mt8">${UI.meter(v == null ? g : Math.min(100, (v / inc) * 100), '')}</div></div>`).join('')}</div>
        ${save < 0 ? `<div class="mt16">${UI.note('bad', 'alert', 'Spending exceeds income by ' + money(-save) + '.')}</div>` : ''}
        <div class="row mt24" style="gap:8px"><button class="btn primary" data-apply="${tgtInvest}">Set monthly investing to ${money(tgtInvest, { compact: true })}</button><span class="small muted" style="align-self:center">Updates your plan.</span></div>`;
    },
    apply(r, s, el) { const p = M.state.profile; p.monthlyInvest = +el.dataset.apply; p._t = p._t || {}; p._t.monthlyInvest = 1; M.recompute(); M.save(); UI.toast('Monthly investing updated'); },
  };

  /* ───────── SIP ───────── */
  T.sip = {
    defaults: (r) => ({ init: r.an.waterfall.investNow, monthly: r.an.monthly.invest, years: 15, rate: +r.plan.stats.mu.toFixed(1), step: r.p.stepUp || 0 }),
    render: (r, s) => `<div class="grid g3">${mf('init', 'Starting amount', s.init)}${mf('monthly', 'Invest per month', s.monthly)}${field('years', 'Years', s.years, { suf: 'yrs' })}${field('rate', 'Return per year', s.rate, { suf: '%', tip: 'expected return' })}${field('step', 'Yearly step-up', s.step, { suf: '%', tip: 'step-up' })}</div><div class="mt24" data-out></div>`,
    out(r, s) {
      const yrs = U.clamp(Math.round(num(s, 'years')), 1, 50), res = E.fv(num(s, 'init'), num(s, 'monthly'), yrs, num(s, 'rate'), num(s, 'step'));
      const inv = [], real = []; let put = num(s, 'init');
      for (let y = 0; y <= yrs; y++) { if (y > 0) for (let t = 0; t < 12; t++) put += num(s, 'monthly') * Math.pow(1 + num(s, 'step') / 100, y - 1); inv.push(put); real.push(res.path[y] / Math.pow(1 + r.A.infl / 100, y)); }
      const f = (x) => money(x, { compact: true });
      return `<div class="grid g4">${stat('Grows to', f(res.final), 'before tax')}${stat('You put in', f(put))}${stat('Growth', f(res.final - put), '', 'pos')}${stat('In today’s money', f(real[yrs]), 'after ' + r.A.infl + '% inflation')}</div>
        <div class="mt24">${CH.line({ w: 760, h: 280, xs: res.path.map((_, i) => (i === 0 ? 'Today' : 'Year ' + i)), series: [{ name: 'Value', color: 'var(--c1)', values: res.path, area: true }, { name: 'You put in', color: 'var(--ink-3)', values: inv }, { name: 'In today’s money', color: 'var(--c2)', values: real }], fmt: f, fmtY: f, label: 'SIP growth' })}</div>
        <div class="legend mt8"><span class="k"><i class="sw" style="background:var(--c1)"></i>Value</span><span class="k"><i class="sw" style="background:var(--ink-3)"></i>You put in</span><span class="k"><i class="sw" style="background:var(--c2)"></i>In today’s money</span></div>`;
    },
  };

  /* ───────── loan ───────── */
  T.loan = {
    defaults: (r) => ({ P: r.p.debtBalance || U.nice(r.an.income * 30), rate: r.p.debtRate || (r.A.highDebt - 3), years: 15, extra: 0, lump: 0 }),
    render: (r, s) => `<div class="grid g3">${mf('P', 'Loan amount', s.P)}${field('rate', 'Interest rate', s.rate, { suf: '% p.a.' })}${field('years', 'Term', s.years, { suf: 'yrs' })}${mf('extra', 'Extra per month', s.extra)}${mf('lump', 'One-time prepayment', s.lump)}</div><div class="mt24" data-out></div>`,
    out(r, s) {
      const P = num(s, 'P'), rt = num(s, 'rate'), n = Math.max(1, Math.round(num(s, 'years') * 12));
      if (P <= 0) return UI.note('info', 'info', 'Enter a loan amount.');
      const base = E.amortize(P, rt, n, 0, 0), pre = E.amortize(P, rt, n, num(s, 'extra'), num(s, 'lump')), f = (x) => money(x, { compact: true });
      const saved = base.interest - pre.interest, mu = r.plan.stats.mu;
      const verdict = rt >= mu - 1 ? `At ${rt}% the loan costs about as much as your portfolio is expected to earn (${mu.toFixed(1)}%), and prepaying is a <b>guaranteed</b> return. <b>Prepay first.</b>` : rt >= mu - 4 ? `The loan rate (${rt}%) is a little below your expected portfolio return (${mu.toFixed(1)}%), but investing carries risk. <b>A split</b> is reasonable.` : `The loan is cheap (${rt}%) compared with expected returns (${mu.toFixed(1)}%). <b>Keep investing</b>, and pay the EMI as scheduled.`;
      const bar = (a) => a.rows.filter((_, i) => i % 12 === 11 || i === a.rows.length - 1).map((x) => x.balance);
      const bb = bar(base), bp = bar(pre), len = Math.max(bb.length, bp.length);
      const pad = (a) => Array.from({ length: len }, (_, i) => (a[i] != null ? a[i] : 0));
      return `<div class="grid g4">${stat('Monthly EMI', money(base.pay), '')}${stat('Total interest', f(base.interest), 'over ' + (base.months / 12).toFixed(1) + ' years')}${stat('Interest saved', f(saved), pre.months < base.months ? 'and ' + Math.round((base.months - pre.months) / 12 * 10) / 10 + ' years sooner' : 'add extra to see savings', saved > 0 ? 'pos' : '')}${stat('New payoff time', (pre.months / 12).toFixed(1) + ' yrs', 'vs ' + (base.months / 12).toFixed(1) + ' yrs')}</div>
        <div class="mt24">${CH.line({ w: 760, h: 240, xs: pad(bb).map((_, i) => 'Year ' + (i + 1)), series: [{ name: 'Balance (no extras)', color: 'var(--ink-3)', values: pad(bb) }, { name: 'Balance (with extras)', color: 'var(--c1)', values: pad(bp), area: true }], fmt: f, fmtY: f, label: 'Loan balance' })}</div>
        <div class="mt16">${UI.note('info', 'scale', verdict)}</div>`;
    },
  };

  /* ───────── debt payoff ───────── */
  T.debt = {
    defaults(r) {
      const debts = r.p.debtBalance > 0
        ? [{ name: 'Existing loan', balance: r.p.debtBalance, rate: r.p.debtRate || 10, min: r.p.debtPayments || U.nice(r.p.debtBalance * 0.03) }, { name: 'Credit card', balance: U.nice(r.an.income * 1.5), rate: r.A.highDebt + 8, min: U.nice(r.an.income * 0.05) }]
        : [{ name: 'Credit card', balance: U.nice(r.an.income * 2), rate: r.A.highDebt + 8, min: U.nice(r.an.income * 0.06) }, { name: 'Personal loan', balance: U.nice(r.an.income * 6), rate: r.A.highDebt, min: U.nice(r.an.income * 0.18) }];
      return { budget: U.nice(U.sum(debts.map((d) => d.min)) * 1.3), debts };
    },
    render(r, s) {
      return `<div class="stack gap8">${s.debts.map((d, i) => `<div class="debt-row"><label class="stack gap8"><span class="small muted">${i ? '' : 'Name'}</span><div class="input"><input data-d="${i}.name" value="${esc(d.name)}" aria-label="Debt name"></div></label>
        <label class="stack gap8"><span class="small muted">${i ? '' : 'Balance'}</span><div class="input"><span class="pre">${sym()}</span><input data-d="${i}.balance" inputmode="decimal" value="${d.balance}" aria-label="Balance"></div></label>
        <label class="stack gap8"><span class="small muted">${i ? '' : 'Rate'}</span><div class="input"><input data-d="${i}.rate" inputmode="decimal" value="${d.rate}" aria-label="Rate"><span class="suf">%</span></div></label>
        <label class="stack gap8"><span class="small muted">${i ? '' : 'Minimum / mo'}</span><div class="input"><span class="pre">${sym()}</span><input data-d="${i}.min" inputmode="decimal" value="${d.min}" aria-label="Minimum payment"></div></label>
        <button class="icon-btn" data-rm="${i}" aria-label="Remove">${ic('x')}</button></div>`).join('')}</div>
        <div class="row between wrap mt16" style="gap:12px"><button class="btn line sm" data-addrow>${ic('plus')} Add debt</button><div style="width:240px;max-width:100%">${mf('budget', 'Total you can pay per month', s.budget)}</div></div><div class="mt24" data-out></div>`;
    },
    out(r, s) {
      const debts = s.debts.map((d) => ({ name: d.name || 'Debt', balance: U.parseMoney(String(d.balance)) || 0, rate: +d.rate || 0, min: U.parseMoney(String(d.min)) || 0 })).filter((d) => d.balance > 0);
      if (!debts.length) return UI.note('info', 'info', 'Add at least one debt with a balance.');
      const budget = num(s, 'budget'), av = E.payoff(debts, budget, 'avalanche'), sn = E.payoff(debts, budget, 'snowball');
      const need = U.sum(debts.map((d) => d.min));
      const col = (t, sub, x, best) => `<div class="card tight ${best ? '' : ''}" style="${best ? 'border-color:var(--brand)' : ''}"><div class="row between"><b>${t}</b>${best ? '<span class="badge brand">Cheapest</span>' : ''}</div><div class="small muted">${sub}</div><div class="big num mt8" style="font-size:28px">${x.months >= 600 ? 'Never' : (x.months / 12).toFixed(1) + ' yrs'}</div><div class="small muted">Interest paid: <b class="num" style="color:var(--ink)">${money(x.interest, { compact: true })}</b></div>
        <div class="tiny faint mt8">${x.order.map((o) => esc(o.name) + ' (month ' + o.month + ')').join(' → ')}</div></div>`;
      return `${budget < need ? UI.note('warn', 'alert', `Your budget is below the combined minimums (${money(need)}); we’ve used the minimums.`) : ''}<div class="grid g2 mt16">${col('Avalanche', 'Highest interest first', av, av.interest <= sn.interest)}${col('Snowball', 'Smallest balance first', sn, sn.interest < av.interest)}</div>
        <div class="mt16">${UI.note('info', 'info', av.interest < sn.interest ? `Avalanche saves <b>${money(sn.interest - av.interest, { compact: true })}</b> in interest. Snowball gives quicker early wins if motivation matters more.` : 'Both orders cost the same here, so pick whichever keeps you motivated.')}</div>`;
    },
  };

  /* ───────── rebalance ───────── */
  T.rebalance = {
    defaults: () => { const s = { newMoney: 0 }; C.ASSET_ORDER.forEach((k) => { s['h_' + k] = (M.state.holdings && M.state.holdings[k]) || 0; }); return s; },
    render(r, s) {
      return `<p class="small muted">Current value per class.</p><div class="grid g3 mt16">${C.ASSET_ORDER.map((k) => mf('h_' + k, C.ASSETS[k].label, s['h_' + k] != null ? s['h_' + k] : (M.state.holdings[k] || 0))).join('')}${mf('newMoney', 'New money to add', s.newMoney)}</div><div class="mt24" data-out></div>`;
    },
    out(r, s) {
      const cur = {}; C.ASSET_ORDER.forEach((k) => { cur[k] = num(s, 'h_' + k); }); M.state.holdings = cur; M.save();
      const nm = num(s, 'newMoney'), res = E.rebalance(cur, r.plan.weights, nm);
      if (!res.have && !nm) return UI.note('info', 'info', 'Enter your holdings above to see what to buy or sell.');
      const rows = res.rows.filter((x) => x.targetPct > 0 || x.current > 0).map((x) => `<tr><td><span class="sw" style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${C.ASSETS[x.id].color};margin-right:8px"></span><b>${C.ASSETS[x.id].short}</b></td><td class="r num">${x.curPct.toFixed(0)}%</td><td class="r num">${x.targetPct}%</td><td class="r num ${Math.abs(x.drift) > 5 ? 'neg' : ''}">${x.drift > 0 ? '+' : ''}${x.drift.toFixed(0)}%</td><td class="r num bold ${x.diff >= 0 ? 'pos' : 'neg'}">${x.diff >= 0 ? 'Buy ' : 'Sell '}${money(Math.abs(x.diff), { compact: true })}</td>${nm > 0 ? `<td class="r num">${x.buy > 0 ? money(x.buy, { compact: true }) : '–'}</td>` : ''}</tr>`).join('');
      return `<div class="grid g3">${stat('Portfolio value', money(res.have + nm, { compact: true }))}${stat('Biggest drift', res.maxDrift.toFixed(0) + ' pts', res.maxDrift > 5 ? 'Worth rebalancing' : 'Within tolerance', res.maxDrift > 5 ? 'neg' : 'pos')}${stat('Rule of thumb', '±5 pts', 'rebalance once a year or past this')}</div>
        <div class="tbl-wrap mt16"><table class="tbl"><thead><tr><th>Class</th><th class="r">Now</th><th class="r">Target</th><th class="r">Drift</th><th class="r">To reach target</th>${nm > 0 ? '<th class="r">Put new money in</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div>
        ${nm > 0 ? `<div class="mt16">${UI.note('info', 'info', 'Directing new money to the under-weight classes rebalances without selling anything: no tax, no trading costs.')}</div>` : ''}`;
    },
  };

  /* ───────── stress ───────── */
  T.stress = {
    defaults: (r) => ({ total: Math.max(r.plan.capital, 1) }),
    render: (r, s) => `<div style="max-width:320px">${mf('total', 'Portfolio value to test', s.total)}</div><div class="mt24" data-out></div>`,
    out(r, s) {
      const total = num(s, 'total'), res = E.stress(r.plan.weights, total), line = -(10 + r.an.tolerance * 0.3), mu = r.plan.stats.mu;
      return `<div class="grid g2">${res.map((x) => { const rec = E.recoveryYears(x.pct, mu), over = x.pct < line; return `<div class="card tight" style="${over ? 'border-color:var(--neg)' : ''}"><div class="row between"><div><b>${esc(x.name)}</b><div class="tiny faint">${esc(x.span)}</div></div><div class="right"><div class="bold num ${x.pct < 0 ? 'neg' : 'pos'}" style="font-size:20px">${U.spct(x.pct)}</div><div class="tiny num">${money(x.amount, { compact: true })}</div></div></div><p class="small muted mt8">${esc(x.blurb)}</p>
        <div class="mt8">${UI.meter(Math.min(100, Math.abs(x.pct) * 2), over ? 'bad' : x.pct < -15 ? 'warn' : '')}</div><div class="tiny faint mt8">${x.pct >= 0 ? 'Your mix would have gained.' : `Typical recovery: ${rec === Infinity ? 'unclear' : rec < 1 ? 'under a year' : rec.toFixed(1) + ' years'} at ${mu.toFixed(1)}% a year`}${over ? ' · <b style="color:var(--neg)">beyond your comfort line</b>' : ''}</div></div>`; }).join('')}</div>
        <div class="mt16">${UI.note('info', 'info', `Your comfort line is roughly ${line.toFixed(0)}%, based on your answers. If a scenario above crosses it, consider a lower equity share. The plan is meant to be one you can hold through a fall.`)}</div>`;
    },
  };

  /* ───────── view ───────── */
  V.tools = {
    title: 'Tools',
    render(params) {
      const r = M.result, id = params[0], tool = TOOLS.find((t) => t.id === id);
      if (!tool) {
        return `<div class="head"><div><h1>Tools</h1></div></div>
          <div class="grid g3">${TOOLS.map((t) => `<a class="card hov" href="#/tools/${t.id}" style="display:block"><div class="bubble" style="background:var(--brand-soft);color:var(--brand);width:44px;height:44px;border-radius:12px;display:grid;place-items:center">${ic(t.icon)}</div><h3 class="mt16">${t.t}</h3><p class="small muted mt8">${t.d}</p></a>`).join('')}</div>${UI.disclaimer()}`;
      }
      ST[id] = ST[id] || T[id].defaults(r);
      return `<div class="head"><div><a class="link small" href="#/tools">${ic('arrowL')} All tools</a><h1 class="mt8">${tool.t}</h1><p>${tool.d}</p></div></div><div class="card" data-tool="${id}">${T[id].render(r, ST[id])}</div>${UI.disclaimer()}`;
    },
    mount(root, params) {
      const id = params[0]; if (!T[id]) return;
      const r = () => M.result, s = ST[id], card = root.querySelector('[data-tool]');
      const paint = () => { const o = card.querySelector('[data-out]'); if (o) o.innerHTML = T[id].out(r(), s); };
      paint();
      card.addEventListener('input', (e) => {
        const el = e.target;
        if (el.dataset.f) { s[el.dataset.f] = el.value; paint(); }
        else if (el.dataset.d) { const [i, k] = el.dataset.d.split('.'); s.debts[+i][k] = el.value; paint(); }
      });
      UI.on(card, 'click', '[data-rm]', (e, el) => { s.debts.splice(+el.dataset.rm, 1); card.innerHTML = T[id].render(r(), s); paint(); });
      UI.on(card, 'click', '[data-addrow]', () => { s.debts.push({ name: 'New debt', balance: 0, rate: 10, min: 0 }); card.innerHTML = T[id].render(r(), s); paint(); });
      UI.on(card, 'click', '[data-apply]', (e, el) => { T[id].apply(r(), s, el); paint(); });
    },
  };
})((window.Meridian = window.Meridian || {}));
