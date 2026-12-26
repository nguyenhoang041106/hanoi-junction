import test from 'node:test';
import assert from 'node:assert/strict';
import { junctions } from '../src/data/junctions.js';
import { openPage, click, greens, type, press } from './helpers-page.js';

const text = (page, id) => page.$(id).textContent;
const pick = (page, id) => type(page, page.$('junction'), id);
const [first, second, third] = junctions;

test('another junction can be picked, and everything on the page follows', async () => {
  const page = await openPage();
  assert.deepEqual([...page.$('junction').options].map((o) => o.value), junctions.map((j) => j.id));
  assert.equal(text(page, 'title'), first.name);
  click(page, 'change');
  type(page, greens(page)[0], '20');
  click(page, 'run-design');
  page.run(20);

  pick(page, second.id);
  assert.equal(text(page, 'title'), second.name);
  assert.equal(text(page, 'source'), second.about);
  assert.deepEqual([...page.$('assumed').querySelectorAll('li')].map((li) => li.textContent), second.assumed);
  assert.equal(page.$('traffic').value, String(second.traffic));
  assert.match(text(page, 'traffic-note'), /^6,636 /);             // half of 13,272
  assert.match(text(page, 'running'), /real junction/);
  assert.deepEqual([...page.$('waits').querySelectorAll('tbody th')].map((th) => th.textContent), Object.values(second.arms).map((a) => a.street));
  assert.deepEqual(greens(page).map((i) => i.value), ['45', '45', '40']);
  assert.equal(page.$('run-design').disabled, true);
  assert.equal(page.clock(), '1:30');
  page.run(5);
  assert.ok(Number(text(page, 'count-motorbike')) > 5);

  // A change belongs to the junction that is shown now.
  type(page, greens(page)[1], '30');
  click(page, 'run-design');
  assert.match(text(page, 'running'), /Step 2: green 30 s instead of 45 s/);
  click(page, 'real-design');
  assert.deepEqual(greens(page).map((i) => i.value), ['45', '45', '40']);
  assert.deepEqual(page.errors, []);
});

test('picking a junction while comparing puts it on both sides', async () => {
  const page = await openPage();
  click(page, 'compare');
  pick(page, third.id);
  assert.match(text(page, 'caption-a'), /real junction/);
  assert.match(text(page, 'caption-b'), /real junction/);
  page.run(3);
  assert.equal(text(page, 'all-a'), text(page, 'all-b'));
  assert.match(text(page, 'waits-two'), /Xuân La/);
  assert.equal(page.$('waits-two').querySelectorAll('tbody tr').length, 4);
  assert.deepEqual(page.errors, []);
});

test('a ready-made change runs with one press, on the side that is being changed', async () => {
  const page = await openPage();
  pick(page, third.id);
  click(page, 'compare');
  click(page, 'change');
  assert.deepEqual([...page.$('ideas').querySelectorAll('button')].map((b) => b.textContent), third.ideas.map((i) => i.name));
  press(page, 'idea-0');
  assert.match(text(page, 'caption-a'), /real junction/);
  assert.match(text(page, 'caption-b'), /your design/);
  assert.match(text(page, 'running'), /from Láng\): no left turn/);
  assert.match(text(page, 'steps'), /Skipped: no arrow is on/);
  assert.equal(page.$('run-design').disabled, true);
  press(page, 'idea-1');                                           // starts from the real junction again
  assert.doesNotMatch(text(page, 'running'), /from Láng\): no left turn/);
  page.run(2);
  assert.deepEqual(page.errors, []);
});
