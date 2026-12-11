/* Meridian · exports: an Excel workbook with live formulas, and a LaTeX report. Both are generated in the browser. */
(function (M) {
  'use strict';
  const U = M.util;
  const R = (M.report = {});
  const list = (a) => (Array.isArray(a) ? a : []);
  const txt = (x) => (typeof x === 'string' ? x : x && (x.text || x.label || x.t) || '');
  const stamp = () => new Date().toISOString().slice(0, 10);

  /** every investable line of the plan, flattened: shared by both exports */
  R.holdings = function (r) {
    const { plan, p } = r, I = plan.instruments, W = plan.weights, rows = [];
    const add = (type, o) => rows.push(Object.assign({ type, weight: null, fit: null, why: '', alt: false }, o));
    I.equityFunds.forEach((f) => add(f.role === 'core' ? 'Equity fund (core)' : 'Equity fund (tilt)', { name: f.fund.n, ticker: f.fund.s, market: f.fund.acc || '', weight: f.pct }));
    I.stocks.forEach((s) => add('Stock', { name: s.o.n, ticker: s.o.s, market: s.o.c, weight: s.pct, fit: Math.round(s.fit), why: list(s.reasons).map(txt).filter(Boolean).join('; ') }));
    const one = (key, label) => {
      const g = I[key]; if (!g || !(W[key] > 0)) return;
      if (g.funds && g.funds.pick) add(label, { name: g.funds.pick.n, ticker: g.funds.pick.s, market: g.funds.pick.acc || '', weight: W[key] });
      list(g.funds && g.funds.alts).forEach((f) => add(label + ' (alternative)', { name: f.n, ticker: f.s, market: f.acc || '', alt: true }));
      list(g.reits).forEach((c) => add('REIT (alternative)', { name: c.o.n, ticker: c.o.s, market: c.o.c, alt: true, fit: Math.round(c.fit) }));
      list(g.catalog).forEach((c) => add(label + ' (other)', { name: c.name, ticker: '', market: p.country, alt: true, why: c.why }));
    };
    one('bonds', 'Bonds'); one('gold', 'Gold'); one('realestate', 'Real estate'); one('crypto', 'Crypto'); one('cash', 'Cash');
    return rows;
  };

  /* ───────── Excel ───────── */
  R.sheets = function (r) {
    const { p, A, an, plan, goal, proj } = r, cur = A.cur, w = an.waterfall, mo = an.monthly;
    const sim = proj.sim, yrs = sim.years.length - 1;
    // Summary: inputs in B5:B10, derived values are live formulas
    const summary = { name: 'Summary', cols: [34, 18, 40], rows: [
      [{ v: 'Meridian plan', s: 't' }], [{ v: `${stamp()} · amounts in ${cur} · generated locally`, s: 'note' }], [],
      [{ v: 'Your inputs', s: 'h' }, { v: cur, s: 'h' }],
      ['Monthly take-home income', { v: p.income, s: 'im' }], ['Monthly living expenses', { v: p.expenses, s: 'im' }], ['Monthly loan EMIs', { v: p.debtPayments, s: 'im' }],
      ['Emergency savings', { v: p.emergency, s: 'im' }], ['Lump sum to invest', { v: p.lumpSum, s: 'im' }], ['Planned monthly investing', { v: p.monthlyInvest, s: 'im' }], [],
      [{ v: 'Derived (edit the blue cells above)', s: 'h' }, { v: '', s: 'h' }],
      ['Monthly surplus', { f: 'B5-B6-B7', v: p.income - p.expenses - p.debtPayments, s: 'm' }],
      ['Savings rate', { f: 'IF(B5>0,B13/B5,0)', v: an.savingsRate || 0, s: 'p' }],
      ['Emergency fund (months of costs)', { f: 'IF(B6+B7>0,B8/(B6+B7),0)', v: p.emergency / Math.max(1, p.expenses + p.debtPayments), s: 'd2' }], [],
      [{ v: 'Plan', s: 'h' }, { v: '', s: 'h' }],
      ['Risk score (1–10)', { v: an.score10 }], ['Risk profile', an.band.label], ['Expected return a year', { v: plan.stats.mu / 100, s: 'p' }],
      ['Typical bad year (1 in 20)', { v: (plan.stats.mu - 1.645 * plan.stats.vol) / 100, s: 'p' }],
      ['Safety net to build first', { v: w.toStarter + w.toBuffer, s: 'm' }], ['Costly debt to clear', { v: w.toDebt, s: 'm' }],
      ['Invest now', { v: w.investNow, s: 'mb' }], ['Invest monthly', { v: mo.invest, s: 'mb' }], [],
      [{ v: M.cfg.DISCLAIMER, s: 'note' }],
    ] };
    // Allocation: amounts are formulas on the editable total
    const order = M.cfg.ASSET_ORDER.filter((k) => plan.weights[k] > 0), a0 = 6;
    const alloc = { name: 'Allocation', cols: [28, 14, 18], rows: [
      [{ v: 'Allocation', s: 't' }], [],
      ['Total to invest in year one', { v: plan.capital, s: 'im' }], [],
      [{ v: 'Asset class', s: 'h' }, { v: 'Weight', s: 'h' }, { v: 'Amount', s: 'h' }],
      ...order.map((k, i) => [M.cfg.ASSETS[k].label, { v: plan.weights[k] / 100, s: 'ip' }, { f: `B${a0 + i}*$B$3`, v: plan.capital * plan.weights[k] / 100, s: 'm' }]),
      [{ v: 'Total', s: 'b' }, { f: `SUM(B${a0}:B${a0 + order.length - 1})`, v: order.reduce((a, k) => a + plan.weights[k] / 100, 0), s: 'pb' }, { f: `SUM(C${a0}:C${a0 + order.length - 1})`, v: plan.capital, s: 'mb' }],
    ] };
    // Holdings
    const hs = R.holdings(r);
    const hold = { name: 'Holdings', cols: [26, 44, 16, 10, 14, 16, 8, 60], freeze: 1, rows: [
      ['Type', 'Name', 'Ticker', 'Market', 'Weight', 'Amount', 'Fit', 'Why'].map((v) => ({ v, s: 'h' })),
      ...hs.map((h, i) => [h.type, h.name, h.ticker, h.market, h.weight != null ? { v: h.weight / 100, s: 'p' } : '', h.weight != null ? { f: `E${i + 2}*Allocation!$B$3`, v: plan.capital * h.weight / 100, s: 'm' } : '', h.fit != null ? { v: h.fit } : '', h.why]),
    ] };
    // Projection: deterministic annual model on editable inputs + Monte-Carlo bands (real terms)
    const base = [
      [{ v: 'Projection', s: 't' }], [{ v: 'Blue cells are editable. Columns C–D use a simple annual model; E–G are Monte-Carlo percentiles in today’s money.', s: 'note' }],
      ['Starting amount', { v: w.investNow, s: 'im' }], ['Monthly investing', { v: mo.invest, s: 'im' }], ['Yearly step-up', { v: (p.stepUp || 0) / 100, s: 'ip' }],
      ['Expected return', { v: plan.stats.mu / 100, s: 'ip' }], ['Inflation', { v: A.infl / 100, s: 'ip' }], ['Years', { v: goal.years }], [],
      ['Year', 'Contribution', 'Value', 'Value (today’s money)', 'Poor case (10th)', 'Typical (median)', 'Good case (90th)'].map((v) => ({ v, s: 'h' })),
    ];
    let val = w.investNow; const rows = [];
    for (let y = 0; y <= yrs; y++) {
      const rr = 11 + y, contrib = y ? mo.invest * 12 * Math.pow(1 + (p.stepUp || 0) / 100, y - 1) : 0;
      val = y ? val * (1 + plan.stats.mu / 100) + contrib : w.investNow;
      rows.push([{ v: y }, y ? { f: `$B$4*12*(1+$B$5)^(A${rr}-1)`, v: contrib, s: 'm' } : '', y ? { f: `C${rr - 1}*(1+$B$6)+B${rr}`, v: val, s: 'm' } : { f: '$B$3', v: val, s: 'm' },
        { f: `C${rr}/(1+$B$7)^A${rr}`, v: val / Math.pow(1 + A.infl / 100, y), s: 'm' }, { v: sim.real[0.1][y], s: 'm' }, { v: sim.real[0.5][y], s: 'm' }, { v: sim.real[0.9][y], s: 'm' }]);
    }
    const projection = { name: 'Projection', cols: [14, 16, 18, 22, 18, 18, 18], rows: base.concat(rows) };
    return [summary, alloc, hold, projection];
  };
  R.xlsx = (r) => M.xlsx.download(`meridian-plan-${stamp()}.xlsx`, R.sheets(r));

  /* ───────── LaTeX ───────── */
  const FOLD = [[/[‘’′]/g, "'"], [/[“”]/g, '"'], [/[–]/g, '--'], [/[—]/g, '---'], [/[·•]/g, ' - '], [/×/g, 'x'], [/[−‒]/g, '-'], [/≈/g, '~'], [/≥/g, '>='], [/≤/g, '<='], [/→/g, '->'], [/…/g, '...'], [/ /g, ' '],
    [/₹/g, 'INR '], [/€/g, 'EUR '], [/£/g, 'GBP '], [/¥/g, 'JPY '], [/[^\u0000-ɏ]/g, ''], [/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '']];
  const fold = (s) => FOLD.reduce((a, [re, to]) => a.replace(re, to), String(s == null ? '' : s));
  const SPECIAL = { '\\': '\\textbackslash{}', '&': '\\&', '%': '\\%', $: '\\$', '#': '\\#', _: '\\_', '{': '\\{', '}': '\\}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}' };
  R.texEscape = (s) => fold(s).replace(/[\\&%$#_{}~^]/g, (c) => SPECIAL[c]);

  R.tex = function (r) {
    const { p, A, an, plan, goal, proj } = r, cur = A.cur, e = R.texEscape;
    const m = (x, o) => e(U.money(x, cur, Object.assign({ compact: true }, o)));
    const sim = proj.sim, last = sim.years.length - 1;
    const rowsOf = (arr) => arr.join(' \\\\\n');
    const order = M.cfg.ASSET_ORDER.filter((k) => plan.weights[k] > 0);
    const alloc = order.map((k) => `${e(M.cfg.ASSETS[k].label)} & ${plan.weights[k]}\\% & \\textcolor{brand}{\\rule{${(plan.weights[k] * 0.45).toFixed(1)}mm}{2.4mm}} & ${m(plan.capital * plan.weights[k] / 100)}`);
    const hs = R.holdings(r).filter((h) => !h.alt && h.weight != null);
    const hold = hs.map((h) => `${e(h.name)} & ${e(h.ticker)} & ${h.weight.toFixed(1)}\\% & ${m(plan.capital * h.weight / 100)}`);
    const step = Math.max(1, Math.ceil(last / 8)), proj_ = [];
    for (let y = 0; y <= last; y += step) proj_.push(`${y} & ${m(sim.real[0.1][y])} & ${m(sim.real[0.5][y])} & ${m(sim.real[0.9][y])}`);
    if ((last % step) !== 0) proj_.push(`${last} & ${m(sim.real[0.1][last])} & ${m(sim.real[0.5][last])} & ${m(sim.real[0.9][last])}`);
    const w = an.waterfall;
    return `\\documentclass[11pt,a4paper]{article}
\\usepackage[T1]{fontenc}
\\usepackage[utf8]{inputenc}
\\usepackage{lmodern}
\\usepackage[margin=2.2cm]{geometry}
\\usepackage{booktabs,longtable,array,xcolor}
\\usepackage[colorlinks=true,urlcolor=brand]{hyperref}
\\definecolor{brand}{HTML}{4F46E5}
\\setlength{\\parindent}{0pt}
\\setlength{\\parskip}{0.6em}
\\title{\\textcolor{brand}{Meridian} financial plan}
\\author{${e(M.account && M.account.current() ? M.account.current().name : 'Prepared for you')}}
\\date{${stamp()}}
\\begin{document}
\\maketitle

\\section*{Summary}
\\begin{tabular}{@{}ll@{}}
\\toprule
Risk profile & ${e(an.band.label)} (${an.score10}/10) \\\\
Goal & ${e(goal.goal.label)}, ${goal.years} years \\\\
Expected return & ${plan.stats.mu.toFixed(1)}\\% a year, before tax \\\\
Typical bad year & ${(plan.stats.mu - 1.645 * plan.stats.vol).toFixed(1)}\\% (1 in 20) \\\\
Invest now & ${m(w.investNow)} \\\\
Invest monthly & ${m(an.monthly.invest)} \\\\
${proj.prob != null ? `Chance of reaching ${m(goal.targetReal)} & ${Math.round(proj.prob * 100)}\\% \\\\\n` : ''}\\bottomrule
\\end{tabular}

\\section*{Funding order}
\\begin{enumerate}
\\item Starter safety net: ${m(w.toStarter)}
\\item Costly debt: ${m(w.toDebt)}
\\item Emergency fund top-up: ${m(w.toBuffer)}
\\item Invest the rest: ${m(w.investNow)}
\\end{enumerate}

\\section*{Allocation of ${m(plan.capital)}}
\\begin{tabular}{@{}lrlr@{}}
\\toprule
Asset class & Weight & & Amount \\\\
\\midrule
${rowsOf(alloc)} \\\\
\\bottomrule
\\end{tabular}

\\section*{Holdings}
\\begin{longtable}{@{}p{7.2cm}lrr@{}}
\\toprule
Name & Ticker & Weight & Amount \\\\
\\midrule
\\endhead
${hold.length ? rowsOf(hold) + ' \\\\' : '\\multicolumn{4}{l}{No individual holdings at this size.} \\\\'}
\\bottomrule
\\end{longtable}

\\section*{Projection (today's money)}
Monte-Carlo percentiles from 1{,}500 seeded simulations.

\\begin{tabular}{@{}rrrr@{}}
\\toprule
Year & Poor case (10th) & Typical & Good case (90th) \\\\
\\midrule
${rowsOf(proj_)} \\\\
\\bottomrule
\\end{tabular}

\\section*{Disclaimer}
{\\small ${e(M.cfg.DISCLAIMER)}}
\\end{document}
`;
  };
  R.texDownload = (r) => U.download(`meridian-plan-${stamp()}.tex`, R.tex(r), 'application/x-tex');
})((window.Meridian = window.Meridian || {}));
