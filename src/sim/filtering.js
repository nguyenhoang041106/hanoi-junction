// Where on the width of the road a motorbike rider wants to be.
//
// Riders do not keep to lanes: about twice a second each one compares a few
// offsets to the left and right and takes the one that promises the most
// speed over the next seconds. Filtering between standing cars and gathering
// at the front of a queue follow from this rule; they are not programmed as such.

import { sideRoom, viewOf } from './driver.js';

const HORIZON = 3;            // seconds a rider thinks ahead
const STEP = 0.4;             // metres between compared offsets
const REACH = 4;              // offsets compared to each side
const PASSING = 1.5;          // m/s at which a rider squeezes through a narrow gap
const SHIFT_COST = 0.15;      // m/s of gain that one metre sideways has to be worth
const HABIT = 0.35;           // m/s a new place must be better by
const LOOK = 35;              // metres

const views = [];

/** Fastest speed at which a rider passes with `clear` metres to the side. */
export function passingSpeed(p, clear) {
  return Math.max(0, (clear - p.sideGap) / p.sideGapPerSpeed);
}

/**
 * The offset rider v steers for next, between lo and hi (positions of the
 * middle of the motorbike).
 * @param stopGap distance to a red light, or Infinity
 */
export function chooseOffset(v, lo, hi, neighbours, stopGap = Infinity) {
  const { p } = v;
  let n = 0;
  for (const j of neighbours) {
    if (j === v) continue;
    const view = viewOf(v, j, views[n] || (views[n] = {}));
    const touch = v.width / 2 + view.halfWidth;
    const front = view.gap, back = v.s - v.length / 2 - (view.s + view.halfLength);
    if (front > LOOK) continue;
    if (Math.abs(view.across) > 1.5) {
      if (front < 1 && back < 1) return v.targetD;       // crossing traffic alongside: hold the line
      continue;
    }
    if (front < 0.3) {
      // Alongside, or coming up from behind too fast to be cut off.
      if (back > 0.3 + Math.max(0, view.along - v.v)) continue;
      if (view.d > v.d) hi = Math.min(hi, view.d - touch - p.sideGap);
      else lo = Math.max(lo, view.d + touch + p.sideGap);
      continue;
    }
    view.touch = touch;
    n++;
  }
  if (lo > hi) return Math.min(Math.max(v.d, hi), lo) === v.d ? v.d : v.targetD;

  const promise = (d) => {
    let best = Math.min(v.desiredSpeed, Math.max(0, stopGap) / HORIZON);
    for (let k = 0; k < n; k++) {
      const view = views[k];
      const clear = Math.abs(view.d - d) - view.touch;
      if (clear >= sideRoom(p, v.desiredSpeed)) continue;
      const behind = Math.max(0, view.along) + Math.max(0, view.gap - p.standGap) / HORIZON;
      const past = clear >= sideRoom(p, PASSING) ? passingSpeed(p, clear) : 0;
      best = Math.min(best, Math.max(behind, past));
    }
    return best;
  };
  const stay = Math.min(Math.max(v.targetD, lo), hi);
  let target = stay, most = promise(stay) + HABIT - SHIFT_COST * Math.abs(stay - v.d);
  for (let k = -REACH; k <= REACH; k++) {
    const d = v.d + k * STEP;
    if (d < lo || d > hi) continue;
    const worth = promise(d) - SHIFT_COST * Math.abs(d - v.d);
    if (worth > most) { most = worth; target = d; }
  }
  return target;
}
