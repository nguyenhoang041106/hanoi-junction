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
  const all = crossings(new Simulation(design, { seed: 3 }), 1200);
  const cars = all.filter((v) => v.type === 'car'), bikes = all.filter((v) => v.type === 'motorbike');
  assert.ok(bikes.length > 100 && cars.length > 100);
  const early = bikes.filter((b) => cars.some((c) => c.arrival < b.arrival - 3 && c.at > b.at)).length / bikes.length;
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

test('two motorbikes nose to nose step back and get past each other', () => {
  const design = withDemand(tranThaiTong, { 'A.right': { motorbike: 0.001 } }, { yellow: 3, allRed: 1, free: ['C.left', 'D.through'], phases: [{ green: 60, movements: ['A.through'] }] });
  const sim = new Simulation(design, { seed: 1 });
  sim.step();
  // A pair that once stood like this for good: a left turn from the east meets someone going east.
  const put = (movement, x, y) => {
    const v = sim.place({ id: sim.vehicles.length + 1, movement, type: 'motorbike', arrival: 0, desiredSpeed: 8, place: 0.5 });
    const { s, d } = v.movement.path.project(x, y, {});
    Object.assign(v, { s, d, v: 0, enteredAt: 0, claim: sim.vehicles.length, targetD: d });
    v.movement.path.bodyAt(s, d, v.length, v);
    sim.vehicles.push(v);
  };
  put('C.left', 1.3, -3.2);
  put('D.through', -0.7, -4.3);
  runFor(sim, 60, (s) => assert.deepEqual(overlappingPairs(s.vehicles), []));
  assert.equal(sim.finished.length, 2);
});
