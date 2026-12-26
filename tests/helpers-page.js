import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
import { createCanvas } from '@napi-rs/canvas';
import { buildPage } from '../tools/build.mjs';

/**
 * Opens the built page in jsdom, with a real canvas and a clock the test moves.
 * @param makeWorker makes a worker from its source text; without it the page has no workers
 */
export async function openPage({ makeWorker, processors = 4 } = {}) {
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
      Object.defineProperty(window.navigator, 'hardwareConcurrency', { value: processors });
      if (makeWorker) {
        window.Blob = class { constructor(parts) { this.source = parts.join(''); } };
        window.URL.createObjectURL = (blob) => blob;
        window.Worker = function (blob) { return makeWorker(blob.source); };
      }
    },
  });
  const { window } = dom;
  const $ = (id) => window.document.getElementById(id);
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += 0.05) { now += 50; const f = frame; frame = null; f(now); }
  };
  return { window, $, errors, run, clock: () => $('clock').textContent };
}
export const click = (page, id) => page.$(id).dispatchEvent(new page.window.MouseEvent('click', { bubbles: true }));
export const seconds = (text) => { const [m, s] = text.split(':').map(Number); return m * 60 + s; };
export const greens = (page) => [...page.window.document.querySelectorAll('#steps input[type=number]')];
export const type = (page, input, value) => {
  input.value = value;
  for (const event of ['input', 'change']) input.dispatchEvent(new page.window.Event(event, { bubbles: true }));
};
export const press = (page, key) => {
  const button = page.window.document.querySelector(`[data-key="${key}"]`);
  assert.ok(button, `no control ${key}`);
  button.dispatchEvent(new page.window.MouseEvent('click', { bubbles: true }));
};
