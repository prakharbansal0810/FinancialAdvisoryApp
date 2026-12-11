/* Meridian · UI core: icons, tooltips, drawer, toast, delegation helpers */
(function (M) {
  'use strict';
  const U = M.util, C = M.cfg;
  const UI = (M.ui = M.ui || {});

  /* ───────── icons (24px grid, 1.75 stroke) ───────── */
  const P = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
    pie: '<circle cx="12" cy="12" r="9"/><path d="M12 3v9l7.8 4.5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.6-3.6 3.6-5.5 7.5-5.5s6.9 1.9 7.5 5.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
    star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8z"/>',
    arrowR: '<path d="M5 12h14M13 6l6 6-6 6"/>', arrowL: '<path d="M19 12H5M11 6l-6 6 6 6"/>', arrowUR: '<path d="M7 17 17 7M8.5 7H17v8.5"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.2"/>',
    shield: '<path d="M12 3 4.5 6v6c0 4.6 3.1 7.6 7.5 9 4.4-1.4 7.5-4.4 7.5-9V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    coins: '<circle cx="9" cy="9" r="6"/><path d="M15.5 9.5A6 6 0 1 1 9.5 20"/><path d="M9 6.5v5M7.5 8H10"/>',
    sunset: '<path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 4v3M4.9 8.9l1.7 1.7M19.1 8.9l-1.7 1.7"/>',
    cap: '<path d="m2.5 9 9.5-4.5L21.5 9 12 13.5z"/><path d="M6 11.5v4.3c0 1.3 2.7 2.7 6 2.7s6-1.4 6-2.7v-4.3M21.5 9v5.5"/>',
    download: '<path d="M12 4v11M7.5 11 12 15.5 16.5 11M5 20h14"/>', upload: '<path d="M12 15V4M7.5 8 12 3.5 16.5 8M5 20h14"/>',
    print: '<path d="M7 9V3.5h10V9M7 17.5H4.5V9h15v8.5H17"/><rect x="7" y="14" width="10" height="6.5" rx="1"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4"/>',
    chevD: '<path d="m6 9 6 6 6-6"/>', chevR: '<path d="m9 6 6 6-6 6"/>', chevL: '<path d="m15 6-6 6 6 6"/>', chevU: '<path d="m6 15 6-6 6 6"/>',
    filter: '<path d="M4 5h16l-6.2 7.7V19l-3.6-1.8v-4.5z"/>',
    alert: '<path d="M12 3.5 21.5 20h-19z"/><path d="M12 10v4.5M12 17.2v.2"/>',
    calc: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>',
    wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="3.5" y="8" width="17" height="11.5" rx="2.5"/><path d="M16 13.8h.01"/>',
    scale: '<path d="M12 4v16M7 20h10M5 8l7-2 7 2M5 8l-2.5 6a3 3 0 0 0 5 0zM19 8l-2.5 6a3 3 0 0 0 5 0z"/>',
    bolt: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
    bank: '<path d="M3 9.5 12 4l9 5.5M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20.5h18"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    trash: '<path d="M4 7h16M10 7V4.5h4V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.7 2.8 4 5.8 4 9s-1.3 6.2-4 9c-2.7-2.8-4-5.8-4-9s1.3-6.2 4-9z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    layers: '<path d="m12 3.5 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    flame: '<path d="M12 21c-3.9 0-6.5-2.7-6.5-6.2 0-3.3 2.6-5 3.5-8.3 1.7 1 3 2.600 3.200 4.500C13.400 10 14.800 8.200 14.700 5.500c2.300 2 3.800 5 3.800 8.500 0 4.200-2.700 7-6.500 7z"/>',
    compare: '<path d="M8 4v16M16 4v16M4 8h8M12 16h8"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    cube: '<path d="m12 3 8.5 4.5v9L12 21l-8.5-4.5v-9z"/><path d="M12 12 3.800 7.700M12 12l8.200-4.300M12 12v9"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 4.500v5M6 14.500v5"/>',
    wand: '<path d="m4 20 11-11"/><path d="m14 5 1-2 1 2 2 1-2 1-1 2-1-2-2-1zM19 12l.7-1.400.7 1.400 1.400.7-1.400.7-.7 1.400-.7-1.400L17.600 12.700z"/>',
    news: '<rect x="4" y="4.500" width="16" height="15" rx="2.500"/><path d="M8 9h8M8 13h8M8 16.500h4"/>',
    logout: '<path d="M14 4h4.500A1.500 1.500 0 0 1 20 5.500v13a1.500 1.500 0 0 1-1.500 1.500H14M10 8l-4 4 4 4M6 12h10"/>',
    file: '<path d="M6.500 3.500h7l4.500 4.500v12.500h-11.500z"/><path d="M13.500 3.500V8H18"/>',
  };
  UI.icon = (name, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || P.info}</svg>`;
  UI.hasIcon = (n) => !!P[n];

  UI.logoMark = (size) => `<svg width="${size || 30}" height="${size || 30}" viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6366f1"/><stop offset="1" stop-color="#8b5cf6"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#lg)"/><path d="M7.500 22.500 12 11l4 8 4-8 4.500 11.500" fill="none" stroke="#fff" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

  /* ───────── small builders ───────── */
  UI.tipIcon = (key) => `<span class="term-i" tabindex="0" role="note" aria-label="${U.esc(key)}: definition" data-term="${U.esc(key.toLowerCase())}">${UI.icon('info')}</span>`;
  UI.term = (text, key) => `<span class="term" tabindex="0" data-term="${U.esc((key || text).toLowerCase())}">${U.esc(text)}</span>`;
  UI.badge = (text, tone) => `<span class="badge ${tone || ''}">${text}</span>`;
  UI.fitBadge = (v) => `<span class="fit ${v >= 70 ? 'h' : v >= 55 ? 'm' : 'l'}" title="Fit score">${Math.round(v)}</span>`;
  UI.logo = (name, seed) => `<div class="logo" style="background:hsl(${U.hash(seed || name) % 360} 48% 42%)">${U.esc(U.initials(name))}</div>`;
  UI.note = (tone, icon, html) => `<div class="pill-note ${tone || ''}">${UI.icon(icon || 'info')}<div>${html}</div></div>`;
  UI.meter = (pct, tone) => `<div class="meter ${tone || ''}"><i style="width:${U.clamp(pct, 0, 100)}%"></i></div>`;
  UI.el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  UI.toneOf = (r) => (r >= 0.85 ? 'good' : r >= 0.6 ? '' : r >= 0.35 ? 'warn' : 'bad');

  /** event delegation: UI.on(root, 'click', '[data-x]', (e, el) => …) */
  UI.on = (root, type, sel, fn) => root.addEventListener(type, (e) => { const el = e.target.closest(sel); if (el && root.contains(el)) fn(e, el); });

  /* ───────── glossary popovers ───────── */
  let tip;
  function ensureTip() { if (!tip) { tip = document.createElement('div'); tip.className = 'tip-pop'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); } return tip; }
  function showTip(el) {
    const key = el.dataset.term, txt = C.GLOSSARY[key];
    if (!txt) return;
    const t = ensureTip(); t.innerHTML = `<b>${U.esc(key)}</b>${U.esc(txt)}`;
    const r = el.getBoundingClientRect(); t.classList.add('on');
    const w = t.offsetWidth, h = t.offsetHeight;
    let x = r.left + r.width / 2 - w / 2, y = r.top - h - 10;
    if (y < 8) y = r.bottom + 10;
    t.style.left = U.clamp(x, 8, window.innerWidth - w - 8) + 'px'; t.style.top = y + 'px';
  }
  const hideTip = () => tip && tip.classList.remove('on');
  document.addEventListener('mouseover', (e) => { const el = e.target.closest && e.target.closest('.term,.term-i'); if (el) showTip(el); });
  document.addEventListener('mouseout', (e) => { if (e.target.closest && e.target.closest('.term,.term-i')) hideTip(); });
  document.addEventListener('focusin', (e) => { const el = e.target.closest && e.target.closest('.term,.term-i'); if (el) showTip(el); });
  document.addEventListener('focusout', hideTip);
  document.addEventListener('click', (e) => { const el = e.target.closest && e.target.closest('.term,.term-i'); if (el) showTip(el); else hideTip(); });

  /* ───────── chart tooltip (single shared element) ───────── */
  let tt;
  UI.tt = {
    show(html, x, y) {
      if (!tt) { tt = document.createElement('div'); tt.className = 'tt'; document.body.appendChild(tt); }
      tt.innerHTML = html; tt.classList.add('on');
      const w = tt.offsetWidth, h = tt.offsetHeight;
      let left = x + 16, top = y - h - 12;
      if (left + w > window.innerWidth - 8) left = x - w - 16;
      if (top < 8) top = y + 16;
      tt.style.left = Math.max(8, left) + 'px'; tt.style.top = top + 'px';
    },
    hide() { if (tt) tt.classList.remove('on'); },
  };

  /* ───────── toast ───────── */
  let toastEl, toastT;
  UI.toast = (msg) => {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove('on'), 2400);
  };

  /* ───────── drawer & modal ───────── */
  let scrim, drawer, modal;
  function ensureOverlay() {
    if (scrim) return;
    scrim = document.createElement('div'); scrim.className = 'scrim';
    drawer = document.createElement('aside'); drawer.className = 'drawer'; drawer.setAttribute('aria-modal', 'true'); drawer.setAttribute('role', 'dialog');
    modal = document.createElement('div'); modal.className = 'modal'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true');
    document.body.append(scrim, drawer, modal);
    scrim.addEventListener('click', () => { UI.drawer.close(); UI.modal.close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { UI.drawer.close(); UI.modal.close(); } });
  }
  UI.drawer = {
    open(html, mount) { ensureOverlay(); drawer.innerHTML = html; drawer.scrollTop = 0; drawer.classList.add('on'); scrim.classList.add('on'); drawer.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', UI.drawer.close)); if (mount) mount(drawer); return drawer; },
    close() { if (!drawer) return; drawer.classList.remove('on'); if (!modal.classList.contains('on')) scrim.classList.remove('on'); },
    get el() { return drawer; },
  };
  UI.modal = {
    open(html, mount) { ensureOverlay(); modal.innerHTML = html; modal.classList.add('on'); scrim.classList.add('on'); modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', UI.modal.close)); if (mount) mount(modal); return modal; },
    close() { if (!modal) return; modal.classList.remove('on'); if (!drawer.classList.contains('on')) scrim.classList.remove('on'); },
  };

  UI.disclaimer = () => `<p class="tiny faint" style="max-width:80ch;margin-top:32px">${U.esc(C.DISCLAIMER)}</p>`;

  /** money in the active profile's currency */
  UI.m = (x, opts) => U.money(x, (M.state && M.state.profile && M.state.profile.currency) || 'USD', opts);
})((window.Meridian = window.Meridian || {}));
