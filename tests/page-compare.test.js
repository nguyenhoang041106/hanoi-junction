import test from 'node:test';
import assert from 'node:assert/strict';
import { Comparison, EFFORT } from '../src/design/compare.js';
import { draftOf, buildDesign } from '../src/design/edit.js';
import { tranThaiTong } from '../src/data/tran-thai-tong.js';
import { TextWorker } from './helpers-worker.js';
import { openPage, click, seconds, greens, type } from './helpers-page.js';

const text = (page, id) => page.$(id).textContent;
const choose = (page, id) => { page.$(id).checked = true; page.$(id).dispatchEvent(new page.window.Event('change', { bubbles: true })); };
const slide = (page, percent) => { page.$('traffic').value = percent; page.$('traffic').dispatchEvent(new page.window.Event('input', { bubbles: true })); };
const picture = (page, id) => page.window.surfaceOf(page.$(id)).toBuffer('image/png').toString('base64');

test('comparing shows both designs at the same moment with the same traffic', async () => {
  const page = await openPage();
  assert.equal(page.$('side-a').hidden, true);
  click(page, 'compare');
  assert.equal(page.$('side-a').hidden, false);
  assert.equal(page.clock(), '1:30');
  page.run(4);
  assert.equal(seconds(page.clock()), 94);
  assert.equal(picture(page, 'view-a'), picture(page, 'view'));        // two times the real junction
  assert.equal(text(page, 'all-a'), text(page, 'all-b'));
  assert.match(text(page, 'caption-a'), /real junction/i);
  click(page, 'compare');
  assert.equal(page.$('side-a').hidden, true);
  page.run(1);
  assert.equal(seconds(page.clock()), 95);
  assert.deepEqual(page.errors, []);
});

test('a design made before comparing becomes B, next to the real junction as A', async () => {
  const page = await openPage();
  click(page, 'change');
  type(page, greens(page)[0], '20');
  click(page, 'run-design');
  click(page, 'compare');
  assert.match(text(page, 'caption-b'), /your design/i);
  assert.match(text(page, 'caption-a'), /real junction/i);
  assert.match(text(page, 'running'), /B.*Step 1: green 20 s/s);
  page.run(40);
  assert.notEqual(picture(page, 'view-a'), picture(page, 'view'));
  assert.deepEqual(page.errors, []);
});

test('each side has its own controls, and one can be copied to the other', async () => {
  const page = await openPage();
  click(page, 'compare');
  click(page, 'change');
  assert.equal(page.$('which').hidden, false);
  assert.equal(page.$('edit-b').checked, true);
  type(page, greens(page)[1], '60');
  click(page, 'run-design');
  choose(page, 'edit-a');
  assert.deepEqual(greens(page).map((i) => i.value), ['45', '45', '40']);
  type(page, greens(page)[2], '25');
  click(page, 'run-design');
  assert.match(text(page, 'caption-a'), /your design/i);
  choose(page, 'edit-b');
  assert.deepEqual(greens(page).map((i) => i.value), ['45', '60', '40']);
  click(page, 'copy-other');
  assert.deepEqual(greens(page).map((i) => i.value), ['45', '45', '25']);
  assert.equal(page.$('run-design').disabled, false);
  assert.equal(page.clock(), '1:30');
  assert.deepEqual(page.errors, []);
});

test('measuring gives the figures of the comparison, says how sure they are, and can be stopped', async () => {
  const page = await openPage();
  slide(page, 10);
  click(page, 'compare');
  click(page, 'change');
  type(page, greens(page)[0], '20');
  type(page, greens(page)[1], '20');
  type(page, greens(page)[2], '20');
  click(page, 'run-design');
  page.$('effort').value = 'short';
  click(page, 'measure');
  const clock = page.clock();
  page.run(0.3);
  assert.equal(page.clock(), clock);                               // the map waits
  assert.equal(page.$('measuring').hidden, false);
  assert.ok(page.$('progress').value > 0);
  click(page, 'measure-stop');
  assert.equal(page.$('measuring').hidden, true);
  page.run(1);
  assert.notEqual(page.clock(), clock);

  click(page, 'measure');
  for (let i = 0; i < 4000 && !page.$('measuring').hidden; i++) page.run(0.5);
  const draft = draftOf(tranThaiTong);
  for (const s of draft.steps) s.green = 20;
  const c = new Comparison([tranThaiTong, buildDesign(tranThaiTong, draft)], { ...EFFORT.short, scale: 0.1, seed: 1 });
  while (!c.done) c.work(1000);
  const r = c.results();
  assert.equal(r.verdict, 'b');
  assert.match(text(page, 'verdict'), new RegExp(`B is better.*${Math.abs(r.rows[0].mean).toFixed(1)} s less`, 's'));
  const row = [...page.$('result-rows').rows].find((x) => /Motorbikes/.test(x.textContent));
  const bikes = r.rows.find((x) => x.key === 'motorbike');
  assert.ok(row.textContent.includes(bikes.a.toFixed(1)) && row.textContent.includes(bikes.b.toFixed(1)) && row.textContent.includes(bikes.half.toFixed(1)), row.textContent);
  assert.match(text(page, 'how'), /10%/);
  // Another amount of traffic makes the figures out of date.
  slide(page, 15);
  assert.equal(page.$('result').hidden, true);
  assert.deepEqual(page.errors, []);
});

test('measuring two equal designs says so', async () => {
  const page = await openPage();
  slide(page, 10);
  click(page, 'compare');
  page.$('effort').value = 'short';
  click(page, 'measure');
  for (let i = 0; i < 4000 && !page.$('measuring').hidden; i++) page.run(0.5);
  assert.match(text(page, 'verdict'), /exactly the same/);
  assert.deepEqual(page.errors, []);
});

/** Lets real time pass for the workers, and the clock of the page with it. */
async function untilMeasured(page) {
  for (let i = 0; i < 900 && !page.$('measuring').hidden; i++) {
    page.run(0.1);
    await new Promise((r) => setTimeout(r, 100));
  }
}

test('with workers the map goes on while measuring, and the figures are the same', async () => {
  const plain = await openPage(), quick = await openPage({ makeWorker: (code) => new TextWorker(code) });
  for (const page of [plain, quick]) {
    slide(page, 10);
    click(page, 'compare');
    click(page, 'change');
    type(page, greens(page)[2], '20');
    click(page, 'run-design');
    click(page, 'measure');
  }
  assert.match(text(quick, 'measuring-note'), /3 processors/);
  assert.match(text(plain, 'measuring-note'), /The map waits/);
  const before = seconds(quick.clock());
  quick.run(2);
  assert.ok(seconds(quick.clock()) >= before + 1, 'the map stands still');
  await untilMeasured(quick);
  assert.equal(TextWorker.alive.size, 0);
  for (let i = 0; i < 4000 && !plain.$('measuring').hidden; i++) plain.run(0.5);
  assert.notEqual(text(quick, 'verdict'), '');
  for (const id of ['verdict', 'result-rows', 'how']) assert.equal(text(quick, id), text(plain, id));
  assert.deepEqual([...plain.errors, ...quick.errors], []);
});

test('stopping, or changing something, also stops the workers', async () => {
  const page = await openPage({ makeWorker: (code) => new TextWorker(code), processors: 2 });
  click(page, 'compare');
  click(page, 'measure');
  assert.equal(TextWorker.alive.size, 1);
  click(page, 'measure-stop');
  assert.equal(TextWorker.alive.size, 0);
  click(page, 'measure');
  slide(page, 20);
  assert.equal(TextWorker.alive.size, 0);
  assert.equal(page.$('measuring').hidden, true);
});

test('a browser that refuses workers still measures', async () => {
  const page = await openPage({ makeWorker: () => { throw new Error('SecurityError'); } });
  slide(page, 10);
  click(page, 'compare');
  click(page, 'measure');
  assert.match(text(page, 'measuring-note'), /The map waits/);
  page.run(3);
  assert.match(text(page, 'time-left'), /^About .* left\.$/);
  for (let i = 0; i < 4000 && !page.$('measuring').hidden; i++) page.run(0.5);
  assert.match(text(page, 'verdict'), /exactly the same/);
  assert.deepEqual(page.errors, []);
});
