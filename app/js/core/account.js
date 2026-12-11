/* Meridian · accounts. There is NO server: accounts live in this browser only (localStorage).
 * They let several people share one device, each with their own plan, and an optional passcode
 * (PBKDF2-hashed) keeps casual visitors out. It is not encryption and cannot be recovered if forgotten. */
(function (M) {
  'use strict';
  const U = M.util;
  const A = (M.account = {});
  const ACC = 'meridian.accounts', SES = 'meridian.session', GUEST_KEY = 'meridian.v1', userKey = (id) => 'meridian.u.' + id;
  const rd = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  const subtle = typeof crypto !== 'undefined' && crypto.subtle && crypto.getRandomValues ? crypto.subtle : null;
  A.hasPasscode = !!subtle;

  const hex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  const unhex = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
  async function hash(pass, saltHex) {
    const key = await subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
    return hex(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltHex), iterations: 150000 }, key, 256));
  }

  A.list = () => rd(ACC, []);
  A.session = () => rd(SES, null); // { id } | { guest: true } | null
  A.current = () => { const s = A.session(); return s && s.id ? A.list().find((a) => a.id === s.id) || null : null; };
  A.isGuest = () => { const s = A.session(); return !!(s && s.guest); };
  A.dataKey = () => { const s = A.session(); return !s ? null : s.guest ? GUEST_KEY : userKey(s.id); };
  A.init = () => { const k = A.dataKey(); U.useKey(k); return !!k; };

  A.startGuest = () => { wr(SES, { guest: true }); U.useKey(GUEST_KEY); };
  A.signOut = () => { try { localStorage.removeItem(SES); } catch (e) { /* ignore */ } U.useKey(null); };

  A.create = async function (o) {
    const name = (o.name || '').trim(), email = (o.email || '').trim().toLowerCase(), pass = o.pass || '';
    if (name.length < 2) throw new Error('Please enter your name.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Please enter a valid email address.');
    if (A.list().some((a) => a.email === email)) throw new Error('An account with this email already exists on this device. Try signing in.');
    if (pass && pass.length < 6) throw new Error('A passcode needs at least 6 characters (or leave it blank).');
    const acc = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, email, created: new Date().toISOString() };
    if (pass) {
      if (!subtle) throw new Error('This browser can’t protect a passcode when the app is opened as a file. Serve it with “python3 -m http.server” or leave the passcode blank.');
      acc.salt = hex(crypto.getRandomValues(new Uint8Array(16)));
      acc.hash = await hash(pass, acc.salt);
    }
    // someone who tried the app as a guest keeps their plan
    const s = A.session();
    if (s && s.guest) { const g = localStorage.getItem(GUEST_KEY); if (g) { try { localStorage.setItem(userKey(acc.id), g); localStorage.removeItem(GUEST_KEY); } catch (e) { /* ignore */ } } }
    wr(ACC, A.list().concat(acc));
    wr(SES, { id: acc.id }); U.useKey(userKey(acc.id));
    return acc;
  };

  A.verify = async function (id, pass) {
    const acc = A.list().find((a) => a.id === id);
    if (!acc) throw new Error('Account not found.');
    if (acc.hash) { if (!subtle) throw new Error('Passcodes need a secure page (http://localhost or https).'); if ((await hash(pass || '', acc.salt)) !== acc.hash) throw new Error('That passcode isn’t right.'); }
    return acc;
  };
  A.signIn = async function (id, pass) { const acc = await A.verify(id, pass); wr(SES, { id: acc.id }); U.useKey(userKey(acc.id)); return acc; };

  A.update = function (patch) {
    const cur = A.current(); if (!cur) return null;
    const list = A.list().map((a) => (a.id === cur.id ? Object.assign({}, a, patch) : a));
    wr(ACC, list); return list.find((a) => a.id === cur.id);
  };
  A.setPasscode = async function (pass) {
    if (!pass) return A.update({ salt: undefined, hash: undefined });
    if (pass.length < 6) throw new Error('A passcode needs at least 6 characters.');
    if (!subtle) throw new Error('Passcodes need a secure page (http://localhost or https).');
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    return A.update({ salt, hash: await hash(pass, salt) });
  };
  A.removeCurrent = function () {
    const cur = A.current(); if (!cur) return;
    wr(ACC, A.list().filter((a) => a.id !== cur.id));
    try { localStorage.removeItem(userKey(cur.id)); } catch (e) { /* ignore */ }
    A.signOut();
  };
  A.eraseAll = function () {
    try { Object.keys(localStorage).filter((k) => k.indexOf('meridian.') === 0).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* ignore */ }
    U.useKey(null);
  };
  A.firstName = () => { const c = A.current(); return c ? c.name.split(/\s+/)[0] : ''; };
})((window.Meridian = window.Meridian || {}));
