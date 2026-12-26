import { courses } from '../courses/index.js';
import * as store from './store.js';
import { review, dayNum } from './srs.js';
import { indexCourse, lessonSteps, lessonCards, reviewSteps, dueCards, judge, resolves } from './engine.js';
import { esc, plain, norm, tokens, similarity, shuffle } from './text.js';
import { initAudio, speak, stop, audioStatus, voiceCount, canListen, listen } from './audio.js';
import { doll, icon } from './art.js';

const app = document.getElementById('app');
const S = store.load();
if (!courses[S.course]) S.course = 'ru';
const C = courses[S.course];
const ix = indexCourse(C);
initAudio(C.speech);
const P = () => store.course();
const set = S.settings;

// ---------- small helpers ----------
const ru = (t, cls = '') => `<bdi class="ru ${cls}" lang="${C.id}" dir="${C.dir}">${esc(set.stress ? t : plain(t))}</bdi>`;
/** Hebrew prose with {Russian} inside. */
const prose = t => esc(t).replace(/\{([^}]*)\}/g, (_, r) => `<bdi class="ru" lang="${C.id}" dir="${C.dir}">${set.stress ? r : plain(r)}</bdi>`);
const $ = s => app.querySelector(s);
const on = (sel, fn) => app.querySelectorAll(sel).forEach(el => el.addEventListener('click', e => fn(el, e)));
const dateKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const today = () => ({ n: 0, ok: 0, sec: 0, rev: 0, les: 0, lab: 0, ...P().days[dateKey()] });
const bump = f => { const d = today(); f(d); P().days[dateKey()] = d; };
const say = (t, o = {}) => speak(t, { rate: set.rate, ...o });
const hears = () => set.listen && audioStatus() !== 'no';
const nextLesson = () => C.lessons.find(l => !P().done[l.id]);
const go = h => { if (location.hash === h) render(); else location.hash = h; };
const count = (n, one, many) => n === 1 ? one : `${n} ${many}`;

// ---------- navigation ----------
const TABS = [['#today', 'היום', 'today'], ['#path', 'מסלול', 'path'], ['#sounds', 'צלילים', 'ear'], ['#progress', 'התקדמות', 'chart']];
const nav = cur => `<nav aria-label="ניווט ראשי"><div>${TABS.map(([h, t, i]) => `<a href="${h}" ${h === cur ? 'aria-current="page"' : ''}>${icon(i)}${t}</a>`).join('')}</div></nav>`;
const page = (cur, title, body) => { app.innerHTML = `<main><header class="wrap head"><h1>${title}</h1></header>${body}</main>${nav(cur)}`; };
const unitState = u => {
  const ls = C.lessons.filter(l => l.unit === u.id);
  return ls.every(l => P().done[l.id]) ? 'done' : nextLesson()?.unit === u.id ? 'now' : ls.some(l => P().done[l.id]) ? 'now' : 'next';
};

function render() {
  stop();
  const h = location.hash;
  if (h === '#learn' && S.session) return runStep();
  if (h.startsWith('#path')) return viewPath(h.slice(6));
  ({ '#sounds': viewSounds, '#progress': viewProgress, '#method': viewMethod, '#settings': viewSettings }[h] || viewToday)();
}

// ---------- today ----------
function viewToday() {
  const due = dueCards(ix, P().cards).length, next = nextLesson(), d = today(), ses = S.session;
  const open = ses && ses.kind !== 'lab';
  const main = open ? ['ממשיכים מאיפה שעצרנו', ses.kind === 'lesson' ? C.lessons.find(l => l.id === ses.lesson)?.title || '' : 'חזרה', 'להמשיך', 'resume']
    : due ? [count(due, 'פריט אחד מחכה לחזרה', 'פריטים מחכים לחזרה'), 'זה הרגע היעיל ביותר לחזור עליהם, ממש לפני שהם נשכחים.', 'להתחיל בחזרה', 'review']
    : next ? [next.title, `בסוף השיעור תדעו ${next.can}.`, Object.keys(P().done).length ? 'לשיעור הבא' : 'להתחיל את השיעור הראשון', 'lesson']
    : ['כל השיעורים הושלמו', 'מכאן ממשיכים בחזרות ובאימון צלילים.', 'לאימון צלילים', 'lab'];
  const sizes = [8, 9.5, 11, 12.5, 14, 15.5, 17.5];
  app.innerHTML = `<main><div class="hero"><div class="wrap">
    <div class="top"><span>${esc(C.name)} לדוברי עברית</span><button class="icon" data-go="#settings" aria-label="הגדרות">${icon('gear')}</button></div>
    <div class="dolls">${C.units.map((u, i) => `<a href="#path-${u.id}" style="width:${sizes[i] || 14}%" aria-label="יחידה: ${esc(u.title)}">${doll(unitState(u))}</a>`).join('')}</div></div>
    <div class="shelf"></div>
    <div class="wrap say"><div><h1>${esc(main[0])}</h1><p style="margin-top:8px">${esc(main[1])}</p></div><button class="go white" data-do="${main[3]}">${main[2]}</button></div></div>
    <div class="wrap">${voiceWarning()}
    <section><h2>התוכנית להיום</h2><p class="mute small">${Math.round(d.sec / 60)} מתוך ${set.goal} דקות</p><ul class="plan">
      ${planRow('review', due === 0 && d.rev > 0, 'לחזור', due ? `${due} פריטים` : d.rev ? 'סיימתם להיום' : 'אין עדיין מה לחזור')}
      ${planRow(next ? 'lesson' : 'path', d.les > 0, 'ללמוד שיעור חדש', next ? next.title : 'הכול הושלם')}
      ${planRow('lab', d.lab >= 10, 'לאמן את האוזן', '12 צלילים, בערך שתי דקות')}
    </ul></section></div></main>${nav('#today')}`;
  on('[data-go]', el => go(el.dataset.go));
  on('[data-do]', el => act(el.dataset.do));
}
const planRow = (a, done, t, sub) => `<li><button data-do="${a}"><span class="tick ${done ? 'on' : ''}">${done ? icon('check') : ''}</span><span><h3>${t}</h3><span class="mute small">${esc(sub)}</span></span></button></li>`;
const voiceWarning = () => audioStatus() === 'no' ? `<div class="warn"><h3>אין במכשיר קול ברוסית</h3><p class="small">באנדרואיד: הגדרות ← ניהול כללי ← המרת טקסט לדיבור ← Google ← התקנת נתוני קול ← רוסית. באייפון: הגדרות ← נגישות ← תוכן מוקרא ← קולות ← רוסית. עד אז תרגילי ההאזנה יוצגו ככתב.</p></div>` : '';

function act(a, lessonId) {
  if (a === 'resume') return go('#learn');
  if (a === 'path') return go('#path');
  if (a === 'review') {
    const steps = reviewSteps(ix, P().cards);
    if (!steps.length) return go('#path');
    return begin({ kind: 'review', steps });
  }
  if (a === 'lesson') { const l = C.lessons.find(x => x.id === lessonId) || nextLesson(); if (l) begin({ kind: 'lesson', lesson: l.id, steps: lessonSteps(ix, l) }); }
  if (a === 'lab') {
    if (audioStatus() === 'no') return go('#sounds');
    const score = c => { const [n, ok] = P().lab[c.id] || [0, 0]; return n ? ok / n : 0; };
    startLab([...C.contrasts].sort((x, y) => score(x) - score(y))[0]);
  }
}

// ---------- path ----------
function viewPath(focus) {
  const next = nextLesson();
  page('#path', 'המסלול', `<div class="wrap"><p class="mute">מומלץ ללכת לפי הסדר, אבל כל שיעור פתוח. מי שכבר קורא קירילית יכול להתחיל מ"היכרות".</p>
    ${C.units.map(u => `<div class="unit" id="u-${u.id}"><div class="pic">${doll(unitState(u))}</div><div><h2>${esc(u.title)}</h2><p class="mute small">${esc(u.sub)}</p><ul>
      ${C.lessons.filter(l => l.unit === u.id).map(l => `<li><button data-l="${l.id}"><span>${esc(l.title)}<br><small class="mute">${esc(l.can)}</small></span>${P().done[l.id] ? `<b class="tick on" aria-label="הושלם">${icon('check')}</b>` : l === next ? '<b class="tag">הבא</b>' : ''}</button></li>`).join('')}
    </ul></div></div>`).join('')}</div>`);
  on('[data-l]', el => viewLesson(C.lessons.find(l => l.id === el.dataset.l)));
  if (focus) document.getElementById('u-' + focus)?.scrollIntoView();
}

function viewLesson(l) {
  const paused = S.session?.kind === 'lesson' && S.session.lesson === l.id;
  app.innerHTML = `<main><header class="wrap head"><button class="icon" id="back" aria-label="חזרה למסלול">${icon('back')}</button><h1 style="margin-top:6px">${esc(l.title)}</h1><p class="mute" style="margin-top:6px">בסוף השיעור תדעו ${esc(l.can)}.</p></header>
    <div class="wrap"><button class="go" id="start">${paused ? 'להמשיך את השיעור' : P().done[l.id] ? 'לתרגל שוב' : 'להתחיל'}</button>
    <section><h2>${esc(l.note.title)}</h2>${noteBody(l.note)}</section>
    <section><h2>מילים</h2>${l.words.map(w => lineHtml(w[0], w[1])).join('')}</section>
    ${l.dialog ? `<section><h2>שיחה</h2>${l.dialog.lines.map(x => lineHtml(x[1], x[2], x[0])).join('')}</section>` : ''}</div></main>${nav('#path')}`;
  $('#back').onclick = () => viewPath();
  $('#start').onclick = () => paused ? go('#learn') : act('lesson', l.id);
  bindSay();
}
const noteBody = n => `<p style="margin-top:8px">${prose(n.body)}</p>${n.table ? `<div class="scroll"><table><tr>${n.table[0].map(c => `<th>${prose(c)}</th>`).join('')}</tr>${n.table.slice(1).map(r => `<tr>${r.map(c => `<td>${prose(c)}</td>`).join('')}</tr>`).join('')}</table></div>` : ''}`;
const lineHtml = (r, h, who) => `<div class="line"><button class="icon" data-say="${esc(r)}" aria-label="להשמיע">${icon('sound')}</button><div>${who ? `<span class="mute small">${ru(who)}</span>` : ''}${ru(r)}<span class="mute">${esc(h)}</span></div></div>`;
const bindSay = () => on('[data-say]', el => say(el.dataset.say, el.dataset.slow ? { rate: 0.55 } : {}));

// ---------- sounds ----------
function viewSounds() {
  const st = audioStatus();
  page('#sounds', 'צלילים שאין בעברית', `<div class="wrap"><p class="mute">שומעים מילה אחת מתוך זוג כמעט זהה ובוחרים. המשוב המיידי הוא מה שמכייל את האוזן.</p>
    ${voiceWarning()}${st === 'yes' && voiceCount() === 1 ? '<p class="small mute" style="margin-top:10px">במכשיר יש קול רוסי אחד. התקנת קולות נוספים תגוון את הדוברים ותשפר את האימון.</p>' : ''}
    ${C.contrasts.map(c => { const [n, ok] = P().lab[c.id] || [0, 0]; return `<section><h2>${prose(c.title.replace(/[а-яё]+/gi, m => `{${m}}`))}</h2><p style="margin-block:6px 12px">${prose(c.tip)}</p><p class="mute small" style="margin-bottom:12px">${n ? `${Math.round(ok / n * 100)}% הצלחה ב־${n} ניסיונות (50% הוא ניחוש)` : 'עוד לא תורגל'}</p><button class="go ghost" data-c="${c.id}" ${st === 'no' ? 'disabled' : ''}>לתרגל</button></section>`; }).join('')}</div>`);
  on('[data-c]', el => startLab(C.contrasts.find(c => c.id === el.dataset.c)));
}
function startLab(c) {
  const steps = Array.from({ length: 12 }, (_, i) => ({ t: 'lab', c: c.id, pair: i % c.pairs.length, which: Math.random() < 0.5 ? 0 : 1 }));
  begin({ kind: 'lab', lab: c.id, steps: shuffle(steps) });
}

// ---------- session ----------
let shownAt = 0;
function begin(s) {
  S.session = { i: 0, res: {}, n: 0, ok: 0, sec: 0, ...s };
  store.save();
  go('#learn');
}
function valid(s) {
  if (!s || !Array.isArray(s.steps)) return false;
  return s.kind !== 'lesson' || C.lessons.some(l => l.id === s.lesson);
}

function runStep() {
  const s = S.session;
  if (!valid(s)) { delete S.session; store.save(); return go('#today'); }
  if (s.i >= s.steps.length) return finish();
  const st = s.steps[s.i];
  shownAt = Date.now();
  app.innerHTML = `<div class="wrap bar"><button class="icon" id="quit" aria-label="לצאת ולשמור">${icon('x')}</button><i role="progressbar" aria-label="התקדמות" aria-valuemin="0" aria-valuemax="${s.steps.length}" aria-valuenow="${s.i}"><b style="width:${s.i / s.steps.length * 100}%"></b></i></div>
    <main><div class="wrap stage"></div></main><div class="sheet"><div class="wrap"></div></div>`;
  $('#quit').onclick = () => { stop(); if (s.kind === 'lab') delete S.session; store.save(); go(s.kind === 'lab' ? '#sounds' : '#today'); };
  (RENDER[st.t] || next)(st, $('.stage'), C.lessons.find(l => l.id === s.lesson));
}
function next() {
  const s = S.session;
  const sec = Math.min(60, (Date.now() - shownAt) / 1000);
  s.sec += sec; bump(d => { d.sec += Math.round(sec); });
  s.i++;
  store.save();
  runStep();
}
const button = (label, fn = next, cls = '') => {
  const w = $('.sheet .wrap');
  w.innerHTML = `<button class="go ${cls}">${label}</button>`;
  w.firstChild.onclick = fn;
};

/** Record an answer, explain it, and bring missed items back a few steps later. */
function answer(st, grade, info = {}) {
  const s = S.session, good = grade > 1;
  if (!st.guess) {
    if (!st.retry) { s.n++; if (good) s.ok++; bump(d => { d.n++; if (good) d.ok++; }); }
    if (st.card) {
      if (s.kind === 'review' && !(st.card in s.res)) { P().cards[st.card] = review(P().cards[st.card], grade, set.retention); bump(d => { d.rev++; }); }
      s.res[st.card] = Math.min(s.res[st.card] || 4, grade);
    }
    if (!good && st.t !== 'lab') s.steps.splice(Math.min(s.i + 4, s.steps.length), 0, { ...st, retry: true, opts: st.opts && shuffle(st.opts) });
  }
  const sheet = $('.sheet');
  sheet.className = 'sheet ' + (good ? 'ok' : 'no');
  sheet.setAttribute('role', 'status');
  const head = info.head || (st.guess ? (good ? 'ניחוש מצוין' : 'הנה הפירוש') : good ? 'נכון' : 'עוד לא. התשובה:');
  $('.sheet .wrap').innerHTML = `<div class="row"><div><strong>${esc(head)}</strong>${info.html ? `<div>${info.html}</div>` : ''}</div>${st.ru && !st.mute || info.say ? `<button class="icon" data-say="${esc(info.say || st.ru)}" aria-label="להשמיע שוב">${icon('sound')}</button>` : ''}</div><button class="go">להמשיך</button>`;
  bindSay();
  const b = $('.sheet .go'); b.onclick = next; b.focus({ preventScroll: true });
  store.save();
}

const player = (t, extra = '') => `<div class="play"><button class="main" data-say="${esc(t)}" aria-label="להשמיע">${icon('sound')}</button><button class="sub" data-say="${esc(t)}" data-slow="1" aria-label="להשמיע לאט">${icon('slow')}</button>${extra}</div>`;
const autoplay = (t, o) => { if (audioStatus() !== 'no') say(t, o); };

/** Shared multiple choice. */
function choose(box, st, opts, isRu, correct, done) {
  box.insertAdjacentHTML('beforeend', `<div class="opts ${opts.every(o => plain(o).length < 13) && opts.length % 2 === 0 ? 'two' : ''}">${opts.map((o, i) => `<button class="opt" data-i="${i}">${isRu ? ru(o) : esc(o)}</button>`).join('')}</div>`);
  let locked = false;
  on('.opt', el => {
    if (locked) return; locked = true;
    const v = opts[el.dataset.i], good = v === correct;
    el.classList.add(good ? 'ok' : 'no');
    if (!good) app.querySelectorAll('.opt').forEach(o => { if (opts[o.dataset.i] === correct) o.classList.add('ok'); });
    app.querySelectorAll('.opt').forEach(o => { o.disabled = true; });
    done(good, v);
  });
}

const RENDER = {
  goal(st, box, l) {
    const all = l.dialog;
    box.innerHTML = `<p class="ask">המטרה</p><h1>${esc(l.can)}</h1>${all ? `<p>בסוף השיעור תבינו את השיחה הזאת. כדאי להקשיב לה כבר עכשיו, בלי לדאוג למה שלא מובן.</p>${all.lines.map(x => `<div class="line"><button class="icon" data-say="${esc(x[1])}" aria-label="להשמיע">${icon('sound')}</button><div>${ru(x[1])}</div></div>`).join('')}` : `<p>${[...l.letters].length} אותיות חדשות, ומיד קוראים איתן מילים אמיתיות.</p><div class="word" style="margin-block:auto">${ru([...l.letters].join(' '))}</div>`}`;
    bindSay(); button('להתחיל');
  },
  letter(st, box, l) {
    const L = C.letters[st.ch], low = st.ch.toLowerCase();
    const w = l.words.find(x => plain(x[0]).toLowerCase().includes(low));
    box.innerHTML = `<p class="ask">אות חדשה</p><div class="big">${ru(low === 'ь' || low === 'ъ' ? low : st.ch + low)}</div><div class="center"><h1>${esc(L[0])}</h1><p>${prose(L[1])}</p></div>
      ${w ? `<div class="center" style="margin-top:auto"><div class="word s">${ru(w[0]).replace(new RegExp(low, 'g'), `<span style="color:var(--red)">${low}</span>`)}</div><span class="mute">${esc(w[2]?.p || '')} · ${esc(w[1])}</span></div>${player(w[0])}` : ''}`;
    bindSay(); if (w) autoplay(w[0]); button('הבנתי');
  },
  intro(st, box) {
    const [r, h, x = {}] = st.w;
    box.innerHTML = `<p class="ask">מילה חדשה</p><div class="center" style="margin-top:auto"><div class="word ${r.length > 14 ? 's' : ''}">${ru(r)}</div>${x.p ? `<span class="mute">${esc(x.p)}</span>` : ''}</div>${player(r)}<div class="center" style="margin-bottom:auto"><h1>${esc(h)}</h1>${x.h ? `<p class="mute">${esc(x.h)}</p>` : ''}<p class="small mute">הקשיבו ואמרו בקול.</p></div>`;
    bindSay(); autoplay(r); button('להמשיך');
  },
  mc(st, box) {
    const audio = st.audio && hears();
    box.innerHTML = `<p class="ask">${esc(st.ask)}</p>${st.big ? `<div class="big">${ru(st.big + (/[ЬЪ]/.test(st.big) ? '' : st.big.toLowerCase()))}</div>` : audio ? player(st.ru) + `<button class="mute small" id="cant">לא יכולים להקשיב עכשיו? להציג בכתב</button>` : `<div class="word ${st.ru.length > 14 ? 's' : ''}">${ru(st.ru)}</div>`}`;
    if (audio) { autoplay(st.ru, { vary: true }); $('#cant').onclick = e => { e.target.outerHTML = `<div class="word s">${ru(st.ru)}</div>`; }; }
    choose(box, st, st.opts, false, st.a, good => {
      if (st.ru && !audio && !st.mute) autoplay(st.ru);
      answer(st, good ? 3 : 1, { html: st.big ? `${ru(st.big)} = ${esc(st.a)}. ${prose(C.letters[st.big][1])}` : `${ru(st.ru)}<br>${esc(st.mute ? st.a + ' · ' + st.he : st.he)}` });
    });
    bindSay();
  },
  cloze(st, box) {
    const [a, b] = st.ru.split('___');
    const full = a + st.a + b;
    box.innerHTML = `<p class="ask">מה חסר?</p><div class="center" style="margin-block:auto"><div class="word s">${`<bdi class="ru" dir="ltr" lang="${C.id}">${esc(set.stress ? a : plain(a))}<span class="gap">&nbsp;</span>${esc(set.stress ? b : plain(b))}</bdi>`}</div><p class="mute">${esc(st.he)}</p></div>`;
    choose(box, st, st.opts, true, st.a, good => {
      $('.gap').innerHTML = esc(set.stress ? st.a : plain(st.a));
      autoplay(full);
      answer({ ...st, ru: st.ru }, good ? 3 : 1, { html: (good ? '' : ru(st.a) + '. ') + prose(st.why), say: full });
    });
  },
  spell(st, box) { tileInput(st, box, st.letters, 'איך כותבים ברוסית?', ''); },
  build(st, box) { tileInput(st, box, st.tiles, st.audio && hears() ? 'מה שמעתם? הרכיבו את המשפט' : 'איך אומרים ברוסית?', ' '); },
  type(st, box) {
    let v = '';
    box.innerHTML = `<p class="ask">כתבו ברוסית</p><h1 class="center">${esc(st.he)}</h1><div class="typed" aria-live="polite"></div>
      <div class="kb">${C.keyboard.map((r, i) => `<div>${[...r].map(k => `<button data-k="${k}">${k}</button>`).join('')}${i === C.keyboard.length - 1 ? `<button class="wide" data-k="del" aria-label="למחוק">${icon('del')}</button>` : ''}</div>`).join('')}</div>`;
    const check = () => { if (!v) return; document.onkeydown = null; app.querySelectorAll('.kb button').forEach(b => { b.disabled = true; }); graded(st, v, 'type'); };
    const press = k => { v = k === 'del' ? v.slice(0, -1) : v + k; $('.typed').textContent = v; $('.sheet .go').disabled = !v; };
    on('[data-k]', el => press(el.dataset.k));
    button('לבדוק', check); $('.sheet .go').disabled = true;
    document.onkeydown = e => {
      if (!$('.kb')) { document.onkeydown = null; return; }
      if (e.ctrlKey || e.metaKey) return;
      if (e.key === 'Backspace') press('del'); else if (e.key === 'Enter') { e.preventDefault(); check(); } else if (/^[а-яё-]$/i.test(e.key)) press(e.key.toLowerCase());
    };
    skipLink(st);
  },
  recall(st, box) {
    box.innerHTML = `<p class="ask">היזכרו בפירוש, ורק אז בדקו</p><div class="center" style="margin-block:auto"><div class="word">${ru(st.ru)}</div></div>`;
    button('להציג את הפירוש', () => {
      $('.center').insertAdjacentHTML('beforeend', `<h1>${esc(st.he)}</h1>`); autoplay(st.ru);
      const w = $('.sheet .wrap');
      w.innerHTML = `<p class="ask">כמה זה היה קל?</p><div class="opts two">${[['לא זכרתי', 1], ['בקושי', 2], ['זכרתי', 3], ['מיד', 4]].map(([t, g]) => `<button class="opt" data-g="${g}">${t}</button>`).join('')}</div>`;
      on('[data-g]', el => answer(st, +el.dataset.g, { head: +el.dataset.g > 1 ? 'נרשם' : 'נחזור לזה עוד מעט', html: `${ru(st.ru)}<br>${esc(st.he)}` }));
    });
  },
  note(st, box, l) { box.innerHTML = `<p class="ask">איך זה עובד</p><div><h1>${esc(l.note.title)}</h1>${noteBody(l.note)}</div>`; button('הבנתי, לתרגול'); },
  dialog(st, box, l) {
    const d = l.dialog, opts = shuffle(d.o);
    box.innerHTML = `<p class="ask">שיחה</p><p>${esc(d.scene)}</p>${hears() ? '<button class="go ghost" id="all">להשמיע את כל השיחה</button>' : ''}<div>${d.lines.map(x => `<div class="line"><button class="icon" data-say="${esc(x[1])}" aria-label="להשמיע">${icon('sound')}</button><div><span class="mute small">${ru(x[0])}</span>${ru(x[1])}<span class="mute tr" hidden>${esc(x[2])}</span></div></div>`).join('')}</div><h3>${esc(d.q)}</h3>`;
    bindSay();
    if ($('#all')) $('#all').onclick = async () => { const here = box; for (const [i, x] of d.lines.entries()) { if (!here.isConnected) return; if (!await say(x[1], { voice: i % 2 })) return; } };
    choose(box, st, opts, false, d.o[0], good => {
      app.querySelectorAll('.tr').forEach(e => { e.hidden = false; });
      answer(st, good ? 3 : 1, { html: `${esc(d.o[0])}. התרגום מופיע עכשיו מתחת לכל שורה.` });
    });
  },
  speak(st, box) {
    box.innerHTML = `<p class="ask">תורכם לדבר</p><div class="center" style="margin-block:auto"><div class="word s" id="line">${ru(st.ru)}</div><p class="mute">${esc(st.he)}</p></div>${player(st.ru, canListen() ? `<button class="main" id="mic" style="background:#c4231f" aria-label="להקליט">${icon('mic')}</button>` : '')}<p class="tc" id="msg" role="status">${canListen() ? 'הקשיבו, ואז לחצו על המיקרופון ואמרו את המשפט.' : 'הקשיבו, אמרו בקול יחד עם ההקלטה, ואז לבד.'}</p>`;
    bindSay(); autoplay(st.ru); button(canListen() ? 'לדלג' : 'אמרתי בקול', next, canListen() ? 'ghost' : '');
    const mic = $('#mic');
    if (mic) mic.onclick = async () => {
      stop(); mic.disabled = true; $('#msg').textContent = 'מקשיב…';
      const heard = await listen();
      if (!box.isConnected) return;
      mic.disabled = false;
      if (heard === null) { mic.remove(); $('#msg').textContent = 'זיהוי הדיבור לא זמין כאן. אמרו בקול והשוו להשמעה.'; return button('אמרתי בקול'); }
      if (!heard.length) { $('#msg').textContent = 'לא נשמע דיבור. נסו שוב, קרוב יותר למכשיר.'; return; }
      const best = heard.sort((a, b) => similarity(b, st.ru) - similarity(a, st.ru))[0];
      const got = new Set(tokens(best)), good = similarity(best, st.ru) >= 0.8;
      $('#line').innerHTML = `<bdi class="ru" dir="ltr" lang="${C.id}">${st.ru.split(' ').map(w => { const t = norm(w); return `<span style="color:var(${!t || t === '-' || got.has(t) ? '--ok' : '--red'})">${esc(set.stress ? w : plain(w))}</span>`; }).join(' ')}</bdi>`;
      $('#msg').innerHTML = good ? 'הובנתם היטב.' : `המכשיר שמע: <span id="hd"></span>. המילים באדום לא זוהו. כדאי להקשיב לאט ולנסות שוב.`;
      if (!good) { const e = $('#hd'); e.textContent = best; e.className = 'ru'; }
      button('להמשיך');
    };
  },
  lab(st, box) {
    const c = C.contrasts.find(x => x.id === st.c), p = c.pairs[st.pair], word = p[st.which];
    box.innerHTML = `<p class="ask">איזו מילה שמעתם?</p>${player(word)}<p class="tc mute">${prose(c.tip)}</p>`;
    say(word, { vary: true });
    bindSay();
    choose(box, st, [p[0], p[1]], true, word, good => {
      const v = P().lab[c.id] ??= [0, 0]; v[0]++; if (good) v[1]++;
      bump(d => { d.lab++; });
      answer({ ...st, ru: word }, good ? 3 : 1, { head: good ? 'נכון' : 'לא הפעם. השוו ביניהן:', html: `<div class="play" style="justify-content:flex-start;margin-top:8px">${[0, 1].map(i => `<button class="tile" data-say="${esc(p[i])}">${ru(p[i])} <small class="mute">${esc(p[2 + i])}</small></button>`).join('')}</div>` });
    });
  },
};

const skipLink = st => {
  $('.sheet .wrap').insertAdjacentHTML('beforeend', '<button class="mute skip" id="skip">לא זוכר/ת</button>');
  $('#skip').onclick = () => { document.onkeydown = null; app.querySelectorAll('.kb button,.tile').forEach(b => { b.disabled = true; }); autoplay(st.ru); answer(st, 1, { html: `${ru(st.ru)}<br>${esc(st.he)}` }); };
};
function graded(st, v, kind) {
  const r = judge(v, st.ru, kind), full = `${ru(st.ru)}<br>${esc(st.he)}`;
  autoplay(st.ru);
  if (r === 'ok') return answer(st, 3, { html: full });
  if (r === 'near') return answer(st, 2, { head: 'כמעט. שימו לב לאות אחת', html: `כתבתם ${ru(v)}<br>${full}` });
  if (r === 'order') return answer(st, 2, { head: 'המילים נכונות. הסדר הרגיל:', html: full });
  answer(st, 1, { html: `${full}<br><span class="mute">התשובה שלכם: ${ru(v)}</span>` });
}
function tileInput(st, box, list, ask, glue) {
  const audio = st.audio && hears(), chosen = [];
  box.innerHTML = `<p class="ask">${ask}</p>${audio ? player(st.ru) : `<h1 class="center" style="font-size:${st.he.length > 24 ? 25 : 32}px">${esc(st.he)}</h1>`}<div class="slots" aria-live="polite"></div><div class="pool">${list.map((t, i) => `<button class="tile" data-t="${i}">${ru(t)}</button>`).join('')}</div>`;
  if (audio) { bindSay(); autoplay(st.ru); }
  const pool = [...app.querySelectorAll('.pool .tile')];
  const draw = () => {
    $('.slots').innerHTML = chosen.map((i, k) => `<button class="tile" data-c="${k}">${ru(list[i])}</button>`).join('');
    pool.forEach((b, i) => { b.hidden = chosen.includes(i); });
    $('.sheet .go').disabled = !chosen.length;
    on('[data-c]', el => { chosen.splice(+el.dataset.c, 1); draw(); });
  };
  on('[data-t]', el => { chosen.push(+el.dataset.t); draw(); });
  button('לבדוק', () => { app.querySelectorAll('.tile').forEach(b => { b.disabled = true; }); graded(st, chosen.map(i => list[i]).join(glue), glue ? 'build' : 'spell'); });
  $('.sheet .go').disabled = true;
  skipLink(st);
}

function finish() {
  const s = S.session, l = C.lessons.find(x => x.id === s.lesson);
  if (s.kind === 'lesson') {
    const cards = P().cards, now = dayNum();
    for (const k of lessonCards(l)) {
      const g = s.res[k] === undefined ? 3 : s.res[k] === 1 ? 1 : 3;
      if (!cards[k]) cards[k] = review(null, g, set.retention);
      else if (s.res[k] !== undefined && dayNum(cards[k].last) < now) cards[k] = review(cards[k], g, set.retention);
    }
    P().done[l.id] ??= Date.now();
    bump(d => { d.les++; });
  }
  delete S.session;
  const saved = store.save();
  const pct = s.n ? Math.round(s.ok / s.n * 100) : 100, missed = Object.entries(s.res).filter(([, g]) => g === 1).map(([k]) => k);
  const names = [...new Set(missed.map(k => { const b = k.replace(/:[rp]$/, ''); return ix.words.get(b)?.w || ix.sents.get(b)?.s; }).filter(Boolean))];
  const more = s.kind === 'review' ? dueCards(ix, P().cards).length : 0;
  app.innerHTML = `<main><div class="hero"><div class="wrap say" style="padding-top:40px"><div class="dolls" style="max-width:120px;margin-bottom:8px"><a style="width:100%">${doll('done')}</a></div>
    <h1>${s.kind === 'lesson' ? 'עכשיו אתם יודעים ' + esc(l.can) : s.kind === 'review' ? 'החזרה הושלמה' : 'האוזן מתחדדת'}</h1>
    <p>${pct}% בניסיון הראשון · ${Math.max(1, Math.round(s.sec / 60))} דק׳${s.kind === 'lesson' ? '. המילים יחזרו בעוד יום או יומיים, ואז במרווחים הולכים וגדלים.' : ''}</p></div></div>
    <div class="wrap">${names.length ? `<section><h2>כדאי להקשיב שוב</h2>${names.map(w => lineHtml(w[0], w[1])).join('')}</section>` : ''}
    ${saved ? '' : '<p class="warn">הדפדפן חוסם שמירה, ולכן ההתקדמות תימחק בסגירה. כדאי לצאת ממצב גלישה פרטית.</p>'}
    <section style="display:grid;gap:12px">${more ? `<button class="go" data-do="review">עוד ${more} לחזרה</button>` : ''}<button class="go ${more ? 'ghost' : ''}" id="home">למסך הבית</button></section></div></main>`;
  bindSay(); on('[data-do]', el => act(el.dataset.do));
  $('#home').onclick = () => go(s.kind === 'lab' ? '#sounds' : '#today');
}

// ---------- progress ----------
function viewProgress() {
  const p = P(), now = dayNum(), byWord = new Map();
  for (const [k, c] of Object.entries(p.cards)) if (k.startsWith('w:') && resolves(ix, k)) { const b = k.slice(0, -2); byWord.set(b, Math.min(byWord.get(b) ?? 1e9, c.s)); }
  const all = [...byWord.values()], a = all.filter(s => s < 7).length, b = all.filter(s => s >= 7 && s < 30).length, c = all.length - a - b;
  const days = Array.from({ length: 7 }, (_, i) => { const t = Date.now() - (6 - i) * 864e5; return { d: 'אבגדהוש'[new Date(t).getDay()], m: Math.round((p.days[dateKey(t)]?.sec || 0) / 60) }; });
  const top = Math.max(set.goal, ...days.map(d => d.m));
  const active = Object.values(p.days).filter(d => d.sec > 30).length, done = C.lessons.filter(l => p.done[l.id]);
  const tomorrow = Object.entries(p.cards).filter(([k, x]) => resolves(ix, k) && x.due === now + 1).length;
  page('#progress', 'התקדמות', `<div class="wrap"><div class="stats"><div><b>${all.length}</b>מילים בלימוד</div><div><b>${done.length}/${C.lessons.length}</b>שיעורים</div><div><b>${active}</b>ימי לימוד</div></div>
    <section><h2>כמה חזק הזיכרון</h2>${all.length ? `<div class="stack-bar" role="img" aria-label="${a} טריות, ${b} מתבססות, ${c} יציבות">${[[a, 's1'], [b, 's2'], [c, 's3']].map(([n, k]) => n ? `<div class="${k}" style="flex:${n}"></div>` : '').join('')}</div><div class="key"><span style="--c:#ff9d94">${a} טריות (עד שבוע)</span><span style="--c:#6d8cf5">${b} מתבססות (עד חודש)</span><span style="--c:var(--s3)">${c} יציבות (חודש ומעלה)</span></div>` : '<p class="mute">יתמלא אחרי השיעור הראשון.</p>'}<p class="mute small" style="margin-top:8px">מחר יחכו לחזרה: ${tomorrow} כרטיסים.</p></section>
    <section><h2>השבוע, בדקות</h2><div class="week">${days.map(d => `<div class="${d.m >= set.goal ? 'hit' : ''}">${d.m || ''}<i style="height:${d.m / top * 90}px"></i>${d.d}</div>`).join('')}</div><p class="mute small" style="margin-top:8px">ירוק: יום שהגיע ליעד של ${set.goal} דקות. יום חסר לא מוחק כלום.</p></section>
    ${done.length ? `<section><h2>אני כבר יודע/ת</h2><ul class="can">${done.map(l => `<li>${icon('check')}${esc(l.can)}</li>`).join('')}</ul></section>` : ''}
    <section style="display:grid;gap:12px"><button class="go ghost" data-go="#method">על מה השיטה מבוססת</button><button class="go ghost" data-go="#settings">הגדרות וגיבוי</button></section></div>`);
  on('[data-go]', el => go(el.dataset.go));
}

// ---------- method ----------
const METHOD = [
  ['נזכרים, לא רק קוראים', 'כל מילה נשלפת מהזיכרון כמה פעמים כבר בשיעור הראשון שלה, קודם בזיהוי ואחר כך בכתיבה. טעות חוזרת כעבור כמה צעדים עד שהיא מצליחה.', 'Roediger & Karpicke, 2006, Psychological Science'],
  ['חזרות מרווחות', 'אלגוריתם FSRS-6 מעריך מתי הסיכוי לזכור כל פריט יורד לכ־90%, ומזמן אותו אז. במטא־אנליזה על לימוד שפה שנייה, תרגול מרווח עלה על תרגול מרוכז, בעיקר במבחנים מאוחרים (g = 0.80).', 'Kim & Webb, 2022, Language Learning', 'https://eld.bl.uk/catalog/100152978253_0x000001'],
  ['אימון שמיעה בהגייה מגוונת', 'זוגות מילים כמעט זהות, קולות וקצבים משתנים ומשוב מיידי. מטא־אנליזה של 79 מחקרים מצאה השפעה בינונית עד גדולה על תפיסת צלילים. כאן הקולות ממוחשבים, ומספרם תלוי במכשיר, ולכן הגיוון קטן מבמחקרים.', 'Uchihara, Karas & Thomson, Studies in Second Language Acquisition', 'https://www.cambridge.org/core/product/6ABB8C1F32D88D53EA8D05A4565E76F6/core-reader'],
  ['ערבוב נושאים', 'בחזרה היומית אותיות, מילים ומשפטים מכל היחידות מעורבבים. במחקר על דקדוק, תרגול מעורב סייע לזכירה לטווח ארוך.', 'Nakata & Suzuki, 2019, Modern Language Journal'],
  ['הסבר קצר דרך העברית', 'כל כלל מוסבר מול מה שדוברי עברית כבר יודעים: "יש לי" מול {у меня есть}, "את" מול יחסת הפעול. מיד אחריו באים תרגילים שאי אפשר לפתור בלי הכלל, עם הסבר לכל תשובה.', 'Lucas, 2024, Studies in Second Language Acquisition', 'https://cambridge.org/core/services/aop-cambridge-core/content/view/S027226312400038X'],
  ['קלט מובן ודיבור', 'המשפטים בנויים כמעט רק ממילים שכבר נלמדו. כל שיעור פותח בהאזנה, נסגר בשיחה, ומסתיים באמירה בקול.', 'עקרון עיצוב מקובל בהוראת שפות'],
];
function viewMethod() {
  page('#progress', 'השיטה', `<div class="wrap">${METHOD.map(m => `<div class="why"><h2>${m[0]}</h2><p>${prose(m[1])}</p><p class="mute small" dir="auto">${m[3] ? `<a href="${m[3]}" target="_blank" rel="noopener">${esc(m[2])}</a>` : esc(m[2])}</p></div>`).join('')}
    <section><h2>מה האפליקציה לא מחליפה</h2><p style="margin-top:8px">שיחה עם אנשים. הקורס מכסה את תחילת רמה A1. אחרי יחידת "היכרות" כדאי להוסיף שיחה קצרה עם דובר/ת רוסית בכל שבוע.</p></section></div>`);
}

// ---------- settings ----------
function viewSettings() {
  const opt = (v, t, cur) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${t}</option>`;
  page('#progress', 'הגדרות', `<div class="wrap">
    <label class="set" for="goal"><span>יעד יומי</span><select id="goal">${[5, 10, 15, 20, 30].map(v => opt(v, v + ' דקות', set.goal)).join('')}</select></label>
    <label class="set" for="rate"><span>מהירות ההשמעה</span><select id="rate">${opt(0.75, 'איטית', set.rate)}${opt(0.9, 'רגועה', set.rate)}${opt(1, 'טבעית', set.rate)}</select></label>
    <label class="set" for="retention"><span>עומס חזרות<br><small class="mute">סיכוי הזכירה שמכוונים אליו</small></span><select id="retention">${opt(0.85, 'קל, 85%', set.retention)}${opt(0.9, 'מאוזן, 90%', set.retention)}${opt(0.94, 'יסודי, 94%', set.retention)}</select></label>
    <label class="set" for="stress"><span>סימני הטעמה<br><small class="mute">מומלץ למתחילים. בטקסט רגיל הם לא מופיעים</small></span><input type="checkbox" id="stress" ${set.stress ? 'checked' : ''}></label>
    <label class="set" for="listen"><span>תרגילי האזנה<br><small class="mute">אפשר לכבות במקום ציבורי</small></span><input type="checkbox" id="listen" ${set.listen ? 'checked' : ''}></label>
    <section><h2>גיבוי</h2><p class="mute small" style="margin-block:6px 12px">מעתיקים את הקוד ושומרים אותו, או מדביקים אותו במכשיר אחר.</p><div style="display:grid;gap:12px"><button class="go ghost" id="copy">להעתיק קוד גיבוי</button><textarea id="code" aria-label="קוד גיבוי" placeholder="…"></textarea><button class="go ghost" id="restore">לשחזר מהקוד</button><p id="bmsg" role="status"></p></div></section>
    <section id="rz"><button class="go ghost" id="reset">למחוק את כל ההתקדמות</button></section></div>`);
  for (const id of ['goal', 'rate', 'retention']) $('#' + id).onchange = e => { set[id] = +e.target.value; store.save(); };
  for (const id of ['stress', 'listen']) $('#' + id).onchange = e => { set[id] = e.target.checked; store.save(); };
  $('#copy').onclick = async () => { const c = store.exportCode(); $('#code').value = c; try { await navigator.clipboard.writeText(c); $('#bmsg').textContent = 'הקוד הועתק.'; } catch { $('#code').select(); $('#bmsg').textContent = 'סמנו את הקוד והעתיקו אותו.'; } };
  $('#restore').onclick = () => { try { store.importCode($('#code').value); $('#bmsg').textContent = 'ההתקדמות שוחזרה ומוזגה.'; } catch { $('#bmsg').textContent = 'הקוד לא תקין. ודאו שהועתק במלואו.'; } };
  $('#reset').onclick = () => {
    $('#rz').innerHTML = `<h2>למחוק הכול?</h2><p style="margin-block:6px 12px">${Object.keys(P().done).length} שיעורים ו־${Object.keys(P().cards).length} כרטיסים יימחקו, ואי אפשר לבטל.</p><div style="display:grid;gap:12px"><button class="go red" id="yes">למחוק</button><button class="go ghost" id="no">לא, להשאיר</button></div>`;
    $('#yes').onclick = () => { store.reset(); go('#today'); }; $('#no').onclick = viewSettings; $('#yes').scrollIntoView({ block: 'center' });
  };
}

// ---------- start ----------
addEventListener('hashchange', render);
store.onSync(() => { if (location.hash !== '#learn' && location.hash !== '#settings') render(); });
render();
store.connectCloud();
if ('serviceWorker' in navigator && window === window.top && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
