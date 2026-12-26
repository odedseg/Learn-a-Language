// Nesting doll used as the progress picture. state: 'done' | 'now' | 'next'
let n = 0;
const BODY = 'M50 3C71 3 82 18 80 37 79 49 74 54 80 66 94 90 93 122 79 143 61 150 39 150 21 143 7 122 6 90 20 66 26 54 21 49 20 37 18 18 29 3 50 3Z';
export function doll(state) {
  const id = 'd' + n++;
  if (state === 'next') return `<svg viewBox="0 0 100 150" aria-hidden="true"><path d="${BODY}" fill="#3a5ad6"/><ellipse cx="50" cy="36" rx="19" ry="20" fill="#5674e6"/><path d="M50 74c17 0 26 15 26 33s-9 32-26 32-26-14-26-32 9-33 26-33Z" fill="#4566de"/></svg>`;
  const scarf = state === 'done' ? '#e0312b' : '#fff', robe = state === 'done' ? '#c4231f' : '#dfe7fd', ink = '#1d3fbb';
  return `<svg viewBox="0 0 100 150" aria-hidden="true"><clipPath id="${id}"><path d="${BODY}"/></clipPath>
  <g clip-path="url(#${id})"><path d="${BODY}" fill="${scarf}"/><path d="M0 72C22 60 78 60 100 72V150H0Z" fill="${robe}"/>
  <path d="M50 76c18 0 27 14 27 32s-9 33-27 33-27-15-27-33 9-32 27-32Z" fill="#fff"/>
  <g fill="${ink}"><path d="M50 108c-15 2-20-6-18-13 8-1 16 3 18 13Zm0 0c15 2 20-6 18-13-8-1-16 3-18 13Zm0 0c-3-14 0-22 0-24 5 5 7 14 0 24Zm0 0c-12 6-15 14-12 20 8-2 13-9 12-20Zm0 0c12 6 15 14 12 20-8-2-13-9-12-20Z"/><circle cx="35" cy="110" r="2"/><circle cx="65" cy="110" r="2"/><circle cx="50" cy="131" r="2.4"/></g><circle cx="50" cy="107" r="5" fill="#e0312b"/>
  <ellipse cx="50" cy="36" rx="20" ry="21" fill="#fbe3cf"/><path d="M50 15c-13 0-20 9-20 21 6-3 16-8 20-17 4 9 14 14 20 17 0-12-7-21-20-21Z" fill="#6b3a1e"/>
  <g fill="#1b2347"><circle cx="42" cy="38" r="2.1"/><circle cx="58" cy="38" r="2.1"/></g><g fill="#f08c7c"><circle cx="37" cy="45" r="3.4"/><circle cx="63" cy="45" r="3.4"/></g><path d="M45 47c3 3.500 7 3.500 10 0" fill="none" stroke="#c4231f" stroke-width="2" stroke-linecap="round"/>
  <path d="M38 60c6 4 18 4 24 0l6 10c-7-1-13-2-18-6-5 4-11 5-18 6Z" fill="${state === 'done' ? '#fff' : '#e0312b'}"/>
  <path d="M74 0C92 40 70 60 86 90 92 120 80 140 70 152H104V0Z" fill="#0b1b66" opacity=".13"/></g></svg>`;
}

const P = {
  sound: '<path d="M4 9.500v5h3.500L12 19V5L7.500 9.500Z" fill="currentColor"/><path d="M15 9a4 4 0 0 1 0 6M17.500 6.500a8 8 0 0 1 0 11"/>',
  slow: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>', check: '<path d="M5 12.500 10 17.500 19 7"/>', back: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  del: '<path d="M9 6h11v12H9l-6-6ZM12.500 9.500l5 5M17.500 9.500l-5 5"/>',
  today: '<path d="M4 11 12 4l8 7v9h-5.500v-5h-5v5H4Z"/>', path: '<path d="M5 5h14M5 12h14M5 19h9"/>', ear: '<path d="M7 10a5 5 0 0 1 10 0c0 4-3.500 4.500-3.500 8a2.500 2.500 0 0 1-4.500 1.500M10 10a2 2 0 0 1 4 0c0 1.500-1.500 2-1.500 3.500"/>',
  chart: '<path d="M5 20v-7M12 20V5M19 20v-10"/>', gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
};
export const icon = k => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[k]}</svg>`;
