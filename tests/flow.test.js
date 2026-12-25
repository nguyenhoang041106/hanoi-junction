// Compares the flow over the stop line with rates measured in Vietnam.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/sim/simulation.js';

// Nguyen and Boltze (2016), section 6.1: motorcycle units an hour of green
// from an approach `w` metres wide, when the green lasts longer than 16 s.
const measured = (w) => 42 * w ** 3 - 642 * w ** 2 + 4976 * w;
const UNITS = { motorbike: 1, car: 5.35 };       // the same paper, table 2

/** Units an hour of green over the stop line, leaving out the first 6 s as the paper does. */
function flow(lanes, demand, seed) {
  const arm = (side, n) => ({ side, street: side, median: 0.4, lanesOut: n, lanes: Array(n).fill('through') });
  const sim = new Simulation({
    laneWidth: 3.5, curbRadius: 9, approachLength: 150, exitLength: 80,
    arms: { A: arm('south', lanes), B: arm('north', lanes), C: arm('east', 1), D: arm('west', 1) },
    signal: { yellow: 3, allRed: 1, free: [], phases: [{ green: 42, movements: ['A.through'] }, { green: 40, movements: ['C.through'] }] },
    demand: { 'A.through': demand },
  }, { seed });
  const { cycle } = sim.signal, cycles = 4, seen = new Set();
  let units = 0;
  while (sim.time < cycle * (cycles + 1)) {
    sim.step();
    for (const v of sim.vehicles) {
      if (v.enteredAt === Infinity || seen.has(v.id)) continue;
      seen.add(v.id);
      const at = v.enteredAt % cycle;
      if (v.enteredAt > cycle && at >= 6 && at < 42) units += UNITS[v.type];
    }
  }
  return units / cycles / 36 * 3600;
}

for (const [name, lanes, demand, low, high] of [
  ['motorbikes alone in one lane', 1, { motorbike: 9000 }, 0.85, 1.15],
  ['motorbikes alone in two lanes', 2, { motorbike: 18000 }, 0.85, 1.15],
  ['four motorbikes to each car in two lanes', 2, { motorbike: 7000, car: 1800 }, 0.75, 1.15],
]) {
  test(`${name} leave a queue about as fast as measured at junctions in Vietnam`, () => {
    const share = (flow(lanes, demand, 1) + flow(lanes, demand, 2)) / 2 / measured(3.5 * lanes);
    assert.ok(share > low && share < high, `${(share * 100).toFixed(0)}% of the measured flow`);
  });
}
