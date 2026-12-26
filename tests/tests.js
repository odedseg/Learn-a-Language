import { courses } from '../courses/index.js';
import * as srs from '../js/srs.js';
import * as eng from '../js/engine.js';
import { merge, clean } from '../js/store.js';
import { norm, tokens, plain, tiles, similarity } from '../js/text.js';

const fails = []; let n = 0;
const ok = (c, m) => { n++; if (!c) fails.push(m); };
const near = (a, b, e, m) => ok(Math.abs(a - b) <= e, `${m}: got ${a}, expected ${b}`);

// --- scheduler ---
near(srs.recall(10, 10), 0.9, 1e-9, 'recall at t = stability is 90%');
near(srs.interval(10), 10, 0, 'interval equals stability at 90% retention');
// Published FSRS-6 worked example: D5, S100, 90% retention gives 250 days; D10 gives 125.
near(srs.nextStability(100, 5, 0.9, 3), 250, 1, 'FSRS example D5');
near(srs.nextStability(100, 10, 0.9, 3), 125, 1, 'FSRS example D10');
ok(srs.nextStability(10, 5, 0.9, 1) < 10, 'a lapse shortens stability');
const T0 = new Date(2026, 0, 5, 12).getTime(), D = 864e5;
let c = srs.review(null, 3, 0.9, T0); const gaps = [];
for (let i = 0, t = T0; i < 6; i++) { const gap = c.due - srs.dayNum(t); gaps.push(gap); t += gap * D; c = srs.review(c, 3, 0.9, t); }
ok(gaps.every((g, i) => !i || g > gaps[i - 1] || g === 365), 'intervals expand on success: ' + gaps);
ok(srs.review(c, 1, 0.9, c.last + 30 * D).l === 1, 'lapse counted');
ok(srs.dayNum(new Date(2026, 2, 28, 0, 1)) - srs.dayNum(new Date(2026, 2, 27, 23, 59)) === 1, 'day changes at local midnight across DST');

// --- answers ---
ok(eng.judge('спасибо', 'спаси́бо', 'type') === 'ok', 'stress ignored');
ok(eng.judge('еще', 'ещё', 'type') === 'ok', 'е accepted for ё');
ok(eng.judge('спосибо', 'спаси́бо', 'type') === 'near', 'one slip');
ok(eng.judge('собка', 'соба́ка', 'type') === 'near', 'one missing letter');
ok(eng.judge('дам', 'дом', 'type') === 'no', 'short words must be exact');
ok(eng.judge('там кот', 'Кот там.', 'build') === 'order', 'free word order');
ok(eng.judge('как вас зовут', 'как вас зову́т?', 'build') === 'ok', 'punctuation ignored');
ok(similarity('Я из Израиля', 'Я из Изра́иля.') === 1, 'speech match');

// --- storage ---
const card = (last, s = 3) => ({ s, d: 5, due: 1, last, n: 1, l: 0 });
let m = merge({ cards: { a: card(5), b: card(1) }, days: { x: { n: 2 } } }, { cards: { a: card(9, 7) }, days: { x: { n: 4 } } });
ok(m.cards.a.s === 7 && m.cards.b && m.days.x.n === 4, 'merge keeps newest review');
m = merge({ resetAt: 100, cards: {} }, { resetAt: 0, cards: { a: card(5) } });
ok(!Object.keys(m.cards).length, 'a reset is not undone by an older copy');
ok(!Object.keys(clean({ cards: { a: { s: 'x' } } }).cards).length, 'damaged cards dropped');

// --- course content ---
for (const C of Object.values(courses)) {
  const ix = eng.indexCourse(C), at = l => `${C.id}/${l.id}`;
  const letters = C.lessons.flatMap(l => [...(l.letters || '')]);
  ok(new Set(letters).size === letters.length && letters.length === Object.keys(C.letters).length, 'every letter taught once: ' + letters.length);
  ok(new Set(Object.values(C.letters).map(x => x[0])).size === letters.length, 'letter sounds are distinct');
  const kb = C.keyboard.join('');
  ok(letters.every(x => kb.includes(x.toLowerCase())), 'keyboard has every letter');
  const he = new Map(), keys = new Set(), known = new Set(C.names.map(norm)), seenLetters = new Set();
  C.lessons.forEach((l, li) => {
    ok(C.units.some(u => u.id === l.unit), at(l) + ' unit exists');
    [...(l.letters || '')].forEach(x => seenLetters.add(x.toLowerCase()));
    for (const w of l.words) {
      ok(!he.has(w[1]), `${at(l)} Hebrew "${w[1]}" is ambiguous with ${he.get(w[1])}`); he.set(w[1], w[0]);
      ok(!keys.has(eng.wordKey(w)), `${at(l)} duplicate word ${w[0]}`); keys.add(eng.wordKey(w));
      tokens(w[0]).forEach(t => known.add(t));
    }
    [...(l.forms ? tokens(l.forms) : []), ...(l.extra || []).map(norm)].forEach(t => known.add(t));
    const texts = [...l.sentences.map(s => s[0]), ...(l.dialog?.lines || []).map(x => x[1]), ...(l.cloze || []).map(x => x[0].replace('___', x[1]))];
    for (const t of texts) {
      for (const k of tokens(t)) ok(known.has(k), `${at(l)} "${t}" uses untaught word: ${k}`);
      for (const w of t.split(/\s+/)) {
        const v = (plain(w).match(/[аеёиоуыэюя]/gi) || []).length, name = C.names.includes(w.replace(/[^\p{L}]/gu, ''));
        ok(v < 2 || /[\u0301ё]/i.test(w) || name, `${at(l)} no stress mark: ${w}`);
        ok((w.match(/\u0301/g) || []).length <= 1 + (w.match(/-/g) || []).length, `${at(l)} two stress marks: ${w}`);
      }
    }
    if (l.letters) for (const t of [...l.words.map(w => w[0]), ...l.sentences.map(s => s[0])]) for (const ch of norm(t).replace(/[\s-]/g, '')) ok(seenLetters.has(ch), `${at(l)} "${t}" uses letter not yet taught: ${ch}`);
    for (const x of l.cloze || []) { ok(x[0].includes('___') && !x[2].includes(x[1]) && new Set(x[2]).size === 2, `${at(l)} cloze ${x[0]}`); ok(x[4], `${at(l)} cloze has explanation`); }
    const braces = JSON.stringify([l.note, l.cloze]); ok((braces.match(/\{[^{}"]*\}/g) || []).every(b => !/[א-ת]/.test(b)), at(l) + ' Hebrew inside Russian braces');
    if (l.dialog) ok(new Set(l.dialog.o).size === 3, at(l) + ' dialog options');

    for (let k = 0; k < 15; k++) for (const st of eng.lessonSteps(ix, l)) {
      if (st.opts) ok(st.opts.includes(st.a) && new Set(st.opts).size === st.opts.length && st.opts.length >= 3, `${at(l)} options for ${st.ru || st.big}: ${st.opts}`);
      if (st.t === 'build') ok(eng.judge(tiles(st.ru, C.names).join(' '), st.ru, 'build') === 'ok' && tiles(st.ru, C.names).every(t => st.tiles.includes(t)), `${at(l)} buildable ${st.ru}`);
      if (st.t === 'spell') { const pool = [...st.letters]; ok([...plain(st.ru).toLowerCase().replace(/[^а-яё]/g, '')].every(ch => { const i = pool.indexOf(ch); if (i < 0) return false; pool.splice(i, 1); return true; }), `${at(l)} spellable ${st.ru}`); }
      if (st.card) ok(eng.resolves(ix, st.card), 'card resolves ' + st.card);
    }
  });
  C.contrasts.forEach(x => x.pairs.forEach(p => ok(p.length === 4 && plain(p[0]) !== plain(p[1]), 'pair ' + p)));

  // A whole simulated year: one lesson a day, 90% correct, and the daily load must stay humane.
  const cards = {}; let peak = 0, total = 0;
  for (let d = 0; d < 365; d++) {
    const now = T0 + d * D;
    const due = eng.dueCards(ix, cards, now); peak = Math.max(peak, due.length); total += due.length;
    ok(new Set(due.map(k => k.replace(/:[rp]$/, ''))).size === due.length, 'one direction per word per day');
    for (const k of due) { eng.reviewStep(ix, k, cards[k]); cards[k] = srs.review(cards[k], Math.random() < 0.9 ? 3 : 1, 0.9, now); }
    const l = C.lessons[d]; if (l) eng.lessonCards(l).forEach(k => { cards[k] = srs.review(null, 3, 0.9, now); });
  }
  window.load = { cards: Object.keys(cards).length, words: ix.words.size, sentences: ix.sents.size, peakDue: peak, meanDue: +(total / 365).toFixed(1), steps: C.lessons.map(l => eng.lessonSteps(ix, l).length) };
}
window.result = { checks: n, fails: [...new Set(fails)], load: window.load };
document.getElementById('out').textContent = JSON.stringify(window.result, null, 1);
