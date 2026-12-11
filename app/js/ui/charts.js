/* Meridian · SVG charts (no libraries). Specs: 2px lines, ≥8px end-dots with a 2px surface ring,
 * 2px gaps between touching marks, hairline grid, area wash ≈12%, crosshair + tooltip on every chart. */
(function (M) {
  'use strict';
  const U = M.util, UI = (M.ui = M.ui || {});
  const CH = (UI.charts = {});
  const esc = U.esc;
  const f = (n) => (Math.round(n * 10) / 10).toString();

  /** "nice" axis ticks */
  CH.ticks = function (max, n) {
    n = n || 4;
    if (!(max > 0)) return [0, 1];
    const raw = max / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / mag;
    const step = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
    const out = [];
    for (let v = 0; v <= max + step * 0.999; v += step) out.push(+v.toFixed(8));
    return out;
  };

  /* ───────── donut ───────── */
  CH.donut = function (items, o) {
    o = o || {};
    const size = o.size || 220, th = o.thickness || 26, R = size / 2 - th / 2 - 2, cx = size / 2, cy = size / 2;
    const tot = U.sum(items.map((i) => i.value)) || 1, gap = 2 / R; // 2px surface gap in radians
    let a = -Math.PI / 2, segs = '';
    const live = items.filter((i) => i.value > 0);
    live.forEach((it) => {
      const frac = it.value / tot, sweep = frac * 2 * Math.PI;
      const tt = esc(`<div class="tr"><span><span class="key" style="background:${it.color}"></span><span class="tn">${esc(it.label)}</span></span></div><div class="tv">${esc(it.display || U.pct(frac * 100, 0))}</div>`);
      if (live.length === 1) {
        segs += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" style="stroke:${it.color}" stroke-width="${th}" class="seg-h" data-tt="${tt}"/>`;
      } else {
        const a0 = a + gap / 2, a1 = a + sweep - gap / 2;
        const x0 = cx + R * Math.cos(a0), y0 = cy + R * Math.sin(a0), x1 = cx + R * Math.cos(a1), y1 = cy + R * Math.sin(a1);
        segs += `<path d="M${f(x0)} ${f(y0)}A${R} ${R} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${f(x1)} ${f(y1)}" fill="none" style="stroke:${it.color}" stroke-width="${th}" class="seg-h" data-tt="${tt}"/>`;
      }
      a += sweep;
    });
    const center = o.center ? `<text x="${cx}" y="${cy - 2}" text-anchor="middle" style="font-size:${size * 0.15}px;font-weight:700;fill:var(--ink);letter-spacing:-0.02em">${esc(o.center)}</text><text x="${cx}" y="${cy + size * 0.1}" text-anchor="middle" style="font-size:12px">${esc(o.sub || '')}</text>` : '';
    return `<div class="chart" style="max-width:${size}px;margin:0 auto" role="img" aria-label="${esc(o.label || 'Allocation chart')}"><svg viewBox="0 0 ${size} ${size}">${segs}${center}</svg></div>`;
  };

  /** thin segmented bar (8–12px); no text */
  CH.allocBar = (items) => `<div class="alloc-bar" role="img" aria-label="Allocation">${items.filter((i) => i.value > 0).map((i) => `<i style="width:${i.value}%;background:${i.color}" data-tt="${esc(`<div class='tr'><span class='tn'>${esc(i.label)}</span></div><div class='tv'>${i.display || U.pct(i.value, 0)}</div>`)}"></i>`).join('')}</div>`;

  CH.legend = (items) => `<div class="legend">${items.map((i) => `<span class="k"><i class="sw" style="background:${i.color}"></i>${esc(i.label)}${i.display ? ` <b style="color:var(--ink)">${esc(i.display)}</b>` : ''}</span>`).join('')}</div>`;

  /* ───────── ring (score) ───────── */
  CH.ring = function (value, o) {
    o = o || {};
    const size = o.size || 120, sw = o.stroke || 10, R = (size - sw) / 2, C = 2 * Math.PI * R, v = U.clamp(value, 0, 100) / 100;
    const col = o.color || 'var(--brand)', track = o.track || 'var(--surface-3)';
    return `<div class="ring-wrap" style="width:${size}px;height:${size}px" role="img" aria-label="${esc(o.label || '')} ${Math.round(value)}"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${R}" fill="none" style="stroke:${track}" stroke-width="${sw}"/><circle cx="${size / 2}" cy="${size / 2}" r="${R}" fill="none" style="stroke:${col}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${f(C * v)} ${f(C)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg><div class="in"><div style="font-size:${size * 0.28}px;font-weight:700;letter-spacing:-0.03em;line-height:1">${esc(o.text != null ? o.text : Math.round(value))}</div>${o.sub ? `<div class="tiny faint" style="margin-top:2px">${esc(o.sub)}</div>` : ''}</div></div>`;
  };

  /* ───────── sparkline ───────── */
  CH.spark = function (vals, o) {
    o = o || {};
    if (!vals || vals.length < 2) return '';
    const w = o.w || 84, h = o.h || 28, min = Math.min(...vals), max = Math.max(...vals), rng = max - min || 1;
    const pts = vals.map((v, i) => [(i / (vals.length - 1)) * (w - 4) + 2, h - 3 - ((v - min) / rng) * (h - 6)]);
    const up = vals[vals.length - 1] >= vals[0];
    const col = o.color || (up ? 'var(--pos)' : 'var(--neg)');
    const d = pts.map((p, i) => (i ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1])).join('');
    return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" fill="none" style="stroke:${col}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  };

  /* ───────── generic line / area / fan chart with hover ───────── */
  function frame(w, h, m, ymax, fmtY, xLabels) {
    const iw = w - m.l - m.r, ih = h - m.t - m.b;
    const yTicks = CH.ticks(ymax, 4), top = yTicks[yTicks.length - 1] || ymax;
    const Y = (v) => m.t + ih - (v / top) * ih;
    let g = '';
    yTicks.forEach((t) => {
      g += `<line class="grid-l" x1="${m.l}" x2="${w - m.r}" y1="${f(Y(t))}" y2="${f(Y(t))}"/><text x="${m.l - 8}" y="${f(Y(t) + 4)}" text-anchor="end">${esc(fmtY(t))}</text>`;
    });
    (xLabels || []).forEach((l) => { g += `<text x="${f(l.x)}" y="${h - 8}" text-anchor="${l.anchor || 'middle'}">${esc(l.t)}</text>`; });
    return { g, Y, iw, ih, top };
  }

  /**
   * CH.line({ w,h, series:[{name,color,values}], xs:[labels], fmt, fmtY, area:true, hlines:[{v,label}] })
   * hover shows all series at nearest x.
   */
  CH.line = function (o) {
    const w = o.w || 720, h = o.h || 260, m = { l: o.mleft || 54, r: o.mright || 18, t: 14, b: 30 };
    const n = o.xs.length, fmt = o.fmt || ((v) => v), fmtY = o.fmtY || fmt;
    let ymax = Math.max(...o.series.map((s) => Math.max(...s.values)), ...(o.hlines || []).map((l) => l.v), 0.0001);
    const ymin = o.ymin != null ? o.ymin : null;
    const base = ymin != null ? ymin : 0;
    // optional non-zero baseline (for prices)
    const yr = ymax - base;
    const iw = w - m.l - m.r;
    const X = (i) => m.l + (i / Math.max(n - 1, 1)) * iw;
    const xl = (o.xTicks || []).map((i) => ({ x: X(i), t: o.xs[i], anchor: i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle' }));
    const fr = frame(w, h, m, yr * 1.04, (v) => fmtY(v + base), xl);
    const Y = (v) => fr.Y(v - base);
    let body = fr.g;
    (o.hlines || []).forEach((l) => { body += `<line x1="${m.l}" x2="${w - m.r}" y1="${f(Y(l.v))}" y2="${f(Y(l.v))}" style="stroke:var(--ink-2)" stroke-width="1"/><text x="${w - m.r}" y="${f(Y(l.v) - 6)}" text-anchor="end" style="fill:var(--ink-2);font-weight:600">${esc(l.label)}</text>`; });
    o.series.forEach((s) => {
      const pts = s.values.map((v, i) => [X(i), Y(v)]);
      const d = pts.map((p, i) => (i ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1])).join('');
      if (s.area) body += `<path d="${d}L${f(pts[pts.length - 1][0])} ${f(m.t + fr.ih)}L${f(pts[0][0])} ${f(m.t + fr.ih)}Z" style="fill:${s.color};opacity:.1"/>`;
      body += `<path d="${d}" fill="none" style="stroke:${s.color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
    });
    const last = o.series[0], lp = [X(n - 1), Y(last.values[n - 1])];
    body += `<circle cx="${f(lp[0])}" cy="${f(lp[1])}" r="5" style="fill:${last.color};stroke:var(--surface)" stroke-width="2"/>`;
    body += `<line class="xh" x1="0" x2="0" y1="${m.t}" y2="${m.t + fr.ih}" style="stroke:var(--ink-3);display:none" stroke-width="1"/>`;
    o.series.forEach((s, k) => { body += `<circle class="xd" data-k="${k}" r="5" style="fill:${s.color};stroke:var(--surface);display:none" stroke-width="2"/>`; });
    const hover = {
      w, h, xs: o.xs.map((_, i) => +f(X(i))), ys: o.series.map((s) => s.values.map((v) => +f(Y(v)))),
      rows: o.xs.map((lab, i) => `<div class="tn">${esc(o.tipX ? o.tipX(lab, i) : lab)}</div>` + o.series.map((s) => `<div class="tr"><span><span class="key" style="background:${s.color}"></span><span class="tn">${esc(s.name)}</span></span><span class="tv">${esc(fmt(s.values[i]))}</span></div>`).join('')),
    };
    return `<div class="chart" data-hover="${esc(JSON.stringify(hover))}" role="img" aria-label="${esc(o.label || 'Line chart')}"><svg viewBox="0 0 ${w} ${h}">${body}<rect class="hit" x="${m.l}" y="${m.t}" width="${iw}" height="${fr.ih}" fill="transparent"/></svg></div>`;
  };

  /**
   * Fan chart: percentile bands of a Monte-Carlo projection.
   * o: { years:[0..N], p10,p25,p50,p75,p90:[], invested:[], target, fmt, fmtY, label }
   */
  CH.fan = function (o) {
    const w = 760, h = 320, m = { l: 62, r: 78, t: 16, b: 32 }, n = o.years.length, fmt = o.fmt, fmtY = o.fmtY || fmt;
    const ymax = Math.max(...o.p90, o.target || 0, ...(o.invested || [0])) * 1.04;
    const iw = w - m.l - m.r, X = (i) => m.l + (i / Math.max(n - 1, 1)) * iw;
    const step = Math.max(1, Math.ceil((n - 1) / 6));
    const xl = [];
    for (let i = 0; i < n; i += step) xl.push({ x: X(i), t: i === 0 ? 'Today' : 'Yr ' + o.years[i], anchor: i === 0 ? 'start' : 'middle' });
    if ((n - 1) % step) xl.push({ x: X(n - 1), t: 'Yr ' + o.years[n - 1], anchor: 'end' });
    const fr = frame(w, h, m, ymax, fmtY, xl), Y = fr.Y;
    const path = (arr) => arr.map((v, i) => (i ? 'L' : 'M') + f(X(i)) + ' ' + f(Y(v))).join('');
    const band = (lo, hi) => path(hi) + 'L' + lo.map((v, i) => [X(i), Y(v)]).reverse().map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
    let body = fr.g;
    body += `<path d="${band(o.p10, o.p90)}" style="fill:var(--c1);opacity:.1"/><path d="${band(o.p25, o.p75)}" style="fill:var(--c1);opacity:.18"/>`;
    if (o.invested) body += `<path d="${path(o.invested)}" fill="none" style="stroke:var(--ink-3)" stroke-width="2" stroke-linecap="round"/>`;
    if (o.target > 0) body += `<line x1="${m.l}" x2="${w - m.r}" y1="${f(Y(o.target))}" y2="${f(Y(o.target))}" style="stroke:var(--c3)" stroke-width="1.5"/><text x="${m.l + 6}" y="${f(Y(o.target) - 7)}" style="fill:var(--ink);font-weight:650">Goal ${esc(fmt(o.target))}</text>`;
    body += `<path d="${path(o.p50)}" fill="none" style="stroke:var(--c1)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    const ex = X(n - 1), ey = Y(o.p50[n - 1]);
    body += `<circle cx="${f(ex)}" cy="${f(ey)}" r="5" style="fill:var(--c1);stroke:var(--surface)" stroke-width="2"/><text x="${f(ex + 10)}" y="${f(ey + 4)}" style="fill:var(--ink);font-weight:700;font-size:12.5px">${esc(fmt(o.p50[n - 1]))}</text>`;
    body += `<text x="${f(ex + 10)}" y="${f(Y(o.p90[n - 1]) + 4)}" style="font-size:11px">${esc(fmtY(o.p90[n - 1]))}</text><text x="${f(ex + 10)}" y="${f(Y(o.p10[n - 1]) + 4)}" style="font-size:11px">${esc(fmtY(o.p10[n - 1]))}</text>`;
    body += `<line class="xh" x1="0" x2="0" y1="${m.t}" y2="${m.t + fr.ih}" style="stroke:var(--ink-3);display:none" stroke-width="1"/><circle class="xd" data-k="0" r="5" style="fill:var(--c1);stroke:var(--surface);display:none" stroke-width="2"/>`;
    const hover = {
      w, h, xs: o.years.map((_, i) => +f(X(i))), ys: [o.p50.map((v) => +f(Y(v)))],
      rows: o.years.map((yr, i) => `<div class="tn">${yr === 0 ? 'Today' : 'After ' + yr + (yr === 1 ? ' year' : ' years')}</div>`
        + `<div class="tr"><span><span class="key" style="background:var(--c1);height:3px"></span><span class="tn">Typical</span></span><span class="tv">${esc(fmt(o.p50[i]))}</span></div>`
        + `<div class="tr"><span class="tn">Good case (90th)</span><span class="tv">${esc(fmt(o.p90[i]))}</span></div>`
        + `<div class="tr"><span class="tn">Poor case (10th)</span><span class="tv">${esc(fmt(o.p10[i]))}</span></div>`
        + (o.invested ? `<div class="tr"><span class="tn">You put in</span><span class="tv">${esc(fmt(o.invested[i]))}</span></div>` : '')),
    };
    return `<div class="chart" data-hover="${esc(JSON.stringify(hover))}" role="img" aria-label="${esc(o.label || 'Projection fan chart')}"><svg viewBox="0 0 ${w} ${h}">${body}<rect class="hit" x="${m.l}" y="${m.t}" width="${iw}" height="${fr.ih}" fill="transparent"/></svg></div>`;
  };

  /* ───────── stacked columns (bars ≤ 24px, 4px rounded top, 2px gaps) ───────── */
  CH.stackedCols = function (o) {
    const w = 760, h = 260, m = { l: 62, r: 12, t: 12, b: 30 }, n = o.labels.length, fmt = o.fmt;
    const totals = o.labels.map((_, i) => U.sum(o.series.map((s) => s.values[i] || 0)));
    const fr = frame(w, h, m, Math.max(...totals) * 1.05, o.fmtY || fmt, []);
    const iw = w - m.l - m.r, slot = iw / n, bw = Math.min(24, slot * 0.7);
    let body = fr.g;
    o.labels.forEach((lab, i) => {
      const x = m.l + slot * i + (slot - bw) / 2;
      let acc = 0;
      const tip = esc(`<div class="tn">${esc(lab)}</div>` + o.series.map((s) => `<div class="tr"><span><span class="key" style="background:${s.color}"></span><span class="tn">${esc(s.name)}</span></span><span class="tv">${esc(fmt(s.values[i] || 0))}</span></div>`).join(''));
      o.series.forEach((s, k) => {
        const v = s.values[i] || 0; if (v <= 0) return;
        const y1 = fr.Y(acc), y0 = fr.Y(acc + v); const hgt = Math.max(0, y1 - y0 - (k > 0 ? 2 : 0));
        const top = k === o.series.length - 1 || !o.series.slice(k + 1).some((q) => (q.values[i] || 0) > 0);
        body += top ? `<path d="M${f(x)} ${f(y0 + hgt)}V${f(y0 + 4)}Q${f(x)} ${f(y0)} ${f(x + 4)} ${f(y0)}H${f(x + bw - 4)}Q${f(x + bw)} ${f(y0)} ${f(x + bw)} ${f(y0 + 4)}V${f(y0 + hgt)}Z" style="fill:${s.color}"/>` : `<rect x="${f(x)}" y="${f(y0)}" width="${f(bw)}" height="${f(hgt)}" style="fill:${s.color}"/>`;
        acc += v;
      });
      body += `<rect x="${f(m.l + slot * i)}" y="${m.t}" width="${f(slot)}" height="${f(fr.ih)}" fill="transparent" data-tt="${tip}"/>`;
      if (n <= 14 || i % Math.ceil(n / 12) === 0) body += `<text x="${f(m.l + slot * i + slot / 2)}" y="${h - 8}" text-anchor="middle">${esc(lab)}</text>`;
    });
    return `<div class="chart" role="img" aria-label="${esc(o.label || 'Stacked column chart')}"><svg viewBox="0 0 ${w} ${h}">${body}</svg></div>`;
  };

  /* ───────── hover plumbing (one global listener set) ───────── */
  const cache = new WeakMap();
  function hoverData(el) { let d = cache.get(el); if (!d) { try { d = JSON.parse(el.dataset.hover); } catch (e) { d = null; } cache.set(el, d); } return d; }
  function onMove(e) {
    const t = e.target.closest && e.target.closest('[data-tt]');
    const ch = e.target.closest && e.target.closest('.chart[data-hover]');
    if (ch) {
      const d = hoverData(ch); if (!d) return;
      const svg = ch.querySelector('svg'), r = svg.getBoundingClientRect(), s = r.width / d.w;
      const px = (e.clientX - r.left) / s;
      let best = 0, bd = Infinity;
      for (let i = 0; i < d.xs.length; i++) { const dd = Math.abs(d.xs[i] - px); if (dd < bd) { bd = dd; best = i; } }
      const xh = svg.querySelector('.xh');
      xh.setAttribute('x1', d.xs[best]); xh.setAttribute('x2', d.xs[best]); xh.style.display = '';
      svg.querySelectorAll('.xd').forEach((c) => { const k = +c.dataset.k; c.setAttribute('cx', d.xs[best]); c.setAttribute('cy', d.ys[k][best]); c.style.display = ''; });
      UI.tt.show(d.rows[best], e.clientX, e.clientY);
      return;
    }
    if (t) { UI.tt.show(t.dataset.tt, e.clientX, e.clientY); if (t.classList.contains('seg-h')) t.parentNode.querySelectorAll('.seg-h').forEach((x) => x.classList.toggle('dim', x !== t)); return; }
    UI.tt.hide();
  }
  function onLeave(e) {
    const ch = e.target.closest && e.target.closest('.chart');
    if (ch) {
      UI.tt.hide();
      ch.querySelectorAll('.xh,.xd').forEach((x) => { x.style.display = 'none'; });
      ch.querySelectorAll('.seg-h.dim').forEach((x) => x.classList.remove('dim'));
    }
  }
  document.addEventListener('pointermove', onMove);
  document.addEventListener('pointerout', (e) => { if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('.chart')) onLeave(e); });
})((window.Meridian = window.Meridian || {}));
