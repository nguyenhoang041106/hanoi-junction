// A fair comparison of two designs.
//
// Both designs get exactly the same vehicles. All vehicles that arrive in a
// fixed stretch of time are followed until they have left, so slow ones are not
// forgotten. This is repeated with other traffic. The spread between the pairs
// of runs shows how much of the difference may be chance.

import { Simulation } from '../sim/simulation.js';

export const EFFORT = {
  short: { pairs: 5, window: 300 },
  thorough: { pairs: 10, window: 600 },
};

const WARM_UP = 240;          // seconds before the first counted vehicle
const SHIFT = 37;             // each pair starts counting at another moment of the lights,
const MOST_SHIFT = 150;       // up to this much later
export const MOST_EXTRA = 900;       // seconds the last counted vehicles get to leave

// Student's t for a 95% range, by the number of pairs.
const T95 = [0, 0, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262];

const average = (list) => list.reduce((a, b) => a + b, 0) / list.length;

/** Mean of b - a over the pairs, with the half width of its 95% range. */
export function difference(a, b) {
  if (a.length < 2 || [...a, ...b].some((x) => x === null)) return null;
  const d = a.map((x, i) => b[i] - x), mean = average(d);
  const spread = Math.sqrt(d.reduce((s, x) => s + (x - mean) ** 2, 0) / (d.length - 1));
  const half = T95[d.length] * spread / Math.sqrt(d.length);
  return { a: average(a), b: average(b), mean, half, same: d.every((x) => x === 0), clear: Math.abs(mean) > half };
}

export class Comparison {
  constructor(designs, { pairs, window, scale, seed = 1, warmUp = WARM_UP, mostExtra = MOST_EXTRA }) {
    Object.assign(this, { designs, pairs, window, scale, seed, warmUp, mostExtra });
    this.runs = [];
    this.pair = [];
    this.progress = 0;
    this.sim = null;
  }

  get done() {
    return this.runs.length === this.pairs;
  }

  /** When pair i starts counting. */
  startOf(i) {
    return this.warmUp + (i * SHIFT) % MOST_SHIFT;
  }

  /** Does some of the work: at most `steps` steps, or until `enough()` says so. */
  work(steps, enough = () => false) {
    for (let n = 0; n < steps && !this.done; n++) {
      this.sim ??= new Simulation(this.designs[this.pair.length], { seed: this.seed + this.runs.length, scale: this.scale });
      this.sim.step();
      if (this.sim.steps % 10 === 0) this.check();
      if (n % 10 === 9 && enough()) break;
    }
  }

  check() {
    const { sim } = this;
    const from = this.startOf(this.runs.length), to = from + this.window;
    const usual = to + 150;
    const inside = (this.runs.length * 2 + this.pair.length + Math.min(0.99, sim.time / usual)) / (2 * this.pairs);
    this.progress = Math.max(this.progress, inside);
    if (sim.time < to) return;
    const counts = (v) => v.arrival >= from && v.arrival < to;
    const left = [...sim.vehicles, ...sim.returning, ...Object.values(sim.entry).flat()].filter(counts);
    if (left.length && sim.time < to + this.mostExtra) return;
    const vehicles = sim.finished.filter(counts);
    // Those still there have waited at least this long.
    const waits = [
      ...vehicles.map((f) => ({ type: f.type, road: f.movement[0], wait: Math.max(0, f.delay) })),
      ...left.map((v) => ({ type: v.type, road: (v.wanted ?? v.movement)[0], wait: Math.max(0, sim.time - v.arrival - (v.freeTime ?? 0)) })),
    ];
    const through = sim.finished.filter((f) => f.left >= from && f.left < to).length * 3600 / this.window;
    this.pair.push({ vehicles, unfinished: left.length, waits, through });
    this.sim = null;
    if (this.pair.length === 2) { this.runs.push(this.pair); this.pair = []; }
    if (this.done) this.progress = 1;
  }

  /** One row for each figure: both designs, the difference b - a and its range. */
  results() {
    const wait = (keep) => (run) => { const list = run.waits.filter(keep); return list.length ? average(list.map((w) => w.wait)) : null; };
    const figures = [['all', wait(() => true)], ...Object.keys(this.designs[0].arms).map((id) => [id, wait((w) => w.road === id)])];
    for (const type of ['motorbike', 'car']) figures.push([type, wait((w) => w.type === type)]);
    figures.push(['slow', (run) => slowest(run.waits)], ['through', (run) => run.through]);
    const rows = [];
    for (const [key, of] of figures) {
      const d = difference(this.runs.map(([a]) => of(a)), this.runs.map(([, b]) => of(b)));
      if (d) rows.push({ key, ...d });
    }
    const all = rows[0];
    const unfinished = [0, 1].map((side) => this.runs.reduce((n, pair) => n + pair[side].unfinished, 0));
    const vehicles = this.runs.reduce((n, [a]) => n + a.waits.length, 0);
    const verdict = !all || (!all.same && !all.clear) ? 'unclear' : all.same ? 'same' : all.mean < 0 ? 'b' : 'a';
    return { rows, verdict, unfinished, vehicles };
  }
}

/** One vehicle in twenty waits longer than this. */
function slowest(waits) {
  if (!waits.length) return null;
  const sorted = waits.map((w) => w.wait).sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
}
