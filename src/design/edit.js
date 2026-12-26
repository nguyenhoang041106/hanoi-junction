// Changing a design: a draft that the page edits, the checks it must pass, and
// the way back to a design that the simulation can run.
//
// A draft holds, for each road, the lanes with their arrows and the number of
// lanes going out; and the steps of the lights with the movements that go.
// It keeps the greens of a banned turn, so allowing the turn again restores them.

import { buildJunction, wayRound, TURNS } from '../sim/junction.js';

export const GREEN = { least: 5, most: 120 };       // seconds
export const LANES = { least: 1, most: 4 };         // each way
export const MOST_STEPS = 6;
const WORDS = { left: 'left', through: 'straight on', right: 'right' };

export function draftOf(design) {
  const arms = {};
  for (const [id, arm] of Object.entries(design.arms)) arms[id] = { lanes: arm.lanes.map((use) => use.split('+')), lanesOut: arm.lanesOut };
  return {
    arms,
    steps: design.signal.phases.map((p) => ({ green: p.green, go: [...p.movements] })),
    rightFree: design.signal.free.length > 0,
  };
}

const allowed = (draft, movement) => {
  const [arm, turn] = movement.split('.');
  return draft.arms[arm].lanes.some((lane) => lane.includes(turn));
};
const lit = (draft, movement) => allowed(draft, movement) && !(draft.rightFree && movement.endsWith('.right'));

/** The steps that give somebody a green; the others are skipped. */
export function activeSteps(draft) {
  return draft.steps.filter((s) => s.go.some((m) => lit(draft, m)));
}

export function cycleOf(base, draft) {
  return activeSteps(draft).reduce((sum, s) => sum + s.green + base.signal.yellow + base.signal.allRed, 0);
}

const inOrder = (turns) => TURNS.filter((t) => turns.includes(t));

export function buildDesign(base, draft) {
  const arms = {};
  for (const [id, arm] of Object.entries(base.arms)) {
    arms[id] = { ...arm, lanesOut: draft.arms[id].lanesOut, lanes: draft.arms[id].lanes.map((lane) => inOrder(lane).join('+')) };
  }
  const free = draft.rightFree ? Object.keys(arms).map((id) => `${id}.right`).filter((m) => allowed(draft, m)) : [];
  const phases = activeSteps(draft).map((s) => ({ green: s.green, movements: s.go.filter((m) => lit(draft, m)) }));
  return { ...base, arms, signal: { ...base.signal, free, phases } };
}

/** What keeps the draft from running, in words for the page. Empty when nothing does. */
export function problems(base, draft) {
  const out = [];
  const street = (id) => base.arms[id].street;
  for (const [id, { lanes }] of Object.entries(draft.arms)) {
    lanes.forEach((lane, i) => { if (!lane.length) out.push(`${street(id)}: lane ${i + 1} has no arrow.`); });
    const places = lanes.map((lane) => lane.map((t) => TURNS.indexOf(t)));
    for (let i = 1; i < lanes.length; i++) {
      if (Math.max(...places[i - 1]) > Math.min(...places[i])) out.push(`${street(id)}: drivers in lanes ${i} and ${i + 1} would cross in front of each other.`);
    }
  }
  if (out.length) return out;

  draft.steps.forEach(({ green, go }, i) => {
    if (!Number.isInteger(green) || green < GREEN.least || green > GREEN.most) out.push(`Step ${i + 1}: green must be a whole number from ${GREEN.least} to ${GREEN.most} seconds.`);
    // Right turns only join a road and give way, so they may go beside anyone.
    const axes = new Set(go.filter((m) => lit(draft, m) && !m.endsWith('.right')).map((m) => (/north|south/.test(base.arms[m.split('.')[0]].side) ? 1 : 2)));
    if (axes.size > 1) out.push(`Step ${i + 1}: green for roads that cross each other.`);
  });
  const junction = buildJunction(buildDesign(base, draft));
  for (const [m, { to, lanes }] of Object.entries(junction.movements)) {
    const [arm, turn] = m.split('.');
    // Lanes line up from the median, except that right turns keep to the kerb.
    const kerb = draft.arms[arm].lanes.length - 1, room = draft.arms[to].lanesOut;
    const lost = lanes.find((i) => (turn === 'right' ? kerb - i : i) >= room);
    if (lost !== undefined) out.push(`${street(arm)}: lane ${lost + 1} goes ${WORDS[turn]}, but only ${room} ${room === 1 ? 'lane leaves' : 'lanes leave'} along ${street(to)}.`);
    if (lit(draft, m) && !draft.steps.some((s) => s.go.includes(m))) out.push(`${street(arm)}: traffic going ${WORDS[turn]} gets no green.`);
  }
  for (const [m, banned] of Object.entries(junction.banned)) {
    if (!wayRound(junction, m)) out.push(`${street(banned.from)}: no way left to reach ${street(banned.to)}.`);
  }
  return out;
}

export function toggleArrow(draft, arm, lane, turn) {
  const lanes = draft.arms[arm].lanes;
  lanes[lane] = lanes[lane].includes(turn) ? lanes[lane].filter((t) => t !== turn) : inOrder([...lanes[lane], turn]);
}

export function toggleGreen(draft, step, movement) {
  const s = draft.steps[step];
  s.go = s.go.includes(movement) ? s.go.filter((m) => m !== movement) : [...s.go, movement];
}

/** One more lane beside the kerb or, with 'out', for traffic leaving. */
export function addLane(draft, arm, way = 'in') {
  const a = draft.arms[arm];
  if (way === 'out') { a.lanesOut = Math.min(LANES.most, a.lanesOut + 1); return; }
  if (a.lanes.length >= LANES.most) return;
  // The new lane serves what the outermost turn of the last lane was.
  const last = a.lanes[a.lanes.length - 1];
  a.lanes.push(last.length ? [last[last.length - 1]] : ['through']);
}

/** One lane fewer; the lane beside it takes over its arrows. */
export function removeLane(draft, arm, way = 'in') {
  const a = draft.arms[arm];
  if (way === 'out') { a.lanesOut = Math.max(LANES.least, a.lanesOut - 1); return; }
  if (a.lanes.length <= LANES.least) return;
  const gone = a.lanes.pop();
  const last = a.lanes.length - 1;
  a.lanes[last] = inOrder([...a.lanes[last], ...gone]);
}

/** Right turns either go at any time and give way, or follow the lights. */
export function setRightFree(draft, value) {
  draft.rightFree = value;
  for (const s of draft.steps) s.go = s.go.filter((m) => !m.endsWith('.right'));
  if (!value) for (const s of draft.steps) for (const arm of Object.keys(draft.arms)) if (s.go.includes(`${arm}.through`)) s.go.push(`${arm}.right`);
}

export function moveStep(draft, step, by) {
  const to = step + by;
  if (to < 0 || to >= draft.steps.length) return;
  [draft.steps[step], draft.steps[to]] = [draft.steps[to], draft.steps[step]];
}

export function addStep(draft) {
  if (draft.steps.length < MOST_STEPS) draft.steps.push({ green: 20, go: [] });
}

export function removeStep(draft, step) {
  draft.steps.splice(step, 1);
}
