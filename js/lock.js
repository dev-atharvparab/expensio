/* Expensio app lock: digit PIN (PBKDF2-hashed) plus optional fingerprint / face via WebAuthn.
   This is a privacy screen for your own device. The data itself is not encrypted. */
(() => {
'use strict';
const LK = 'expensio-lock';
const MAX_FAILS = 5, COOLDOWN = 30000;
const el = document.getElementById('lock');
const root = document.documentElement;

let cfg = (() => { try { return JSON.parse(localStorage.getItem(LK)) || {}; } catch (e) { return {}; } })();
const store = () => { try { localStorage.setItem(LK, JSON.stringify(cfg)); } catch (e) {} };
const enabled = () => !!cfg.hash;
let bioOK = false, hiddenAt = 0, timer = null;

/* ---------- crypto ---------- */
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const unhex = h => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const ub64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
async function derive(pin, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256'}, k, 256));
}
const checkPin = async pin => (await derive(pin, unhex(cfg.salt))) === cfg.hash;
async function savePin(pin, len) { const salt = rnd(16); cfg.salt = hex(salt); cfg.hash = await derive(pin, salt); cfg.len = len; cfg.after = cfg.after ?? 1; delete cfg.skipped; store(); }

/* ---------- fingerprint (WebAuthn platform authenticator) ---------- */
async function bioAvailable() {
  try { return !!(window.isSecureContext && window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) { return false; }
}
async function bioEnroll() {
  const cred = await navigator.credentials.create({publicKey: {
    challenge: rnd(32), rp: {name: 'Expensio'},
    user: {id: rnd(16), name: 'expensio', displayName: 'Expensio'},
    pubKeyCredParams: [{type: 'public-key', alg: -7}, {type: 'public-key', alg: -257}],
    authenticatorSelection: {authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged'},
    timeout: 60000, attestation: 'none'}});
  cfg.cred = b64u(cred.rawId); store();
}
async function bioVerify() {
  const a = await navigator.credentials.get({publicKey: {
    challenge: rnd(32), userVerification: 'required', timeout: 60000,
    allowCredentials: [{type: 'public-key', id: ub64u(cfg.cred), transports: ['internal', 'hybrid']}]}});
  // byte 32 of authenticatorData holds the flags; 0x04 = the user was verified (fingerprint, face or device PIN)
  return !!(a && (new Uint8Array(a.response.authenticatorData)[32] & 0x04));
}

/* ---------- screen ---------- */
const FP = `<svg class="fp" viewBox="0 0 24 24"><path d="M12 10.5a1.5 1.5 0 0 0-1.5 1.5c0 2.6-.5 4.6-1.6 6.4M13.5 12c0 3.1-.6 5.5-1.7 7.6M8.3 9.3A4.5 4.5 0 0 1 16.5 12c0 1.6-.1 3-.4 4.4M7 15.6c.3-1.2.5-2.4.5-3.6 0-.7.1-1.3.4-1.9M5.1 7.3A8.5 8.5 0 0 1 20.5 12c0 .8 0 1.6-.1 2.4M3.6 15.2c.3-1 .4-2.1.4-3.2 0-1.3.3-2.5.8-3.6M9.4 3.9a8.6 8.6 0 0 1 6.2.4"/></svg>`;
const LOCK = `<svg class="padlock" viewBox="0 0 48 48"><path class="shackle" d="M15 21v-6a9 9 0 0 1 18 0v6"/><rect x="9" y="21" width="30" height="22" rx="7"/><circle class="kh" cx="24" cy="31" r="2.6"/><path class="kh" d="M24 33v4"/></svg>`;
const BACK = `<svg viewBox="0 0 24 24"><path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1zM17 9.5l-5 5M12 9.5l5 5"/></svg>`;

let st = {};
function reset(o) { st = Object.assign({step: 'unlock', pin: '', first: '', len: cfg.len || 4, msg: '', onDone: null, cancel: false, busy: false, fails: st.fails || 0, until: st.until || 0}, o); }

function show() {
  clearTimeout(timer);
  root.classList.add('locked');
  el.classList.remove('out'); el.classList.add('on');
  el.setAttribute('aria-hidden', 'false');
}
function hide() {
  root.classList.remove('locked');
  el.classList.add('out'); el.setAttribute('aria-hidden', 'true');
  timer = setTimeout(() => { el.classList.remove('on', 'out'); el.innerHTML = ''; }, 480);
  document.dispatchEvent(new CustomEvent('money-lock-change'));
}

const dots = () => `<div class="dots" id="ldots">${Array.from({length: st.len}, (_, i) => `<i class="${i < st.pin.length ? 'f' : ''}"></i>`).join('')}</div>`;
const pad = left => `<div class="keys">${[1,2,3,4,5,6,7,8,9].map(n => `<button data-k="${n}">${n}</button>`).join('')}
  ${left || '<span></span>'}<button data-k="0">0</button><button class="k-ghost" data-k="del" aria-label="Delete">${BACK}</button></div>`;

function render() {
  const s = st.step;
  const head = (t, sub) => `<div class="l-icon">${LOCK}</div><h2>${t}</h2><p class="l-sub" id="lsub">${st.msg || sub}</p>`;
  let h = '';
  if (s === 'intro') h = `<div class="l-icon big">${LOCK}</div><h2>Keep your money private</h2>
      <p class="l-sub">Set a PIN${bioOK ? ' and use your fingerprint' : ''} so only you can open the app.</p>
      <div class="l-actions"><button class="btn primary block" data-a="start">Set up lock</button><button class="btn ghost block" data-a="skip">Not now</button></div>`;
  else if (s === 'new' || s === 'confirm') h = head(s === 'new' ? 'Create a PIN' : 'Confirm your PIN', s === 'new' ? `Choose ${st.len} digits` : 'Enter it once more')
      + dots() + pad() + `<div class="l-links">${s === 'new' ? `<button class="link" data-a="len">Use ${st.len === 4 ? 6 : 4} digits instead</button>` : `<button class="link" data-a="restart">Start again</button>`}${st.cancel ? '<button class="link" data-a="cancel">Cancel</button>' : ''}</div>`;
  else if (s === 'unlock' || s === 'verify') h = head(s === 'unlock' ? 'Welcome back' : (st.title || 'Enter your PIN'), cfg.cred && s === 'unlock' ? 'Touch the sensor or enter your PIN' : 'Enter your PIN')
      + dots() + pad(cfg.cred ? `<button class="k-ghost k-bio" data-a="bio" aria-label="Use fingerprint">${FP}</button>` : '')
      + `<div class="l-links">${s === 'unlock' ? '<button class="link" data-a="forgot">Forgot PIN?</button>' : ''}${st.cancel ? '<button class="link" data-a="cancel">Cancel</button>' : ''}</div>`;
  else if (s === 'bio') h = `<div class="l-icon big bio-pulse">${FP}</div><h2>Unlock with fingerprint?</h2>
      <p class="l-sub" id="lsub">${st.msg || 'Faster than typing your PIN. Your PIN still works as a backup.'}</p>
      <div class="l-actions"><button class="btn primary block" data-a="enroll">Use fingerprint</button><button class="btn ghost block" data-a="nobio">Not now</button></div>`;
  else if (s === 'done') h = `<div class="l-icon big done"><svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="20"/><path d="M15 24.5l6 6 12-13"/></svg></div><h2>You're all set</h2>
      <p class="l-sub">${cfg.cred ? 'Fingerprint and PIN are on.' : 'Your PIN is on.'}</p>`;
  else if (s === 'forgot') h = `<div class="l-icon">${LOCK}</div><h2>Forgot your PIN?</h2>
      <p class="l-sub">${cfg.cred ? 'Use your fingerprint to set a new PIN.' : 'There is no way to recover a PIN. You can erase this app\'s data on this device and start again. Restore a backup afterwards if you have one.'}</p>
      <div class="l-actions">${cfg.cred ? '<button class="btn primary block" data-a="bioreset">Use fingerprint</button>' : '<button class="btn danger block" data-a="wipe">Erase data and reset</button>'}<button class="btn ghost block" data-a="back">Back</button></div>`;
  el.innerHTML = `<div class="l-in step-${s}">${h}</div>`;
  cool();
}

function setMsg(m, cls) { st.msg = m; const p = document.getElementById('lsub'); if (p) { p.textContent = m; p.className = 'l-sub ' + (cls || ''); } }
function paint() { const d = document.getElementById('ldots'); if (d) [...d.children].forEach((x, i) => x.classList.toggle('f', i < st.pin.length)); }

function cool() {
  const left = st.until - Date.now();
  if (left <= 0) return;
  setMsg(`Too many tries. Wait ${Math.ceil(left / 1000)}s`, 'neg');
  clearTimeout(st._ct); st._ct = setTimeout(() => { if (Date.now() >= st.until) { st.msg = ''; setMsg(st.step === 'unlock' ? 'Enter your PIN' : 'Enter your PIN'); } else cool(); }, 1000);
}

function shake(m) {
  const d = document.getElementById('ldots'); if (!d) return;
  d.classList.remove('bad'); void d.offsetWidth; d.classList.add('bad');
  if (navigator.vibrate) navigator.vibrate([40, 40, 40]);
  setMsg(m, 'neg');
  setTimeout(() => { st.pin = ''; paint(); d.classList.remove('bad'); }, 520);
}

function success() {
  const d = document.getElementById('ldots'); if (d) d.classList.add('ok');
  el.querySelector('.l-icon')?.classList.add('open');
  if (navigator.vibrate) navigator.vibrate(18);
  st.fails = 0;
  const cb = st.onDone;
  setTimeout(() => { hide(); cb && cb(); }, 380);
}

async function key(k) {
  if (st.busy || Date.now() < st.until) return;
  if (!['new', 'confirm', 'unlock', 'verify'].includes(st.step)) return;
  if (k === 'del') { st.pin = st.pin.slice(0, -1); paint(); return; }
  if (st.pin.length >= st.len) return;
  st.pin += k; paint();
  if (st.pin.length < st.len) return;
  const pin = st.pin;
  if (st.step === 'new') {
    if (/^(\d)\1+$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) return shake('Too easy to guess. Try another');
    setTimeout(() => { st.first = pin; st.pin = ''; st.msg = ''; st.step = 'confirm'; render(); }, 160);
    return;
  }
  if (st.step === 'confirm') {
    if (pin !== st.first) { shake("PINs didn't match"); setTimeout(() => { st.step = 'new'; st.first = ''; st.msg = ''; render(); }, 900); return; }
    st.busy = true; await savePin(pin, st.len); st.busy = false;
    const d = document.getElementById('ldots'); d && d.classList.add('ok');
    setTimeout(() => { st.msg = ''; st.step = bioOK && !cfg.cred ? 'bio' : 'done'; render(); if (st.step === 'done') finish(); }, 420);
    return;
  }
  st.busy = true;
  const ok = await checkPin(pin).catch(() => false);
  st.busy = false;
  if (ok) return success();
  st.fails++;
  if (st.fails >= MAX_FAILS) { st.fails = 0; st.until = Date.now() + COOLDOWN; shake('Wrong PIN'); setTimeout(cool, 560); }
  else shake(`Wrong PIN. ${MAX_FAILS - st.fails} ${MAX_FAILS - st.fails === 1 ? 'try' : 'tries'} left`);
}

function finish() { const cb = st.onDone; setTimeout(() => { hide(); cb && cb(); }, 1100); }

async function tryBio(auto) {
  if (!cfg.cred || st.bioBusy) return;
  st.bioBusy = true;
  const b = el.querySelector('.k-bio'); b && b.classList.add('wait');
  try { if (await bioVerify()) { st.bioBusy = false; return success(); } }
  catch (e) { if (!auto) setMsg(e && e.name === 'NotAllowedError' ? 'Fingerprint cancelled. Use your PIN' : 'Fingerprint not available. Use your PIN'); }
  st.bioBusy = false; b && b.classList.remove('wait');
}

el.addEventListener('click', async e => {
  const k = e.target.closest('[data-k]'); if (k) { k.classList.remove('hit'); void k.offsetWidth; k.classList.add('hit'); return key(k.dataset.k); }
  const a = e.target.closest('[data-a]'); if (!a) return;
  const act = a.dataset.a;
  if (act === 'start') { st.step = 'new'; st.msg = ''; render(); }
  if (act === 'skip') { cfg.skipped = true; store(); hide(); }
  if (act === 'len') { st.len = st.len === 4 ? 6 : 4; st.pin = ''; st.msg = ''; render(); }
  if (act === 'restart') { st.step = 'new'; st.pin = ''; st.first = ''; st.msg = ''; render(); }
  if (act === 'cancel') { st.onDone = null; hide(); }
  if (act === 'bio') tryBio(false);
  if (act === 'enroll') {
    a.disabled = true;
    try { await bioEnroll(); st.step = 'done'; render(); finish(); }
    catch (err) { a.disabled = false; setMsg(err && err.name === 'NotAllowedError' ? 'Cancelled. Try again or choose Not now' : 'Could not set up fingerprint on this device', 'neg'); }
  }
  if (act === 'nobio') { st.step = 'done'; render(); finish(); }
  if (act === 'forgot') { st.step = 'forgot'; render(); }
  if (act === 'back') { st.step = 'unlock'; st.msg = ''; render(); }
  if (act === 'bioreset') {
    try { if (await bioVerify()) { reset({step: 'new', onDone: null}); render(); } } catch (err) { setMsg('Fingerprint cancelled', 'neg'); }
  }
  if (act === 'wipe') {
    if (!a.dataset.sure) { a.dataset.sure = 1; a.textContent = 'Tap again to erase everything'; return; }
    localStorage.removeItem('expensio-v5'); localStorage.removeItem(LK); location.reload();
  }
});

// Physical keyboard on desktop; swallow app shortcuts while locked.
document.addEventListener('keydown', e => {
  if (!el.classList.contains('on') || el.classList.contains('out')) return;
  if (/^\d$/.test(e.key)) key(e.key);
  else if (e.key === 'Backspace') key('del');
  else if (e.key === 'Escape' && st.cancel) { st.onDone = null; hide(); }
  else if (e.key === 'Enter' && st.step === 'intro') el.querySelector('[data-a=start]')?.click();
  else return;
  e.preventDefault(); e.stopImmediatePropagation();
}, true);

/* ---------- auto-lock ---------- */
function lockNow() {
  if (!enabled()) return;
  if (root.classList.contains('locked') && st.step === 'unlock') return;
  reset({step: 'unlock'}); show(); render();
  setTimeout(() => tryBio(true), 400);
}
document.addEventListener('visibilitychange', () => {
  if (!enabled()) return;
  if (document.hidden) { hiddenAt = Date.now(); if (!cfg.after) lockNow(); }
  else if (hiddenAt && Date.now() - hiddenAt >= (cfg.after || 0) * 60000) lockNow();
});

/* ---------- API for Settings ---------- */
function flow(o) { reset(o); show(); render(); }
window.MoneyLock = {
  enabled, get bio() { return bioOK; }, get fingerprint() { return !!cfg.cred; },
  get len() { return cfg.len || 4; }, get after() { return cfg.after ?? 1; },
  lockNow,
  intro() { if (!enabled() && !cfg.skipped && window.crypto && crypto.subtle) flow({step: 'intro'}); },
  setup(done) { flow({step: 'new', cancel: true, len: 4, onDone: done}); },
  verify(title, done) { if (!enabled()) return done(); flow({step: 'verify', title, cancel: true, onDone: done}); },
  changePin(done) { this.verify('Enter your current PIN', () => setTimeout(() => flow({step: 'new', cancel: true, len: cfg.len || 4, onDone: done}), 500)); },
  disable(done) { this.verify('Enter your PIN to turn off the lock', () => { cfg = {skipped: true}; store(); done && done(); }); },
  async setFingerprint(on) {
    if (on) { await bioEnroll(); } else { delete cfg.cred; store(); }
  },
  setAfter(m) { cfg.after = m; store(); }
};

/* ---------- boot ---------- */
(async () => {
  if (enabled()) lockNow();
  bioOK = await bioAvailable();
  if (!enabled() && !cfg.skipped && window.crypto && crypto.subtle && localStorage.getItem('expensio-ob')) { reset({step: 'intro'}); show(); render(); }
  else if (!enabled()) root.classList.remove('locked'); // nothing to lock (or no secure context): never leave the app hidden
  document.dispatchEvent(new CustomEvent('money-lock-change'));
})();
})();
