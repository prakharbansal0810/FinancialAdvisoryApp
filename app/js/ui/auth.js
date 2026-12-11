/* Meridian · sign up / sign in. Local accounts only: see core/account.js for what that does and does not mean. */
(function (M) {
  'use strict';
  const U = M.util, UI = M.ui, A = M.account;
  const ic = UI.icon, esc = U.esc, V = (M.views = M.views || {});

  const top = (right) => `<div class="w-top"><a class="brand" href="#/welcome" style="padding:0">${UI.logoMark(32)}<span>Meridian</span></a><div class="row"><button class="icon-btn" data-theme-toggle aria-label="Toggle theme">${ic('moon')}</button>${right || ''}</div></div>`;
  const field = (id, label, o) => { o = o || {}; return `<label class="stack gap8"><span class="small bold">${label}</span><div class="input"><input id="${id}" name="${id}" type="${o.type || 'text'}" autocomplete="${o.ac || 'off'}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.req ? 'required' : ''}></div>${o.help ? `<span class="tiny faint">${o.help}</span>` : ''}</label>`; };
  const err = (root, msg) => { const e = root.querySelector('[data-err]'); e.textContent = msg || ''; e.hidden = !msg; };
  const busy = (btn, on, label) => { btn.disabled = on; btn.innerHTML = on ? 'Please wait…' : label; };

  V.signup = {
    full: true,
    title: 'Create account',
    render() {
      return `<div class="welcome">${top(`<a class="btn line" href="#/signin">Sign in</a>`)}
        <div class="auth"><form class="card auth-card" data-form novalidate>
          <span class="badge brand">${ic('lock', 'tiny')} Stays on this device</span>
          <h1 class="mt16" style="font-size:30px">Create your free account</h1>
          <p class="muted mt8">Then a 3-minute questionnaire builds your plan.</p>
          <div class="stack gap16 mt24">
            ${field('name', 'Your name', { ac: 'name', ph: 'e.g. Asha Verma', req: 1 })}
            ${field('email', 'Email', { type: 'email', ac: 'email', ph: 'you@example.com', req: 1, help: 'Never emailed. Identifies your account on this device.' })}
            ${A.hasPasscode ? field('pass', 'Passcode (optional)', { type: 'password', ac: 'new-password', help: '6+ characters. Can’t be recovered if forgotten.' }) : ''}
          </div>
          <div class="pill-note warn mt16" data-err hidden></div>
          <button class="btn primary lg mt24" type="submit" style="width:100%" data-submit>Create account ${ic('arrowR')}</button>
          <div class="row between mt16 small"><span class="muted">Have an account? <a class="link" href="#/signin">Sign in</a></span><button type="button" class="link" data-guest>Continue as guest</button></div>
          <p class="tiny faint mt24">No server: data stays in this browser. Use <b>Profile → Export backup</b> to keep a copy.</p>
        </form></div></div>`;
    },
    mount(root) {
      const form = root.querySelector('[data-form]'), btn = root.querySelector('[data-submit]'), label = btn.innerHTML;
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); err(root, '');
        busy(btn, true, label);
        try {
          await A.create({ name: form.name.value, email: form.email.value, pass: form.pass ? form.pass.value : '' });
          M.rehydrate(); M.go('#/start/0');
        } catch (ex) { err(root, ex.message); busy(btn, false, label); }
      });
      root.querySelector('[data-guest]').addEventListener('click', () => { if (!A.session()) A.startGuest(); M.rehydrate(); M.go(M.state.onboarded ? '#/' : '#/start/0'); });
      setTimeout(() => form.name.focus(), 50);
    },
  };

  V.signin = {
    full: true,
    title: 'Sign in',
    render() {
      const list = A.list();
      const body = list.length
        ? `<div class="stack gap8 mt24">${list.map((a) => `<div><button class="item acct" data-acct="${esc(a.id)}" style="width:100%;text-align:left;cursor:pointer;align-items:center">${UI.logo(a.name, a.id)}<div class="grow"><div class="t">${esc(a.name)}</div><div class="tiny faint">${esc(a.email)}${a.hash ? ' · passcode' : ''}</div></div>${ic('chevR')}</button>
            <form class="row mt8" data-pass="${esc(a.id)}" hidden style="gap:8px"><div class="input grow"><input type="password" autocomplete="current-password" placeholder="Passcode" aria-label="Passcode for ${esc(a.name)}"></div><button class="btn primary" type="submit">Unlock</button></form></div>`).join('')}</div>`
        : `<div class="empty small mt24">No accounts on this device yet.</div>`;
      return `<div class="welcome">${top(`<a class="btn primary" href="#/signup">Create account</a>`)}
        <div class="auth"><div class="card auth-card">
          <span class="badge brand">${ic('lock', 'tiny')} Stays on this device</span>
          <h1 class="mt16" style="font-size:30px">Welcome back</h1>
          <p class="muted mt8">Choose your account.</p>${body}
          <div class="pill-note warn mt16" data-err hidden></div>
          <div class="row between mt24 small"><span class="muted">New here? <a class="link" href="#/signup">Create an account</a></span><button class="link" data-guest>Continue as guest</button></div>
        </div></div></div>`;
    },
    mount(root) {
      const open = async (id, pass) => {
        err(root, '');
        try { await A.signIn(id, pass); M.rehydrate(); M.go(M.state.onboarded ? '#/' : '#/start/0'); } catch (ex) { err(root, ex.message); }
      };
      UI.on(root, 'click', '[data-acct]', (e, el) => {
        const id = el.dataset.acct, acc = A.list().find((a) => a.id === id);
        if (acc && acc.hash) { root.querySelectorAll('[data-pass]').forEach((f) => { f.hidden = f.dataset.pass !== id; }); const f = root.querySelector(`[data-pass="${id}"] input`); f && f.focus(); } else open(id, '');
      });
      root.addEventListener('submit', (e) => { const f = e.target.closest('[data-pass]'); if (!f) return; e.preventDefault(); open(f.dataset.pass, f.querySelector('input').value); });
      const g = root.querySelector('[data-guest]');
      g.addEventListener('click', () => { A.startGuest(); M.rehydrate(); M.go(M.state.onboarded ? '#/' : '#/start/0'); });
    },
  };
})((window.Meridian = window.Meridian || {}));
