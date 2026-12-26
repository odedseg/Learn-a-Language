// Progress storage. Saved in this browser always; also in the learner's private cloud document when the
// page runs inside claude.ai, so progress follows them between devices.
const KEY = 'layers.v1';
const NEW_COURSE = () => ({ cards: {}, done: {}, days: {}, lab: {}, resetAt: 0 });
const DEFAULTS = { course: 'ru', settings: { stress: true, goal: 10, rate: 0.9, retention: 0.9, listen: true }, courses: {} };

let mem;
let cloud = null, timer = null, busy = false;
const listeners = new Set();

export function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage blocked or damaged: start fresh in memory */ }
  mem = { ...structuredClone(DEFAULTS), ...(raw || {}) };
  mem.settings = { ...DEFAULTS.settings, ...mem.settings };
  return mem;
}
export const state = () => mem;
export const course = (id = mem.course) => (mem.courses[id] ??= NEW_COURSE());
export const onSync = f => listeners.add(f);

function saveLocal() {
  try { localStorage.setItem(KEY, JSON.stringify(mem)); return true; } catch { return false; }
}
export function save() {
  const ok = saveLocal();
  if (cloud) { clearTimeout(timer); timer = setTimeout(sync, 4000); }
  return ok;
}

const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
const num = x => Number.isFinite(x) ? x : 0;

/** Accept only the expected shape, so a damaged backup cannot break the app. */
export function clean(p) {
  const out = NEW_COURSE();
  if (!isObj(p)) return out;
  out.resetAt = num(p.resetAt);
  if (isObj(p.cards)) for (const [k, c] of Object.entries(p.cards)) {
    if (isObj(c) && c.s > 0 && c.d > 0 && Number.isFinite(c.due) && c.last > 0) out.cards[k] = { s: +c.s, d: +c.d, due: +c.due, last: +c.last, n: num(c.n), l: num(c.l) };
  }
  if (isObj(p.done)) for (const [k, t] of Object.entries(p.done)) if (num(t)) out.done[k] = t;
  if (isObj(p.days)) for (const [k, d] of Object.entries(p.days)) if (isObj(d)) out.days[k] = { n: num(d.n), ok: num(d.ok), sec: num(d.sec), rev: num(d.rev), les: num(d.les), lab: num(d.lab) };
  if (isObj(p.lab)) for (const [k, v] of Object.entries(p.lab)) if (Array.isArray(v)) out.lab[k] = [num(v[0]), num(v[1])];
  return out;
}

/** Merge two copies of one course: the most recent review of each card wins; counters keep the larger value. */
export function merge(a, b) {
  a = clean(a); b = clean(b);
  if (a.resetAt !== b.resetAt) return a.resetAt > b.resetAt ? a : b;
  const out = NEW_COURSE();
  out.resetAt = a.resetAt;
  for (const src of [a, b]) {
    for (const [k, c] of Object.entries(src.cards)) if (!out.cards[k] || c.last > out.cards[k].last) out.cards[k] = c;
    for (const [k, t] of Object.entries(src.done)) out.done[k] = Math.min(t, out.done[k] || Infinity);
    for (const [k, d] of Object.entries(src.days)) { const o = out.days[k] ??= {}; for (const f in d) o[f] = Math.max(o[f] || 0, d[f]); }
    for (const [k, v] of Object.entries(src.lab)) if (!out.lab[k] || v[0] > out.lab[k][0]) out.lab[k] = v;
  }
  return out;
}

export function reset() {
  mem.courses[mem.course] = { ...NEW_COURSE(), resetAt: Date.now() };
  delete mem.session;
  save();
}

export const exportCode = () => btoa(unescape(encodeURIComponent(JSON.stringify({ v: 1, course: mem.course, data: course() }))));
export function importCode(code) {
  const o = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
  if (o?.v !== 1 || !isObj(o.data)) throw new Error('bad backup');
  const incoming = clean(o.data);
  incoming.resetAt = course().resetAt;
  mem.courses[mem.course] = merge(course(), incoming);
  save();
}

export async function connectCloud() {
  if (!window.claude?.use) return;
  try {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return;
    const id = await user.id();
    if (!id) return;
    cloud = c => db.doc(`data/users/${id}/${c}`);
    await sync();
  } catch { cloud = null; }
}

async function sync() {
  if (!cloud) return;
  if (busy) { clearTimeout(timer); timer = setTimeout(sync, 3000); return; }
  busy = true;
  const id = mem.course;
  try {
    const snap = await cloud(id).get();
    if (!snap.exists && snap.metadata?.fromCache) return; // offline: absence proves nothing
    const remote = snap.exists ? snap.data() : null;
    const before = JSON.stringify(course(id));
    const merged = remote ? merge(course(id), remote) : course(id);
    mem.courses[id] = merged;
    saveLocal();
    if (!remote || JSON.stringify(clean(remote)) !== JSON.stringify(clean(merged))) await cloud(id).set(JSON.parse(JSON.stringify(merged)));
    if (JSON.stringify(merged) !== before) listeners.forEach(f => f());
  } catch { /* stays saved locally; the next save tries again */ } finally { busy = false; }
}
