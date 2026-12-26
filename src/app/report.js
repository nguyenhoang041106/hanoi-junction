// Puts the outcome of a comparison into words and a table.

import { EFFORT } from '../design/compare.js';

const NAMES = { motorbike: 'Motorbikes', car: 'Cars', slow: '1 in 20 waits longer than', through: 'Vehicles through an hour' };
const minus = (text) => text.replace('-', '−');
const seconds = (x) => minus(x.toFixed(1));
const whole = (x) => minus(Math.round(x).toLocaleString('en'));
const signed = (x, text) => (x > 0 ? '+' : '') + text(x);

export function verdictText({ verdict, rows }, pairs) {
  if (!rows.length) return 'Too few vehicles for an answer. Try more traffic.';
  const { mean, half } = rows[0], size = Math.abs(mean);
  if (verdict === 'same') return 'Both designs give exactly the same waits.';
  if (verdict === 'unclear') return `No clear winner. The average waits differ by ${size.toFixed(1)} s, and chance alone can make ± ${half.toFixed(1)} s.${pairs < EFFORT.thorough.pairs ? ' A thorough measurement may settle it.' : ''}`;
  return `${verdict === 'b' ? 'B' : 'A'} is better: on average ${size.toFixed(1)} s less waiting for each vehicle (95% range ${(size - half).toFixed(1)} to ${(size + half).toFixed(1)} s).`;
}

/** How long the rest may take, judged by the time so far. Empty while it is too early to say. */
export function timeLeftText(seconds, progress) {
  if (seconds < 2 || progress < 0.03) return '';
  const left = seconds * (1 - progress) / progress;
  if (left < 10) return 'About 10 s left.';
  return left < 55 ? `About ${Math.ceil(left / 10) * 10} s left.` : `About ${Math.round(left / 60) || 1} min left.`;
}

/** The cells of the table: name, A, B, difference, and whether the difference may be chance. */
export function resultRows({ rows }, arms) {
  return rows.map(({ key, a, b, mean, half, clear }) => {
    const text = key === 'through' ? whole : seconds;
    const name = key === 'all' ? 'All vehicles' : arms[key]?.street ?? NAMES[key];
    return { name, a: text(a), b: text(b), difference: `${signed(mean, text)} ± ${text(half)}`, clear };
  });
}

export function howText({ vehicles, unfinished }, { pairs, seed, traffic, minutes }) {
  const left = unfinished.map((n, i) => (n ? `In ${'AB'[i]}, ${n.toLocaleString('en')} vehicles had still not left ${minutes} minutes later. Their wait so far is counted, so the true average is longer.` : '')).filter(Boolean);
  return [
    `${pairs} pairs of runs at ${traffic}% traffic, with the same ${vehicles.toLocaleString('en')} vehicles in A and B (traffic numbers ${seed} to ${seed + pairs - 1}).`,
    '± is the 95% range. A grey difference may be chance.',
    ...left,
    'The figures describe this model, not the real junction.',
  ].join(' ');
}
