/* Meridian · My plan: the funding order, the allocation, and the exact instruments to put money in */
(function (M) {
  'use strict';
  const U = M.util, C = M.cfg, UI = M.ui, D = M.data, CH = UI.charts;
  const ic = UI.icon, esc = U.esc, V = (M.views = M.views || {});

  const txt = (x) => (typeof x === 'string' ? x : x && (x.text || x.label || x.t) ? x.text || x.label || x.t : '');
  const list = (a) => (Array.isArray(a) ? a : []);
  const pctNum = (v, d) => (v == null || isNaN(v) ? '–' : v.toFixed(d == null ? 1 : d) + '%');

  function fundRow(f, pct, cap, m, extra) {
    if (!f) return '';
    const parts = [f.s, f.fam, f.er != null ? `${f.er.toFixed(2)}% fee` : null, f.aum ? `AUM ${U.money(f.aum, 'USD', { compact: true })}` : null, f.y ? `${f.y.toFixed(1)}% yield` : null, extra].filter(Boolean).map(esc).join(' · ');
    return `<button class="item" style="width:100%;text-align:left;background:none;border:0;align-items:center;cursor:pointer" data-open="${esc(f.s)}">${UI.logo(f.n, f.s)}
      <div class="grow"><div class="t" style="font-size:14.5px">${esc(f.n)}</div><div class="tiny faint">${parts}</div></div>
      ${pct != null ? `<div class="right"><div class="bold num">${pct.toFixed(1)}%</div><div class="tiny faint">${m(cap * pct / 100, { compact: true })}</div></div>` : ''}</button>`;
  }

  function catalogRows(items) {
    return list(items).map((c) => `<div class="item"><div class="bubble">${ic('bank')}</div><div class="grow"><div class="t" style="font-size:14.5px">${esc(c.name)}</div><div class="b">${esc(c.why)}</div></div></div>`).join('');
  }

  function section(icon, title, sub, pct, amount, body) {
    return `<div class="card mt16"><div class="card-head"><div class="row" style="gap:12px;align-items:center"><div style="width:40px;height:40px;border-radius:12px;display:grid;place-items:center;flex:none;background:var(--brand-soft);color:var(--brand)">${ic(icon)}</div><div><h3>${esc(title)}</h3><p>${esc(sub)}</p></div></div>
      <div class="right"><div class="bold num" style="font-size:18px">${pct}%</div><div class="tiny faint">${amount}</div></div></div>${body}</div>`;
  }

  function stockTable(stocks, cap, m) {
    return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Company</th><th>Why it made the list</th><th class="r">Fit</th><th class="r">Weight</th><th class="r">Amount</th></tr></thead><tbody>${stocks.map((s) => {
      const o = s.o, rs = list(s.reasons).map(txt).filter(Boolean), fl = list(s.flags).map(txt).filter(Boolean);
      return `<tr data-open="${esc(o.s)}" style="cursor:pointer"><td><div class="row" style="gap:10px;align-items:center">${UI.logo(o.n, o.s)}<div><div class="bold">${esc(o.n)}</div><div class="tiny faint">${U.flag(o.c)} ${esc(o.s)} · ${esc(o.sector || '')}</div></div></div></td>
        <td class="small muted" style="max-width:300px">${esc(rs.join(' · '))}${fl.length ? `<div class="tiny" style="color:var(--warn);margin-top:2px">${esc(fl.join(' · '))}</div>` : ''}</td>
        <td class="r">${UI.fitBadge(s.fit)}</td><td class="r num bold">${s.pct.toFixed(1)}%</td><td class="r num">${m(cap * s.pct / 100, { compact: true })}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  }

  V.plan = {
    title: 'My plan',
    render() {
      const r = M.result, { p, A, an, plan } = r, cur = A.cur, m = (x, o) => U.money(x, cur, o);
      const w = an.waterfall, mo = an.monthly, I = plan.instruments, cap = plan.capital, Wt = plan.weights;
      const bad = plan.stats.mu - 1.645 * plan.stats.vol;
      const items = UI.allocItems(Wt);

      const summary = `<div class="grid g4 mt8">
        <div class="card tight stat"><div class="l">Invest now</div><div class="v">${m(w.investNow, { compact: true })}</div><div class="s">after safety &amp; debt</div></div>
        <div class="card tight stat"><div class="l">Invest monthly</div><div class="v">${m(mo.invest, { compact: true })}</div><div class="s">of ${m(mo.avail, { compact: true })} available</div></div>
        <div class="card tight stat"><div class="l">Expected return ${UI.tipIcon('expected return')}</div><div class="v">${plan.stats.mu.toFixed(1)}%</div><div class="s">a year, before tax</div></div>
        <div class="card tight stat"><div class="l">A bad year (1 in 20)</div><div class="v neg">${pctNum(bad)}</div><div class="s">on ${m(cap, { compact: true })} ≈ ${m(cap * bad / 100, { compact: true })}</div></div></div>`;

      const steps = [
        { n: 1, t: 'Starter safety net', v: w.toStarter, d: `Cash for ${Math.min(3, an.emTarget)} months of costs (${m(w.starter, { compact: true })}).` },
        { n: 2, t: 'Pay off costly debt', v: w.toDebt, d: 'Guaranteed return beats most investments.' },
        { n: 3, t: 'Top up your emergency fund', v: w.toBuffer, d: `Build to ${m(w.fullTarget, { compact: true })} (${(an.emTarget || 6)} months).` },
        { n: 4, t: 'Invest the rest', v: w.investNow, d: 'Across the allocation below.' },
      ].filter((s) => s.v > 0 || s.n === 4).map((s, i) => Object.assign(s, { n: i + 1 }));
      const funding = `<div class="card mt24"><div class="card-head"><div><h3>Funding order</h3></div></div>
        <div class="list">${steps.map((s) => `<div class="item"><div class="bubble">${s.n}</div><div class="grow"><div class="t">${s.t}</div><div class="b">${esc(s.d)}</div></div><div class="right bold num">${m(s.v, { compact: true })}</div></div>`).join('')}</div>
        ${mo.overcommit > 0 ? `<div class="mt16">${UI.note('warn', 'alert', `Planned investing exceeds your surplus. Scaled down.`)}</div>` : ''}
        <div class="grid g3 mt16"><div class="stat"><div class="l">Monthly to safety</div><div class="v">${m(mo.toSafety, { compact: true })}</div></div><div class="stat"><div class="l">Monthly to debt</div><div class="v">${m(mo.toDebt, { compact: true })}</div></div><div class="stat"><div class="l">Monthly to invest</div><div class="v">${m(mo.invest, { compact: true })}</div></div></div></div>`;

      const regionItems = Object.keys(plan.regionW).sort((a, b) => plan.regionW[b] - plan.regionW[a]).map((b) => `<span class="chip on" style="pointer-events:none">${esc(C.REGIONS[b].label || b)} ${Math.round(plan.regionW[b] * 100)}%</span>`).join('');
      const alloc = `<div class="card mt24"><div class="card-head"><div><h3>Allocation</h3><p>${an.band.label} · ${p.horizon} yrs</p></div></div>
        <div class="grid" style="grid-template-columns:minmax(0,260px) minmax(0,1fr);gap:32px;align-items:center">
          <div style="display:flex;justify-content:center">${CH.donut(items, { size: 220, thickness: 26, center: Wt.equity + '%', sub: 'equities', label: 'Recommended allocation' })}</div>
          <div><div class="tbl-wrap"><table class="tbl"><tbody>${C.ASSET_ORDER.filter((k) => Wt[k] > 0).map((k) => `<tr><td><span class="sw" style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${C.ASSETS[k].color};margin-right:8px"></span><b>${esc(C.ASSETS[k].label)}</b></td><td class="r num bold">${Wt[k]}%</td><td class="r num">${m(cap * Wt[k] / 100, { compact: true })}</td></tr>`).join('')}</tbody></table></div>
          ${regionItems ? `<div class="mt16"><div class="small muted">Equity regions</div><div class="chips mt8">${regionItems}</div></div>` : ''}</div></div>
        ${list(plan.notes).length ? `<div class="stack gap8 mt16">${plan.notes.map((n) => UI.note('info', 'info', esc(n.text))).join('')}</div>` : ''}
        ${plan.capitalLow ? `<div class="mt16">${UI.note('info', 'info', 'Small amounts diversify better in low-cost funds.')}</div>` : ''}</div>`;

      const secs = [];
      if (Wt.equity > 0) {
        let body = '';
        if (I.equityFunds.length) body += `<div class="small muted" style="padding:4px 0 8px">Funds &amp; ETFs · ${(Wt.equity * (1 - plan.stockShare)).toFixed(0)}% of portfolio</div><div class="list">${I.equityFunds.map((f) => fundRow(f.fund, f.pct, cap, m, f.role === 'core' ? 'Core' : 'Profile tilt')).join('')}</div>`;
        if (I.equityFunds.some((f) => f.substitute)) body += `<div class="mt16">${UI.note('info', 'info', 'A broad fund stands in where no regional fund is available to you.')}</div>`;
        if (I.stocks.length) body += `<div class="small muted" style="padding:16px 0 8px">Individual stocks · ${(Wt.equity * plan.stockShare).toFixed(0)}% of portfolio · ${I.stocks.length} picks from ${D.stats.n.toLocaleString()} screened</div>${stockTable(I.stocks, cap, m)}`;
        secs.push(section('trend', 'Equities', 'Growth', Wt.equity, m(cap * Wt.equity / 100, { compact: true }), body || '<div class="empty small">No equity instruments matched your filters.</div>'));
      }
      const simple = (key, icon, title, sub, grp) => {
        if (!(Wt[key] > 0)) return;
        let body = '';
        if (grp.funds && grp.funds.pick) body += `<div class="list">${fundRow(grp.funds.pick, Wt[key], cap, m, 'Top pick')}${list(grp.funds.alts).map((f) => fundRow(f, null, cap, m, 'Alternative')).join('')}</div>`;
        if (grp.reits && grp.reits.length) body += `<div class="small muted" style="padding:16px 0 8px">Listed REITs</div>${stockTable(grp.reits.map((c) => Object.assign({}, c, { pct: Wt[key] / grp.reits.length })), cap, m)}`;
        if (list(grp.catalog).length) body += `<div class="small muted" style="padding:16px 0 8px">Also available in ${esc(A.country.name || p.country)}</div><div class="list">${catalogRows(grp.catalog)}</div>`;
        secs.push(section(icon, title, sub, Wt[key], m(cap * Wt[key] / 100, { compact: true }), body));
      };
      simple('bonds', 'shield', 'Bonds', 'Stability', I.bonds);
      simple('gold', 'coins', 'Gold', 'Hedge', I.gold);
      simple('realestate', 'home', 'Real estate', 'Income', I.realestate);
      simple('crypto', 'bolt', 'Crypto', 'Optional', I.crypto);
      simple('cash', 'wallet', 'Cash &amp; liquid', 'Near-term', I.cash);

      const W = plan.W, factors = (C.FACTORS || []).map((f) => `<div class="factor-row"><span>${esc(f.label)}</span><div class="meter"><i style="width:${Math.round((W[f.id] || 0) * 250)}%"></i></div><b class="num">${Math.round((W[f.id] || 0) * 100)}%</b></div>`).join('');
      const how = `<details class="card mt24"><summary class="bold" style="cursor:pointer">Method</summary><div class="stack gap12 mt16 small muted">
        <p>Rule-based and reproducible: same answers, same plan. No AI.</p>
        <p>1. Risk ${an.score10}/10 from capacity and tolerance. 2. Equity capped by horizon. 3. Stocks pass hard filters, then six factor scores. 4. Sizes follow score and volatility, capped per stock and sector.</p>
        <div class="small bold" style="color:var(--ink)">Factor weights</div>${factors}</div></details>`;

      return `<div class="head"><div><h1>My plan</h1><p>${m(cap, { compact: true })} in year one</p></div>
        <div class="row"><button class="btn line" data-export="xlsx">${ic('download')} Excel</button><button class="btn line" data-export="tex">${ic('file')} LaTeX</button><button class="btn line" data-export="print">${ic('print')} Print</button></div></div>
        ${summary}${funding}${alloc}${secs.join('')}${how}${UI.disclaimer()}`;
    },
    mount(root) {
      UI.on(root, 'click', '[data-open]', (e, el) => UI.openAsset && UI.openAsset(el.dataset.open));
      UI.on(root, 'click', '[data-export]', (e, el) => { try { if (el.dataset.export === 'print') { window.print(); return; } if (el.dataset.export === 'xlsx') M.report.xlsx(M.result); else M.report.texDownload(M.result); UI.toast('Downloaded'); } catch (err) { console.error(err); UI.toast('Export failed'); } });
    },
  };
})((window.Meridian = window.Meridian || {}));
