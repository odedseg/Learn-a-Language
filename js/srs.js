// FSRS-6 spaced-repetition scheduler (published default weights).
// A card: { s: stability in days, d: difficulty 1-10, due: day number, last: ms, n: reviews, l: lapses }
// Grades: 1 = forgot, 2 = hard, 3 = good, 4 = easy.

export const W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796,
  1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
const DECAY = -W[20];
const FACTOR = Math.pow(0.9, 1 / DECAY) - 1;
const MAX_DAYS = 365;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** Local calendar day as an integer, so "tomorrow" follows the learner's own clock. */
export function dayNum(ms = Date.now()) {
  const t = new Date(ms);
  return Math.round(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 864e5);
}

/** Probability of recall after `days` for stability `s`. */
export const recall = (days, s) => Math.pow(1 + FACTOR * Math.max(0, days) / s, DECAY);

/** Days until recall drops to the desired retention. */
export function interval(s, retention = 0.9) {
  return clamp(Math.round(s / FACTOR * (Math.pow(retention, 1 / DECAY) - 1)), 1, MAX_DAYS);
}

const d0 = g => clamp(W[4] - Math.exp(W[5] * (g - 1)) + 1, 1, 10);

export function nextDifficulty(d, g) {
  const moved = d + (-W[6] * (g - 3)) * (10 - d) / 9;
  // Mean reversion uses the unclamped initial difficulty for "easy", as in the reference version.
  const easy = W[4] - Math.exp(W[5] * 3) + 1;
  return clamp(W[7] * easy + (1 - W[7]) * moved, 1, 10);
}

export function nextStability(s, d, r, g) {
  if (g === 1) {
    const f = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
    return Math.max(0.01, Math.min(f, s / Math.exp(W[17] * W[18])));
  }
  const bonus = g === 2 ? W[15] : g === 4 ? W[16] : 1;
  return s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * bonus);
}

function sameDay(s, g) {
  let k = Math.exp(W[17] * (g - 3 + W[18])) * Math.pow(s, -W[19]);
  if (g >= 3) k = Math.max(1, k);
  return Math.max(0.01, s * k);
}

/** Returns the card after a review with grade g. Pass null/undefined for a new card. */
export function review(card, g, retention = 0.9, now = Date.now()) {
  const today = dayNum(now);
  let s, d;
  if (!card) {
    s = W[g - 1]; d = d0(g);
  } else {
    const t = today - dayNum(card.last);
    s = t < 1 ? sameDay(card.s, g) : nextStability(card.s, card.d, recall(t, card.s), g);
    d = nextDifficulty(card.d, g);
  }
  return {
    s: +s.toFixed(4), d: +d.toFixed(4), due: today + interval(s, retention), last: now,
    n: (card?.n || 0) + 1, l: (card?.l || 0) + (card && g === 1 ? 1 : 0),
  };
}

export const currentRecall = (card, now = Date.now()) => recall(dayNum(now) - dayNum(card.last), card.s);
