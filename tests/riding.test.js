import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/sim/simulation.js';
import { tranThaiTong } from '../src/data/tran-thai-tong.js';
import { withDemand, runFor, overlappingPairs } from './helpers.js';

const longRed = { yellow: 3, allRed: 2, free: [], phases: [{ green: 30, movements: ['A.through'] }, { green: 60, movements: ['C.through'] }] };

/** Records when each vehicle crosses its stop line. */
function crossings(sim, seconds) {
  const order = new Map();
  runFor(sim, seconds, (s) => { for (const v of s.vehicles) if (v.enteredAt < Infinity && !order.has(v.id)) order.set(v.id, { type: v.type, arrival: v.arrival, at: v.enteredAt }); });
  return [...order.values()];
}

test('motorbikes ride past standing cars and leave before them', () => {
  const design = withDemand(tranThaiTong, { 'A.through': { car: 500, motorbike: 500 } }, longRed);
  let passed = 0, count = 0;
  for (const seed of [1, 2, 3, 4]) {
    const all = crossings(new Simulation(design, { seed }), 1200);
    const cars = all.filter((v) => v.type === 'car'), bikes = all.filter((v) => v.type === 'motorbike');
    assert.ok(bikes.length > 100 && cars.length > 100);
    passed += bikes.filter((b) => cars.some((c) => c.arrival < b.arrival - 3 && c.at > b.at)).length;
    count += bikes.length;
  }
  const early = passed / count;
  assert.ok(early > 0.4, `only ${(early * 100).toFixed(0)}% of motorbikes passed a car`);
});

test('at a red light motorbikes fill the width of the road at the front', () => {
  const design = withDemand(tranThaiTong, { 'A.through': { car: 150, motorbike: 1500 } }, longRed);
  const sim = new Simulation(design, { seed: 3 });
  const widths = [];
  runFor(sim, 1000, (s) => {
    const c = s.time % s.signal.cycle;
    if (s.time < 200 || c < 90 || c >= 90.1) return;
    const front = s.vehicles.filter((v) => v.type === 'motorbike' && v.v < 0.5 && v.s < v.movement.stopS && v.s > v.movement.stopS - 6);
    widths.push(front.length);
  });
  const mean = widths.reduce((a, b) => a + b, 0) / widths.length;
  assert.ok(widths.length >= 7 && mean >= 6, `on average ${mean} motorbikes in the first 6 metres`);
});

test('motorbikes turn left through oncoming traffic when a gap comes', () => {
  const both = { yellow: 3, allRed: 1, free: [], phases: [{ green: 45, movements: ['C.left', 'C.through', 'D.left', 'D.through'] }, { green: 45, movements: ['A.through'] }] };
  const design = withDemand(tranThaiTong, { 'C.left': { motorbike: 300 }, 'D.through': { motorbike: 500, car: 80 } }, both);
  const sim = new Simulation(design, { seed: 3 });
  let during = 0;
  const seen = new Set();
  runFor(sim, 1200, (s) => {
    if (s.steps % 5 === 0) assert.deepEqual(overlappingPairs(s.vehicles), []);
    const oncoming = s.vehicles.some((v) => v.movement.key === 'D.through' && v.s > v.movement.stopS - 40 && v.s < v.movement.stopS && v.light === 'green' && v.v > 3);
    for (const v of s.vehicles) if (v.movement.key === 'C.left' && v.s > v.movement.exitS && !seen.has(v.id)) { seen.add(v.id); if (oncoming) during++; }
  });
  assert.ok(during > 10, `${during} turned while others came the other way`);
  assert.ok(sim.finished.filter((f) => f.movement === 'C.left').length > 80);
});

/** Puts vehicles, standing still inside the junction, at the given distance and offset on their way; the first came first. */
function standing(...places) {
  const design = withDemand(tranThaiTong, { 'A.right': { motorbike: 0.001 } }, { yellow: 3, allRed: 1, free: ['C.left', 'D.through', 'D.right', 'B.through', 'A.right'], phases: [{ green: 60, movements: ['A.through'] }] });
  const sim = new Simulation(design, { seed: 1 });
  sim.step();
  for (const [type, movement, s, d] of places) {
    const v = sim.place({ id: sim.vehicles.length + 1, movement, type, arrival: 0, desiredSpeed: 8, place: 0.5 });
    Object.assign(v, { s, d, v: 0, enteredAt: 0, claim: sim.vehicles.length, targetD: d });
    v.movement.path.bodyAt(s, d, v.length, v);
    sim.vehicles.push(v);
  }
  assert.deepEqual(overlappingPairs(sim.vehicles), []);
  return sim;
}

/** All get away within a minute, without touching. */
function allGetAway(sim) {
  const all = sim.vehicles.length;
  runFor(sim, 60, (s) => assert.deepEqual(overlappingPairs(s.vehicles), []));
  assert.equal(sim.finished.length, all);
}

// Each of these once stood like this for good.

test('two motorbikes nose to nose step back and get past each other', () => {
  allGetAway(standing(['motorbike', 'C.left', 168.68, -1.8], ['motorbike', 'D.through', 169.3, -4.1]));
});

test('a car whose nose touches a turning bus rolls back to let it out', () => {
  allGetAway(standing(['car', 'D.through', 168.3322, -1.75], ['bus', 'C.left', 172.28265, -1.75]));
});

test('of two cars nose to nose one rolls back far enough for the other to drive on', () => {
  allGetAway(standing(['car', 'D.through', 166.432, -5.171], ['car', 'C.left', 169.292, -1.75]));
});

test('of two cars nose to nose the other rolls back when riders stand close behind the first', () => {
  allGetAway(standing(['car', 'D.through', 166.432, -5.171], ['car', 'C.left', 169.292, -1.75], ['motorbike', 'C.left', 165.35, -2.3], ['motorbike', 'C.left', 165.35, -1.1]));
});

test('a motorbike that touches a car turning beside it falls back to let it go first', () => {
  allGetAway(standing(['car', 'A.right', 150.583, 2.15], ['motorbike', 'A.right', 149.5, 0.68]));
});

test('a car and a motorbike squeezed side by side where their ways join drive on', () => {
  allGetAway(standing(['car', 'B.through', 178.67, -8.744], ['motorbike', 'D.right', 161.557, 0.583]));
});
