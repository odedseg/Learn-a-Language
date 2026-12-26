// Builds sessions out of course data. A session is plain JSON, so it survives the phone closing the app.
import { shuffle, pick, tiles, plain, norm } from './text.js';
import { currentRecall, dayNum } from './srs.js';

export const wordKey = w => 'w:' + plain(w[0]);
export const sentKey = (lesson, i) => `s:${lesson.id}:${i}`;

/** Lookup tables over one course. */
export function indexCourse(course) {
  const words = new Map(), sents = new Map(), letters = new Map();
  course.lessons.forEach((lesson, li) => {
    lesson.words.forEach(w => words.set(wordKey(w), { w, lesson, li }));
    lesson.sentences.forEach((s, i) => sents.set(sentKey(lesson, i), { s, lesson, li }));
    for (const ch of lesson.letters || '') letters.set('l:' + ch, { ch, lesson, li });
  });
  return { course, words, sents, letters };
}

const wordsUpTo = (ix, li) => [...ix.words.values()].filter(x => x.li <= li).map(x => x.w);

/** Three plausible wrong answers: same lesson first, then older words. */
function others(ix, w, li, field, n = 3) {
  const same = shuffle(ix.course.lessons[li].words);
  const older = shuffle(wordsUpTo(ix, Math.max(li, 1)));
  const out = [];
  for (const o of [...same, ...older]) {
    if (out.length === n) break;
    if (o !== w && o[field] !== w[field] && !out.includes(o[field])) out.push(o[field]);
  }
  return out;
}

export const step = {
  meaning: (ix, w, li, audio, card) => ({ t: 'mc', card, audio, ru: w[0], ask: audio ? 'מה שמעתם?' : 'מה הפירוש?', opts: shuffle([w[1], ...others(ix, w, li, 1)]), a: w[1], he: w[1] }),
  /** Hebrew to Russian. Phrases are assembled from words, single words from letters or the keyboard. */
  produce: (ix, w, li, card, typed) => /\s/.test(w[0]) ? step.build(ix, w, li, card) : typed ? step.type(w, card) : step.spell(w, card),
  spell: (w, card) => {
    const target = plain(w[0]).toLowerCase();
    const extra = pick([...'аеионтсрлмы'].filter(c => !target.includes(c)), 2);
    return { t: 'spell', card, ru: w[0], he: w[1], letters: shuffle([...target.replace(/[\s?-]/g, ''), ...extra]) };
  },
  type: (w, card) => ({ t: 'type', card, ru: w[0], he: w[1] }),
  recall: (w, card) => ({ t: 'recall', card, ru: w[0], he: w[1] }),
  letter: (ix, ch, li, card) => {
    const L = ix.course.letters, known = ix.course.lessons.slice(0, Math.max(li, 0) + 1).flatMap(l => [...(l.letters || '')]);
    return { t: 'mc', card, big: ch, ask: 'איזה צליל יש לאות?', opts: shuffle([L[ch][0], ...pick(known.filter(c => c !== ch), 3).map(c => L[c][0])]), a: L[ch][0] };
  },
  build: (ix, s, li, card, audio) => {
    const right = tiles(s[0], ix.course.names);
    const used = new Set(right.map(norm));
    // Best distractors are the easily confused ones: wrong endings and words from the same lesson.
    const fits = list => [...new Set(list.map(w => w.toLowerCase()))].filter(w => !/[\s?]/.test(w) && !used.has(norm(w)));
    const lesson = ix.course.lessons[li], n = right.length < 3 ? 2 : 3;
    const close = pick(fits([...(lesson.cloze || []).flatMap(c => c[2]), ...lesson.words.map(w => w[0])]), n);
    const extra = [...close, ...pick(fits(wordsUpTo(ix, li).map(w => w[0])).filter(w => !close.includes(w)), n - close.length)];
    return { t: 'build', card, audio, ru: s[0], he: s[1], tiles: shuffle([...right, ...extra]) };
  },
  sentence: (lesson, i, card) => {
    const s = lesson.sentences[i];
    return { t: 'mc', card, audio: true, sentence: true, ru: s[0], ask: 'מה נאמר?', opts: shuffle([s[1], ...pick(lesson.sentences.filter(x => x !== s), 2).map(x => x[1])]), a: s[1], he: s[1] };
  },
  cloze: c => ({ t: 'cloze', ru: c[0], a: c[1], opts: shuffle([c[1], ...c[2]]), he: c[3], why: c[4] }),
};

/** A new lesson: meet a few words, retrieve them at once, retrieve again after a delay, then use them. */
export function lessonSteps(ix, lesson) {
  const li = ix.course.lessons.indexOf(lesson), out = [{ t: 'goal' }];
  const L = [...(lesson.letters || '')];
  for (let i = 0; i < L.length; i += 3) {
    const part = L.slice(i, i + 3);
    part.forEach(ch => out.push({ t: 'letter', ch }));
    shuffle(part).forEach(ch => out.push(step.letter(ix, ch, li, 'l:' + ch)));
  }
  shuffle(L).forEach(ch => out.push({ ...step.letter(ix, ch, li, 'l:' + ch), again: true }));

  let waiting = [];
  for (let i = 0; i < lesson.words.length; i += 3) {
    const part = lesson.words.slice(i, i + 3);
    part.forEach(w => {
      // Guessing a transparent word before seeing the answer is a cheap pre-test; it is never scored.
      if (w[2]?.c) out.push({ ...step.meaning(ix, w, li, false), ask: 'ננחש לפני שלומדים: מה הפירוש?', guess: true });
      out.push({ t: 'intro', w });
    });
    shuffle(part).forEach((w, k) => {
      if (lesson.letters && w[2]?.p && k === 0) out.push(readStep(lesson, w));
      out.push(step.meaning(ix, w, li, k % 2 === 0, wordKey(w) + ':r'));
    });
    shuffle(waiting).forEach(w => out.push(step.produce(ix, w, li, wordKey(w) + ':p')));
    waiting = part;
  }
  out.push({ t: 'note' });
  const drills = [...shuffle(waiting).map(w => step.produce(ix, w, li, wordKey(w) + ':p')), ...(lesson.cloze || []).map(step.cloze)];
  out.push(...shuffle(drills));
  lesson.sentences.forEach((s, i) => { if (i % 2 === 0) out.push(step.sentence(lesson, i)); });
  shuffle(lesson.sentences.map((s, i) => i)).forEach(i => out.push(step.build(ix, lesson.sentences[i], li, sentKey(lesson, i))));
  if (lesson.dialog) out.push({ t: 'dialog' });
  pick(lesson.sentences, 2).forEach(s => out.push({ t: 'speak', ru: s[0], he: s[1] }));
  return out;
}

function readStep(lesson, w) {
  const wrong = pick(lesson.words.filter(x => x !== w && x[2]?.p), 3).map(x => x[2].p);
  return { t: 'mc', ru: w[0], mute: true, ask: 'איך קוראים את זה?', opts: shuffle([w[2].p, ...wrong]), a: w[2].p, he: w[1] };
}

/** Every card a finished lesson puts into long-term review. */
export function lessonCards(lesson) {
  return [
    ...[...(lesson.letters || '')].map(ch => 'l:' + ch),
    ...lesson.words.flatMap(w => [wordKey(w) + ':r', wordKey(w) + ':p']),
    ...lesson.sentences.map((s, i) => sentKey(lesson, i)),
  ];
}

const base = key => key.replace(/:[rp]$/, '');
export function resolves(ix, key) {
  const b = base(key);
  return ix.words.has(b) || ix.sents.has(b) || ix.letters.has(b);
}

/** Due cards, weakest memory first, one direction per word per day so one answer does not give away the other. */
export function dueCards(ix, cards, now = Date.now()) {
  const today = dayNum(now), seen = new Set();
  return Object.keys(cards)
    .filter(k => resolves(ix, k) && cards[k].due <= today)
    .sort((a, b) => currentRecall(cards[a], now) - currentRecall(cards[b], now))
    .filter(k => !seen.has(base(k)) && seen.add(base(k)));
}

/** The task gets harder as the memory gets stronger. */
export function reviewStep(ix, key, card) {
  if (key.startsWith('l:')) { const x = ix.letters.get(key); return step.letter(ix, x.ch, x.li, key); }
  if (key.startsWith('s:')) { const x = ix.sents.get(key); return step.build(ix, x.s, x.li, key, card.s > 12 && Math.random() < 0.5); }
  const { w, li } = ix.words.get(base(key));
  if (key.endsWith(':p')) return step.produce(ix, w, li, key, card.s > 6);
  return card.s > 10 ? step.recall(w, key) : step.meaning(ix, w, li, Math.random() < 0.6, key);
}

export function reviewSteps(ix, cards, limit = 20, now = Date.now()) {
  const keys = dueCards(ix, cards, now).slice(0, limit);
  return shuffle(keys).map(k => reviewStep(ix, k, cards[k]));
}

/** Judge a typed or assembled answer: 'ok', 'near' (one slip), 'order' (right words, other order) or 'no'. */
export function judge(answer, target, kind) {
  const squeeze = s => norm(s).replace(/[\s-]/g, '');
  if (squeeze(answer) === squeeze(target)) return 'ok';
  if (kind === 'build') {
    const s = x => norm(x).split(' ').sort().join(' ');
    return s(answer) === s(target) ? 'order' : 'no';
  }
  const a = squeeze(answer), b = squeeze(target);
  if (b.length < 5 || Math.abs(a.length - b.length) > 1) return 'no';
  let diff = 0, i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    diff++;
    if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; }
    if (diff > 1) return 'no';
  }
  return 'near';
}
