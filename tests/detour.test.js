// Drivers whose turn is banned go another way round and are still counted.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation, TURN_BACK } from '../src/sim/simulation.js';
import { buildJunction, wayRound } from '../src/sim/junction.js';
import { waitingTimes } from '../src/sim/waiting.js';
import { tranThaiTong } from '../src/data/tran-thai-tong.js';
import { alwaysGreen, overlappingPairs, runFor } from './helpers.js';

const withLanes = (lanes, more = {}) => {
  const arms = structuredClone(tranThaiTong.arms);
  for (const [arm, use] of Object.entries(lanes)) arms[arm].lanes = use;
  return { ...tranThaiTong, arms, ...more };
};
const noLeftFromSouth = { A: ['through', 'through', 'through+right'] };

test('a banned left turn goes straight on, turns back and turns right', () => {
  const junction = buildJunction(withLanes(noLeftFromSouth));
  assert.deepEqual(wayRound(junction, 'A.left').map((m) => m.key), ['A.through', 'B.right']);
});

test('a banned right turn goes straight on, turns back and turns left', () => {
  const junction = buildJunction(withLanes({ A: ['left', 'through', 'through'] }));
  assert.deepEqual(wayRound(junction, 'A.right').map((m) => m.key), ['A.through', 'B.left']);
});

test('a road closed to straight traffic is passed by two right turns', () => {
  const junction = buildJunction(withLanes({ A: ['left', 'left', 'right'] }));
  assert.deepEqual(wayRound(junction, 'A.through').map((m) => m.key), ['A.right', 'C.right']);
});

test('there is no way round when every way to a road is closed', () => {
  const junction = buildJunction(withLanes({ A: ['through', 'through', 'right'], B: ['left', 'through', 'through'], C: ['left', 'right'] }));
  assert.equal(wayRound(junction, 'A.left'), null);
});

test('one car on its way round waits as long as the longer drive takes', () => {
  const movements = ['A.through', 'B.right'];
  const design = withLanes(noLeftFromSouth, { demand: { 'A.left': { car: 12 } }, signal: alwaysGreen(movements) });
  const sim = new Simulation(design, { seed: 3 });
  runFor(sim, 4000);
  assert.ok(sim.finished.length >= 5);
  let checked = 0;
  for (const f of sim.finished) {
    if (sim.finished.some((o) => o !== f && Math.abs(o.arrival - f.arrival) < 150)) continue;
    // Added up here from lengths: a car keeps its own speed except in the bends.
    const speed = f.desiredSpeed;
    const straight = sim.junction.movements['A.through'].path.length / speed;
    const outside = TURN_BACK.distance * 2 - sim.junction.exitLength - sim.junction.approachLength;
    const right = sim.junction.movements['B.right'].path.length / speed;
    const left = sim.junction.banned['A.left'].path.length / speed;
    const atLeast = straight + outside / speed + TURN_BACK.time + right - left;
    assert.ok(f.delay > atLeast - 6 && f.delay < atLeast + 8, `${f.delay.toFixed(1)} s against ${atLeast.toFixed(1)} s`);
    assert.equal(f.movement, 'A.left');
    checked++;
  }
  assert.ok(checked >= 3, `${checked} cars checked`);
});

test('everyone who wanted the banned turn is counted once, on the road they came from', () => {
  const demand = { 'A.left': { motorbike: 500, car: 60 }, 'A.through': { motorbike: 900 }, 'B.right': { motorbike: 500 }, 'C.through': { motorbike: 500 } };
  const sim = new Simulation(withLanes(noLeftFromSouth, { demand }), { seed: 4 });
  const before = new Simulation({ ...tranThaiTong, demand }, { seed: 4 });
  for (const s of [sim, before]) {
    runFor(s, 600, (s2, i) => { if (i % 50 === 0) assert.deepEqual(overlappingPairs(s2.vehicles), []); });
    s.demand.setScale(0, s.time);
    for (let i = 0; i < 600 && (s.vehicles.length || s.waitingToEnter() || s.goingRound()); i++) runFor(s, 1);
    assert.equal(s.finished.length, s.arrived);
  }
  const count = (s, m) => s.finished.filter((f) => f.movement === m).length;
  for (const m of Object.keys(demand)) assert.equal(count(sim, m), count(before, m), m);
  assert.equal(waitingTimes(sim).roads.A.count, count(sim, 'A.left') + count(sim, 'A.through'));
});
