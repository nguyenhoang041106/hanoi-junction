// Comparing two designs: the same vehicles in both, nobody left out, and a
// verdict that knows how much is chance.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/sim/simulation.js';
import { Comparison, difference, EFFORT } from '../src/design/compare.js';
import { draftOf, buildDesign, toggleArrow } from '../src/design/edit.js';
import { tranThaiTong } from '../src/data/tran-thai-tong.js';
import { withDemand } from './helpers.js';

const finish = (c) => { while (!c.done) c.work(1000); return c.results(); };
const quiet = { pairs: 3, window: 200, scale: 0.12 };
function withGreen(step, green) {
  const draft = draftOf(tranThaiTong);
  draft.steps[step].green = green;
  return buildDesign(tranThaiTong, draft);
}

test('a design compared with itself gives no difference at all', () => {
  const r = finish(new Comparison([tranThaiTong, structuredClone(tranThaiTong)], quiet));
  assert.equal(r.verdict, 'same');
  for (const row of r.rows) { assert.equal(row.mean, 0); assert.equal(row.a, row.b); }
});

test('both designs get the same vehicles, and all of them are counted', () => {
  const c = new Comparison([tranThaiTong, withGreen(0, 20)], { ...quiet, pairs: 2 });
  finish(c);
  const who = (run) => run.vehicles.map((f) => `${f.arrival.toFixed(3)} ${f.type} ${f.movement} ${f.desiredSpeed.toFixed(4)}`).sort();
  for (const [a, b] of c.runs) {
    assert.ok(a.vehicles.length > 60);
    assert.deepEqual(who(a), who(b));
    assert.equal(a.unfinished + b.unfinished, 0);
  }
});

test('the averages are those of plain runs of the simulation', () => {
  const other = withGreen(1, 70);
  const c = new Comparison([tranThaiTong, other], quiet);
  const r = finish(c);
  const waits = [tranThaiTong, other].map((design) => [0, 1, 2].map((i) => {
    const sim = new Simulation(design, { seed: 1 + i, scale: 0.12 });
    while (sim.time < 1500) sim.step();
    const from = c.startOf(i);
    const list = sim.finished.filter((f) => f.arrival >= from && f.arrival < from + 200).map((f) => Math.max(0, f.delay));
    return list.reduce((a, b) => a + b, 0) / list.length;
  }));
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
  const all = r.rows.find((x) => x.key === 'all');
  assert.ok(Math.abs(all.a - mean(waits[0])) < 1e-9 && Math.abs(all.b - mean(waits[1])) < 1e-9, `${all.a} ${mean(waits[0])}`);
  // The range of a paired t-test by hand, with 4.303 for three pairs.
  const d = waits[0].map((x, i) => waits[1][i] - x), m = mean(d);
  const half = 4.303 * Math.sqrt(d.reduce((s, x) => s + (x - m) ** 2, 0) / 2 / 3);
  assert.ok(Math.abs(all.mean - m) < 1e-9 && Math.abs(all.half - half) < 1e-3, `${all.half} ${half}`);
});

test('changing the sides only changes the sign', () => {
  const other = withGreen(2, 20);
  const ab = finish(new Comparison([tranThaiTong, other], quiet)), ba = finish(new Comparison([other, tranThaiTong], quiet));
  ab.rows.forEach((row, i) => { assert.ok(Math.abs(row.mean + ba.rows[i].mean) < 1e-9); assert.ok(Math.abs(row.half - ba.rows[i].half) < 1e-9); });
});

test('the verdict needs a difference larger than chance', () => {
  assert.equal(difference([10, 12, 11], [20, 22, 21.5]).clear, true);
  assert.equal(difference([10, 30, 20], [25, 18, 24]).clear, false);
  assert.equal(difference([10, 30, 20], [10, 30, 20]).same, true);
  assert.equal(difference([10, null, 20], [10, 30, 20]), null);
});

test('the range is as wide as a table of Student says, for the numbers of pairs that the page uses', () => {
  for (const [pairs, t] of [[EFFORT.short.pairs, 2.776], [EFFORT.thorough.pairs, 2.262]]) {
    const d = Array.from({ length: pairs }, (_, i) => (i * 7) % 5 - 1.3);
    const mean = d.reduce((a, b) => a + b) / pairs;
    const half = t * Math.sqrt(d.reduce((s, x) => s + (x - mean) ** 2, 0) / (pairs - 1) / pairs);
    assert.ok(Math.abs(difference(d.map(() => 5), d.map((x) => 5 + x)).half - half) < 1e-3, `${pairs} pairs`);
  }
});

test('one lane of cars: more green shortens the wait by about what the formula of Webster says', (t) => {
  const design = (green) => {
    const d = withDemand(tranThaiTong, { 'A.through': { car: 300 } }, {
      yellow: 3, allRed: 1, free: [], phases: [{ green, movements: ['A.through'] }, { green: 82 - green, movements: ['C.through'] }],
    });
    d.arms = { ...d.arms, A: { ...d.arms.A, lanes: ['through'] } };
    return d;
  };
  const r = finish(new Comparison([design(30), design(50)], { pairs: 5, window: 3000, scale: 1 }));
  const webster = (green) => {
    const s = 0.4, q = 300 / 3600, g = green / 90, x = q / (s * g);      // 0.4 cars a second is about what the model lets through
    return 90 * (1 - g) ** 2 / (2 * (1 - g * x)) + x * x / (2 * q * (1 - x)) - 0.65 * (90 / q ** 2) ** (1 / 3) * x ** (2 + 5 * g);
  };
  const expected = webster(50) - webster(30), all = r.rows[0];
  t.diagnostic(`measured ${all.mean.toFixed(1)} ± ${all.half.toFixed(1)} s, formula ${expected.toFixed(1)} s`);
  assert.equal(r.verdict, 'b');
  assert.ok(Math.abs(all.mean - expected) < 0.2 * Math.abs(expected));
});

test('drivers on a detour are counted with the road they came from first', () => {
  const draft = draftOf(tranThaiTong);
  toggleArrow(draft, 'C', 0, 'left');
  const c = new Comparison([tranThaiTong, buildDesign(tranThaiTong, draft)], { pairs: 2, window: 200, scale: 0.12 });
  const r = finish(c);
  for (const [a, b] of c.runs) assert.equal(a.vehicles.filter((f) => f.movement === 'C.left').length, b.vehicles.filter((f) => f.movement === 'C.left').length);
  assert.ok(r.rows.find((x) => x.key === 'C').mean > 5);
});

test('with too much traffic it says that vehicles are left over', () => {
  const c = new Comparison([tranThaiTong, withGreen(0, 5)], { pairs: 2, window: 60, scale: 0.6, warmUp: 60, mostExtra: 20 });
  const r = finish(c);
  assert.ok(r.unfinished[1] > 0);
  for (const run of c.runs.flat()) assert.equal(run.waits.length, run.vehicles.length + run.unfinished);
  for (const [a, b] of c.runs) assert.equal(a.waits.length, b.waits.length);
  assert.ok(c.runs[0][1].waits.length > 100);
  // Those left over have waited long already, so leaving them out would make B look better.
  const mean = (list) => list.reduce((s, w) => s + w.wait, 0) / list.length;
  const gone = c.runs.map(([, b]) => b.vehicles.reduce((s, f) => s + Math.max(0, f.delay), 0) / b.vehicles.length);
  assert.ok(Math.abs(r.rows[0].b - (mean(c.runs[0][1].waits) + mean(c.runs[1][1].waits)) / 2) < 1e-9);
  assert.ok(r.rows[0].b > (gone[0] + gone[1]) / 2);
  assert.ok(r.rows[0].b > 0);
});

test('the work can be cut into small pieces', () => {
  const c = new Comparison([tranThaiTong, withGreen(0, 20)], { ...quiet, pairs: 2 });
  let last = 0, pieces = 0;
  while (!c.done) { c.work(50); assert.ok(c.progress >= last && c.progress <= 1); last = c.progress; pieces++; }
  assert.ok(pieces > 100);
  assert.equal(c.progress, 1);
  assert.deepEqual(c.results(), finish(new Comparison([tranThaiTong, withGreen(0, 20)], { ...quiet, pairs: 2 })));
});
