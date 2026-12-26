// Text helpers shared by every course. No DOM access here, so the tests can use it directly.
const ACUTE = /\u0301/g;

export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const plain = s => s.replace(ACUTE, '');

/** Form used to compare answers: no stress, case or punctuation; ё counts as е, as in ordinary Russian print. */
export const norm = s => plain(s).toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();
export const tokens = s => norm(s).split(' ').filter(t => t && t !== '-');

/** Words of a sentence as tiles: stress kept, punctuation dropped, lower case unless a name. */
export function tiles(s, names = []) {
  return s.split(/\s+/).map(w => w.replace(/[^\p{L}\p{M}\p{N}-]/gu, '')).filter(w => w && w !== '-')
    .map(w => names.includes(plain(w)) || keepCase(w) ? w : w.toLowerCase());
}
const PLACES = /^(Москв|Израил)/;
const keepCase = w => PLACES.test(plain(w));

export function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
export function similarity(a, b) {
  a = norm(a); b = norm(b);
  return 1 - distance(a, b) / Math.max(a.length, b.length, 1);
}

export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const pick = (list, n) => shuffle(list).slice(0, n);
