// Measuring on several processors at once: the same figures as on one, and a
// way on when the browser refuses to start workers.

import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Comparison } from '../src/design/compare.js';
import { Team } from '../src/app/team.js';
import { draftOf, buildDesign, banTurns } from '../src/design/edit.js';
import { tranThaiTong } from '../src/data/tran-thai-tong.js';
import { bundle } from '../tools/build.mjs';
import { TextWorker } from './helpers-worker.js';

const code = bundle(path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/app/worker.js'));
const draft = draftOf(tranThaiTong);
banTurns(draft, ['C.left', 'D.left']);
const designs = [tranThaiTong, buildDesign(tranThaiTong, draft)];
const options = { pairs: 3, window: 120, scale: 0.2, seed: 4, warmUp: 60 };

const alone = new Comparison(designs, options);
while (!alone.done) alone.work(1000);

const finished = (team) => new Promise((resolve, reject) => { team.onend = resolve; setTimeout(() => reject(new Error('not finished')), 60000).unref(); });

test('three workers give exactly the figures of one', async () => {
  const together = new Comparison(designs, options);
  const team = new Team(together, () => new TextWorker(code), 3);
  await finished(team);
  assert.equal(team.failed, false);
  assert.ok(together.done);
  assert.equal(together.progress, 1);
  assert.deepEqual(together.runs, alone.runs);
  assert.deepEqual(together.results(), alone.results());
  assert.equal(TextWorker.alive.size, 0, 'every worker has been stopped');
});

test('the progress only grows, and stopping ends the workers', async () => {
  const c = new Comparison(designs, options);
  const team = new Team(c, () => new TextWorker(code), 2);
  const seen = [];
  await new Promise((resolve) => { team.onprogress = () => { seen.push(c.progress); if (c.progress > 0.4) resolve(); }; });
  team.stop();
  assert.equal(TextWorker.alive.size, 0);
  assert.ok(seen.length > 5);
  seen.reduce((a, b) => { assert.ok(b >= a); return b; });
  assert.ok(!c.done);
});

test('when workers cannot start, the rest is left for the page itself', () => {
  const c = new Comparison(designs, options);
  const refused = new Team(c, () => { throw new Error('not allowed'); }, 3);
  assert.equal(refused.failed, true);
  while (!c.done) c.work(1000);
  assert.deepEqual(c.results(), alone.results());
});

test('when a worker breaks down half way, nothing is lost or counted twice', async () => {
  const c = new Comparison(designs, options);
  let made = 0;
  const team = new Team(c, () => {
    const w = new TextWorker(code);
    if (made++ === 1) { const send = w.postMessage.bind(w); let n = 0; w.postMessage = (job) => send(n++ ? { broken: true } : job); }
    return w;
  }, 2);
  await finished(team);
  assert.equal(team.failed, true);
  assert.equal(TextWorker.alive.size, 0);
  while (!c.done) c.work(1000);
  assert.deepEqual(c.results(), alone.results());
});

test('workers that never answer are given up', () => {
  const c = new Comparison(designs, options);
  const team = new Team(c, () => ({ postMessage() {}, terminate() {} }), 2);
  for (let t = 0; t <= 9000; t += 1000) team.check(t);
  assert.equal(team.failed, false);
  for (let t = 10000; t <= 12000; t += 1000) team.check(t);
  assert.equal(team.failed, true);
});

test('one worker that falls silent is given up too, even when another has answered', () => {
  const c = new Comparison(designs, options);
  const made = [];
  const team = new Team(c, () => { const w = { postMessage() {}, terminate() {} }; made.push(w); return w; }, 2);
  for (let t = 1000; t <= 9000; t += 1000) { made[0].onmessage({ data: { index: 0, progress: t / 20000 } }); team.check(t); }
  assert.equal(team.failed, false);
  made[0].onmessage({ data: { index: 0, progress: 0.6 } });
  for (let t = 10000; t <= 12000; t += 1000) team.check(t);
  assert.equal(team.failed, true);
});

test('workers get new time to answer after the browser has let the page sleep', () => {
  const c = new Comparison(designs, options);
  const team = new Team(c, () => ({ postMessage() {}, terminate() {} }), 2);
  team.check(1000);
  team.check(300000);
  assert.equal(team.failed, false);
});
