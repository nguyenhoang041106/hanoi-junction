// The page: runs the simulation, draws it and answers the controls.

import { Simulation } from '../sim/simulation.js';
import { tranThaiTong } from '../data/tran-thai-tong.js';
import { waitingTimes } from '../sim/waiting.js';
import { changes } from '../design/edit.js';
import { Painter } from './painter.js';
import { Editor } from './editor.js';

const START_TRAFFIC = 35;     // per cent of the published count, which this junction can serve
const WARM_UP = 90;           // seconds run before the first picture, so the roads are not empty
const OVERLOADED = 20;        // vehicles queueing beyond the map before the page says so
const FRAME_BUDGET = 40;      // milliseconds of calculation allowed for one picture

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const ctx = canvas.getContext('2d');
const makeCanvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height });

const real = tranThaiTong;
let design = real;
let sim, painter, playing = true, speed = 1, owed = 0, last = performance.now(), panelAt = -1, late = 0, countFrom = 0;

function restart() {
  const seed = Math.max(1, Math.round(Number($('seed').value)) || 1);
  $('seed').value = seed;
  sim = new Simulation(design, { seed, scale: Number($('traffic').value) / 100 });
  while (sim.time < WARM_UP - 1e-6) sim.step();
  if (!painter) { painter = new Painter(sim.junction, makeCanvas); home(); }
  else painter.setJunction(sim.junction);
  owed = 0;
  countFrom = sim.time;                      // vehicles of the warm-up met emptier roads
  showPanel();
}

function step() {
  for (const v of sim.vehicles) { v.lastX = v.x; v.lastY = v.y; v.lastHeading = v.heading; }
  sim.step();
}

function frame(now) {
  requestAnimationFrame(frame);
  const passed = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (playing) {
    owed += passed * speed;
    const began = performance.now();
    while (owed >= sim.dt && performance.now() - began < FRAME_BUDGET) { step(); owed -= sim.dt; }
    late = owed >= sim.dt ? late + 1 : Math.max(0, late - 1);
    if (owed >= sim.dt) owed = 0;            // never try to catch up later
    $('slow').hidden = late < 20;
  }
  resize();
  painter.draw(ctx, canvas.width, canvas.height, sim, owed / sim.dt, pixels());
  if (Math.abs(sim.time - panelAt) >= 0.5) showPanel();
}

const pixels = () => window.devicePixelRatio || 1;

function resize() {
  const box = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.round(box.width * pixels())), height = Math.max(1, Math.round(box.height * pixels()));
  if (canvas.width === width && canvas.height === height) return;
  if (canvas.width) painter.camera.scale *= Math.sqrt((width * height) / (canvas.width * canvas.height));
  canvas.width = width;
  canvas.height = height;
}

/** Shows the junction and the first queue of every road. */
function home() {
  const box = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.round(box.width * pixels()));
  canvas.height = Math.max(1, Math.round(box.height * pixels()));
  painter.camera = { x: 0, y: 0, scale: Math.max(canvas.width / 130, canvas.height / 100) };
}

function clockText(t) {
  const s = Math.floor(t + 1e-6);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function showPanel() {
  panelAt = sim.time;
  $('clock').textContent = clockText(sim.time);
  const counts = { motorbike: 0, car: 0, bus: 0, truck: 0 };
  for (const v of sim.vehicles) counts[v.type]++;
  for (const type of Object.keys(counts)) $(`count-${type}`).textContent = counts[type];
  $('through').textContent = sim.finished.length;
  const outside = sim.waitingToEnter();
  const round = sim.goingRound();
  $('outside').textContent = (outside ? `${outside} more are queueing beyond the edge of the map. ` : '') + (round ? `${round} are on a detour because their turn is banned.` : '');
  showWaits(outside);
}

const waitText = (mean) => (mean === null ? '–' : `${Math.round(mean)} s`);

function showWaits(outside) {
  const { all, roads } = waitingTimes(sim, countFrom);
  $('wait-all').textContent = waitText(all.mean);
  $('counted').textContent = all.count;
  $('since').textContent = clockText(countFrom);
  for (const [arm, road] of Object.entries(roads)) {
    $(`wait-${arm}-motorbike`).textContent = waitText(road.types.motorbike.mean);
    $(`wait-${arm}-car`).textContent = waitText(road.types.car.mean);
    $(`queue-${arm}`).textContent = road.queue;
  }
  $('overloaded').hidden = outside < OVERLOADED;
}

/** One line of the waiting table for each road. */
function buildWaits() {
  const body = $('waits').querySelector('tbody');
  for (const [arm, { street }] of Object.entries(design.arms)) {
    const row = document.createElement('tr');
    const name = document.createElement('th');
    name.scope = 'row';
    name.textContent = street;
    row.append(name);
    for (const id of [`wait-${arm}-motorbike`, `wait-${arm}-car`, `queue-${arm}`]) row.append(Object.assign(document.createElement('td'), { id }));
    body.append(row);
  }
}

/** Says which design is running and how it differs from the real junction. */
function showDesign(list) {
  const box = $('running');
  box.replaceChildren(Object.assign(document.createElement('p'), { textContent: list.length ? 'Running your design:' : 'Running the real junction as published.' }));
  if (!list.length) return;
  const items = document.createElement('ul');
  items.append(...list.map((text) => Object.assign(document.createElement('li'), { textContent: text })));
  box.append(items);
}

function openEditor(open) {
  $('editor').hidden = !open;
  $('change').setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('editing', open);
}

function showTraffic() {
  $('traffic-value').textContent = `${$('traffic').value}%`;
  let total = 0;
  for (const byType of Object.values(design.demand)) for (const n of Object.values(byType)) total += n;
  $('traffic-note').textContent = `${Math.round(total * $('traffic').value / 100).toLocaleString('en')} vehicles an hour. 100% is the published count.`;
}

function zoom(factor, x, y) {
  const c = painter.camera;
  const scale = Math.min(60 * pixels(), Math.max(canvas.width / 420, c.scale * factor));
  const wx = c.x + (x - canvas.width / 2) / c.scale, wy = c.y - (y - canvas.height / 2) / c.scale;
  painter.camera = { x: wx - (x - canvas.width / 2) / scale, y: wy + (y - canvas.height / 2) / scale, scale };
}

function move(dx, dy) {
  const c = painter.camera, limit = painter.scene.reach;
  const keep = (v) => Math.min(limit, Math.max(-limit, v));
  painter.camera = { x: keep(c.x - dx / c.scale), y: keep(c.y + dy / c.scale), scale: c.scale };
}

function connect() {
  $('title').textContent = design.name;
  $('source').textContent = design.about;
  $('traffic').value = START_TRAFFIC;
  showTraffic();
  buildWaits();
  showDesign([]);
  new Editor(real, {
    steps: $('steps'), lanes: $('lanes'), cycle: $('cycle'), problems: $('problems'),
    addStep: $('add-step'), rightFree: $('right-free'), run: $('run-design'), real: $('real-design'),
  }, (next, draft) => {
    design = next;
    showDesign(changes(real, draft));
    restart();
  });
  $('change').addEventListener('click', () => openEditor($('editor').hidden));
  $('close-editor').addEventListener('click', () => { openEditor(false); $('change').focus(); });

  $('play').addEventListener('click', () => {
    playing = !playing;
    $('play').textContent = playing ? 'Pause' : 'Play';
  });
  for (const input of document.querySelectorAll('input[name=speed]')) {
    input.addEventListener('change', () => { if (input.checked) speed = Number(input.value); });
  }
  $('traffic').addEventListener('input', () => {
    showTraffic();
    sim.demand.setScale(Number($('traffic').value) / 100, sim.time);
    countFrom = sim.time;
    showPanel();
  });
  $('restart').addEventListener('click', restart);
  $('home').addEventListener('click', home);

  // One finger or the mouse moves the map, two fingers or the wheel zoom it.
  const fingers = new Map();
  canvas.addEventListener('pointerdown', (e) => {
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const before = fingers.get(e.pointerId);
    if (!before) return;
    const p = pixels();
    if (fingers.size === 2) {
      const other = [...fingers].find(([id]) => id !== e.pointerId)[1];
      const box = canvas.getBoundingClientRect();
      const was = Math.hypot(before[0] - other[0], before[1] - other[1]);
      const is = Math.hypot(e.clientX - other[0], e.clientY - other[1]);
      if (was > 5) zoom(is / was, ((e.clientX + other[0]) / 2 - box.left) * p, ((e.clientY + other[1]) / 2 - box.top) * p);
    } else {
      move((e.clientX - before[0]) * p, (e.clientY - before[1]) * p);
    }
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
  });
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, (e) => fingers.delete(e.pointerId));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const box = canvas.getBoundingClientRect();
    zoom(Math.exp(-e.deltaY * 0.0015), (e.clientX - box.left) * pixels(), (e.clientY - box.top) * pixels());
  }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const push = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (push) move(push[0] * pixels(), push[1] * pixels());
    else if (e.key === '+' || e.key === '=') zoom(1.2, canvas.width / 2, canvas.height / 2);
    else if (e.key === '-') zoom(1 / 1.2, canvas.width / 2, canvas.height / 2);
    else return;
    e.preventDefault();
  });
}

connect();
restart();
requestAnimationFrame(frame);
