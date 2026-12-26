import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
import { createCanvas } from '@napi-rs/canvas';
import { buildPage } from '../tools/build.mjs';

/** Opens the built page in jsdom, with a real canvas and a clock the test moves. */
async function openPage() {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => errors.push(e));
  virtualConsole.on('error', (e) => errors.push(e));
  let frame = null, now = 0;
  const dom = new JSDOM(buildPage(), {
    runScripts: 'dangerously', url: 'file:///C:/Users/x/junction.html', virtualConsole,
    beforeParse(window) {
      const surfaces = new WeakMap();
      window.HTMLCanvasElement.prototype.getContext = function () {
        let s = surfaces.get(this);
        if (!s || s.width !== this.width || s.height !== this.height) { s = createCanvas(this.width, this.height); surfaces.set(this, s); }
        const ctx = s.getContext('2d');
        if (!ctx.patched) {
          const draw = ctx.drawImage.bind(ctx);
          ctx.drawImage = (image, ...rest) => draw(surfaces.get(image) || image, ...rest);
          ctx.patched = true;
        }
        return ctx;
      };
      window.surfaceOf = (c) => surfaces.get(c);
      window.HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600 });
      window.requestAnimationFrame = (f) => { frame = f; return 1; };
      window.performance.now = () => now;
    },
  });
  const { window } = dom;
  const $ = (id) => window.document.getElementById(id);
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += 0.05) { now += 50; const f = frame; frame = null; f(now); }
  };
  return { window, $, errors, run, clock: () => $('clock').textContent };
}
const click = (page, id) => page.$(id).dispatchEvent(new page.window.MouseEvent('click', { bubbles: true }));
const seconds = (text) => { const [m, s] = text.split(':').map(Number); return m * 60 + s; };

test('the page is one file that asks for nothing from outside', () => {
  const html = buildPage();
  assert.doesNotMatch(html, /<(script|link|img)[^>]+(src|href)=/i);
  assert.doesNotMatch(html, /\b(fetch|XMLHttpRequest|import)\s*\(/);
  assert.doesNotMatch(html, /url\(\s*['"]?https?:/);
});

test('the page starts, moves on, and draws vehicles', async () => {
  const page = await openPage();
  assert.deepEqual(page.errors, []);
  const before = seconds(page.clock());
  page.run(5);
  assert.ok(Math.abs(seconds(page.clock()) - before - 5) <= 1, page.clock());
  assert.ok(Number(page.$('count-motorbike').textContent) > 5);
  const surface = page.window.surfaceOf(page.$('view'));
  const { data } = surface.getContext('2d').getImageData(0, 0, surface.width, surface.height);
  const colours = new Set();
  for (let i = 0; i < data.length; i += 40) colours.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
  assert.ok(colours.size > 40, `only ${colours.size} colours on the picture`);
  assert.deepEqual(page.errors, []);
});

test('pause stops the clock and play starts it again', async () => {
  const page = await openPage();
  click(page, 'play');
  const stopped = page.clock();
  page.run(3);
  assert.equal(page.clock(), stopped);
  click(page, 'play');
  page.run(3);
  assert.notEqual(page.clock(), stopped);
});

test('four times speed moves the clock four times as fast', async () => {
  const page = await openPage();
  const before = seconds(page.clock());
  page.$('speed-4').checked = true;
  page.$('speed-4').dispatchEvent(new page.window.Event('change', { bubbles: true }));
  page.run(4);
  assert.ok(Math.abs(seconds(page.clock()) - before - 16) <= 1, page.clock());
});

test('starting again with the same number gives the same traffic, another number different traffic', async () => {
  const page = await openPage();
  const look = () => ['motorbike', 'car', 'bus', 'truck'].map((t) => page.$(`count-${t}`).textContent).join() + page.$('through').textContent + page.clock();
  const restart = (n) => { page.$('seed').value = n; click(page, 'restart'); page.run(6); return look(); };
  const first = restart('5');
  assert.equal(restart('5'), first);
  assert.notEqual(restart('6'), first);
});

test('more traffic brings more vehicles', async () => {
  const page = await openPage();
  const total = (share) => {
    page.$('traffic').value = share;
    page.$('traffic').dispatchEvent(new page.window.Event('input', { bubbles: true }));
    page.$('traffic').dispatchEvent(new page.window.Event('change', { bubbles: true }));
    click(page, 'restart');
    page.run(10);
    return Number(page.$('count-motorbike').textContent);
  };
  assert.ok(total('60') > 1.3 * total('20'));
});

test('the page shows the average wait of each road, and it matches the simulation', async () => {
  const { Simulation } = await import('../src/sim/simulation.js');
  const { tranThaiTong } = await import('../src/data/tran-thai-tong.js');
  const { waitingTimes } = await import('../src/sim/waiting.js');
  const page = await openPage();
  assert.equal(page.$('wait-all').textContent, '–');           // nobody counted yet
  page.$('speed-8').checked = true;
  page.$('speed-8').dispatchEvent(new page.window.Event('change', { bubbles: true }));
  page.run(20);
  click(page, 'play');
  const sim = new Simulation(tranThaiTong, { seed: 1, scale: Number(page.$('traffic').value) / 100 });
  while (sim.time < 90 - 1e-6) sim.step();
  let match = false;
  for (let i = 0; i < 1700 && !match; i++) {
    sim.step();
    const w = waitingTimes(sim, 90);
    const text = (mean) => (mean === null ? '–' : `${Math.round(mean)} s`);
    match = page.$('wait-all').textContent === text(w.all.mean) && page.$('counted').textContent === String(w.all.count) &&
      ['A', 'B', 'C', 'D'].every((arm) => page.$(`wait-${arm}-motorbike`).textContent === text(w.roads[arm].types.motorbike.mean) &&
        page.$(`wait-${arm}-car`).textContent === text(w.roads[arm].types.car.mean) &&
        page.$(`queue-${arm}`).textContent === String(w.roads[arm].queue));
  }
  assert.ok(match, 'no moment of the same run gives the numbers on the page');
  assert.match(page.$('wait-all').textContent, /^\d+ s$/);
  assert.match(page.$('waits').textContent, /Duy Tân/);
});

test('changing the amount of traffic starts the averages afresh', async () => {
  const page = await openPage();
  page.$('speed-8').checked = true;
  page.$('speed-8').dispatchEvent(new page.window.Event('change', { bubbles: true }));
  page.run(12);
  assert.ok(Number(page.$('counted').textContent) > 0);
  page.$('traffic').value = 20;
  page.$('traffic').dispatchEvent(new page.window.Event('input', { bubbles: true }));
  assert.equal(page.$('counted').textContent, '0');
  assert.equal(page.$('wait-all').textContent, '–');
});

test('the page says when more traffic arrives than the junction can serve', async () => {
  const page = await openPage();
  assert.equal(page.$('overloaded').hidden, true);
  page.$('traffic').value = 100;
  page.$('traffic').dispatchEvent(new page.window.Event('input', { bubbles: true }));
  click(page, 'restart');
  page.run(1);
  page.$('speed-8').checked = true;
  page.$('speed-8').dispatchEvent(new page.window.Event('change', { bubbles: true }));
  page.run(15);
  assert.equal(page.$('overloaded').hidden, false);
});

const greens = (page) => [...page.window.document.querySelectorAll('#steps input[type=number]')];
const type = (page, input, value) => { input.value = value; input.dispatchEvent(new page.window.Event('change', { bubbles: true })); };
const press = (page, key) => {
  const button = page.window.document.querySelector(`[data-key="${key}"]`);
  assert.ok(button, `no control ${key}`);
  button.dispatchEvent(new page.window.MouseEvent('click', { bubbles: true }));
};

test('the editor opens and closes, and shows the real junction first', async () => {
  const page = await openPage();
  assert.equal(page.$('editor').hidden, true);
  click(page, 'change');
  assert.equal(page.$('editor').hidden, false);
  assert.deepEqual(greens(page).map((i) => i.value), ['45', '45', '40']);
  assert.match(page.$('cycle').textContent, /142 s/);
  assert.equal(page.$('run-design').disabled, true);           // nothing changed yet
  click(page, 'close-editor');
  assert.equal(page.$('editor').hidden, true);
  assert.deepEqual(page.errors, []);
});

test('a changed green time runs after pressing the button and restarts the averages', async () => {
  const { Simulation } = await import('../src/sim/simulation.js');
  const { tranThaiTong } = await import('../src/data/tran-thai-tong.js');
  const page = await openPage();
  page.run(3);
  click(page, 'change');
  type(page, greens(page)[0], '20');
  assert.match(page.$('cycle').textContent, /117 s/);
  assert.equal(page.$('run-design').disabled, false);
  assert.notEqual(page.clock(), '1:30');                         // still the old run
  click(page, 'run-design');
  assert.equal(page.clock(), '1:30');
  assert.equal(page.$('counted').textContent, '0');
  assert.match(page.$('running').textContent, /Step 1: green 20 s instead of 45 s/);
  // The same design, run without the page, has the same vehicles on the road.
  const signal = structuredClone(tranThaiTong.signal);
  signal.phases[0].green = 20;
  const sim = new Simulation({ ...tranThaiTong, signal }, { seed: 1, scale: Number(page.$('traffic').value) / 100 });
  while (sim.time < 90 - 1e-6) sim.step();
  assert.equal(page.$('count-motorbike').textContent, String(sim.vehicles.filter((v) => v.type === 'motorbike').length));
  click(page, 'real-design');
  assert.deepEqual(greens(page).map((i) => i.value), ['45', '45', '40']);
  assert.match(page.$('running').textContent, /real junction/i);
  assert.deepEqual(page.errors, []);
});

test('a plan that cannot run says why and keeps the button off', async () => {
  const page = await openPage();
  click(page, 'change');
  press(page, 'go-1-A.through');
  assert.equal(page.$('run-design').disabled, true);
  assert.match(page.$('problems').textContent, /Step 2.*cross/);
  press(page, 'go-1-A.through');
  assert.equal(page.$('problems').textContent, '');
});

test('lanes and turns can be changed and the picture changes with them', async () => {
  const page = await openPage();
  click(page, 'play');
  click(page, 'change');
  page.run(0.1);
  const picture = () => page.window.surfaceOf(page.$('view')).toBuffer('image/png').toString('base64');
  const before = picture();
  press(page, 'lane-A-0-left');
  press(page, 'lane-A-0-through');
  press(page, 'out-B-more');
  press(page, 'lane-A-more');
  assert.equal(page.$('problems').textContent, '');
  click(page, 'run-design');
  page.run(0.1);
  assert.notEqual(picture(), before);
  assert.match(page.$('running').textContent, /Trần Thái Tông \(south\): no left turn/);
  click(page, 'play');
  page.run(10);
  assert.deepEqual(page.errors, []);
});

test('steps can be added, moved and taken away, and right turns put under the lights', async () => {
  const page = await openPage();
  click(page, 'change');
  press(page, 'step-2-up');
  assert.deepEqual(greens(page).map((i) => i.value), ['45', '40', '45']);
  click(page, 'add-step');
  assert.equal(greens(page).length, 4);
  press(page, 'step-3-remove');
  assert.equal(greens(page).length, 3);
  page.$('right-free').checked = false;
  page.$('right-free').dispatchEvent(new page.window.Event('change', { bubbles: true }));
  assert.ok(page.window.document.querySelector('[data-key="go-1-A.right"]').getAttribute('aria-pressed') === 'true');
  click(page, 'run-design');
  page.run(5);
  assert.deepEqual(page.errors, []);
});

test('the keyboard stays on the control that was used', async () => {
  const page = await openPage();
  click(page, 'change');
  page.window.document.querySelector('[data-key="go-0-A.left"]').focus();
  press(page, 'go-0-A.left');
  assert.equal(page.window.document.activeElement.dataset.key, 'go-0-A.left');
});
