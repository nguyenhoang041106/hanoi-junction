import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Demand } from '../src/sim/demand.js';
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
