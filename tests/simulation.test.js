import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/sim/simulation.js';
import { tranThaiTong } from '../src/data/tran-thai-tong.js';
import { overlappingPairs, withDemand, alwaysGreen, runFor } from './helpers.js';

const busy = { seed: 11, scale: 0.45 };

test('no two vehicles ever share the same ground in ten busy minutes', () => {
  const sim = new Simulation(tranThaiTong, busy);
  runFor(sim, 600, (s, i) => {
    if (i % 5 === 0) assert.deepEqual(overlappingPairs(s.vehicles), [], `at ${s.time.toFixed(1)} s`);
  });
  assert.ok(sim.vehicles.length > 100);
});

test('every vehicle that arrives is on the road, waiting to enter, or finished', () => {
  const sim = new Simulation(tranThaiTong, busy);
  const seen = new Set();
  runFor(sim, 400, (s) => {
    for (const v of s.vehicles) seen.add(v.id);
    assert.equal(s.arrived, s.vehicles.length + s.waitingToEnter() + s.finished.length);
  });
  const now = new Set([...sim.vehicles.map((v) => v.id), ...sim.finished.map((v) => v.id)]);
  for (const id of seen) assert.ok(now.has(id), `vehicle ${id} disappeared`);
});

test('the same seed gives exactly the same run', () => {
  const trace = (seed) => {
    const sim = runFor(new Simulation(tranThaiTong, { ...busy, seed }), 200);
    return JSON.stringify(sim.vehicles.map((v) => [v.id, v.x, v.y, v.heading, v.v]));
  };
  assert.equal(trace(4), trace(4));
  assert.notEqual(trace(4), trace(5));
});

test('vehicles move smoothly: no jumps and no speed above their own limit', () => {
  const sim = new Simulation(tranThaiTong, busy);
  const last = new Map();
  runFor(sim, 300, (s) => {
    for (const v of s.vehicles) {
      const p = last.get(v.id);
      if (p) {
        const moved = Math.hypot(v.x - p.x, v.y - p.y);
        assert.ok(moved <= v.desiredSpeed * s.dt * 1.15 + 0.02, `${v.type} ${v.id} moved ${moved} m in a step`);
      }
      last.set(v.id, { x: v.x, y: v.y });
    }
  });
});

test('nobody enters the junction on red', () => {
  const sim = new Simulation(tranThaiTong, busy);
  const before = new Set();
  let entries = 0;
  runFor(sim, 600, (s) => {
    for (const v of s.vehicles) {
      const front = v.s + v.length / 2;
      if (front <= v.movement.stopS) before.add(v.id);
      else if (before.delete(v.id)) {
        entries++;
        assert.notEqual(s.signal.stateOf(v.movement.key, s.time - s.dt), 'red', `${v.type} ${v.id} at ${s.time}`);
      }
    }
  });
  assert.ok(entries > 500);
});

test('a lone vehicle with a green light loses no time', () => {
  for (const type of ['motorbike', 'car', 'bus']) {
    for (const key of ['A.through', 'A.left', 'A.right']) {
      const design = withDemand(tranThaiTong, { [key]: { [type]: 20 } }, alwaysGreen([key]));
      const sim = runFor(new Simulation(design, { seed: 2 }), 1500);
      const alone = sim.finished.filter((f) => sim.finished.every((o) => o === f || Math.abs(o.arrival - f.arrival) > 20));
      assert.ok(alone.length >= 3);
      for (const f of alone) assert.ok(Math.abs(f.delay) < 0.7, `${type} ${key} delay ${f.delay}`);
    }
  }
});

test('traffic keeps flowing in every signal cycle for half an hour', () => {
  const sim = new Simulation(tranThaiTong, busy);
  let last = 0;
  for (let cycle = 0; cycle < 12; cycle++) {
    runFor(sim, sim.signal.cycle);
    const out = sim.finished.length - last;
    last = sim.finished.length;
    if (cycle > 1) assert.ok(out > 200, `only ${out} vehicles left in cycle ${cycle}`);
  }
});

test('the last-resort stop, which prevents an overlap, is rare', () => {
  const sim = runFor(new Simulation(tranThaiTong, busy), 600);
  const share = sim.blockedMoves / sim.moves;
  assert.ok(share < 0.002, `${(share * 100).toFixed(2)}% of moves were stopped at the last moment`);
});
