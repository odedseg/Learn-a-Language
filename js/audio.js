// Speech out and speech in. Uses the phone's own voices; inside claude.ai a hosted voice is the fallback.
import { plain } from './text.js';

let lang = 'ru-RU', voices = [], hosted = null, sawVoices = false, proven = false, failed = false;
const synth = window.speechSynthesis;

function refresh() {
  if (!synth) return;
  const all = synth.getVoices();
  if (all.length) sawVoices = true;
  voices = all.filter(v => v.lang.replace('_', '-').toLowerCase().startsWith(lang.slice(0, 2)));
}

export function initAudio(speechLang) {
  lang = speechLang;
  refresh();
  synth?.addEventListener?.('voiceschanged', refresh);
  window.claude?.use?.('tts').then(t => { hosted = t; }).catch(() => {});
}

/** 'yes', 'no', or 'unknown' (some Android browsers list no voices until the first use). */
export function audioStatus() {
  refresh();
  if (voices.length || hosted || proven) return 'yes';
  if (!synth || sawVoices || failed) return 'no';
  return 'unknown';
}
export const voiceCount = () => voices.length;

let token = 0;
export function stop() { token++; synth?.cancel(); try { hosted?.stop(); } catch { /* nothing playing */ } }

/** Speak text. vary: change speaker and pitch, for listening training. Resolves true if something was heard. */
export async function speak(text, { rate = 0.9, vary = false, voice = null } = {}) {
  stop();
  const mine = token;
  refresh();
  const say = plain(text);
  if (synth && (voices.length || !hosted) && !(sawVoices && !voices.length)) {
    const ok = await new Promise(done => {
      const u = new SpeechSynthesisUtterance(say);
      u.lang = lang; u.rate = rate;
      const v = voice != null ? voices[voice % voices.length] : vary ? voices[Math.floor(Math.random() * voices.length)] : voices.find(x => x.default) || voices[0];
      if (v) u.voice = v;
      if (vary) { u.pitch = 0.75 + Math.random() * 0.6; u.rate = rate * (0.88 + Math.random() * 0.22); }
      let ended = false;
      const end = r => { if (!ended) { ended = true; clearTimeout(guard); done(r); } };
      const guard = setTimeout(() => end(proven), 2500 + say.length * 220);
      u.onstart = () => { proven = true; };
      u.onend = () => end(true);
      u.onerror = e => end(e.error === 'canceled' || e.error === 'interrupted');
      window.__utterance = u; // keeps Safari from collecting it mid-speech
      synth.speak(u);
    });
    if (ok || mine !== token) return ok;
    failed = !proven;
  }
  if (hosted && mine === token) {
    try { await hosted.speak(say, { language: lang.slice(0, 2), rate: Math.max(0.7, rate) }); return true; } catch { return false; }
  }
  return false;
}

const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
let recBlocked = false;
export const canListen = () => !!Rec && !recBlocked;

/** Listen once. Resolves to an array of transcripts, or null when recognition is unavailable. */
export function listen(onStart) {
  return new Promise(done => {
    let r, settled = false;
    const end = v => { if (!settled) { settled = true; clearTimeout(guard); done(v); } };
    const guard = setTimeout(() => { try { r?.stop(); } catch { /* already stopped */ } end([]); }, 9000);
    try {
      r = new Rec();
      r.lang = lang; r.maxAlternatives = 4; r.interimResults = false;
      r.onstart = onStart;
      r.onresult = e => end([...e.results[0]].map(x => x.transcript));
      r.onerror = e => { if (e.error === 'no-speech') return end([]); recBlocked = true; end(null); };
      r.onend = () => end([]);
      r.start();
    } catch { recBlocked = true; end(null); }
  });
}
