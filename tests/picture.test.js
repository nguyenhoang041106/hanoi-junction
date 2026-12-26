// The picture: nothing fixed stands on the road, and the night view lights
// what a street lamp or a headlight would light.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { Simulation } from '../src/sim/simulation.js';
import { boxesOverlap } from '../src/sim/geometry.js';
import { junctions } from '../src/data/junctions.js';
import { Scene } from '../src/app/scene.js';
import { Painter } from '../src/app/painter.js';
import { openPage, click } from './helpers-page.js';

const makeCanvas = (w, h) => createCanvas(w, h);
/** How far a point is from the nearest road; negative on it. */
function offRoad(junction, x, y) {
  let least = Infinity;
  for (const arm of Object.values(junction.arms)) {
    const ux = Math.cos(arm.outward), uy = Math.sin(arm.outward);
    if (x * ux + y * uy < 0) continue;
    const right = -x * uy + y * ux;
    least = Math.min(least, right > 0 ? right - arm.kerbIn : -right - arm.kerbOut);
  }
  return least;
}

for (const design of junctions) {
  const { junction } = new Simulation(design, { seed: 1 });
  const scene = new Scene(junction);

  test(`${design.id}: trees, lamps and parked motorbikes stand beside the road`, () => {
    assert.ok(scene.trees.length > 20 && scene.lamps.length > 8 && scene.parked.length > 40);
    for (const t of scene.trees) assert.ok(offRoad(junction, t.x, t.y) >= t.r - 0.01, 'a tree hangs over the road');
    for (const l of scene.lamps) assert.ok(offRoad(junction, l.x, l.y) > 0.3);
    for (const p of scene.parked) assert.ok(offRoad(junction, p.x, p.y) > 1.2);
  });

  test(`${design.id}: parked motorbikes stand clear of each other and of the houses`, () => {
    const houses = scene.houses.map((h) => ({
      x: h.x + h.ax * h.depth / 2 + h.bx * h.front / 2, y: h.y + h.ay * h.depth / 2 + h.by * h.front / 2,
      heading: Math.atan2(h.ay, h.ax), length: h.depth, width: h.front,
    }));
    scene.parked.forEach((p, i) => {
      for (const q of scene.parked.slice(i + 1)) assert.ok(!boxesOverlap(p, q));
      for (const h of houses) assert.ok(!boxesOverlap(p, h));
    });
  });
}

/** Average brightness of a square of the picture. */
function brightness(canvas, x, y, r) {
  const { data } = canvas.getContext('2d').getImageData(Math.round(x - r), Math.round(y - r), 2 * r, 2 * r);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
  return sum / (data.length / 4) / 3;
}

function picture(night, vehicles) {
  const sim = new Simulation(junctions[0], { seed: 1, scale: 0.3 });
  const painter = new Painter(sim.junction, makeCanvas);
  painter.camera = { x: 0, y: 0, scale: 10 };
  painter.night = night;
  if (vehicles) sim.vehicles = vehicles;
  const canvas = createCanvas(1000, 700);
  painter.draw(canvas.getContext('2d'), 1000, 700, sim, 1);
  return canvas;
}

test('the night is darker than the day', () => {
  const day = brightness(picture(false), 500, 350, 340), night = brightness(picture(true), 500, 350, 340);
  assert.ok(night < 0.7 * day, `${night} against ${day}`);
  assert.ok(night > 0.12 * day, 'too dark to see anything');
});

test('headlights light the road ahead and not the road behind', () => {
  const sim = new Simulation(junctions[0], { seed: 1, scale: 0.3 });
  while (!sim.vehicles.some((v) => v.type === 'car')) sim.step();
  const car = { ...sim.vehicles.find((v) => v.type === 'car'), x: 0, y: 0, heading: 0, lastX: undefined, lastY: undefined, lastHeading: undefined };
  const without = picture(true, []), withCar = picture(true, [car]);
  const gain = (x) => brightness(withCar, x, 350, 10) / brightness(without, x, 350, 10);
  assert.ok(gain(500 + 70) > 1.3, `ahead ${gain(570)}`);
  assert.ok(Math.abs(gain(500 - 70) - 1) < 0.1, `behind ${gain(430)}`);
});

test('the page switches between day and night', async () => {
  const page = await openPage();
  click(page, 'play');
  page.run(0.1);
  const canvas = () => page.window.surfaceOf(page.$('view'));
  const day = brightness(canvas(), 400, 300, 280);
  click(page, 'light-night');
  page.run(0.1);
  assert.ok(brightness(canvas(), 400, 300, 280) < 0.7 * day);
  click(page, 'light-day');
  page.run(0.1);
  assert.equal(brightness(canvas(), 400, 300, 280), day);
  assert.deepEqual(page.errors, []);
});

test('a map that is moved looks the same as one that starts there, also beyond the edge', () => {
  const sim = new Simulation(junctions[0], { seed: 1, scale: 0.3 });
  const canvas = createCanvas(600, 400), moved = new Painter(sim.junction, makeCanvas), still = new Painter(sim.junction, makeCanvas);
  const at = (x) => ({ x, y: 150, scale: 1.4 });
  for (const x of [0, 80, moved.scene.reach]) { moved.camera = at(x); moved.draw(canvas.getContext('2d'), 600, 400, sim, 1); }
  const fresh = createCanvas(600, 400);
  still.camera = at(moved.scene.reach);
  still.draw(fresh.getContext('2d'), 600, 400, sim, 1);
  assert.deepEqual(canvas.toBuffer('image/png'), fresh.toBuffer('image/png'));
  const { data } = canvas.getContext('2d').getImageData(0, 0, 600, 400);
  for (let i = 3; i < data.length; i += 4) assert.equal(data[i], 255);
});

test('a light that never changes shows no seconds', () => {
  const free = junctions[0].signal.free ?? [];
  const signal = { yellow: 0, allRed: 0, free, phases: [{ green: 60, movements: ['A.through', 'C.through'] }] };
  const sim = new Simulation({ ...junctions[0], signal }, { seed: 1, scale: 0.3 });
  const painter = new Painter(sim.junction, makeCanvas), canvas = createCanvas(900, 700), ctx = canvas.getContext('2d');
  const written = [], fillText = ctx.fillText.bind(ctx);
  ctx.fillText = (text, ...rest) => { written.push(text); fillText(text, ...rest); };
  painter.draw(ctx, 900, 700, sim, 1);
  assert.ok(written.length > 0);
  assert.deepEqual(written.filter((t) => /^\d+$/.test(t)), []);
});
