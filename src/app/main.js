// The page: runs one design or two side by side, draws them and answers the controls.

import { Simulation } from '../sim/simulation.js';
import { junctions } from '../data/junctions.js';
import { waitingTimes } from '../sim/waiting.js';
import { changes } from '../design/edit.js';
import { Comparison, EFFORT, MOST_EXTRA } from '../design/compare.js';
import { Painter } from './painter.js';
import { Editor, fresh } from './editor.js';
import { Team } from './team.js';
import { MapView, pixels } from './map-view.js';
import { verdictText, resultRows, howText, timeLeftText } from './report.js';

const WARM_UP = 90;           // seconds run before the first picture, so the roads are not empty
const OVERLOADED = 20;        // vehicles queueing beyond the map before the page says so
const FRAME_BUDGET = 40;      // milliseconds of calculation allowed for one picture
const PIECE = 400;            // steps of a comparison between two pictures at most
const MOST_WORKERS = 8;

const $ = (id) => document.getElementById(id);
const make = (tag, props, ...children) => { const el = Object.assign(document.createElement(tag), props); el.append(...children); return el; };
const makeCanvas = (width, height) => make('canvas', { width, height });

const map = new MapView();
const side = (letter, canvas) => ({ letter, canvas, design: null, changes: [], sim: null, painter: null });
const sides = { a: side('A', $('view-a')), b: side('B', $('view')) };      // alone on the page, B is simply "the design"
let real = null;               // the junction as published, from which every change starts
let comparing = false, comparison = null, team = null, measuringFrom = 0;
let playing = true, speed = 1, owed = 0, last = performance.now(), panelAt = -1, late = 0, countFrom = 0, editor;

const shown = () => (comparing ? [sides.a, sides.b] : [sides.b]);
const traffic = () => Number($('traffic').value);
const seed = () => Math.max(1, Math.round(Number($('seed').value)) || 1);

function restart() {
  $('seed').value = seed();
  for (const s of shown()) {
    s.sim = new Simulation(s.design, { seed: seed(), scale: traffic() / 100 });
    while (s.sim.time < WARM_UP - 1e-6) s.sim.step();
    if (!s.painter) s.painter = new Painter(s.sim.junction, makeCanvas);
    else s.painter.setJunction(s.sim.junction);
    map.reach = s.painter.scene.reach;
  }
  owed = 0;
  countFrom = sides.b.sim.time;              // vehicles of the warm-up met emptier roads
  showPanel();
}

function step(sim) {
  for (const v of sim.vehicles) { v.lastX = v.x; v.lastY = v.y; v.lastHeading = v.heading; }
  sim.step();
}

function frame(now) {
  requestAnimationFrame(frame);
  const passed = Math.min(0.25, (now - last) / 1000);
  last = now;
  const began = performance.now();
  const spent = () => performance.now() - began >= FRAME_BUDGET;
  const views = shown(), { dt } = sides.b.sim;
  if (comparison) measureOn(spent);
  if (playing && (!comparison || team)) {
    owed += passed * speed;
    while (owed >= dt && !spent()) { for (const s of views) step(s.sim); owed -= dt; }
    late = owed >= dt ? late + 1 : Math.max(0, late - 1);
    if (owed >= dt) owed = 0;                // never try to catch up later
    $('slow').hidden = late < 20;
  }
  let factor = 1;
  for (const s of views) factor = map.fit(s.canvas);          // B, which is always shown, decides
  map.camera.scale *= factor;
  for (const s of views) {
    s.painter.camera = map.camera;
    s.painter.night = $('light-night').checked;
    s.painter.draw(s.canvas.getContext('2d'), s.canvas.width, s.canvas.height, s.sim, owed / dt, pixels());
  }
  if (Math.abs(sides.b.sim.time - panelAt) >= 0.5) showPanel();
}

function clockText(t) {
  const s = Math.floor(t + 1e-6);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const waitText = (mean) => (mean === null ? '–' : `${Math.round(mean)} s`);

function showPanel() {
  const { sim } = sides.b;
  panelAt = sim.time;
  $('clock').textContent = clockText(sim.time);
  if (comparing) showBoth();
  else showOne(sim);
}

function showOne(sim) {
  const counts = { motorbike: 0, car: 0, bus: 0, truck: 0 };
  for (const v of sim.vehicles) counts[v.type]++;
  for (const type of Object.keys(counts)) $(`count-${type}`).textContent = counts[type];
  $('through').textContent = sim.finished.length;
  const outside = sim.waitingToEnter(), round = sim.goingRound();
  $('outside').textContent = (outside ? `${outside} more are queueing beyond the edge of the map. ` : '') + (round ? `${round} are on a detour because their turn is banned.` : '');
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

function showBoth() {
  const full = [];
  for (const [name, { sim, letter }] of Object.entries(sides)) {
    const { all, roads } = waitingTimes(sim, countFrom);
    $(`all-${name}`).textContent = waitText(all.mean);
    for (const [arm, road] of Object.entries(roads)) {
      $(`two-${arm}-${name}`).textContent = waitText(road.mean);
      $(`two-queue-${arm}-${name}`).textContent = road.queue;
    }
    if (sim.waitingToEnter() >= OVERLOADED) full.push(letter);
  }
  $('overloaded-two').hidden = !full.length;
  $('overloaded-two').textContent = `In ${full.join(' and ')} more traffic arrives than the junction lets through, so the waits keep growing.`;
}

/** One line for each road in the two waiting tables. */
function buildWaits() {
  for (const table of ['waits', 'waits-two']) $(table).querySelector('tbody').replaceChildren();
  for (const [arm, { street }] of Object.entries(real.arms)) {
    for (const [table, ids] of [
      ['waits', [`wait-${arm}-motorbike`, `wait-${arm}-car`, `queue-${arm}`]],
      ['waits-two', [`two-${arm}-a`, `two-${arm}-b`, `two-queue-${arm}-a`, `two-queue-${arm}-b`]],
    ]) {
      $(table).querySelector('tbody').append(make('tr', {}, make('th', { scope: 'row', textContent: street }), ...ids.map((id) => make('td', { id }))));
    }
  }
}

/** Says which design runs on each side and how it differs from the real junction. */
function showDesigns() {
  $('running').replaceChildren(...shown().flatMap(({ letter, changes: list }) => {
    const what = `${list.length ? 'your design' : 'the real junction'} with ${traffic()}% of the counted traffic`;
    const title = make('p', { textContent: comparing ? `${letter}: ${what}` : `Running ${what}${list.length ? ':' : '.'}` });
    return list.length ? [title, make('ul', {}, ...list.map((textContent) => make('li', { textContent })))] : [title];
  }));
  for (const [name, { letter, changes: list }] of Object.entries(sides)) $(`caption-${name}`).textContent = `${letter}: ${list.length ? 'your design' : 'the real junction'}`;
}

/** Names the designs whose changes do not run yet. Measuring them would answer another question. */
function showPending() {
  const waiting = Object.entries(sides).filter(([name]) => (comparing || name === 'b') && editor.pending(name)).map(([, { letter }]) => letter);
  $('pending').hidden = !waiting.length;
  const who = comparing ? `${waiting.length > 1 ? 'Designs' : 'Design'} ${waiting.join(' and ')} ${waiting.length > 1 ? 'have' : 'has'} changes that do` : 'Your changes do';
  $('pending').textContent = `${who} not run yet. Press "Run this design" ${comparing ? 'before you measure' : 'to see them'}.`;
  $('measure').disabled = waiting.length > 0;
}

function openEditor(open) {
  $('editor').hidden = !open;
  $('change').setAttribute('aria-expanded', String(open));
  document.body.classList.toggle('editing', open);
  if (open) $('editor-title').focus();
}

function edit(name) {
  $(`edit-${name}`).checked = true;
  $('copy-other').textContent = `Copy ${name === 'a' ? 'B' : 'A'} to here`;
  editor.open(name);
}

function compare(on) {
  comparing = on;
  stopMeasuring();
  $('compare').textContent = on ? 'Back to one design' : 'Compare two designs';
  $('compare').setAttribute('aria-pressed', String(on));
  document.body.classList.toggle('comparing', on);
  for (const id of ['side-a', 'caption-b', 'which', 'compare-live', 'measure-box']) $(id).hidden = !on;
  for (const id of ['single-waits', 'on-the-road']) $(id).hidden = on;
  edit('b');
  showPending();
  showDesigns();
  if (on) restart();                         // both sides start at the same moment
  else showPanel();
  map.home(sides.b.canvas);
}

/** Starts a worker from the text inside the page, because a page opened from disk may not load a second file. */
function makeWorker() {
  makeWorker.url ??= URL.createObjectURL(new Blob([$('worker-code').textContent], { type: 'text/javascript' }));
  return new Worker(makeWorker.url);
}

function measure() {
  const { pairs, window } = EFFORT[$('effort').value];
  $('result').hidden = true;
  $('ready').hidden = true;
  $('verdict').textContent = '';
  $('measuring').hidden = false;
  $('measure-stop').focus();
  $('progress').value = 0;
  $('time-left').textContent = '';
  measuringFrom = performance.now();
  comparison = new Comparison([sides.a.design, sides.b.design], { pairs, window, scale: traffic() / 100, seed: seed() });
  // One processor is left for the map.
  const size = Math.min(MOST_WORKERS, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
  team = new Team(comparison, makeWorker, size);
  $('measuring-note').textContent = `Calculated on ${size} ${size === 1 ? 'processor' : 'processors'} of this computer. The map goes on meanwhile.`;
  if (team.failed) withoutTeam();
}

/** The page does the rest of the runs itself. */
function withoutTeam() {
  team = null;
  $('measuring-note').textContent = 'The map waits while the runs are calculated.';
}

function measureOn(spent) {
  const passed = performance.now() - measuringFrom;
  team?.check(passed);
  if (team?.failed) withoutTeam();
  if (!team) comparison.work(PIECE, spent);
  $('progress').value = comparison.progress;
  $('time-left').textContent = timeLeftText(passed / 1000, comparison.progress);
  if (comparison.done) showResult();
}

function showResult() {
  const result = comparison.results();
  $('result-rows').replaceChildren(...resultRows(result, real.arms).map((r) => make('tr', {},
    make('th', { scope: 'row', textContent: r.name }), make('td', { textContent: r.a }), make('td', { textContent: r.b }),
    make('td', { textContent: r.difference, className: r.clear ? '' : 'unclear' }))));
  $('how').textContent = howText(result, { pairs: comparison.pairs, seed: comparison.seed, traffic: traffic(), minutes: MOST_EXTRA / 60 });
  const text = verdictText(result, comparison.pairs), watching = document.activeElement === $('measure-stop');
  stopMeasuring();
  $('verdict').textContent = text;
  $('result').hidden = false;
  if (watching) $('verdict').focus();
}

/** Also takes away a result that no longer belongs to what is on the page. */
function stopMeasuring() {
  team?.stop();
  team = null;
  comparison = null;
  $('verdict').textContent = '';
  $('result').hidden = true;
  $('ready').hidden = false;
  $('measuring').hidden = true;
}

function showTraffic() {
  $('traffic-value').textContent = `${traffic()}%`;
  let total = 0;
  for (const byType of Object.values(real.demand)) for (const n of Object.values(byType)) total += n;
  $('traffic-note').textContent = `${Math.round(total * traffic() / 100).toLocaleString('en')} vehicles an hour. 100% is the published count, which the model cannot carry: it starts at ${real.traffic}%.`;
}

/** Puts a ready-made junction on the page, on both sides and unchanged. */
function pick(junction) {
  real = junction;
  for (const s of Object.values(sides)) Object.assign(s, { design: real, changes: [] });
  editor.start(real, { a: fresh(real), b: fresh(real) });
  $('junction').value = real.id;
  $('title').textContent = real.name;
  $('source').textContent = real.about;
  $('assumed').replaceChildren(...real.assumed.map((textContent) => make('li', { textContent })));
  $('traffic').value = real.traffic;
  stopMeasuring();
  showTraffic();
  buildWaits();
  showDesigns();
  edit('b');
  restart();
  map.home(sides.b.canvas);
}

function connect() {
  $('junction').append(...junctions.map((j) => make('option', { value: j.id, textContent: j.name })));
  $('junction').addEventListener('change', () => pick(junctions.find((j) => j.id === $('junction').value)));
  editor = new Editor({
    ideas: $('ideas'), steps: $('steps'), lanes: $('lanes'), cycle: $('cycle'), problems: $('problems'),
    addStep: $('add-step'), rightFree: $('right-free'), run: $('run-design'), real: $('real-design'),
    box: $('editor'), heading: $('editor-title'),
  }, (name, design, draft) => {
    sides[name].design = design;
    sides[name].changes = changes(real, draft);
    stopMeasuring();
    showDesigns();
    restart();
  }, showPending);
  for (const name of ['a', 'b']) $(`edit-${name}`).addEventListener('change', () => { if ($(`edit-${name}`).checked) edit(name); });
  $('copy-other').addEventListener('click', () => editor.copy(editor.name === 'a' ? 'b' : 'a'));
  $('change').addEventListener('click', () => openEditor($('editor').hidden));
  $('close-editor').addEventListener('click', () => { openEditor(false); $('change').focus(); });
  $('compare').addEventListener('click', () => compare(!comparing));
  $('measure').addEventListener('click', measure);
  $('measure-stop').addEventListener('click', () => { stopMeasuring(); $('measure').focus(); });

  $('play').addEventListener('click', () => {
    playing = !playing;
    $('play').textContent = playing ? 'Pause' : 'Play';
  });
  for (const input of document.querySelectorAll('input[name=speed]')) {
    input.addEventListener('change', () => { if (input.checked) speed = Number(input.value); });
  }
  $('traffic').addEventListener('input', () => {
    showTraffic();
    showDesigns();
    stopMeasuring();
    for (const { sim } of shown()) sim.demand.setScale(traffic() / 100, sim.time);
    countFrom = sides.b.sim.time;
    showPanel();
  });
  $('restart').addEventListener('click', () => { stopMeasuring(); restart(); });
  $('home').addEventListener('click', () => map.home(sides.b.canvas));
  for (const { canvas } of Object.values(sides)) map.listen(canvas);
}

connect();
pick(junctions[0]);
requestAnimationFrame(frame);
