// Using the page by hand: typing, the keyboard, and what the page says of its own figures.

import test from 'node:test';
import assert from 'node:assert/strict';
import { openPage, click, greens, type, press } from './helpers-page.js';

const text = (page, id) => page.$(id).textContent.replace(/\s+/g, ' ');
const focused = (page) => page.window.document.activeElement;

test('typing a green time leaves every control in place, so the next click or Tab is not lost', async () => {
  const page = await openPage();
  click(page, 'change');
  const [field] = greens(page), later = page.window.document.querySelector('[data-key="step-1-up"]');
  field.focus();
  for (const value of ['2', '20']) {
    field.value = value;
    field.dispatchEvent(new page.window.Event('input', { bubbles: true }));
  }
  assert.equal(focused(page), field);
  assert.match(text(page, 'cycle'), /117 s/);
  assert.equal(page.$('run-design').disabled, false);
  field.dispatchEvent(new page.window.Event('change', { bubbles: true }));       // leaving the field
  assert.equal(greens(page)[0], field);
  assert.equal(page.window.document.querySelector('[data-key="step-1-up"]'), later);
  later.click();
  assert.deepEqual(greens(page).map((i) => i.value), ['45', '20', '40']);
  assert.deepEqual(page.errors, []);
});

test('an empty green field says what is wrong and shows no false cycle', async () => {
  const page = await openPage();
  click(page, 'change');
  type(page, greens(page)[0], '');
  assert.doesNotMatch(text(page, 'editor'), /NaN/);
  assert.match(text(page, 'cycle'), /– s/);
  assert.match(text(page, 'problems'), /Step 1/);
  assert.equal(page.$('run-design').disabled, true);
});

test('changes that do not run yet are named, and measuring waits for them', async () => {
  const page = await openPage();
  assert.equal(page.$('pending').hidden, true);
  click(page, 'compare');
  click(page, 'change');
  assert.equal(page.$('measure').disabled, false);
  type(page, greens(page)[0], '20');
  assert.equal(page.$('pending').hidden, false);
  assert.match(text(page, 'pending'), /design B/i);
  assert.equal(page.$('measure').disabled, true);
  click(page, 'run-design');
  assert.equal(page.$('pending').hidden, true);
  assert.equal(page.$('measure').disabled, false);
  press(page, 'go-0-A.left');
  assert.equal(page.$('measure').disabled, true);
  press(page, 'go-0-A.left');                                    // changed back
  assert.equal(page.$('measure').disabled, false);
});

test('the page says that its waits are calculated and how much of the real traffic it carries', async () => {
  const page = await openPage();
  const share = page.$('traffic').value;
  assert.match(text(page, 'single-waits'), /model/);
  assert.match(text(page, 'single-waits'), /not measured/);
  assert.match(text(page, 'running'), new RegExp(`real junction.*${share}% of the counted traffic`));
  assert.match(text(page, 'traffic-note'), /cannot carry/);
  type(page, page.$('traffic'), '20');
  assert.match(text(page, 'running'), /20% of the counted traffic/);
});

test('the keyboard never falls off the page', async () => {
  const page = await openPage();
  const { document } = page.window;
  page.$('change').focus();
  click(page, 'change');
  assert.ok(page.$('editor').contains(focused(page)), 'opening the editor goes into it');
  const use = (key) => { const b = document.querySelector(`[data-key="${key}"]`); b.focus(); press(page, key); };
  const alive = (what) => assert.ok(focused(page) !== document.body && document.contains(focused(page)) && !focused(page).disabled, what);
  use('step-1-up');
  alive('a step that is now the first');
  use('step-2-remove');
  alive('the last step taken away');
  use('lane-A-less');
  use('lane-A-less');
  use('lane-A-less');
  alive('no lane fewer possible');
  click(page, 'real-design');
  type(page, greens(page)[0], '30');
  page.$('run-design').focus();
  click(page, 'run-design');
  alive('the run button goes off');
  click(page, 'compare');
  page.$('measure').focus();
  click(page, 'measure');
  assert.equal(focused(page), page.$('measure-stop'));
  click(page, 'measure-stop');
  assert.equal(focused(page), page.$('measure'));
});

test('running figures are not read out over and over, the answer is', async () => {
  const page = await openPage();
  for (const id of ['clock', 'wait-all', 'all-a', 'all-b', 'traffic-value']) assert.notEqual(page.$(id).tagName, 'OUTPUT', id);
  assert.equal(page.$('verdict').getAttribute('role'), 'status');
  assert.equal(page.$('verdict').closest('[hidden]'), page.$('measure-box'));
});

test('the keys that move the map are written on the page', async () => {
  const page = await openPage();
  assert.match(text(page, 'keys'), /arrow keys/i);
  assert.match(page.$('view').getAttribute('aria-label'), /arrow keys/i);
});

test('ready-made changes say that they replace your own', async () => {
  const page = await openPage();
  assert.match(page.$('ideas').parentElement.textContent, /replaces? your changes/);
});
