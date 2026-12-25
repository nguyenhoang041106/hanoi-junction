// Checks of the waiting times against calculations that share no code with the simulation.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/sim/simulation.js';
import { waitingTimes } from '../src/sim/waiting.js';
import { tranThaiTong } from '../src/data/tran-thai-tong.js';
import { withDemand, runFor } from './helpers.js';

const CYCLE = 90, GREEN = 40;
const plan = { yellow: 3, allRed: 1, free: [], phases: [{ green: GREEN, movements: ['A.through'] }, { green: CYCLE - GREEN - 8, movements: ['C.through'] }] };
const oneLane = (demand) => {
  const design = withDemand(tranThaiTong, demand, plan);
  design.arms = { ...design.arms, A: { ...design.arms.A, lanes: ['through'] } };
  return design;
};
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

test('a car stopped by a red light waits as long as the laws of motion say', () => {
  const sim = new Simulation(oneLane({ 'A.through': { car: 12 } }), { seed: 5 });
  runFor(sim, 20000);
  let checked = 0;
  for (const f of sim.finished) {
    if (sim.finished.some((o) => o !== f && Math.abs(o.arrival - f.arrival) < 120)) continue;
    const m = sim.junction.movements['A.through'];
    const speed = m.path.length / f.freeTime;                    // steady speed over the whole way
    const reaches = f.arrival + (m.stopS - 4.6) / speed;
    const inCycle = reaches % CYCLE;
    if (inCycle < GREEN + 12 || inCycle > CYCLE - 12) continue;  // only those that come to a full stop
    // From the stop line it speeds up by v' = 1.4 (1 - (v/V)^4).
    let v = 0, x = m.stopS - 4.6 / 2 - 0.3, t = Math.ceil(reaches / CYCLE) * CYCLE;
    const dt = 0.001;
    while (x < m.path.length) { v += 1.4 * (1 - (v / speed) ** 4) * dt; x += v * dt; t += dt; }
    const expected = t - f.arrival - f.freeTime;
    assert.ok(Math.abs(f.delay - expected) < 1.5, `waited ${f.delay.toFixed(1)} s, expected ${expected.toFixed(1)} s`);
    checked++;
  }
  assert.ok(checked >= 5, `${checked} cars checked`);
});

test('all waiting added up equals the number of vehicles present, added up over time', () => {
  const sim = new Simulation(withDemand(tranThaiTong, { 'A.through': { motorbike: 1800, car: 300 }, 'C.through': { motorbike: 700 } }), { seed: 9 });
  let area = 0;
  const count = (s) => { area += (s.vehicles.length + s.waitingToEnter()) * s.dt; };
  runFor(sim, 600, count);
  sim.demand.setScale(0, sim.time);
  while (sim.vehicles.length || sim.waitingToEnter()) runFor(sim, 1, count);
  assert.equal(sim.finished.length, sim.arrived);
  const free = sim.finished.reduce((a, f) => a + f.freeTime, 0);
  const waited = sim.finished.reduce((a, f) => a + f.delay, 0);
  // Counting once a step misses one step and, on average, half of another for each vehicle.
  area += 1.5 * sim.dt * sim.finished.length;
  assert.ok(Math.abs(area - free - waited) < 0.02 * sim.finished.length, `${(area - free).toFixed(0)} against ${waited.toFixed(0)} vehicle-seconds`);
});

test('the average wait in one lane of cars agrees with the formula of Webster (1958)', (t) => {
  // Saturation flow and lost time come from a separate run with an endless queue.
  const full = new Simulation(oneLane({ 'A.through': { car: 3000 } }), { seed: 1 });
  const times = [];
  const seen = new Set();
  runFor(full, 20 * CYCLE, (s) => {
    for (const v of s.vehicles) if (v.enteredAt < Infinity && !seen.has(v.id)) { seen.add(v.id); if (s.time > 5 * CYCLE) times.push(s.time % CYCLE); }
  });
  const flow = times.filter((t) => t >= 10 && t < GREEN).length / 15 / (GREEN - 10);     // cars a second
  const effective = times.length / 15 / flow;                                            // seconds of full use a cycle
  assert.ok(flow > 0.33 && flow < 0.6, `saturation flow ${(flow * 3600).toFixed(0)} an hour`);

  for (const perHour of [250, 450]) {
    const runs = [1, 2, 3, 4].map((seed) => {
      const sim = runFor(new Simulation(oneLane({ 'A.through': { car: perHour } }), { seed }), 4 * 3600);
      return mean(sim.finished.filter((f) => f.arrival > 600).map((f) => f.delay));
    });
    const q = perHour / 3600, share = effective / CYCLE, x = q / (flow * share);
    const webster = (CYCLE * (1 - share) ** 2) / (2 * (1 - share * x)) + (x * x) / (2 * q * (1 - x)) - 0.65 * (CYCLE / (q * q)) ** (1 / 3) * x ** (2 + 5 * share);
    const measured = mean(runs);
    t.diagnostic(`${perHour} cars an hour: measured ${measured.toFixed(1)} s, formula ${webster.toFixed(1)} s`);
    assert.ok(Math.abs(measured - webster) < 0.15 * webster, `${perHour}/h: measured ${measured.toFixed(1)} s, formula ${webster.toFixed(1)} s`);
  }
});

test('waiting times are averaged by road and type, and skip the warm-up', () => {
  const f = (movement, type, arrival, delay) => ({ movement, type, arrival, delay });
  const stand = (movement, v) => ({ movement: { from: movement }, v, enteredAt: Infinity });
  const sim = {
    junction: { arms: { A: {}, B: {} } }, time: 500, entry: { A: [1, 2, 3], B: [] },
    finished: [f('A.left', 'car', 50, 999), f('A.left', 'car', 120, 30), f('A.through', 'motorbike', 130, 10), f('B.right', 'motorbike', 140, -0.05)],
    vehicles: [stand('A', 0), stand('A', 8), stand('B', 0.1), { ...stand('B', 0), enteredAt: 480 }],
  };
  const w = waitingTimes(sim, 100);
  assert.equal(w.all.count, 3);
  assert.ok(Math.abs(w.all.mean - 40 / 3) < 1e-9);          // a tiny negative rounding counts as no wait
  assert.equal(w.roads.A.mean, 20);
  assert.equal(w.roads.A.types.car.mean, 30);
  assert.equal(w.roads.A.types.motorbike.mean, 10);
  assert.equal(w.roads.B.types.car.mean, null);
  assert.equal(w.roads.A.queue, 4);                         // one standing, three beyond the map
  assert.equal(w.roads.B.queue, 1);
});
