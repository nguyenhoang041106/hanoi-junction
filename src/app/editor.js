// The panel in which the lights, the lanes and the turns are changed. It edits
// a draft and hands over a finished design only when nothing is wrong with it.

import {
  draftOf, banTurns, problems, buildDesign, cycleOf, activeSteps, toggleArrow, toggleGreen, addLane, removeLane,
  setRightFree, moveStep, addStep, removeStep, GREEN, LANES, MOST_STEPS,
} from '../design/edit.js';
import { TURNS } from '../sim/junction.js';

const WORDS = { left: 'left', through: 'straight on', right: 'right' };
const ARROWS = {
  left: 'M11 17V10H6M9 6.5 5.5 10 9 13.5',
  through: 'M10 17V4M6.5 7.5 10 4l3.5 3.5',
  right: 'M9 17V10h5M11 6.5 14.5 10 11 13.5',
};
const TURNED = { south: 0, west: 90, north: 180, east: 270 };       // which way the drivers of a road look
const svg = 'http://www.w3.org/2000/svg';

function make(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

function arrow(turn, degrees = 0) {
  const picture = document.createElementNS(svg, 'svg');
  picture.setAttribute('viewBox', '0 0 20 20');
  picture.setAttribute('aria-hidden', 'true');
  picture.style.transform = `rotate(${degrees}deg)`;
  const path = document.createElementNS(svg, 'path');
  path.setAttribute('d', ARROWS[turn]);
  picture.append(path);
  return picture;
}

/** The draft as text. The order in which arrows were switched on does not matter. */
const written = (draft) => JSON.stringify({ ...draft, steps: draft.steps.map((s) => ({ ...s, go: [...s.go].sort() })) });
/** The draft on the controls of one side, and the one that runs. */
export const fresh = (base) => ({ draft: draftOf(base), applied: written(draftOf(base)) });

export class Editor {
  /**
   * @param run called with the name of the side, the finished design and its draft
   * @param drafted called when a draft has changed
   */
  constructor(elements, run, drafted) {
    this.el = elements;
    this.run = run;
    this.drafted = drafted;
    this.el.addStep.addEventListener('click', () => this.edit(() => addStep(this.draft)));
    this.el.rightFree.addEventListener('change', () => this.edit(() => setRightFree(this.draft, this.el.rightFree.checked)));
    this.el.run.addEventListener('click', () => this.apply());
    this.el.real.addEventListener('click', () => { this.plans[this.name].draft = draftOf(this.base); this.apply(); });
    this.el.box.addEventListener('focusin', () => { this.place = this.controls().indexOf(document.activeElement); });
  }

  /**
   * @param base the junction that changes start from
   * @param plans the drafts that can be edited, by name; made with fresh()
   */
  start(base, plans) {
    this.base = base;
    this.plans = plans;
    this.el.ideas.replaceChildren(...base.ideas.map(({ name, ban }, i) => {
      const b = make('button', { type: 'button', className: 'quiet', textContent: name });
      b.dataset.key = `idea-${i}`;
      b.addEventListener('click', () => {
        const draft = this.plans[this.name].draft = draftOf(base);
        banTurns(draft, ban);
        this.apply();
      });
      return b;
    }));
  }

  get draft() {
    return this.plans[this.name].draft;
  }

  /** Whether that draft has changes that do not run yet. */
  pending(name) {
    const { draft, applied } = this.plans[name];
    return written(draft) !== applied;
  }

  /** Puts the draft of that name on the controls. */
  open(name) {
    this.name = name;
    this.show();
  }

  /** Puts a copy of what runs on another side on the controls. */
  copy(other) {
    this.plans[this.name].draft = JSON.parse(this.plans[other].applied);
    this.show();
  }

  edit(change) {
    change();
    this.show();
  }

  apply() {
    this.plans[this.name].applied = written(this.draft);
    this.show();
    this.run(this.name, buildDesign(this.base, this.draft), this.draft);
  }

  show() {
    const { draft, el } = this, used = document.activeElement, key = used?.dataset?.key, place = this.place;
    const inside = el.box.contains(used);
    el.steps.replaceChildren(...draft.steps.map((s, i) => this.step(s, i)));
    el.lanes.replaceChildren(...Object.keys(draft.arms).map((id) => this.road(id)));
    el.addStep.disabled = draft.steps.length >= MOST_STEPS;
    el.rightFree.checked = draft.rightFree;
    this.judge();
    if (inside) this.keepFocus(key, place, used);
  }

  /** What follows from the draft: the length of the round, what is wrong, and whether it can run. */
  judge() {
    const { draft, el } = this, cycle = cycleOf(this.base, draft);
    el.cycle.textContent = `The whole round takes ${Number.isNaN(cycle) ? '–' : cycle} s, with ${this.base.signal.yellow} s yellow and ${this.base.signal.allRed} s all red after each step.`;
    const wrong = problems(this.base, draft);
    el.problems.replaceChildren(...wrong.map((text) => make('li', { textContent: text })));
    el.run.disabled = wrong.length > 0 || !this.pending(this.name);
    this.drafted();
  }

  controls() {
    return [...this.el.box.querySelectorAll('button, input')];
  }

  /** The keyboard stays on the control that was used, or goes to one beside it when that is gone or off. */
  keepFocus(key, place, used) {
    const all = this.controls();
    const same = key ? all.find((e) => e.dataset.key === key) : used;
    if (same && !same.disabled) { same.focus({ preventScroll: true }); return; }
    if (!key) { this.el.heading.focus({ preventScroll: true }); return; }
    const at = same ? all.indexOf(same) : Math.min(place, all.length) - 1;
    for (let far = same ? 1 : 0; far < all.length; far++) {
      const near = [all[at - far], all[at + far]].find((e) => e && !e.disabled && e.dataset.key);
      if (near) { near.focus({ preventScroll: true }); return; }
    }
  }

  button(key, label, text, press, props = {}) {
    const b = make('button', { type: 'button', textContent: text, title: label, ...props });
    b.dataset.key = key;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', () => this.edit(press));
    return b;
  }

  /** An arrow that is on or off. */
  toggle(key, label, turn, on, press, degrees) {
    const b = this.button(key, label, '', press, { className: 'arrow' });
    b.setAttribute('aria-pressed', String(on));
    b.append(arrow(turn, degrees));
    return b;
  }

  /** One step of the lights: a small junction with the arrows that may go. */
  step(s, i) {
    const { draft, base } = this;
    const plan = make('div', { className: 'plan' });
    for (const [id, arm] of Object.entries(base.arms)) {
      const group = make('div', { className: `from ${arm.side}` });
      for (const turn of TURNS) {
        const m = `${id}.${turn}`;
        const usable = draft.arms[id].lanes.some((lane) => lane.includes(turn)) && !(turn === 'right' && draft.rightFree);
        if (!usable) { group.append(make('span')); continue; }
        group.append(this.toggle(`go-${i}-${m}`, `Step ${i + 1}, ${arm.street}: ${WORDS[turn]}`, turn, s.go.includes(m), () => toggleGreen(draft, i, m), TURNED[arm.side]));
      }
      plan.append(group);
    }
    const green = make('input', { type: 'number', min: GREEN.least, max: GREEN.most, step: 1, value: s.green });
    green.dataset.key = `green-${i}`;
    // The controls stay as they are while someone types.
    green.addEventListener('input', () => { s.green = green.value === '' ? NaN : Number(green.value); this.judge(); });
    const side = make('div', { className: 'side' },
      make('strong', { textContent: `Step ${i + 1}` }),
      make('label', {}, 'Green ', green, ' s'),
      make('div', { className: 'order' },
        this.button(`step-${i}-up`, `Move step ${i + 1} earlier`, '↑', () => moveStep(draft, i, -1), { disabled: i === 0 }),
        this.button(`step-${i}-down`, `Move step ${i + 1} later`, '↓', () => moveStep(draft, i, 1), { disabled: i === draft.steps.length - 1 }),
        this.button(`step-${i}-remove`, `Remove step ${i + 1}`, 'Remove', () => removeStep(draft, i))));
    if (!activeSteps(draft).includes(s)) side.append(make('span', { className: 'note', textContent: 'Skipped: no arrow is on.' }));
    return make('li', {}, plan, side);
  }

  /** The lanes of one road. */
  road(id) {
    const { draft, base } = this;
    const { street } = base.arms[id], arm = draft.arms[id];
    const lanes = make('div', { className: 'lanes' }, ...arm.lanes.map((lane, i) => make('div', { className: 'lane' },
      ...TURNS.map((turn) => this.toggle(`lane-${id}-${i}-${turn}`, `${street}, lane ${i + 1}: ${WORDS[turn]}`, turn, lane.includes(turn), () => toggleArrow(draft, id, i, turn))))));
    const count = (way, n) => make('div', { className: 'count' },
      make('span', { textContent: way === 'in' ? 'Lanes in' : 'Lanes out' }),
      this.button(`${way === 'in' ? 'lane' : 'out'}-${id}-less`, `${street}: one lane ${way} less`, '−', () => removeLane(draft, id, way), { disabled: n <= LANES.least }),
      make('b', { textContent: n }),
      this.button(`${way === 'in' ? 'lane' : 'out'}-${id}-more`, `${street}: one lane ${way} more`, '+', () => addLane(draft, id, way), { disabled: n >= LANES.most }));
    return make('div', { className: 'road' }, make('h4', { textContent: street }), lanes, count('in', arm.lanes.length), count('out', arm.lanesOut));
  }
}
