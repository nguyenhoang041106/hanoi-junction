import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Demand } from '../src/sim/demand.js';
import { randomStream } from '../src/sim/rng.js';
import { tranThaiTong } from '../src/data/tran-thai-tong.js';

test('the same seed gives the same arrivals, another seed does not', () => {
  const run = (seed) => JSON.stringify(new Demand(tranThaiTong.demand, { seed }).upTo(120));
  assert.equal(run(1), run(1));
  assert.notEqual(run(1), run(2));
});

test('asking in small steps or in one go gives the same vehicles', () => {
  const a = new Demand(tranThaiTong.demand, { seed: 5 });
  const b = new Demand(tranThaiTong.demand, { seed: 5 });
  const small = [];
  for (let i = 1; i <= 600; i++) small.push(...a.upTo(i / 10));
  assert.deepEqual(small.map((v) => v.arrival), b.upTo(60).map((v) => v.arrival));
});

test('an hour of arrivals matches the hourly counts', () => {
  const counts = { 'A.through': { motorbike: 4000, car: 500 } };
  const got = new Demand(counts, { seed: 3 }).upTo(3600);
  const bikes = got.filter((v) => v.type === 'motorbike').length;
  const cars = got.length - bikes;
  // Four standard deviations of a Poisson count.
  assert.ok(Math.abs(bikes - 4000) < 4 * Math.sqrt(4000), `${bikes} motorbikes`);
  assert.ok(Math.abs(cars - 500) < 4 * Math.sqrt(500), `${cars} cars`);
});

test('the amount of traffic can change during a run', () => {
  const d = new Demand({ 'A.through': { motorbike: 3600 } }, { seed: 3 });
  d.upTo(100);
  d.setScale(0, 100);
  assert.equal(d.upTo(1000).length, 0);
  d.setScale(2, 1000);
  const n = d.upTo(2000).length;
  assert.ok(Math.abs(n - 2000) < 4 * Math.sqrt(2000), `${n} motorbikes`);
});

test('no two roads of neighbouring traffic numbers share their random numbers', () => {
  const seen = new Map();
  for (let seed = 1; seed <= 300; seed++) {
    for (const road of ['A', 'B', 'C', 'D']) {
      for (const what of ['left/car', 'through/motorbike', 'right/bus']) {
        const next = randomStream(seed, `${road}.${what}`), key = [next(), next()].join();
        assert.ok(!seen.has(key), `${seed} ${road}.${what} is the same as ${seen.get(key)}`);
        seen.set(key, `${seed} ${road}.${what}`);
      }
    }
  }
});

test('ten runs with neighbouring numbers scatter as much as chance alone would', () => {
  // The spread within a group of ten, over many groups, against the Poisson spread.
  const counts = { 'A.through': { motorbike: 600 }, 'B.through': { motorbike: 600 }, 'C.through': { motorbike: 600 }, 'D.through': { motorbike: 600 } };
  let within = 0;
  const groups = 60;
  for (let g = 0; g < groups; g++) {
    const n = Array.from({ length: 10 }, (_, i) => new Demand(counts, { seed: 1 + g * 16 + i }).upTo(360).length);
    const mean = n.reduce((a, b) => a + b) / 10;
    within += n.reduce((s, x) => s + (x - mean) ** 2, 0) / 9 / groups;
  }
  assert.ok(Math.abs(within / 240 - 1) < 0.2, `variance ${within.toFixed(0)} instead of 240`);
});
