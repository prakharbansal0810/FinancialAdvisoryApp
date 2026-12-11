/* Meridian · the 20 questions: one schema renders both the onboarding wizard and the profile editor */
(function (M) {
  'use strict';
  const U = M.util, C = M.cfg, UI = (M.ui = M.ui || {}), E = M.engine, D = M.data;
  const esc = U.esc, ic = UI.icon;

  const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'CAD', 'AUD', 'JPY'];
  const co = (p) => C.COUNTRIES[p.country] || C.COUNTRIES.OTHER;

  /** slider range for each money field, scaled to the person's country and income */
  function moneyMax(f, p) {
    const base = D.convert(co(p).income, co(p).cur, p.currency), inc = Math.max(p.income || 0, base);
    switch (f) {
      case 'income': return base * 12;
      case 'expenses': case 'debtPayments': return Math.max(inc, base) * 1.2;
      case 'emergency': return inc * 24;
      case 'lumpSum': return inc * 80;
      case 'monthlyInvest': return Math.max(inc * 0.8, 1000);
      case 'debtBalance': return inc * 120;
      case 'target': return inc * 600;
      default: return inc * 10;
    }
  }
  function stepFor(max) { const raw = max / 200, m = Math.pow(10, Math.floor(Math.log10(raw))); const r = raw / m; return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * m; }

  /* ───────── dynamic helper text ───────── */
  const HELP = {
    income: (p) => 'After tax, per month.',
    expenses: (p) => `Excluding loan EMIs · <b>${U.pct(p.income > 0 ? (p.expenses / p.income) * 100 : 0, 0)}</b> of income`,
    emergency: (p) => { const burn = Math.max(1, p.expenses + p.debtPayments); return `Covers <b>${(p.emergency / burn).toFixed(1)} months</b> of costs`; },
    lumpSum: () => 'On top of your emergency fund.',
    monthlyInvest: (p) => { const s = p.income - p.expenses - p.debtPayments; return s > 0 ? `Surplus <b>${UI.m(s)}</b>${p.monthlyInvest > s ? ' · <span class="neg">more than you can spare</span>' : ''}` : '<span class="neg">Spending exceeds income.</span>'; },
    target: (p) => (C.GOALS[p.goal] || {}).targetHint || '',
    debtBalance: () => 'Total still owed.',
  };

  /* ───────── schema ───────── */
  const Q = {
    age: { type: 'slider', label: 'How old are you?', min: 18, max: 85, step: 1, fmt: (v) => v + ' years', help: '' },
    country: { type: 'country' },
    employment: { type: 'choices', label: 'How do you earn?', opts: () => C.EMPLOYMENT.map((e) => ({ id: e.id, t: e.label, d: e.desc, icon: { salaried: 'bank', selfemployed: 'bolt', variable: 'trend', retired: 'sunset' }[e.id] })), cols: 2 },
    dependents: { type: 'stepper', label: 'How many people depend on your income?', min: 0, max: 8, help: '' },
    income: { type: 'money', label: 'Monthly take-home income', term: 'savings rate' },
    expenses: { type: 'money', label: 'Monthly living expenses' },
    loans: { type: 'loans' },
    emergency: { type: 'money', label: 'Emergency savings today', term: 'emergency fund' },
    lumpSum: { type: 'money', label: 'Lump sum you can invest now' },
    monthlyInvest: { type: 'money', label: 'Amount you can invest every month', term: 'sip' },
    home: { type: 'seg', label: 'Do you own your home?', opts: () => C.HOME.map((h) => ({ id: h.id, t: h.label })) },
    goal: { type: 'choices', label: 'What is your main goal?', opts: () => Object.values(C.GOALS).map((g) => ({ id: g.id, t: g.label, d: g.desc, icon: g.icon })), cols: 2 },
    horizon: { type: 'slider', label: 'In how many years do you need this money?', min: 1, max: 40, step: 1, fmt: (v) => v + (v === 1 ? ' year' : ' years'), help: '' },
    target: { type: 'money', label: 'How much do you need?', optional: true },
    reaction: { type: 'reaction' },
    experience: { type: 'choices', label: 'How experienced are you with investing?', opts: () => C.EXPERIENCE.map((e) => ({ id: e.id, t: e.label, d: e.desc, icon: ['wallet', 'layers', 'trend'][e.id] })), cols: 1 },
    style: { type: 'seg', label: 'What matters more to you?', opts: () => C.STYLE.map((s) => ({ id: s.id, t: s.label, d: s.desc })), term: 'income' },
    regions: { type: 'chips', label: 'Which markets should we look at?', opts: () => C.REGION_CHOICES.map((r) => ({ id: r.id, t: r.label })), help: 'Your home market gets extra weight.' },
    assets: { type: 'chips', label: 'What are you open to investing in?', opts: () => C.ASSET_CHOICES.map((a) => ({ id: a.id, t: a.label, d: a.desc })), help: 'We only recommend what you tick.' },
    values: { type: 'chips', label: 'Anything you’d rather not own?', opts: () => C.VALUES.map((v) => ({ id: v.id, t: v.label })), help: 'Optional. Excluded from stock picks.' },
  };

  UI.STEPS = [
    { id: 'you', title: 'About you', lead: '', qs: ['age', 'country', 'employment', 'dependents'] },
    { id: 'flow', title: 'Cash flow', lead: '', qs: ['income', 'expenses', 'loans'] },
    { id: 'cap', title: 'Savings', lead: '', qs: ['emergency', 'lumpSum', 'monthlyInvest', 'home'] },
    { id: 'goal', title: 'Your goal', lead: '', qs: ['goal', 'horizon', 'target'] },
    { id: 'risk', title: 'Risk comfort', lead: 'No wrong answers.', qs: ['reaction', 'experience', 'style'] },
    { id: 'pref', title: 'Preferences', lead: '', qs: ['regions', 'assets', 'values'] },
  ];
  UI.QUESTIONS = Q;

  /* ───────── renderers ───────── */
  function moneyStr(v, p) { return v ? U.fmtNum(Math.round(v), 0, p.currency) : ''; }
  function pctOf(v, min, max) { return ((v - min) / (max - min)) * 100; }

  function tip(q) { return q.term ? ' ' + UI.tipIcon(q.term) : ''; }

  function renderQ(key, p) {
    const q = Q[key], f = key;
    switch (q.type) {
      case 'slider': {
        const v = p[f];
        return `<div class="field" data-q="${f}"><div class="row between"><label>${q.label}</label><div class="q-val" data-show="${f}">${q.fmt(v)}</div></div>
          <input type="range" class="range" data-f="${f}" data-kind="slider" min="${q.min}" max="${q.max}" step="${q.step}" value="${v}" style="--p:${pctOf(v, q.min, q.max)}%" aria-label="${esc(q.label)}">
          <div class="q-scale"><span>${q.fmt(q.min)}</span><span>${q.fmt(q.max)}</span></div>${q.help ? `<div class="help">${q.help}</div>` : ''}</div>`;
      }
      case 'country': {
        const opts = Object.keys(C.COUNTRIES).map((c) => `<option value="${c}" ${p.country === c ? 'selected' : ''}>${U.flag(C.COUNTRIES[c].iso)} ${esc(C.COUNTRIES[c].name)}</option>`).join('');
        const cur = CURRENCIES.map((c) => `<option ${p.currency === c ? 'selected' : ''}>${c}</option>`).join('');
        return `<div class="field" data-q="country"><label>Where do you live?</label><div class="row" style="gap:10px"><div class="input grow"><select data-f="country" data-kind="select" aria-label="Country">${opts}</select>${ic('chevD', 'faint')}</div><div class="input" style="width:112px"><select data-f="currency" data-kind="select" aria-label="Currency">${cur}</select>${ic('chevD', 'faint')}</div></div><div class="help">Sets your currency, inflation, tax-advantaged accounts and which funds you can buy.</div></div>`;
      }
      case 'money': {
        const max = moneyMax(f, p), label = f === 'target' ? (C.GOALS[p.goal] || {}).targetLabel || q.label : q.label;
        const v = p[f] || 0;
        return `<div class="field" data-q="${f}"><label>${esc(label)}${tip(q)}${q.optional ? ' <span class="faint" style="font-weight:500">· optional</span>' : ''}</label>
          <div class="input"><span class="pre">${esc(U.symbol(p.currency).trim())}</span><input class="money-in" data-f="${f}" data-kind="money" inputmode="decimal" autocomplete="off" value="${moneyStr(v, p)}" placeholder="${q.optional ? 'Estimate for me' : '0'}" aria-label="${esc(label)}"></div>
          <input type="range" class="range" data-f="${f}" data-kind="mslider" min="0" max="${Math.round(max)}" step="${stepFor(max)}" value="${Math.min(v, max)}" style="--p:${pctOf(Math.min(v, max), 0, max)}%" aria-label="${esc(label)} slider">
          <div class="help" data-help="${f}">${HELP[f] ? HELP[f](p) : ''}</div></div>`;
      }
      case 'loans': {
        const has = p.debtPayments > 0;
        return `<div class="field" data-q="loans"><label>Monthly loan payments (EMIs)</label>
          <div class="input"><span class="pre">${esc(U.symbol(p.currency).trim())}</span><input class="money-in" data-f="debtPayments" data-kind="money" inputmode="decimal" autocomplete="off" value="${moneyStr(p.debtPayments, p)}" placeholder="0: no loans" aria-label="Monthly loan payments"></div>
          <div class="help">Home, car, personal, education and card repayments, added together. Leave empty if you have none.</div>
          <div class="stack gap16 ${has ? '' : 'hidden'}" data-loan-extra style="margin-top:12px">
            <div class="field"><div class="row between"><label>Interest rate on your costliest loan ${UI.tipIcon('avalanche')}</label><div class="q-val" style="font-size:22px" data-show="debtRate">${(p.debtRate || 0).toFixed(1)}%</div></div>
              <input type="range" class="range" data-f="debtRate" data-kind="slider" min="0" max="40" step="0.5" value="${p.debtRate || 0}" style="--p:${pctOf(p.debtRate || 0, 0, 40)}%" aria-label="Interest rate"><div class="q-scale"><span>0%</span><span>40%</span></div></div>
            <div class="field"><label>Total amount still owed</label><div class="input"><span class="pre">${esc(U.symbol(p.currency).trim())}</span><input class="money-in" data-f="debtBalance" data-kind="money" inputmode="decimal" autocomplete="off" value="${moneyStr(p.debtBalance, p)}" aria-label="Total owed"></div></div>
          </div></div>`;
      }
      case 'stepper':
        return `<div class="field" data-q="${f}"><label>${q.label}</label><div class="row"><div class="stepper"><button type="button" data-step="${f}" data-d="-1" aria-label="Fewer">−</button><b data-show="${f}">${p[f]}</b><button type="button" data-step="${f}" data-d="1" aria-label="More">+</button></div></div>${q.help ? `<div class="help">${q.help}</div>` : ''}</div>`;
      case 'seg': {
        const o = q.opts();
        return `<div class="field" data-q="${f}"><label>${q.label}${tip(q)}</label><div class="seg ${o.length <= 3 ? 'full' : ''}" role="radiogroup">${o.map((x) => `<button type="button" role="radio" aria-checked="${p[f] === x.id}" data-pick="${f}" data-v="${x.id}" class="${p[f] === x.id ? 'on' : ''}">${esc(x.t)}</button>`).join('')}</div>${o.some((x) => x.d) ? `<div class="help" data-help="${f}">${esc((o.find((x) => x.id === p[f]) || {}).d || '')}</div>` : ''}</div>`;
      }
      case 'choices': {
        const o = q.opts();
        return `<div class="field" data-q="${f}"><label>${q.label}</label><div class="choices" style="grid-template-columns:repeat(${q.cols || 1},minmax(0,1fr))" role="radiogroup">${o.map((x) => `<button type="button" role="radio" aria-checked="${String(p[f]) === String(x.id)}" class="choice ${String(p[f]) === String(x.id) ? 'on' : ''}" data-pick="${f}" data-v="${x.id}">${x.icon ? `<span class="ico">${ic(x.icon)}</span>` : ''}<span><div class="t">${esc(x.t)}</div><div class="d">${esc(x.d || '')}</div></span><i class="radio"></i></button>`).join('')}</div></div>`;
      }
      case 'reaction': {
        const base = p.lumpSum || p.income * 12 || 100000, drop = base * 0.2;
        return `<div class="field" data-q="reaction"><label>Imagine your investments fall 20% in a month: from ${UI.m(base)} to ${UI.m(base - drop)}. You’d…</label>
          <div class="choices">${C.REACTION.map((r) => `<button type="button" role="radio" aria-checked="${p.reaction === r.v}" class="choice ${p.reaction === r.v ? 'on' : ''}" data-pick="reaction" data-v="${r.v}"><span><div class="t">${esc(r.label)}</div><div class="d">${esc(r.desc)}</div></span><i class="radio"></i></button>`).join('')}</div></div>`;
      }
      case 'chips': {
        const o = q.opts(), sel = p[f] || [];
        return `<div class="field" data-q="${f}"><label>${q.label}</label><div class="chips" role="group">${o.map((x) => `<button type="button" aria-pressed="${sel.indexOf(x.id) >= 0}" class="chip ${sel.indexOf(x.id) >= 0 ? 'on' : ''}" data-toggle="${f}" data-v="${x.id}" ${x.d ? `title="${esc(x.d)}"` : ''}>${sel.indexOf(x.id) >= 0 ? ic('check', 'tiny') : ''}${esc(x.t)}</button>`).join('')}</div>${q.help ? `<div class="help">${q.help}</div>` : ''}</div>`;
      }
    }
    return '';
  }
  UI.renderQuestion = renderQ;
  UI.renderStepQs = (step, p) => step.qs.map((k) => renderQ(k, p)).join('');

  /* ───────── interaction (delegated; works for both wizard and profile page) ───────── */
  UI.bindQuestions = function (root, onChange) {
    const P = () => M.state.profile;
    const touch = (f) => { const p = P(); p._t = p._t || {}; p._t[f] = 1; };
    const set = (f, v, rerender) => {
      const p = P();
      if (f === 'country') return setCountry(v);
      if (f === 'currency') { M.state.profile = E.convertProfile(p, p.currency, v); return onChange(f, true); }
      p[f] = v; touch(f);
      if (f === 'goal') { p.horizon = C.GOALS[v].horizon; p.target = 0; if (v === 'retire') p.horizon = Math.max(5, Math.min(40, 60 - p.age)); }
      onChange(f, !!rerender);
    };
    function setCountry(c) {
      const p = P(), old = p.currency, nd = E.defaultProfile(c);
      p.country = c; p.currency = nd.currency;
      E.MONEY_FIELDS.forEach((m) => { if (!(p._t && p._t[m])) p[m] = nd[m]; else p[m] = U.nice(D.convert(p[m], old, nd.currency)); });
      if (!(p._t && p._t.target)) p.target = 0;
      onChange('country', true);
    }
    const syncSlider = (el, v, min, max) => el && (el.value = v, el.style.setProperty('--p', pctOf(v, min, max) + '%'));
    const refreshHelp = () => root.querySelectorAll('[data-help]').forEach((h) => { const k = h.dataset.help; if (HELP[k]) h.innerHTML = HELP[k](P()); });

    root.addEventListener('input', (e) => {
      const el = e.target, f = el.dataset && el.dataset.f; if (!f) return;
      const p = P();
      if (el.dataset.kind === 'slider') {
        const v = +el.value; el.style.setProperty('--p', pctOf(v, +el.min, +el.max) + '%');
        const show = root.querySelector(`[data-show="${f}"]`);
        if (show) show.textContent = f === 'debtRate' ? v.toFixed(1) + '%' : Q[f].fmt(v);
        set(f, v);
        refreshHelp();
      } else if (el.dataset.kind === 'mslider') {
        const v = +el.value, inp = root.querySelector(`input.money-in[data-f="${f}"]`);
        el.style.setProperty('--p', pctOf(v, +el.min, +el.max) + '%'); if (inp) inp.value = moneyStr(v, p);
        set(f, v);
        if (f === 'debtPayments') root.querySelector('[data-loan-extra]').classList.toggle('hidden', !(v > 0));
        refreshHelp();
      } else if (el.dataset.kind === 'money') {
        const v = U.parseMoney(el.value), sl = root.querySelector(`input[data-kind="mslider"][data-f="${f}"]`);
        if (sl) syncSlider(sl, Math.min(v, +sl.max), 0, +sl.max);
        set(f, v);
        if (f === 'debtPayments') root.querySelector('[data-loan-extra]').classList.toggle('hidden', !(v > 0));
        refreshHelp();
      }
    });
    root.addEventListener('change', (e) => {
      const el = e.target, f = el.dataset && el.dataset.f; if (!f) return;
      if (el.dataset.kind === 'money') el.value = moneyStr(U.parseMoney(el.value), P());
      if (el.dataset.kind === 'select') set(f, el.value, true);
    });
    UI.on(root, 'click', '[data-pick]', (e, el) => {
      const f = el.dataset.pick; let v = el.dataset.v; if (f === 'reaction' || f === 'experience') v = +v;
      set(f, v, true);
    });
    UI.on(root, 'click', '[data-toggle]', (e, el) => {
      const f = el.dataset.toggle, v = el.dataset.v, p = P(), cur = (p[f] || []).slice(), i = cur.indexOf(v);
      if (i >= 0) cur.splice(i, 1); else cur.push(v);
      set(f, cur, true);
    });
    UI.on(root, 'click', '[data-step]', (e, el) => {
      const f = el.dataset.step, q = Q[f], v = U.clamp(P()[f] + +el.dataset.d, q.min, q.max);
      set(f, v); const s = root.querySelector(`[data-show="${f}"]`); if (s) s.textContent = v;
    });
  };
})((window.Meridian = window.Meridian || {}));
