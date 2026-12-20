/* Expensio v5: vanilla JS, no build step, works offline. */
(() => {
'use strict';

const VERSION = '6.0.0';
const KEY = 'expensio-v5';
const OLD_KEY = 'atharv-money-v4'; // the previous app's data. Read only, never written or deleted.
const DEFAULT_CATS = ['Food','Transport','Bills','Shopping','Health','Fun','Business','Miscellaneous'];
const CURS = [['INR','₹','en-IN','Indian rupee'],['USD','$','en-US','US dollar'],['EUR','€','en-IE','Euro'],['GBP','£','en-GB','British pound'],['JPY','¥','ja-JP','Japanese yen'],['AUD','A$','en-AU','Australian dollar'],['CAD','C$','en-CA','Canadian dollar'],['CHF','CHF ','en-CH','Swiss franc'],['CNY','CN¥','zh-CN','Chinese yuan'],['AED','AED ','en-AE','UAE dirham']];
const OB_KEY = 'expensio-ob';
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MONL = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const PERIODS = [['all','All time'],['month','This month'],['last','Last month'],['3m','3 months'],['year','This year']];
const TITLES = {home:'Home',entries:'Entries',projects:'Projects',insights:'Insights',clients:'Clients',cash:'Cash',settings:'Settings'};

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const iso = dt => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
const today = () => iso(new Date());
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const curDef = () => CURS.find(c => c[0] === (S.settings && S.settings.currency)) || CURS[0];
const sym = () => curDef()[1];
const inr = n => { const r = Math.round(Math.abs(n) * 100) / 100; return (n < 0 && r ? '−' : '') + sym() + r.toLocaleString(curDef()[2], {minimumFractionDigits: Number.isInteger(r) ? 0 : 2, maximumFractionDigits: 2}); };
const money = (n, cls = '') => `<span class="money ${cls}">${inr(n)}</span>`;
const short = n => { const a = Math.abs(n), s = sym(), z = v => v.replace(/\.0$/, ''), ind = curDef()[0] === 'INR';
  if (ind && a >= 1e5) return s + z((n / 1e5).toFixed(a >= 1e6 ? 0 : 1)) + 'L';
  if (!ind && a >= 1e6) return s + z((n / 1e6).toFixed(a >= 1e7 ? 0 : 1)) + 'M';
  return a >= 1e3 ? s + z((n / 1e3).toFixed(a >= 1e4 ? 0 : 1)) + 'k' : s + Math.round(n); };
const fd = d => { if (!d) return ''; const p = d.split('-'); return +p[2] + ' ' + MON[p[1] - 1]; };
const fdy = d => { if (!d) return ''; const p = d.split('-'); return +p[2] + ' ' + MON[p[1] - 1] + ' ' + p[0]; };
const dayLabel = d => { const t = today(); const y = iso(new Date(Date.now() - 864e5)); if (d === t) return 'Today'; if (d === y) return 'Yesterday'; const dt = parseD(d); return dt.toLocaleDateString('en', {weekday:'short'}) + ', ' + fdy(d); };
const icon = (id, cls = '') => `<svg class="i ${cls}"><use href="#i-${id}"/></svg>`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* ---------- state ---------- */
const blank = () => ({
  v: 5, entries: [], pending: [], projects: [], cats: DEFAULT_CATS.slice(),
  budgets: {},
  settings: {theme: 'auto', privacy: false, cashTarget: 2000, period: 'all', name: ''},
  meta: {created: new Date().toISOString(), source: 'new'}
});

function fromV4(o) {
  const s = blank();
  s.entries = (o.e || []).map(x => ({id: String(x.id || uid()), t: x.t, c: x.c || (x.t === 'income' ? 'Income' : 'Cash'), a: +x.a || 0, n: x.n || '', d: x.d || today(), m: x.m || 'upi'}));
  s.pending = (o.p || []).map(p => ({id: String(p.id || uid()), n: p.n || '', a: +p.a || 0, d: p.d || '', got: 0}));
  s.entries.forEach(x => { if (x.t === 'expense' && x.c && !s.cats.includes(x.c)) s.cats.push(x.c); });
  return s;
}
function normalise(s) {
  const b = blank();
  s = Object.assign(b, s);
  s.settings = Object.assign(blank().settings, s.settings || {});
  s.meta = Object.assign(blank().meta, s.meta || {});
  s.entries = (s.entries || []).filter(x => x && x.t && +x.a > 0).map(x => ({id: String(x.id || uid()), t: x.t, c: x.c || '', a: +x.a, n: x.n || '', d: x.d || today(), m: x.m || 'upi'}));
  s.pending = (s.pending || []).map(p => ({id: String(p.id || uid()), n: p.n || '', a: +p.a || 0, d: p.d || '', got: +p.got || 0}));
  s.projects = (s.projects || []).map(p => ({id: String(p.id || uid()), name: p.name || '', client: p.client || '', date: p.date || today(), due: p.due || '', fee: +p.fee || 0, status: p.status === 'done' ? 'done' : 'active', note: p.note || '',
    pays: (p.pays || []).filter(x => +x.a > 0).map(x => ({id: String(x.id || uid()), a: +x.a, d: x.d || today(), n: x.n || '', eid: x.eid || ''}))}));
  if (!Array.isArray(s.cats) || !s.cats.length) s.cats = DEFAULT_CATS.slice();
  s.entries.forEach(x => { if (x.t === 'expense' && x.c && !s.cats.includes(x.c)) s.cats.push(x.c); });
  return s;
}
function load() {
  try { const v5 = localStorage.getItem(KEY); if (v5) return normalise(JSON.parse(v5)); } catch (e) { console.warn('v5 read failed', e); }
  try {
    const v4 = localStorage.getItem(OLD_KEY);
    if (v4) { const s = fromV4(JSON.parse(v4)); s.meta.source = 'v4'; s.meta.migrated = new Date().toISOString(); return s; }
  } catch (e) { console.warn('v4 read failed', e); }
  const s = blank();
  s.meta.source = 'new'; // no personal data ships in the code: a new visitor gets an empty app
  return s;
}
let S = load();
let saveFail = false;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); saveFail = false; }
  catch (e) { if (!saveFail) toast('Could not save. Storage may be full.'); saveFail = true; }
}
save();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

/* ---------- ui state ---------- */
let TAB = 'home';
const F = {q: '', type: 'all', cat: '', m: ''};
let EXP = {from: '', to: ''};
let PF = 'active';
let installEvt = null;

/* ---------- maths ---------- */
function range(p = S.settings.period) {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth();
  if (p === 'month') return [iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))];
  if (p === 'last') return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
  if (p === '3m') return [iso(new Date(y, m - 2, 1)), iso(new Date(y, m + 1, 0))];
  if (p === 'year') return [`${y}-01-01`, `${y}-12-31`];
  return ['', '9999-12-31'];
}
const inPeriod = (l = S.entries, p) => { const [a, b] = range(p); return l.filter(x => x.d >= a && x.d <= b); };
function calc(l) {
  const cat = {}; let inc = 0, sp = 0, wd = 0, cs = 0;
  l.forEach(x => {
    if (x.t === 'income') inc += x.a;
    else if (x.t === 'withdraw') wd += x.a;
    else { sp += x.a; cat[x.c] = (cat[x.c] || 0) + x.a; if (x.m === 'cash') cs += x.a; }
  });
  return {cat, inc, sp, wd, cs, kept: inc - sp, n: l.length};
}
const owed = () => S.pending.reduce((a, b) => a + b.a, 0);
const paid = p => p.pays.reduce((a, b) => a + b.a, 0);
const bal = p => Math.max(p.fee - paid(p), 0);
const projOwed = () => S.projects.filter(p => p.status === 'active').reduce((a, p) => a + bal(p), 0);
const cashLeft = () => { const d = calc(S.entries); return d.wd - d.cs; };
const sorted = l => l.map((x, i) => ({x, i})).sort((a, b) => b.x.d > a.x.d ? 1 : b.x.d < a.x.d ? -1 : b.i - a.i).map(o => o.x);
const catColor = c => { const i = S.cats.indexOf(c); return `var(--c${(i < 0 ? 7 : i % 8) + 1})`; };
const label = x => x.t === 'withdraw' ? 'Cash withdrawal' : x.t === 'income' ? (x.n || 'Income') : x.c;
function monthKey(d) { return d.slice(0, 7); }
function lastMonths(k) {
  const out = [], n = new Date();
  for (let i = k - 1; i >= 0; i--) { const dt = new Date(n.getFullYear(), n.getMonth() - i, 1); out.push(`${dt.getFullYear()}-${pad(dt.getMonth() + 1)}`); }
  return out;
}
function periodSub() {
  const l = inPeriod(); if (!l.length) return 'No entries in this period';
  const ds = l.map(x => x.d).sort();
  const a = ds[0], b = ds[ds.length - 1];
  return `${fd(a)}${a.slice(0, 4) !== b.slice(0, 4) ? ' ' + a.slice(0, 4) : ''} to ${fdy(b)} · ${plural(l.length, 'entry').replace('entrys', 'entries')}`;
}

/* ---------- rendering pieces ---------- */
function entryRow(x, opts = {}) {
  const sign = x.t === 'expense' ? '−' : '+';
  const cls = x.t === 'income' ? 'pos' : x.t === 'withdraw' ? 'gold' : '';
  const col = x.t === 'income' ? 'var(--pos)' : x.t === 'withdraw' ? 'var(--gold)' : catColor(x.c);
  const ini = x.t === 'withdraw' ? sym().trim() : (x.t === 'income' ? '+' : (x.c || '?')[0]);
  const sub = [opts.noDate ? '' : fd(x.d), x.t === 'income' ? 'Income' : x.t === 'expense' ? x.n : x.n, x.t === 'expense' ? (x.m === 'cash' ? 'Cash' : 'UPI') : ''].filter(Boolean).map(esc).join(' · ');
  return `<div class="row tap" data-e="${esc(x.id)}" tabindex="0" role="button">
    <div class="dot" style="background:color-mix(in srgb,${col} 16%,transparent);color:${col}">${esc(ini.toUpperCase())}</div>
    <div class="mid"><div class="t">${esc(label(x))}</div><div class="s">${sub || '&nbsp;'}</div></div>
    <div class="v ${cls}"><span class="money">${sign}${inr(x.a)}</span></div></div>`;
}
function grouped(list) {
  if (!list.length) return '';
  let h = '', cur = '';
  const by = {};
  list.forEach(x => { (by[x.d] = by[x.d] || []).push(x); });
  Object.keys(by).sort().reverse().forEach(d => {
    const l = by[d], c = calc(l), net = c.inc - c.sp;
    h += `<div class="day"><span>${esc(dayLabel(d))}</span><span class="money ${net > 0 ? 'pos' : ''}">${net > 0 ? '+' : ''}${c.inc || c.sp ? inr(net) : ''}</span></div>`;
    h += l.map(x => entryRow(x, {noDate: true})).join('');
  });
  return h;
}
function bars(d, withBudget) {
  const ents = Object.entries(d.cat).filter(a => a[1] > 0).sort((a, b) => b[1] - a[1]);
  if (!ents.length) return `<div class="empty"><b>No spending</b>Nothing spent in this period.</div>`;
  const mx = Math.max(...ents.map(a => a[1]), ...(withBudget ? ents.map(([k]) => S.budgets[k] || 0) : [0]));
  return `<div class="bars">${ents.map(([k, v]) => {
    const cap = withBudget ? S.budgets[k] || 0 : 0, over = cap && v > cap;
    return `<div class="bar-row"><div class="top-line"><span><i class="sw" style="background:${catColor(k)}"></i>${esc(k)}</span><span>${money(v)}${cap ? ` <small>/ ${inr(cap)}</small>` : ''}</span></div>
      <div class="track ${over ? 'over' : ''}"><i style="width:${v / mx * 100}%;background:${catColor(k)}"></i>${cap ? `<b class="cap-mark" style="left:${Math.min(cap / mx * 100, 99.5)}%"></b>` : ''}</div></div>`;
  }).join('')}</div>`;
}
function donut(d) {
  const ents = Object.entries(d.cat).filter(a => a[1] > 0).sort((a, b) => b[1] - a[1]);
  const tot = ents.reduce((a, b) => a + b[1], 0);
  if (!tot) return `<div class="empty"><b>No spending</b>Nothing to chart yet.</div>`;
  const R = 15.9155, C = 100; let off = 0;
  const arcs = ents.map(([k, v]) => { const len = v / tot * C; const s = `<circle r="${R}" cx="21" cy="21" fill="none" stroke="${catColor(k)}" stroke-width="5.2" stroke-dasharray="${Math.max(len - .6, .1)} ${C - Math.max(len - .6, .1)}" stroke-dashoffset="${-off}"/>`; off += len; return s; }).join('');
  return `<div class="donut-wrap"><div class="donut"><svg viewBox="0 0 42 42"><circle r="${R}" cx="21" cy="21" fill="none" stroke="var(--s3)" stroke-width="5.2"/>${arcs}</svg>
    <div class="ctr"><b class="money">${short(tot)}</b><span>spent</span></div></div>
    <div class="legend rows">${ents.map(([k, v]) => `<div class="row"><i class="sw" style="width:10px;height:10px;border-radius:3px;background:${catColor(k)}"></i><div class="mid"><div class="t">${esc(k)}</div></div><div class="v">${money(v)}<small>${Math.round(v / tot * 100)}%</small></div></div>`).join('')}</div></div>`;
}
function trend(k = 6) {
  const ms = lastMonths(k), data = ms.map(m => calc(S.entries.filter(x => monthKey(x.d) === m)));
  const mx = Math.max(1, ...data.map(d => Math.max(d.inc, d.sp)));
  const W = 600, H = 220, pl = 44, pb = 26, pt = 10, cw = (W - pl) / k, bw = Math.min(22, cw / 3.2);
  const y = v => H - pb - (v / mx) * (H - pb - pt);
  const ticks = [0, .5, 1].map(t => mx * t);
  let g = ticks.map(t => `<line class="gl" x1="${pl}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text x="${pl - 8}" y="${y(t) + 4}" text-anchor="end">${short(t)}</text>`).join('');
  data.forEach((d, i) => {
    const cx = pl + cw * i + cw / 2, [yy, mm] = ms[i].split('-');
    g += `<rect x="${cx - bw - 2}" y="${y(d.inc)}" width="${bw}" height="${Math.max(H - pb - y(d.inc), 0)}" rx="4" fill="var(--pos)"><title>${MON[mm - 1]} income ${inr(d.inc)}</title></rect>`;
    g += `<rect x="${cx + 2}" y="${y(d.sp)}" width="${bw}" height="${Math.max(H - pb - y(d.sp), 0)}" rx="4" fill="var(--neg)"><title>${MON[mm - 1]} spent ${inr(d.sp)}</title></rect>`;
    g += `<text x="${cx}" y="${H - 6}" text-anchor="middle">${MON[mm - 1]}${mm === '01' ? ' ' + yy.slice(2) : ''}</text>`;
  });
  return `<svg class="chart money" viewBox="0 0 ${W} ${H}" role="img" aria-label="Income and spending by month">${g}</svg>
    <div class="legend-inline"><span><i style="background:var(--pos)"></i>Earned</span><span><i style="background:var(--neg)"></i>Spent</span></div>`;
}
function heat() {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth(), days = new Date(y, m + 1, 0).getDate();
  const first = (new Date(y, m, 1).getDay() + 6) % 7;
  const by = {}; S.entries.forEach(x => { if (x.t === 'expense' && x.d.startsWith(`${y}-${pad(m + 1)}`)) by[+x.d.slice(8)] = (by[+x.d.slice(8)] || 0) + x.a; });
  const mx = Math.max(1, ...Object.values(by));
  let h = `<div class="heat-h">${['M','T','W','T','F','S','S'].map(d => `<span>${d}</span>`).join('')}</div><div class="heat">`;
  for (let i = 0; i < first; i++) h += '<div style="visibility:hidden"></div>';
  for (let d = 1; d <= days; d++) { const v = by[d] || 0; const o = v ? .18 + .82 * (v / mx) : 0; h += `<div data-n="${d}" title="${d} ${MON[m]}: ${inr(v)}" style="${v ? `background:color-mix(in srgb,var(--neg) ${Math.round(o * 100)}%,var(--s3))` : ''}"></div>`; }
  return h + '</div>';
}

/* ---------- views ---------- */
const V = {};
V.home = () => {
  if (!S.entries.length && !S.pending.length && !S.projects.length && !S.meta.started) return `<div class="card hero welcome">
    <div class="cap">Welcome</div><div class="amt md">Your money, in one place</div>
    <p class="note">Track what you earn, spend and are owed. Everything stays private on this device.</p>
    <button class="btn primary block w-go" id="w-fresh">${icon('plus')}Start fresh</button>
    <div class="w-alt"><span>Already have data?</span><button id="w-restore">Restore backup</button><i>·</i><button id="w-csv">Import CSV</button><i>·</i><button id="w-demo">Try sample data</button></div>
    <input type="file" id="w-rf" accept=".json,application/json" hidden><input type="file" id="w-cf" accept=".csv,text/csv" hidden></div>`;
  const l = inPeriod(), d = calc(l), pct = d.inc ? Math.round(d.kept / d.inc * 100) : 0;
  const cl = cashLeft(), ow = owed() + projOwed();
  const mthIdx = new Date().getMonth();
  const thisM = calc(inPeriod(S.entries, 'month'));
  const days = S.settings.period === 'month' ? new Date().getDate() : (() => { const ds = l.map(x => x.d).sort(); if (!ds.length) return 1; return Math.max(1, Math.round((parseD(ds[ds.length - 1]) - parseD(ds[0])) / 864e5) + 1); })();
  const budgetCats = Object.keys(S.budgets).filter(k => S.budgets[k] > 0);
  const budgetHtml = budgetCats.length ? budgetCats.map(k => {
    const v = thisM.cat[k] || 0, cap = S.budgets[k], over = v > cap;
    return `<div class="bar-row"><div class="top-line"><span><i class="sw" style="background:${catColor(k)}"></i>${esc(k)}</span><span>${money(v)} <small>/ ${inr(cap)}</small></span></div>
      <div class="track ${over ? 'over' : ''}"><i style="width:${Math.min(v / cap * 100, 100)}%;background:${catColor(k)}"></i></div>
      <p class="note" style="margin-top:6px">${over ? `<span class="neg">${money(v - cap)} over</span> your ${inr(cap)} cap.` : `${money(cap - v)} left in your ${inr(cap)} cap.`}</p></div>`;
  }).join('') : `<p class="note">No budgets yet. Set one in Settings.</p>`;
  const recent = sorted(S.entries).slice(0, 6);
  return `<div class="grid g-home">
    <div class="grid">
      <div class="card hero">
        <div class="cap">Kept ${S.settings.period === 'all' ? 'so far' : 'in this period'} <span class="chip ${pct >= 0 ? 'pos' : 'neg'}">${icon(pct >= 0 ? 'arrow-up' : 'arrow-down')}${pct}% of income</span></div>
        <div class="amt money ${d.kept < 0 ? 'neg' : ''}">${inr(d.kept)}</div>
        <div class="duo"><div><span class="k">Earned</span><strong class="pos money">${inr(d.inc)}</strong></div><div><span class="k">Spent</span><strong class="money">${inr(d.sp)}</strong></div></div>
      </div>
      <div class="stats">
        <button class="stat" data-go="${S.projects.length ? 'projects' : 'clients'}"><div class="k">Owed to you</div><div class="v money">${inr(ow)}</div><div class="s">${S.projects.length ? 'clients + projects' : plural(S.pending.length, 'client')}</div></button>
        <button class="stat" data-go="cash" style="text-align:left"><div class="k">Cash in pocket</div><div class="v money ${cl < 0 ? 'neg' : ''}">${inr(cl)}</div><div class="s">Target ${inr(S.settings.cashTarget)}</div></button>
        <div class="stat"><div class="k">Avg spend a day</div><div class="v money">${inr(d.sp / days)}</div><div class="s">over ${plural(days, 'day')}</div></div>
        <div class="stat"><div class="k">If clients pay</div><div class="v money pos">${inr(d.kept + ow)}</div><div class="s">kept + owed</div></div>
      </div>
      <div class="card"><div class="card-h"><h3>Spending</h3><button class="link" data-go="insights">Insights</button></div>${bars(d)}</div>
    </div>
    <div class="grid">
      <div class="card"><div class="card-h"><h3>${MONL[mthIdx]} budgets</h3><button class="link" data-go="settings">Edit</button></div><div class="bars">${budgetHtml}</div></div>
      <div class="card"><div class="card-h"><h3>Recent</h3><button class="link" data-go="entries">See all</button></div>
        <div class="rows">${recent.length ? recent.map(x => entryRow(x)).join('') : `<div class="empty"><b>Nothing yet</b>Tap + to log your first entry.</div>`}</div></div>
    </div></div>`;
};

function filtered() {
  const q = F.q.trim().toLowerCase();
  return sorted(inPeriod()).filter(x =>
    (F.type === 'all' || x.t === F.type) &&
    (!F.cat || x.c === F.cat) &&
    (!F.m || (x.t === 'expense' && x.m === F.m)) &&
    (!q || [x.n, x.c, label(x), String(x.a), x.d, fd(x.d)].join(' ').toLowerCase().includes(q)));
}
V.entries = () => {
  const l = filtered(), d = calc(l);
  const ds = S.entries.map(x => x.d).sort();
  if (!EXP.from) EXP.from = ds[0] || today();
  if (!EXP.to) EXP.to = ds[ds.length - 1] || today();
  return `<div class="toolbar">
      <label class="search"><span class="sr">Search entries</span>${icon('search')}<input id="q" type="search" placeholder="Search notes, categories, amounts" value="${esc(F.q)}" autocomplete="off"></label>
      <select id="fcat" style="width:auto;min-width:170px" aria-label="Category"><option value="">All categories</option>${S.cats.map(c => `<option ${F.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
    </div>
    <div class="chips" style="margin-bottom:12px">${[['all','All'],['expense','Spent'],['income','Earned'],['withdraw','Withdrawals']].map(([k, t]) => `<button class="fchip ${F.type === k ? 'on' : ''}" data-ft="${k}">${t}</button>`).join('')}
      <button class="fchip ${F.m === 'upi' ? 'on' : ''}" data-fm="upi">Online</button><button class="fchip ${F.m === 'cash' ? 'on' : ''}" data-fm="cash">Cash</button></div>
    <div class="sumbar"><span><b>${l.length}</b> ${l.length === 1 ? 'entry' : 'entries'}</span><span>Earned <b class="pos money">${inr(d.inc)}</b></span><span>Spent <b class="money">${inr(d.sp)}</b></span>${d.wd ? `<span>Withdrawn <b class="money">${inr(d.wd)}</b></span>` : ''}</div>
    <div class="grid g-home">
      <div class="card"><div class="rows">${grouped(l) || `<div class="empty"><b>No matches</b>Try another search or period.</div>`}</div></div>
      <div class="grid" style="align-content:start">
        <div class="card"><h3>Export CSV</h3><p class="note">Opens in Excel or Google Sheets.</p>
          <div class="fgrid"><div><label class="f" for="efr">From</label><input id="efr" type="date" value="${EXP.from}"></div><div><label class="f" for="eto">To</label><input id="eto" type="date" value="${EXP.to}"></div></div>
          <p class="note" id="ers"></p>
          <div class="actions" style="margin-top:12px"><button class="btn" id="dr">${icon('down')}Range</button><button class="btn primary" id="da">${icon('down')}All</button></div>
          <button class="btn ghost block" id="dfilt" style="margin-top:8px">Export what's shown (${l.length})</button>
        </div>
      </div>
    </div>`;
};

V.insights = () => {
  const l = inPeriod(), d = calc(l);
  const upi = l.filter(x => x.t === 'expense' && x.m !== 'cash').reduce((a, b) => a + b.a, 0);
  const csh = d.cs, tot = upi + csh || 1;
  const big = sorted(l.filter(x => x.t === 'expense')).sort((a, b) => b.a - a.a).slice(0, 5);
  const ms = lastMonths(6).map(m => calc(S.entries.filter(x => monthKey(x.d) === m)));
  const active = ms.filter(m => m.inc || m.sp);
  const avgIn = active.length ? active.reduce((a, b) => a + b.inc, 0) / active.length : 0;
  const avgSp = active.length ? active.reduce((a, b) => a + b.sp, 0) / active.length : 0;
  const n = new Date();
  return `<div class="stats" style="margin-bottom:16px">
      <div class="stat"><div class="k">Avg earned a month</div><div class="v money pos">${inr(avgIn)}</div><div class="s">${plural(active.length, 'active month')}</div></div>
      <div class="stat"><div class="k">Avg spent a month</div><div class="v money">${inr(avgSp)}</div><div class="s">last 6 months</div></div>
      <div class="stat"><div class="k">Savings rate</div><div class="v ${d.kept >= 0 ? 'pos' : 'neg'}">${d.inc ? Math.round(d.kept / d.inc * 100) : 0}%</div><div class="s">this period</div></div>
      <div class="stat"><div class="k">Biggest category</div><div class="v" style="font-size:1.05rem;padding-top:5px">${esc((Object.entries(d.cat).sort((a, b) => b[1] - a[1])[0] || ['None'])[0])}</div><div class="s">this period</div></div>
    </div>
    <div class="grid g-2">
      <div class="card span-2"><div class="card-h"><h3>Last 6 months</h3></div>${trend(6)}</div>
      <div class="card"><div class="card-h"><h3>Where it went</h3></div>${donut(d)}</div>
      <div class="grid" style="align-content:start">
        <div class="card"><div class="card-h"><h3>Online vs cash</h3></div>
          <div class="track" style="height:12px;display:flex"><i style="width:${upi / tot * 100}%;background:var(--c4);border-radius:6px 0 0 6px"></i><i style="width:${csh / tot * 100}%;background:var(--gold);border-radius:0 6px 6px 0"></i></div>
          <div class="legend-inline"><span><i style="background:var(--c4)"></i>Card or online ${money(upi)}</span><span><i style="background:var(--gold)"></i>Cash ${money(csh)}</span></div></div>
        <div class="card"><div class="card-h"><h3>${MONL[n.getMonth()]} spending by day</h3></div>${heat()}</div>
      </div>
      <div class="card span-2"><div class="card-h"><h3>Biggest spends</h3></div><div class="rows">${big.map(x => entryRow(x)).join('') || `<div class="empty"><b>No spending</b></div>`}</div></div>
    </div>`;
};

function dueText(p) {
  if (p.status === 'done') return 'Completed';
  if (!p.due) return '';
  const days = Math.round((parseD(p.due) - parseD(today())) / 864e5);
  if (bal(p) <= 0) return 'Fully paid';
  return days < 0 ? `<span class="neg">${plural(-days, 'day')} overdue</span>` : days === 0 ? '<span class="gold">Due today</span>' : `Due in ${plural(days, 'day')}`;
}
V.projects = () => {
  const act = S.projects.filter(p => p.status === 'active');
  const billed = S.projects.reduce((a, p) => a + p.fee, 0), got = S.projects.reduce((a, p) => a + paid(p), 0);
  const list = S.projects.filter(p => PF === 'all' || p.status === PF).sort((a, b) => (b.status === 'active') - (a.status === 'active') || (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));
  const recent = S.projects.flatMap(p => p.pays.map(x => ({...x, p}))).sort((a, b) => b.d > a.d ? 1 : b.d < a.d ? -1 : 0).slice(0, 8);
  return `<div class="grid g-home">
    <div class="grid" style="align-content:start">
      <div class="card hero"><div class="cap">Still to collect on projects</div><div class="amt money">${inr(projOwed())}</div>
        <div class="duo"><div><span class="k">Total billed</span><strong class="money">${inr(billed)}</strong></div><div><span class="k">Received</span><strong class="pos money">${inr(got)}</strong></div></div></div>
      <div class="toolbar" style="margin:0"><div class="seg">${[['active',`Active ${act.length}`],['done','Done'],['all','All']].map(([k, t]) => `<button data-pf="${k}" class="${PF === k ? 'on' : ''}">${t}</button>`).join('')}</div>
        <button class="btn small primary" data-act="project" style="margin-left:auto">${icon('plus')}New project</button></div>
      ${list.length ? list.map(p => {
        const pd = paid(p), pr = p.fee ? Math.min(pd / p.fee * 100, 100) : 0;
        return `<div class="card pj" data-pj="${esc(p.id)}" tabindex="0" role="button">
          <div class="pj-h"><div class="mid"><div class="t">${esc(p.name)}</div><div class="s">${[esc(p.client), fdy(p.date)].filter(Boolean).join(' · ')}</div></div>
            <span class="chip ${p.status === 'done' ? '' : bal(p) <= 0 ? 'pos' : ''}">${p.status === 'done' ? 'Done' : bal(p) <= 0 && p.fee ? 'Paid' : 'Active'}</span></div>
          <div class="pj-amt"><span class="money"><b>${inr(pd)}</b> <span class="mute">of ${p.fee ? inr(p.fee) : 'fee not set'}</span></span><span class="s">${dueText(p)}</span></div>
          <div class="prog"><i style="width:${pr}%"></i></div>
          <div class="pj-f"><span class="s">${plural(p.pays.length, 'payment')}${p.fee && bal(p) > 0 ? ` · ${money(bal(p))} left` : ''}</span>
            ${p.status === 'active' ? `<button class="btn small" data-pjpay="${esc(p.id)}">${icon('plus')}Payment</button>` : ''}</div>
        </div>`;
      }).join('') : `<div class="card"><div class="empty"><b>${S.projects.length ? 'Nothing here' : 'No projects yet'}</b>${S.projects.length ? 'Try another filter.' : 'Add a project to track its fee and every payment against it.'}</div></div>`}
    </div>
    <div class="card"><div class="card-h"><h3>Latest payments</h3></div><div class="rows">${recent.length ? recent.map(x => `<div class="row tap" data-pj-open="${esc(x.p.id)}"><div class="dot" style="background:var(--pos-bg);color:var(--pos)">+</div>
      <div class="mid"><div class="t">${esc(x.p.name)}</div><div class="s">${[fd(x.d), x.n].filter(Boolean).map(esc).join(' · ')}</div></div><div class="v pos money">+${inr(x.a)}</div></div>`).join('') : `<div class="empty"><b>No payments yet</b>Payments you record show here.</div>`}</div></div>
  </div>`;
};

V.clients = () => {
  const ow = owed(), rec = sorted(S.entries.filter(x => x.t === 'income'));
  const recTot = rec.reduce((a, b) => a + b.a, 0);
  return `<div class="grid g-home">
    <div class="grid" style="align-content:start">
      <div class="card hero"><div class="cap">Waiting on clients</div><div class="amt money">${inr(ow)}</div>
        <div class="duo"><div><span class="k">Clients</span><strong>${S.pending.length}</strong></div><div><span class="k">Received so far</span><strong class="pos money">${inr(recTot)}</strong></div></div></div>
      <div class="card"><div class="card-h"><h3>To collect</h3><button class="btn small" data-act="client">${icon('plus')}Add</button></div>
        <div class="rows">${S.pending.length ? S.pending.map(p => {
          const tot = p.a + p.got, pr = tot ? p.got / tot * 100 : 0;
          return `<div class="row" style="align-items:flex-start"><div class="mid"><div class="t">${esc(p.n)}</div><div class="s">${esc(p.d) || '&nbsp;'}</div>${p.got ? `<div class="prog"><i style="width:${pr}%"></i></div><div class="s">${money(p.got)} received of ${inr(tot)}</div>` : ''}</div>
            <div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px"><span class="v money">${p.a ? inr(p.a) : '<span class="mute">Not agreed</span>'}</span>
            <span style="display:flex;gap:6px"><button class="icon-btn" style="width:34px;height:34px" data-pe="${esc(p.id)}" title="Edit">${icon('edit')}</button><button class="btn small primary" data-pp="${esc(p.id)}">${icon('check')}Got paid</button></span></div></div>`;
        }).join('') : `<div class="empty"><b>All collected</b>Nobody owes you right now.</div>`}</div></div>
    </div>
    <div class="card"><div class="card-h"><h3>Received</h3></div><div class="rows">${rec.length ? rec.map(x => entryRow(x)).join('') : `<div class="empty"><b>No income yet</b></div>`}</div></div>
  </div>`;
};

V.cash = () => {
  const all = calc(S.entries), left = all.wd - all.cs, tgt = S.settings.cashTarget;
  const l = sorted(S.entries.filter(x => x.t === 'withdraw' || (x.t === 'expense' && x.m === 'cash')));
  return `<div class="grid g-home">
    <div class="grid" style="align-content:start">
      <div class="card hero"><div class="cap">Cash in your pocket</div><div class="amt money ${left < 0 ? 'neg' : ''}">${inr(left)}</div>
        <div class="duo"><div><span class="k">Withdrawn</span><strong class="money">${inr(all.wd)}</strong></div><div><span class="k">Spent in cash</span><strong class="money">${inr(all.cs)}</strong></div></div></div>
      <div class="actions" style="margin-top:0"><button class="btn primary" data-act="withdraw">${icon('wallet')}Withdraw cash</button><button class="btn" data-act="cashspend">${icon('plus')}Cash spend</button></div>
      <div class="card flat"><p class="note" style="margin:0">A fair amount to carry is ${money(tgt)}, for tea, bus and snacks. ${left < tgt ? `You could take out about ${money(Math.max(tgt - Math.max(left, 0), 0))}.` : 'You have enough on you.'} Log each cash spend so it stays visible.</p></div>
    </div>
    <div class="card"><div class="card-h"><h3>Cash entries</h3></div><div class="rows">${l.length ? grouped(l) : `<div class="empty"><b>No cash entries</b>Withdrawals and cash spends show here.</div>`}</div></div>
  </div>`;
};

V.settings = () => {
  const st = S.settings, used = (() => { try { return new Blob([localStorage.getItem(KEY) || '']).size; } catch (e) { return 0; } })();
  const hasOld = (() => { try { return !!localStorage.getItem(OLD_KEY); } catch (e) { return false; } })();
  const src = {seed: 'Started from the entries built into the app', v4: 'Moved over from the previous version on this device', import: 'Imported from a file', new: 'Fresh start'}[S.meta.source] || '';
  return `<div class="grid g-2">
    <div class="grid" style="align-content:start">
      <div class="card"><h3>Look and feel</h3>
        <div class="set"><div class="mid"><div class="t">Theme</div></div><div class="seg" id="theme-seg">${[['auto','Auto'],['dark','Dark'],['light','Light']].map(([k, t]) => `<button data-th="${k}" class="${st.theme === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
        <div class="set"><div class="mid"><div class="t">Hide amounts</div><div class="s">Blurs every figure. Hover or press H to peek.</div></div><label class="switch"><input type="checkbox" id="priv" ${st.privacy ? 'checked' : ''}><span></span></label></div>
        <div class="set"><div class="mid"><div class="t">Currency</div></div><select class="num" id="scur" style="width:auto;text-align:left">${CURS.map(c => `<option value="${c[0]}" ${curDef()[0] === c[0] ? 'selected' : ''}>${c[1].trim()} ${c[0]}</option>`).join('')}</select></div>
        <div class="set"><div class="mid"><div class="t">Name</div></div><input class="num" id="sname" value="${esc(st.name)}" style="width:160px;text-align:left"></div>
        <div class="set"><div class="mid"><div class="t">Cash to carry</div><div class="s">Used on the Cash tab</div></div><input class="num" id="ctgt" type="number" inputmode="numeric" value="${st.cashTarget}"></div>
      </div>
      ${lockCard()}
      <div class="card"><h3>Monthly budgets</h3><p class="note">Leave at 0 for no cap. Home shows this month against each cap.</p>
        ${S.cats.map(c => `<div class="set"><div class="mid"><div class="t"><i class="sw" style="display:inline-block;width:9px;height:9px;border-radius:3px;background:${catColor(c)};margin-right:8px"></i>${esc(c)}</div></div><input class="num" type="number" inputmode="numeric" min="0" data-bud="${esc(c)}" value="${S.budgets[c] || 0}"></div>`).join('')}
      </div>
      <div class="card"><div class="card-h"><h3>Categories</h3><button class="btn small" id="addcat">${icon('plus')}Add</button></div>
        ${S.cats.map((c, i) => `<div class="set"><div class="mid"><div class="t">${esc(c)}</div><div class="s">${plural(S.entries.filter(x => x.c === c).length, 'entry').replace('entrys', 'entries')}</div></div>
          <button class="icon-btn" style="width:34px;height:34px" data-rc="${i}" title="Rename">${icon('edit')}</button>
          <button class="icon-btn" style="width:34px;height:34px" data-dc="${i}" title="Remove">${icon('trash')}</button></div>`).join('')}
      </div>
    </div>
    <div class="grid" style="align-content:start">
      <div class="card"><h3>Your data</h3><p class="note">Everything stays on this device. Nothing is sent anywhere. Download a backup now and then.</p>
        <div class="set"><div class="mid"><div class="t">${plural(S.entries.length, 'entry').replace('entrys', 'entries')}, ${plural(S.pending.length, 'client')}</div><div class="s">${esc(src)} · ${(used / 1024).toFixed(1)} KB</div></div></div>
        <div class="actions"><button class="btn primary" id="bk">${icon('down')}Backup</button><button class="btn" id="rs">${icon('up')}Restore</button></div>
        <input type="file" id="rsf" accept=".json,application/json" hidden>
      </div>
      <div class="card"><h3>Bring over old entries</h3><p class="note">From the old app: open it, go to Entries and tap <b>Download all</b>. Then import that CSV here. Entries already here are skipped.</p>
        <div class="actions"><button class="btn" id="icsv">${icon('up')}Import CSV</button><button class="btn" id="ipaste">Paste data</button></div>
        <input type="file" id="icsvf" accept=".csv,text/csv" hidden>
        ${hasOld ? `<button class="btn ghost block" id="rev4" style="margin-top:8px">Re-import from the previous version on this device</button>` : ''}
      </div>
      ${installEvt ? `<div class="card"><h3>Install</h3><p class="note">Add Money to your home screen or desktop, so it opens like an app.</p><button class="btn primary block" id="inst" style="margin-top:12px">Install app</button></div>` : ''}
      <div class="card"><h3>Shortcuts</h3><div class="rows">
        ${[['N','New entry'],['/','Search entries'],['1 to 7','Switch tabs'],['H','Hide amounts'],['Esc','Close panel']].map(([k, t]) => `<div class="row"><div class="mid">${t}</div><kbd>${k}</kbd></div>`).join('')}</div></div>
      <div class="card"><h3>Danger zone</h3><p class="note">Erases every entry and client on this device. Download a backup first.</p><button class="btn danger block" id="wipe" style="margin-top:12px">${icon('trash')}Erase all data</button></div>
      <p class="note" style="text-align:center">Expensio ${VERSION}</p>
    </div></div>`;
};

function lockCard() {
  const L = window.MoneyLock; if (!L) return '';
  if (!L.enabled()) return `<div class="card"><h3>App lock</h3><p class="note">Ask for a PIN${L.bio ? ' or your fingerprint' : ''} every time the app opens.</p>
    <button class="btn primary block" id="lk-on" style="margin-top:12px">${icon('check')}Turn on app lock</button></div>`;
  return `<div class="card"><h3>App lock</h3>
    <div class="set"><div class="mid"><div class="t">Lock is on</div><div class="s">${L.len}-digit PIN${L.fingerprint ? ' and fingerprint' : ''}</div></div><button class="btn small" id="lk-now">Lock now</button></div>
    ${L.bio ? `<div class="set"><div class="mid"><div class="t">Unlock with fingerprint</div><div class="s">Fingerprint, face or Windows Hello on this device</div></div><label class="switch"><input type="checkbox" id="lk-bio" ${L.fingerprint ? 'checked' : ''}><span></span></label></div>` : ''}
    <div class="set"><div class="mid"><div class="t">Lock after leaving the app</div></div></div>
    <div class="seg" style="margin-bottom:6px">${[[0,'Right away'],[1,'1 min'],[5,'5 min'],[15,'15 min']].map(([m, t]) => `<button data-lka="${m}" class="${L.after === m ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div class="actions"><button class="btn" id="lk-pin">Change PIN</button><button class="btn danger" id="lk-off">Turn off</button></div></div>`;
}
function bindLock() {
  const L = window.MoneyLock; if (!L) return;
  const on = $('#lk-on'); if (on) on.onclick = () => L.setup(() => { draw(); toast('App lock is on'); });
  const now = $('#lk-now'); if (now) now.onclick = () => L.lockNow();
  const pin = $('#lk-pin'); if (pin) pin.onclick = () => L.changePin(() => toast('PIN changed'));
  const off = $('#lk-off'); if (off) off.onclick = () => L.disable(() => { draw(); toast('App lock turned off'); });
  const bio = $('#lk-bio'); if (bio) bio.onchange = async () => {
    try { await L.setFingerprint(bio.checked); toast(bio.checked ? 'Fingerprint on' : 'Fingerprint off'); }
    catch (e) { bio.checked = false; toast('Fingerprint was not set up'); }
    draw();
  };
  $$('[data-lka]').forEach(b => b.onclick = () => { L.setAfter(+b.dataset.lka); draw(); });
}
document.addEventListener('money-lock-change', () => { if (TAB === 'settings') draw(); });

/* ---------- draw ---------- */
function draw() {
  $('#view').innerHTML = (S.meta.sample && TAB === 'home' ? `<div class="card sample-note"><span>You are looking at sample data.</span><button class="btn small" id="clr-sample">Clear it</button></div>` : '') + V[TAB]();
  const cs = $('#clr-sample'); if (cs) cs.onclick = () => { const k = S.settings; S = blank(); S.settings = k; S.meta.started = false; save(); draw(); toast('Sample data cleared'); };
  $('#title').textContent = TAB === 'home' ? `Hi, ${S.settings.name || 'there'}` : TITLES[TAB];
  const showP = ['home','entries','insights'].includes(TAB);
  $('#period').style.display = showP ? '' : 'none';
  $('#period').innerHTML = PERIODS.map(([k, t]) => `<button role="tab" data-p="${k}" class="${S.settings.period === k ? 'on' : ''}" aria-selected="${S.settings.period === k}">${t}</button>`).join('');
  $('#sub').textContent = showP ? periodSub() : TAB === 'clients' ? `${plural(S.pending.length, 'client')} to collect from` : TAB === 'projects' ? `${plural(S.projects.filter(p => p.status === 'active').length, 'active project')}` : TAB === 'cash' ? 'Withdrawals and cash spends' : 'Preferences, budgets and backups';
  $$('[data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === TAB));
  $('#more-tab').classList.toggle('on', ['insights','clients','cash','settings'].includes(TAB));
  $('#ver').textContent = 'v' + VERSION;
  bind();
}
function go(t) {
  if (!V[t]) t = 'home';
  TAB = t;
  if (location.hash !== '#' + t) history.replaceState(history.state, '', '#' + t);
  draw(); window.scrollTo({top: 0});
}

function bind() {
  $$('#view [data-e]').forEach(r => { r.onclick = () => entrySheet(S.entries.find(x => x.id === r.dataset.e)); r.onkeydown = e => { if (e.key === 'Enter') r.click(); }; });
  $$('#view [data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  if (TAB === 'entries') {
    const q = $('#q'); q.oninput = () => { F.q = q.value; rerenderList(); };
    $('#fcat').onchange = e => { F.cat = e.target.value; draw(); };
    $$('[data-ft]').forEach(b => b.onclick = () => { F.type = b.dataset.ft; if (F.type !== 'expense' && F.type !== 'all') F.m = ''; draw(); });
    $$('[data-fm]').forEach(b => b.onclick = () => { F.m = F.m === b.dataset.fm ? '' : b.dataset.fm; draw(); });
    const ers = () => { const l = S.entries.filter(x => x.d >= EXP.from && x.d <= EXP.to), d = calc(l); $('#ers').innerHTML = `${l.length} entries in range. Earned ${money(d.inc)}, spent ${money(d.sp)}.`; };
    ers();
    $('#efr').onchange = e => { EXP.from = e.target.value; ers(); };
    $('#eto').onchange = e => { EXP.to = e.target.value; ers(); };
    $('#dr').onclick = () => download(`money-${EXP.from}-to-${EXP.to}.csv`, csv(S.entries.filter(x => x.d >= EXP.from && x.d <= EXP.to)), 'text/csv');
    $('#da').onclick = () => download('money-all-entries.csv', csv(S.entries, S.pending), 'text/csv');
    $('#dfilt').onclick = () => download(`money-filtered-${today()}.csv`, csv(filtered()), 'text/csv');
  }
  if (TAB === 'projects') {
    $$('[data-pf]').forEach(b => b.onclick = () => { PF = b.dataset.pf; draw(); });
    $$('[data-pj]').forEach(c => { c.onclick = e => { if (e.target.closest('[data-pjpay]')) return; projectDetail(c.dataset.pj); }; c.onkeydown = e => { if (e.key === 'Enter') c.click(); }; });
    $$('[data-pjpay]').forEach(b => b.onclick = () => projPaySheet(b.dataset.pjpay));
    $$('[data-pj-open]').forEach(r => r.onclick = () => projectDetail(r.dataset.pjOpen));
  }
  if (TAB === 'clients') {
    $$('[data-pp]').forEach(b => b.onclick = () => paySheet(S.pending.find(p => p.id === b.dataset.pp)));
    $$('[data-pe]').forEach(b => b.onclick = () => clientSheet(S.pending.find(p => p.id === b.dataset.pe)));
  }
  if (TAB === 'settings') { bindSettings(); bindLock(); }
  if ($('#w-restore')) {
    $('#w-fresh').onclick = () => { S.meta.started = true; save(); draw(); entrySheet(null); };
    $('#w-restore').onclick = () => $('#w-rf').click();
    $('#w-rf').onchange = e => readFile(e.target.files[0], importJSON);
    $('#w-csv').onclick = () => $('#w-cf').click();
    $('#w-demo').onclick = () => { S = sampleData(); save(); draw(); };
    $('#w-cf').onchange = e => readFile(e.target.files[0], importCSV);
  }
}
function rerenderList() {
  // keep focus in the search box while typing
  const pos = $('#q').selectionStart; draw(); const q = $('#q'); q.focus(); try { q.setSelectionRange(pos, pos); } catch (e) {}
}

/* ---------- sheet ---------- */
// The sheet owns one history entry so the phone's back gesture closes it.
// Closing from the UI pops that entry; an open requested meanwhile waits for the pop.
let sheetOpen = false, pendingBack = false, queued = null;
function openSheet(html, onMount) {
  if (pendingBack) { queued = [html, onMount]; return; }
  $('#sheet-body').innerHTML = html;
  $('#sheet').classList.add('on'); $('#scrim').classList.add('on');
  sheetOpen = true;
  if (!(history.state && history.state.sheet)) history.pushState({sheet: 1}, '');
  document.body.style.overflow = 'hidden';
  onMount && onMount();
}
function closeSheet(fromPop) {
  if (!sheetOpen) return;
  sheetOpen = false;
  $('#sheet').classList.remove('on'); $('#scrim').classList.remove('on');
  document.body.style.overflow = '';
  if (!fromPop && history.state && history.state.sheet) { pendingBack = true; history.back(); }
}
window.addEventListener('popstate', () => {
  if (pendingBack) { pendingBack = false; if (queued) { const q = queued; queued = null; openSheet(...q); } return; }
  if (sheetOpen) closeSheet(true);
  else { const t = location.hash.slice(1); if (t && t !== TAB && V[t]) { TAB = t; draw(); } }
});
$('#scrim').onclick = () => closeSheet();

function noteSuggestions() {
  const c = {}; S.entries.forEach(x => { if (x.n) c[x.n] = (c[x.n] || 0) + 1; });
  return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 40).map(a => `<option value="${esc(a[0])}">`).join('');
}
function entrySheet(x, preset = {}) {
  const e = x ? {...x} : {t: preset.t || 'expense', c: preset.c || S.cats[0], a: preset.a || '', n: preset.n || '', d: today(), m: preset.m || 'upi'};
  const render = () => {
    const ex = e.t === 'expense';
    return `<div class="sheet-h"><h2 id="sheet-title">${x ? 'Edit entry' : 'New entry'}</h2><button class="icon-btn" data-x aria-label="Close">${icon('x')}</button></div>
      <div class="typeseg" style="margin-top:12px">${[['expense','Spent'],['income','Earned'],['withdraw','Withdrew']].map(([k, t]) => `<button data-v="${k}" class="${e.t === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <label class="f" for="fa">Amount</label><div class="big-amt"><span>${sym().trim()}</span><input id="fa" type="number" inputmode="decimal" min="0" step="any" placeholder="0" value="${e.a}"></div>
      ${ex ? `<label class="f">Category</label><div class="catpick">${S.cats.map(c => `<button data-c="${esc(c)}" class="${e.c === c ? 'on' : ''}">${esc(c)}</button>`).join('')}</div>
      <label class="f">Paid with</label><div class="typeseg" style="grid-template-columns:1fr 1fr" id="mseg"><button data-m="upi" class="${e.m !== 'cash' ? 'on' : ''}">Card or online</button><button data-m="cash" class="${e.m === 'cash' ? 'on' : ''}">Cash</button></div>` : ''}
      <div class="fgrid"><div><label class="f" for="fd">Date</label><input id="fd" type="date" value="${e.d}"></div>
      <div><label class="f" for="fn">${e.t === 'income' ? 'From' : 'Note'}</label><input id="fn" type="text" list="notes" value="${esc(e.n)}" placeholder="${e.t === 'income' ? 'Client or source' : 'Optional'}" autocomplete="off"></div></div>
      <datalist id="notes">${noteSuggestions()}</datalist>
      <div class="actions"><button class="btn" data-x>Cancel</button><button class="btn primary" id="fok">${icon('check')}${x ? 'Save' : 'Add entry'}</button></div>
      ${x ? `<div class="actions" style="margin-top:10px"><button class="btn ghost" id="fdup">Duplicate</button><button class="btn danger" id="fdel">${icon('trash')}Delete</button></div>` : ''}`;
  };
  const mount = () => {
    const keep = () => { e.a = $('#fa').value; e.d = $('#fd').value; e.n = $('#fn').value; };
    $$('#sheet [data-x]').forEach(b => b.onclick = () => closeSheet());
    $$('#sheet .typeseg button[data-v]').forEach(b => b.onclick = () => { keep(); e.t = b.dataset.v; if (e.t === 'expense' && !S.cats.includes(e.c)) e.c = S.cats[0]; $('#sheet-body').innerHTML = render(); mount(); });
    $$('#sheet [data-c]').forEach(b => b.onclick = () => { e.c = b.dataset.c; $$('#sheet [data-c]').forEach(z => z.classList.toggle('on', z === b)); });
    $$('#sheet [data-m]').forEach(b => b.onclick = () => { e.m = b.dataset.m; $$('#sheet [data-m]').forEach(z => z.classList.toggle('on', z === b)); });
    const submit = () => {
      keep(); const a = parseFloat(e.a);
      if (!(a > 0)) { $('#fa').focus(); $('#fa').style.borderColor = 'var(--neg)'; return; }
      const o = {t: e.t, c: e.t === 'expense' ? e.c : e.t === 'income' ? 'Income' : 'Cash', a: Math.round(a * 100) / 100, n: e.n.trim(), d: e.d || today(), m: e.t === 'expense' ? e.m : 'upi'};
      if (x) Object.assign(S.entries.find(y => y.id === x.id), o); else S.entries.push({id: uid(), ...o});
      save(); closeSheet(); draw(); toast(x ? 'Entry saved' : `Added ${inr(o.a)} ${o.t === 'expense' ? 'to ' + o.c : o.t === 'income' ? 'income' : 'withdrawal'}`);
    };
    $('#fok').onclick = submit;
    $$('#sheet input').forEach(i => i.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); submit(); } });
    if (x) {
      $('#fdel').onclick = () => {
        const i = S.entries.findIndex(y => y.id === x.id), gone = S.entries.splice(i, 1)[0];
        save(); closeSheet(); draw();
        toast('Entry deleted', 'Undo', () => { S.entries.splice(i, 0, gone); save(); draw(); });
      };
      $('#fdup').onclick = () => { keep(); const p = {t: e.t, c: e.c, a: e.a, n: e.n, m: e.m}; closeSheet(); entrySheet(null, p); };
    }
    if (!x && matchMedia('(min-width:960px)').matches) setTimeout(() => $('#fa').focus(), 60);
  };
  openSheet(render(), mount);
}
/* ---------- projects ---------- */
const findP = id => S.projects.find(p => p.id === id);
function projectSheet(p) {
  const v = p ? {...p} : {name: '', client: '', date: today(), due: '', fee: '', note: '', status: 'active'};
  openSheet(`<div class="sheet-h"><h2 id="sheet-title">${p ? 'Edit project' : 'New project'}</h2><button class="icon-btn" data-x aria-label="Close">${icon('x')}</button></div>
    <label class="f" for="jn">Project name</label><input id="jn" value="${esc(v.name)}" placeholder="Website for…" autocomplete="off">
    <label class="f" for="jc">Client</label><input id="jc" value="${esc(v.client)}" list="jcl" placeholder="Optional" autocomplete="off">
    <datalist id="jcl">${[...new Set([...S.projects.map(x => x.client), ...S.pending.map(x => x.n)].filter(Boolean))].map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    <label class="f" for="jf">Total fee</label><div class="big-amt"><span>${sym().trim()}</span><input id="jf" type="number" inputmode="decimal" min="0" value="${v.fee || ''}" placeholder="0"></div>
    <div class="fgrid"><div><label class="f" for="jd">Start date</label><input id="jd" type="date" value="${v.date}"></div><div><label class="f" for="jdu">Payment due</label><input id="jdu" type="date" value="${v.due}"></div></div>
    <label class="f" for="jno">Note</label><input id="jno" value="${esc(v.note)}" placeholder="Optional">
    <div class="actions"><button class="btn" data-x>Cancel</button><button class="btn primary" id="jok">${icon('check')}${p ? 'Save' : 'Add project'}</button></div>`, () => {
    $$('#sheet [data-x]').forEach(b => b.onclick = () => closeSheet());
    $('#jok').onclick = () => {
      const name = $('#jn').value.trim(); if (!name) { $('#jn').focus(); $('#jn').style.borderColor = 'var(--neg)'; return; }
      const o = {name, client: $('#jc').value.trim(), fee: Math.max(0, parseFloat($('#jf').value) || 0), date: $('#jd').value || today(), due: $('#jdu').value, note: $('#jno').value.trim()};
      if (p) Object.assign(findP(p.id), o); else S.projects.push({id: uid(), status: 'active', pays: [], ...o});
      save(); closeSheet(); if (TAB !== 'projects') go('projects'); else draw(); toast(p ? 'Project saved' : 'Project added');
    };
    if (!p) setTimeout(() => $('#jn').focus(), 80);
  });
}
function projectDetail(id) {
  const p = findP(id); if (!p) return;
  const pd = paid(p), pr = p.fee ? Math.min(pd / p.fee * 100, 100) : 0;
  openSheet(`<div class="sheet-h"><h2 id="sheet-title">${esc(p.name)}</h2><button class="icon-btn" data-x aria-label="Close">${icon('x')}</button></div>
    <p class="note">${[esc(p.client), 'Started ' + fdy(p.date), p.due ? 'Due ' + fdy(p.due) : ''].filter(Boolean).join(' · ')}</p>
    ${p.note ? `<p class="note">${esc(p.note)}</p>` : ''}
    <div class="stats" style="grid-template-columns:repeat(3,1fr);margin-top:14px">
      <div class="stat"><div class="k">Fee</div><div class="v money">${p.fee ? inr(p.fee) : '—'}</div></div>
      <div class="stat"><div class="k">Received</div><div class="v money pos">${inr(pd)}</div></div>
      <div class="stat"><div class="k">Left</div><div class="v money">${inr(bal(p))}</div></div></div>
    <div class="prog" style="height:6px;margin:14px 0 4px"><i style="width:${pr}%"></i></div>
    <div class="card-h" style="margin:20px 0 4px"><h3 style="font:500 1.1rem var(--serif)">Payments</h3><button class="btn small primary" id="jpay">${icon('plus')}Add payment</button></div>
    <div class="rows">${p.pays.length ? p.pays.slice().sort((a, b) => b.d > a.d ? 1 : -1).map(x => `<div class="row"><div class="dot" style="background:var(--pos-bg);color:var(--pos)">${icon('check')}</div>
      <div class="mid"><div class="t money">${inr(x.a)}</div><div class="s">${[fdy(x.d), x.n, x.eid ? 'in income' : ''].filter(Boolean).map(esc).join(' · ')}</div></div>
      <button class="icon-btn" style="width:34px;height:34px" data-jdel="${esc(x.id)}" title="Delete payment">${icon('trash')}</button></div>`).join('') : `<div class="empty" style="padding:20px">No payments yet.</div>`}</div>
    <div class="actions"><button class="btn" id="jedit">${icon('edit')}Edit</button><button class="btn" id="jdone">${p.status === 'done' ? 'Reopen' : `${icon('check')}Mark done`}</button></div>
    <button class="btn danger block" id="jrm" style="margin-top:10px">${icon('trash')}Delete project</button>`, () => {
    $$('#sheet [data-x]').forEach(b => b.onclick = () => closeSheet());
    $('#jpay').onclick = () => { closeSheet(); projPaySheet(p.id); };
    $('#jedit').onclick = () => { closeSheet(); projectSheet(p); };
    $('#jdone').onclick = () => { p.status = p.status === 'done' ? 'active' : 'done'; save(); closeSheet(); draw(); toast(p.status === 'done' ? 'Marked done' : 'Reopened'); };
    $$('[data-jdel]').forEach(b => b.onclick = () => {
      const snap = JSON.stringify(S), x = p.pays.find(y => y.id === b.dataset.jdel);
      p.pays = p.pays.filter(y => y !== x);
      if (x.eid) S.entries = S.entries.filter(e => e.id !== x.eid);
      save(); draw(); projectDetail(p.id);
      toast('Payment deleted', 'Undo', () => { S = normalise(JSON.parse(snap)); save(); draw(); });
    });
    $('#jrm').onclick = () => { closeSheet(); confirmSheet('Delete project?', `${esc(p.name)} and its payment list will be removed. Income already recorded from it stays in your entries.`, 'Delete project', () => {
      const snap = JSON.stringify(S); S.projects = S.projects.filter(z => z.id !== p.id); save(); draw();
      toast('Project deleted', 'Undo', () => { S = normalise(JSON.parse(snap)); save(); draw(); }); }); };
  });
}
function projPaySheet(id) {
  const p = findP(id); if (!p) return;
  const left = bal(p);
  openSheet(`<div class="sheet-h"><h2 id="sheet-title">Payment for ${esc(p.name)}</h2><button class="icon-btn" data-x aria-label="Close">${icon('x')}</button></div>
    <p class="note">${p.fee ? `${inr(left)} left of ${inr(p.fee)}.` : 'No fee set for this project.'}</p>
    <label class="f" for="ja">Amount received</label><div class="big-amt"><span>${sym().trim()}</span><input id="ja" type="number" inputmode="decimal" min="0" value="${left || ''}" placeholder="0"></div>
    <div class="fgrid"><div><label class="f" for="jpd">Date</label><input id="jpd" type="date" value="${today()}"></div><div><label class="f" for="jpn">Note</label><input id="jpn" placeholder="Advance, final…"></div></div>
    <div class="set" style="margin-top:8px"><div class="mid"><div class="t">Add to income</div><div class="s">Counts it in Earned and Kept</div></div><label class="switch"><input type="checkbox" id="jinc" checked><span></span></label></div>
    <div class="actions"><button class="btn" data-x>Cancel</button><button class="btn primary" id="jpok">${icon('check')}Record payment</button></div>`, () => {
    $$('#sheet [data-x]').forEach(b => b.onclick = () => closeSheet());
    setTimeout(() => { const a = $('#ja'); a.focus(); a.select(); }, 80);
    const ok = () => {
      const a = parseFloat($('#ja').value); if (!(a > 0)) { $('#ja').focus(); return; }
      const d = $('#jpd').value || today(), n = $('#jpn').value.trim(), snap = JSON.stringify(S);
      let eid = '';
      if ($('#jinc').checked) { eid = uid(); S.entries.push({id: eid, t: 'income', c: 'Income', a, n: p.client ? `${p.name} (${p.client})` : p.name, d, m: 'upi'}); }
      p.pays.push({id: uid(), a, d, n, eid});
      const done = p.fee && paid(p) >= p.fee;
      save(); closeSheet(); draw();
      toast(done ? `${inr(a)} recorded. Fully paid` : `${inr(a)} recorded`, 'Undo', () => { S = normalise(JSON.parse(snap)); save(); draw(); });
    };
    $('#jpok').onclick = ok;
    $$('#sheet input:not([type=checkbox])').forEach(i => i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
  });
}
function moreSheet() {
  const items = [['insights','chart','Insights','Charts and trends'],['clients','users','Clients','Money owed to you'],['cash','wallet','Cash','Cash in your pocket'],['settings','gear','Settings','Budgets, backups, theme']];
  openSheet(`<div class="sheet-h"><h2 id="sheet-title">More</h2><button class="icon-btn" data-x aria-label="Close">${icon('x')}</button></div>
    <div class="more-grid">${items.map(([t, i, n, s]) => `<button data-more="${t}" class="${TAB === t ? 'on' : ''}"><span class="mi">${icon(i)}</span><b>${n}</b><small>${s}</small></button>`).join('')}</div>`, () => {
    $$('#sheet [data-x]').forEach(b => b.onclick = () => closeSheet());
    $$('[data-more]').forEach(b => b.onclick = () => { const t = b.dataset.more; closeSheet(); go(t); });
  });
}

function clientSheet(p) {
  const v = p ? {...p} : {n: '', a: '', d: ''};
  openSheet(`<div class="sheet-h"><h2 id="sheet-title">${p ? 'Edit client' : 'New client'}</h2><button class="icon-btn" data-x aria-label="Close">${icon('x')}</button></div>
    <label class="f" for="cn">Client</label><input id="cn" value="${esc(v.n)}" placeholder="Who owes you">
    <label class="f" for="ca">Amount still owed</label><div class="big-amt"><span>${sym().trim()}</span><input id="ca" type="number" inputmode="decimal" min="0" value="${v.a === '' ? '' : v.a}" placeholder="0"></div>
    <p class="note">Leave at 0 if the fee is not agreed yet.</p>
    <label class="f" for="cd">Note</label><input id="cd" value="${esc(v.d)}" placeholder="When it is due, what it is for">
    <div class="actions"><button class="btn" data-x>Cancel</button><button class="btn primary" id="cok">${icon('check')}Save</button></div>
    ${p ? `<div class="actions" style="margin-top:10px"><button class="btn danger" id="cdel">${icon('trash')}Remove client</button></div>` : ''}`, () => {
    $$('#sheet [data-x]').forEach(b => b.onclick = () => closeSheet());
    $('#cok').onclick = () => {
      const n = $('#cn').value.trim(); if (!n) { $('#cn').focus(); return; }
      const o = {n, a: Math.max(0, parseFloat($('#ca').value) || 0), d: $('#cd').value.trim()};
      if (p) Object.assign(S.pending.find(z => z.id === p.id), o); else S.pending.push({id: uid(), got: 0, ...o});
      save(); closeSheet(); draw(); toast(p ? 'Client saved' : 'Client added');
    };
    if (p) $('#cdel').onclick = () => { const i = S.pending.findIndex(z => z.id === p.id), g = S.pending.splice(i, 1)[0]; save(); closeSheet(); draw(); toast('Client removed', 'Undo', () => { S.pending.splice(i, 0, g); save(); draw(); }); };
  });
}
function paySheet(p) {
  openSheet(`<div class="sheet-h"><h2 id="sheet-title">Payment from ${esc(p.n)}</h2><button class="icon-btn" data-x aria-label="Close">${icon('x')}</button></div>
    <p class="note">${p.a ? `${inr(p.a)} is still owed. Change the amount for a part payment.` : 'The fee is not agreed yet. Enter what you received.'}</p>
    <label class="f" for="pa">Amount received</label><div class="big-amt"><span>${sym().trim()}</span><input id="pa" type="number" inputmode="decimal" min="0" value="${p.a || ''}" placeholder="0"></div>
    <label class="f" for="pd">Date</label><input id="pd" type="date" value="${today()}">
    <div class="actions"><button class="btn" data-x>Cancel</button><button class="btn primary" id="pok">${icon('check')}Record payment</button></div>`, () => {
    $$('#sheet [data-x]').forEach(b => b.onclick = () => closeSheet());
    $('#pok').onclick = () => {
      const a = parseFloat($('#pa').value); if (!(a > 0)) { $('#pa').focus(); return; }
      const snapshot = JSON.stringify(S);
      S.entries.push({id: uid(), t: 'income', c: 'Income', a, n: p.n, m: 'upi', d: $('#pd').value || today()});
      const it = S.pending.find(z => z.id === p.id);
      if (it.a > 0 && a >= it.a) S.pending = S.pending.filter(z => z.id !== p.id);
      else if (it.a > 0) { it.a = Math.round((it.a - a) * 100) / 100; it.got = (it.got || 0) + a; }
      else it.got = (it.got || 0) + a;
      save(); closeSheet(); draw();
      toast(`${inr(a)} recorded`, 'Undo', () => { S = normalise(JSON.parse(snapshot)); save(); draw(); });
    };
  });
}
function promptSheet(title, label, value, onOk) {
  openSheet(`<div class="sheet-h"><h2 id="sheet-title">${esc(title)}</h2><button class="icon-btn" data-x aria-label="Close">${icon('x')}</button></div>
    <label class="f" for="pv">${esc(label)}</label><input id="pv" value="${esc(value)}">
    <div class="actions"><button class="btn" data-x>Cancel</button><button class="btn primary" id="pvok">Save</button></div>`, () => {
    $$('#sheet [data-x]').forEach(b => b.onclick = () => closeSheet());
    const ok = () => { const v = $('#pv').value.trim(); if (v) { closeSheet(); onOk(v); } };
    $('#pvok').onclick = ok; $('#pv').onkeydown = e => { if (e.key === 'Enter') ok(); };
    setTimeout(() => $('#pv').focus(), 60);
  });
}
function confirmSheet(title, body, btn, onOk, danger = true, alt) {
  openSheet(`<div class="sheet-h"><h2 id="sheet-title">${esc(title)}</h2><button class="icon-btn" data-x aria-label="Close">${icon('x')}</button></div>
    <p class="note">${body}</p>
    <div class="actions"><button class="btn" data-x>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" id="cfok">${esc(btn)}</button></div>
    ${alt ? `<button class="btn ghost block" id="cfalt" style="margin-top:10px">${esc(alt[0])}</button>` : ''}`, () => {
    $$('#sheet [data-x]').forEach(b => b.onclick = () => closeSheet());
    $('#cfok').onclick = () => { closeSheet(); onOk(); };
    if (alt) $('#cfalt').onclick = () => { closeSheet(); alt[1](); };
  });
}

/* ---------- settings ---------- */
function setTheme(t) { S.settings.theme = t; document.documentElement.dataset.theme = t; save(); }
function setPrivacy(on) { S.settings.privacy = on; document.documentElement.classList.toggle('privacy', on); save(); $$('[data-act=privacy]').forEach(b => b.classList.toggle('on', on)); }
function bindSettings() {
  $$('[data-th]').forEach(b => b.onclick = () => { setTheme(b.dataset.th); draw(); });
  $('#priv').onchange = e => setPrivacy(e.target.checked);
  $('#scur').onchange = e => { S.settings.currency = e.target.value; save(); draw(); toast('Currency changed'); };
  $('#sname').onchange = e => { S.settings.name = e.target.value.trim(); save(); };
  $('#ctgt').onchange = e => { S.settings.cashTarget = Math.max(0, +e.target.value || 0); save(); };
  $$('[data-bud]').forEach(i => i.onchange = () => { const v = Math.max(0, +i.value || 0); if (v) S.budgets[i.dataset.bud] = v; else delete S.budgets[i.dataset.bud]; save(); toast('Budget saved'); });
  $('#addcat').onclick = () => promptSheet('New category', 'Name', '', v => { if (S.cats.includes(v)) return toast('That category exists'); S.cats.push(v); save(); draw(); toast('Category added'); });
  $$('[data-rc]').forEach(b => b.onclick = () => { const old = S.cats[+b.dataset.rc]; promptSheet('Rename category', 'Name', old, v => {
    if (v === old) return; if (S.cats.includes(v)) return toast('That category exists');
    S.cats[+b.dataset.rc] = v; S.entries.forEach(x => { if (x.t === 'expense' && x.c === old) x.c = v; });
    if (S.budgets[old] != null) { S.budgets[v] = S.budgets[old]; delete S.budgets[old]; }
    save(); draw(); toast('Category renamed'); }); });
  $$('[data-dc]').forEach(b => b.onclick = () => { const c = S.cats[+b.dataset.dc], n = S.entries.filter(x => x.c === c && x.t === 'expense').length;
    if (S.cats.length <= 1) return toast('Keep at least one category');
    const to = S.cats.find(z => z !== c && z === 'Miscellaneous') || S.cats.find(z => z !== c);
    confirmSheet('Remove category', n ? `${plural(n, 'entry').replace('entrys', 'entries')} in ${esc(c)} will move to ${esc(to)}.` : `Remove ${esc(c)}?`, 'Remove', () => {
      S.entries.forEach(x => { if (x.t === 'expense' && x.c === c) x.c = to; }); S.cats = S.cats.filter(z => z !== c); delete S.budgets[c]; save(); draw(); toast('Category removed'); }); });
  $('#bk').onclick = () => { download(`expensio-backup-${today()}.json`, JSON.stringify(S, null, 1), 'application/json'); S.meta.lastBackup = new Date().toISOString(); save(); };
  $('#rs').onclick = () => $('#rsf').click();
  $('#rsf').onchange = e => readFile(e.target.files[0], txt => importJSON(txt));
  $('#icsv').onclick = () => $('#icsvf').click();
  $('#icsvf').onchange = e => readFile(e.target.files[0], txt => importCSV(txt));
  $('#ipaste').onclick = () => openSheet(`<div class="sheet-h"><h2 id="sheet-title">Paste data</h2><button class="icon-btn" data-x aria-label="Close">${icon('x')}</button></div>
      <p class="note">Paste a backup, a CSV from the old app, or the old app's raw saved data.</p><textarea id="pt" placeholder="Paste here"></textarea>
      <div class="actions"><button class="btn" data-x>Cancel</button><button class="btn primary" id="ptok">Import</button></div>`, () => {
      $$('#sheet [data-x]').forEach(b => b.onclick = () => closeSheet());
      $('#ptok').onclick = () => { const t = $('#pt').value.trim(); if (!t) return; closeSheet(); (t[0] === '{' ? importJSON : importCSV)(t); };
    });
  const r4 = $('#rev4'); if (r4) r4.onclick = () => { try { importJSON(localStorage.getItem(OLD_KEY)); } catch (e) { toast('Could not read old data'); } };
  const inst = $('#inst'); if (inst) inst.onclick = async () => { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; draw(); };
  $('#wipe').onclick = () => confirmSheet('Erase everything?', 'All entries, clients, budgets and categories on this device will be removed. This cannot be undone unless you have a backup.', 'Erase all data', () => {
    const keepS = S.settings; S = blank(); S.settings = keepS; save(); draw(); toast('All data erased'); });
}

/* ---------- import / export ---------- */
function readFile(f, cb) { if (!f) return; const r = new FileReader(); r.onload = () => cb(String(r.result)); r.onerror = () => toast('Could not read that file'); r.readAsText(f); }
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type: type + ';charset=utf-8'})); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  toast(`Saved ${name}`);
}
function csv(l, clients) {
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const rows = l.slice().sort((a, b) => a.d > b.d ? 1 : a.d < b.d ? -1 : 0).map(x => [x.d, x.t === 'withdraw' ? 'Cash withdrawal' : x.t === 'income' ? 'Income' : 'Expense', x.c, x.a, x.t === 'expense' ? (x.m === 'cash' ? 'Cash' : 'Card or online') : '', x.n, ''].map(q).join(','));
  // clients ride along as "Client owes" rows: Category = name, Amount = total, Received = paid so far
  const cr = (clients || []).map(p => ['', 'Client owes', p.n, p.a, '', p.d, p.got || 0].map(q).join(','));
  return '\ufeff' + ['Date,Type,Category,Amount,Paid with,Note,Received'].concat(rows, cr).join('\n');
}
function parseCSV(t) {
  t = t.replace(/^\ufeff/, ''); const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
const sig = x => [x.d, x.t, x.c, +x.a, (x.n || '').trim()].join('|');
function mergeEntries(list, label, quiet) {
  const have = new Set(S.entries.map(sig)); let added = 0, skipped = 0;
  list.forEach(x => { if (have.has(sig(x))) { skipped++; return; } have.add(sig(x)); S.entries.push(x); added++;
    if (x.t === 'expense' && x.c && !S.cats.includes(x.c)) S.cats.push(x.c); });
  save(); draw();
  if (!quiet) toast(`${label}: ${added} added${skipped ? `, ${skipped} already here` : ''}`);
  return {added, skipped};
}
function importCSV(txt) {
  const rows = parseCSV(txt); if (!rows.length) return toast('That CSV is empty');
  const h = rows[0].map(s => s.trim().toLowerCase());
  const ix = k => h.findIndex(c => c.startsWith(k));
  const iD = ix('date'), iT = ix('type'), iC = ix('category'), iA = ix('amount'), iM = ix('paid'), iN = ix('note'), iR = ix('received');
  if (iD < 0 || iA < 0) return toast('Could not find Date and Amount columns');
  const out = [], cl = [], num = v => parseFloat(String(v || '').replace(/[^\d.-]/g, '')) || 0;
  rows.slice(1).forEach(r => {
    const tt = (r[iT] || '').trim().toLowerCase();
    if (tt.startsWith('client')) { const n = (r[iC] || '').trim(); if (n) cl.push({id: uid(), n, a: num(r[iA]), d: (r[iN] || '').trim(), got: iR < 0 ? 0 : num(r[iR])}); return; }
    const t = tt.startsWith('income') ? 'income' : tt.startsWith('cash') || tt.startsWith('withdraw') ? 'withdraw' : 'expense';
    const a = parseFloat(String(r[iA] || '').replace(/[^\d.-]/g, '')); if (!(a > 0)) return;
    let d = (r[iD] || '').trim(); if (/^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(d)) { const [dd, mm, yy] = d.split(/[/-]/); d = `${yy}-${pad(mm)}-${pad(dd)}`; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    out.push({id: uid(), t, c: t === 'expense' ? ((r[iC] || '').trim() || 'Miscellaneous') : t === 'income' ? 'Income' : 'Cash', a, n: (r[iN] || '').trim(), d, m: t === 'expense' && (r[iM] || '').trim().toLowerCase() === 'cash' ? 'cash' : 'upi'});
  });
  if (!out.length && !cl.length) return toast('No entries found in that CSV');
  if (S.meta.sample) { const k = S.settings; S = blank(); S.settings = k; }
  const snap = JSON.stringify(S);
  const names = new Set(S.pending.map(p => p.n.trim().toLowerCase())); let nc = 0;
  cl.forEach(p => { if (!names.has(p.n.toLowerCase())) { names.add(p.n.toLowerCase()); S.pending.push(p); nc++; } });
  S.meta.source = 'import'; const res = mergeEntries(out, 'Imported', true);
  toast(`Imported ${res.added} ${res.added === 1 ? 'entry' : 'entries'}${nc ? `, ${plural(nc, 'client')}` : ''}${res.skipped ? `, ${res.skipped} already here` : ''}`, 'Undo', () => { S = normalise(JSON.parse(snap)); save(); draw(); });
}
function importJSON(txt) {
  let o; try { o = JSON.parse(txt); } catch (e) { return toast('That is not a valid backup file'); }
  if (o && o.v === 5 && Array.isArray(o.entries)) {
    return confirmSheet('Restore this backup?', `It has ${plural(o.entries.length, 'entry').replace('entrys', 'entries')} and ${plural((o.pending || []).length, 'client')}. It replaces what is on this device now.`, 'Restore', () => {
      S = normalise(o); S.meta.source = 'import'; save(); setTheme(S.settings.theme); setPrivacy(!!S.settings.privacy); draw(); toast('Backup restored'); }, false);
  }
  if (o && Array.isArray(o.e)) {
    const s = fromV4(o);
    return confirmSheet('Import old app data?', `${plural(s.entries.length, 'entry').replace('entrys', 'entries')} and ${plural(s.pending.length, 'client')}. Replace what is here, or merge?`, 'Replace', () => {
      const snap = JSON.stringify(S), keep = S.settings; S = s; S.settings = keep; S.meta.source = 'v4'; save(); draw();
      toast('Old data imported', 'Undo', () => { S = normalise(JSON.parse(snap)); save(); draw(); }); }, false,
      ['Merge instead', () => {
        const names = new Set(S.pending.map(p => p.n.trim().toLowerCase()));
        s.pending.forEach(p => { if (!names.has(p.n.trim().toLowerCase())) S.pending.push({...p, id: uid()}); });
        mergeEntries(s.entries.map(x => ({...x, id: uid()})), 'Merged'); }]);
  }
  toast('Unrecognised file');
}

/* ---------- toast ---------- */
let tt;
function toast(msg, act, fn) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${act ? `<button>${esc(act)}</button>` : ''}`;
  if (act) t.querySelector('button').onclick = () => { fn(); t.classList.remove('on'); };
  t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), act ? 5000 : 2400);
}

/* ---------- global events ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-t]'); if (t && !t.closest('#view')) { go(t.dataset.t); return; }
  const p = e.target.closest('#period [data-p]'); if (p) { S.settings.period = p.dataset.p; save(); draw(); return; }
  const a = e.target.closest('[data-act]'); if (!a) return;
  const act = a.dataset.act;
  if (act === 'add') entrySheet(null);
  if (act === 'withdraw') entrySheet(null, {t: 'withdraw'});
  if (act === 'cashspend') entrySheet(null, {t: 'expense', m: 'cash'});
  if (act === 'client') clientSheet(null);
  if (act === 'project') projectSheet(null);
  if (act === 'more') moreSheet();
  if (act === 'privacy') setPrivacy(!S.settings.privacy);
  if (act === 'theme') { const order = ['auto','dark','light']; setTheme(order[(order.indexOf(S.settings.theme) + 1) % 3]); toast('Theme: ' + S.settings.theme); if (TAB === 'settings') draw(); }
});
document.addEventListener('keydown', e => {
  if (document.documentElement.classList.contains('locked') || document.documentElement.classList.contains('onb')) return;
  if (e.key === 'Escape' && sheetOpen) { closeSheet(); return; }
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (typing || e.metaKey || e.ctrlKey || e.altKey || sheetOpen) return;
  const k = e.key.toLowerCase();
  if (k === 'n') { e.preventDefault(); entrySheet(null); }
  else if (k === '/') { e.preventDefault(); go('entries'); setTimeout(() => $('#q') && $('#q').focus(), 0); }
  else if (k === 'h') setPrivacy(!S.settings.privacy);
  else if (/^[1-7]$/.test(k)) go(['home','entries','projects','insights','clients','cash','settings'][+k - 1]);
});
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (TAB === 'settings') draw(); });
window.addEventListener('storage', e => { if (e.key === KEY && e.newValue) { S = normalise(JSON.parse(e.newValue)); draw(); } });

/* ---------- service worker + updates ---------- */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  let reloading = false;
  const hadCtrl = !!navigator.serviceWorker.controller; // first visit: don't reload when the worker takes over
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtrl && !reloading) { reloading = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js').then(reg => {
    const ask = w => { $('#update').classList.add('on'); $('#reload').onclick = () => w.postMessage('skip'); };
    if (reg.waiting && navigator.serviceWorker.controller) ask(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask(w); }); });
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
  }).catch(() => {});
}

/* ---------- start ---------- */
setPrivacy(!!S.settings.privacy);
const params = new URLSearchParams(location.search);
go(location.hash.slice(1) || 'home');
if (params.get('add')) { history.replaceState(null, '', location.pathname + location.hash); entrySheet(null, {t: params.get('add') === 'income' ? 'income' : 'expense'}); }
if (!localStorage.getItem(OB_KEY)) { if (S.entries.length || S.pending.length || S.projects.length) { localStorage.setItem(OB_KEY, '1'); document.documentElement.classList.remove('onb'); } else onboard(); }
if (S.meta.source === 'v4' && !S.meta.migratedNotice) { S.meta.migratedNotice = true; save(); toast(`Moved ${S.entries.length} entries from the previous version`); }

/* ---------- sample data + onboarding ---------- */
function sampleData() {
  const dd = n => iso(new Date(Date.now() - n * 864e5)), e = [];
  const add = (t, c, a, n, ago, m) => e.push({id: uid(), t, c, a, n, d: dd(ago), m: m || 'upi'});
  [[58, 'Website project', 1200], [41, 'Logo design', 450], [25, 'Consulting', 800], [9, 'Monthly retainer', 600]].forEach(([g, n, a]) => add('income', 'Income', a, n, g));
  for (let g = 59; g >= 0; g -= 2) add('expense', 'Food', 8 + (g * 7) % 19, g % 6 ? 'Lunch' : 'Dinner out', g);
  for (let g = 58; g >= 0; g -= 3) add('expense', 'Transport', 3 + (g * 5) % 8, 'Ride', g);
  [[52, 'Bills', 60, 'Internet'], [22, 'Bills', 60, 'Internet'], [36, 'Shopping', 85, 'Headphones'], [11, 'Shopping', 40, 'Books'], [28, 'Health', 30, 'Pharmacy'], [6, 'Fun', 24, 'Movie night'], [47, 'Business', 29, 'Design tool'], [17, 'Business', 29, 'Design tool']].forEach(([g, c, a, n]) => add('expense', c, a, n, g));
  add('withdraw', 'Cash', 100, 'ATM', 14); add('expense', 'Food', 12, 'Street food', 13, 'cash');
  const s = blank(); s.settings = S.settings; s.entries = e;
  s.pending = [{id: uid(), n: 'Northwind Studio', a: 900, d: 'Due next week', got: 300}, {id: uid(), n: 'Acme Co.', a: 450, d: 'Invoice sent', got: 0}];
  s.projects = [{id: uid(), name: 'Brand refresh', client: 'Acme Co.', date: dd(30), due: iso(new Date(Date.now() + 10 * 864e5)), fee: 1500, status: 'active', note: '', pays: [{id: uid(), a: 600, d: dd(20), n: 'Deposit', eid: ''}]}];
  s.meta.sample = true; s.meta.source = 'sample';
  return normalise(s);
}
function guessCur() { const r = ((navigator.language || '').split('-')[1] || '').toUpperCase();
  const m = {IN: 'INR', US: 'USD', GB: 'GBP', AU: 'AUD', CA: 'CAD', CH: 'CHF', CN: 'CNY', JP: 'JPY', AE: 'AED'};
  return m[r] || ('DE FR IT ES NL IE PT BE AT FI GR'.split(' ').includes(r) ? 'EUR' : 'USD'); }
function onboard() {
  const html = document.documentElement; html.classList.add('onb');
  let i = 0, cur = S.settings.currency || guessCur(), busy = false;
  const root = document.createElement('div'); root.className = 'ob'; root.id = 'ob'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Welcome to Expensio');
  const bars = [50, 82, 64, 112, 92].map((h, k) => `<rect class="bar" x="${16 + k * 42}" y="${140 - h}" width="26" height="${h}" rx="9" style="--d:${.12 * k}s;fill:var(--c${[1, 4, 3, 1, 5][k]})"/>`).join('');
  const rows = [[20, 'c1', .75], [64, 'c4', .4], [108, 'c3', 0.9]].map(([y, c, w], k) => `<g class="crd" style="--d:${.15 * k}s"><rect x="10" y="${y}" width="200" height="38" rx="13" fill="var(--s2)" stroke="var(--line2)"/><circle cx="32" cy="${y + 19}" r="9" fill="var(--${c})"/><rect x="50" y="${y + 9}" width="64" height="7" rx="3.5" fill="var(--faint)"/><rect x="50" y="${y + 22}" width="120" height="6" rx="3" fill="var(--s3)"/><rect class="fill" x="50" y="${y + 22}" width="${120 * w}" height="6" rx="3" fill="var(--${c})" style="--d:${.15 * k + .35}s"/></g>`).join('');
  const slides = [
    `<div class="ob-logo"><i></i><i></i><img src="assets/icon.svg" alt="" width="104" height="104"></div><h2>Expensio</h2><p>Money, made calm. Track what you earn, spend and are owed, privately.</p>`,
    `<svg class="art" viewBox="0 0 226 160" aria-hidden="true">${bars}<path class="trend" d="M29 74C66 62 84 92 113 56S172 42 197 22"/><circle class="dot" cx="197" cy="22" r="6"/></svg><h2>See where it goes</h2><p>Income, spending, budgets and a clear monthly picture. No spreadsheets.</p>`,
    `<svg class="art" viewBox="0 0 220 160" aria-hidden="true">${rows}<g class="tick"><circle cx="196" cy="39" r="11" fill="var(--pos)"/><path d="M190.5 39l4 4 7-8" fill="none" stroke="#0e0f11" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g></svg><h2>Get paid, on time</h2><p>Track clients and projects with part payments, so you always know who owes you what.</p>`,
    `<svg class="art" viewBox="0 0 220 160" aria-hidden="true"><circle class="ring" cx="110" cy="84" r="46"/><circle class="ring r2" cx="110" cy="84" r="46"/><rect x="78" y="76" width="64" height="50" rx="14" fill="var(--s3)" stroke="var(--line2)"/><path class="shk" d="M90 76V64a20 20 0 0 1 40 0v12" fill="none" stroke="var(--gold)" stroke-width="7" stroke-linecap="round"/><circle cx="110" cy="98" r="6" fill="var(--gold)"/><rect x="107.5" y="100" width="5" height="12" rx="2.5" fill="var(--gold)"/></svg><h2>Locked to you</h2><p>Everything stays on this device. Add a PIN or fingerprint and nobody else gets in.</p>`,
    `<h2>Make it yours</h2><label class="f" for="ob-name" style="text-align:left;width:100%">Your name <span style="opacity:.6">(optional)</span></label><input id="ob-name" autocomplete="given-name" placeholder="What should we call you?" maxlength="30" value="${esc(S.settings.name)}"><label class="f" style="text-align:left;width:100%">Currency</label><div class="cur-grid">${CURS.map(c => `<button type="button" class="cur" data-cur="${c[0]}" title="${c[3]}"><b>${esc(c[1].trim())}</b><small>${c[0]}</small></button>`).join('')}</div><button class="btn primary block w-go" id="ob-go">${icon('plus')}Start fresh</button><div class="w-alt"><span>Already have data?</span><button id="ob-csv">Import CSV</button><i>·</i><button id="ob-json">Restore backup</button><i>·</i><button id="ob-demo">Try sample data</button></div><input type="file" id="ob-cf" accept=".csv,text/csv" hidden><input type="file" id="ob-jf" accept=".json,application/json" hidden>`
  ];
  root.innerHTML = `<div class="ob-top"><span class="logo">Expensio</span><button class="ob-skip" id="ob-skip">Skip</button></div>
    <div class="ob-view"><div class="ob-track">${slides.map(h => `<section class="ob-slide"><div class="ob-in">${h}</div></section>`).join('')}</div></div>
    <div class="ob-foot"><div class="ob-dots">${slides.map(() => '<i></i>').join('')}</div><button class="btn primary" id="ob-next">Next</button></div>`;
  document.body.appendChild(root);
  const $s = sel => root.querySelectorAll(sel), last = slides.length - 1;
  function show(n) {
    i = Math.max(0, Math.min(last, n));
    root.querySelector('.ob-track').style.transform = `translateX(-${i * 100}%)`;
    $s('.ob-slide').forEach((s, k) => { s.classList.toggle('on', k === i); s.inert = k !== i; });
    $s('.ob-dots i').forEach((d, k) => d.classList.toggle('on', k === i));
    root.querySelector('.ob-foot').style.visibility = i === last ? 'hidden' : '';
    root.querySelector('#ob-skip').style.visibility = i === last ? 'hidden' : '';
    $s('.cur').forEach(b => b.classList.toggle('on', b.dataset.cur === cur));
  }
  function finish(mode, txt) {
    if (busy) return; busy = true;
    S.settings.name = root.querySelector('#ob-name').value.trim(); S.settings.currency = cur;
    if (mode === 'sample') { S = sampleData(); } else if (mode === 'fresh') S.meta.started = true;
    save(); localStorage.setItem(OB_KEY, '1'); html.classList.remove('onb'); root.classList.add('out'); setTimeout(() => root.remove(), 480);
    draw();
    if (mode === 'csv') importCSV(txt); else if (mode === 'json') setTimeout(() => importJSON(txt), 350);
    if (mode !== 'json' && window.MoneyLock) setTimeout(() => MoneyLock.intro(), 650);
    else if (mode === 'json') toast('Tip: add a PIN in Settings');
  }
  root.querySelector('#ob-next').onclick = () => show(i + 1);
  root.querySelector('#ob-skip').onclick = () => show(last);
  $s('.cur').forEach(b => b.onclick = () => { cur = b.dataset.cur; show(i); });
  root.querySelector('#ob-go').onclick = () => finish('fresh');
  root.querySelector('#ob-demo').onclick = () => finish('sample');
  root.querySelector('#ob-csv').onclick = () => root.querySelector('#ob-cf').click();
  root.querySelector('#ob-json').onclick = () => root.querySelector('#ob-jf').click();
  root.querySelector('#ob-cf').onchange = e => readFile(e.target.files[0], t => finish('csv', t));
  root.querySelector('#ob-jf').onchange = e => readFile(e.target.files[0], t => finish('json', t));
  let x0 = null; root.addEventListener('touchstart', e => { x0 = e.target.closest('input,.cur-grid') ? null : e.touches[0].clientX; }, {passive: true});
  root.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1)); x0 = null; }, {passive: true});
  root.addEventListener('keydown', e => { if (e.key === 'ArrowRight' && e.target.tagName !== 'INPUT') show(i + 1); else if (e.key === 'ArrowLeft' && e.target.tagName !== 'INPUT') show(i - 1); else if (e.key === 'Enter' && i < last && e.target.tagName !== 'BUTTON') show(i + 1); else if (e.key === 'Enter' && e.target.id === 'ob-name') finish('fresh'); });
  show(0); root.querySelector('#ob-next').focus({preventScroll: true});
}

window.__money = {get state() { return S; }, calc, inPeriod, owed, cashLeft, VERSION};
})();
