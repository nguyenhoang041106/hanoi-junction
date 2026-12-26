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

/** One run of one design: follows the vehicles that arrive from `from` until `to`. */
export class Run {
  constructor(design, { seed, scale, from, to, mostExtra }) {
    Object.assign(this, { from, to, mostExtra });
    this.sim = new Simulation(design, { seed, scale });
    this.outcome = null;
  }

  get done() {
    return this.outcome !== null;
  }

  /** Part of the work that is done, 0 to 1; a guess, because the last vehicles take as long as they take. */
  get progress() {
    return this.done ? 1 : Math.min(0.99, this.sim.time / (this.to + 150));
  }

  work(steps, enough = () => false) {
    for (let n = 1; n <= steps && !this.done; n++) {
      this.sim.step();
      if (this.sim.steps % 10 === 0) this.check();
      if (n % 10 === 0 && enough()) break;
    }
  }

  check() {
    const { sim, from, to } = this;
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
    const through = sim.finished.filter((f) => f.left >= from && f.left < to).length * 3600 / (to - from);
    this.outcome = { vehicles, unfinished: left.length, waits, through };
    this.sim = null;
  }
}

/**
 * All runs of a comparison, numbered so that 2i and 2i + 1 are design A and B
 * in pair i. They do not depend on each other: `work` does them one after the
 * other, or somebody else does the job of a run and hands in its outcome.
 */
export class Comparison {
  constructor(designs, { pairs, window, scale, seed = 1, warmUp = WARM_UP, mostExtra = MOST_EXTRA }) {
    Object.assign(this, { designs, pairs, window, scale, seed, warmUp, mostExtra });
    this.outcomes = Array(2 * pairs).fill(null);
    this.parts = Array(2 * pairs).fill(0);
    this.current = null;
  }

  /** The runs that nobody has finished. */
  open() {
    return [...this.outcomes.keys()].filter((i) => !this.outcomes[i]);
  }

  get done() {
    return this.outcomes.every(Boolean);
  }

  get progress() {
    return this.done ? 1 : this.parts.reduce((a, b) => a + b, 0) / this.parts.length;
  }

  /** Pairs [A, B] of outcomes. */
  get runs() {
    return Array.from({ length: this.pairs }, (_, i) => [this.outcomes[2 * i], this.outcomes[2 * i + 1]]).filter(([a, b]) => a && b);
  }

  /** When pair i starts counting. */
  startOf(i) {
    return this.warmUp + (i * SHIFT) % MOST_SHIFT;
  }

  /** What there is to calculate for one run; plain data that can be sent to a worker. */
  job(index) {
    const pair = index >> 1, from = this.startOf(pair);
    return {
      design: this.designs[index % 2],
      options: { seed: this.seed + pair, scale: this.scale, from, to: from + this.window, mostExtra: this.mostExtra },
    };
  }

  note(index, progress) {
    this.parts[index] = Math.max(this.parts[index], progress);
  }

  take(index, outcome) {
    this.outcomes[index] = outcome;
    this.parts[index] = 1;
  }

  /** Does some of the work: at most `steps` steps, or until `enough()` says so. */
  work(steps, enough = () => false) {
    if (this.done) return;
    if (!this.current) {
      const index = this.open()[0], { design, options } = this.job(index);
      this.current = { index, run: new Run(design, options) };
    }
    const { index, run } = this.current;
    run.work(steps, enough);
    this.note(index, run.progress);
    if (run.done) { this.take(index, run.outcome); this.current = null; }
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
