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
