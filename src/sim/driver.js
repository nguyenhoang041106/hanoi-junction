// How a driver decides, ten times a second, how hard to accelerate or brake.
//
// The base is the Intelligent Driver Model (Treiber, Hennecke and Helbing,
// 2000): speed up towards the wanted speed, and slow down for whatever is in
// the way. Here "in the way" is judged on the ground, not by lane, because
// motorbikes do not ride in lanes.

import { boxesOverlap as meet } from './geometry.js';

const projected = {};
const poseI = {}, poseJ = {};

/** Acceleration on an open road. */
export function freeAccel(p, speed, wanted) {
  const r = speed / Math.max(wanted, 0.1);
  return Math.max(p.accel * (1 - r * r * r * r), -p.hardBrake);
}

/** Loss of acceleration caused by something `gap` metres ahead. */
export function closingPenalty(p, speed, gap, otherSpeed, standGap = p.standGap) {
  const dv = speed - otherSpeed;
  const wish = standGap + Math.max(0, speed * p.timeGap + (speed * dv) / (2 * Math.sqrt(p.accel * p.brake)));
  const r = wish / Math.max(gap, 0.05);
  return p.accel * r * r;
}

/** Fastest speed now that still allows the bend ahead to be taken safely. */
export function bendLimit(v) {
  const { path } = v.movement;
  if (!path.turn || v.s >= path.arcEnd) return Infinity;
  const radius = path.radius - path.sign * v.d;
  const inBend = Math.sqrt(v.p.cornerAccel * Math.max(radius, 1));
  const before = Math.max(0, path.arcStart - v.s);
  return Math.sqrt(inBend * inBend + 2 * v.p.brake * 0.7 * before);
}

/** Distance to where the road becomes too narrow at the vehicle's offset. */
export function edgeGap(v, d) {
  const m = v.movement;
  const half = v.width / 2;
  if (v.s >= m.exitS) return Infinity;
  const over = (s) => Math.max(m.lowAt(s) + half - d, d - (m.highAt(s) - half));
  const now = over(v.s), later = over(m.exitS);
  if (later <= 0.02) return Infinity;
  if (now >= later) return m.exitS - v.s;
  const from = Math.max(v.s, m.stopS);
  const start = over(from);
  return Math.max(0, from + (m.exitS - from) * Math.max(0, -start) / (later - start) - v.s - v.length / 2);
}

/** Room to keep at each side at a given speed. */
export function sideRoom(p, speed) {
  return p.sideGap + p.sideGapPerSpeed * speed;
}

/**
 * Describes vehicle j as vehicle i sees it along i's own path: gap ahead,
 * sideways position and size, and speed along and across the path.
 */
export function viewOf(i, j, out) {
  i.movement.path.project(j.x, j.y, projected);
  return viewFrom(i, j, out);
}

function viewFrom(i, j, out) {
  const turn = j.heading - projected.heading;
  const c = Math.cos(turn), s = Math.sin(turn);
  const ac = Math.abs(c), as = Math.abs(s);
  out.s = projected.s;
  out.d = projected.d;
  out.halfLength = (ac * j.length + as * j.width) / 2;
  out.halfWidth = (as * j.length + ac * j.width) / 2;
  out.along = j.v * c;
  out.across = j.v * s;
  out.gap = out.s - out.halfLength - (i.s + i.length / 2);
  return out;
}

const view = {};

/**
 * The strongest slowing-down caused by vehicles ahead, for a driver who moves
 * from offset i.d to offset `target`.
 */
export function vehiclesAhead(i, target, neighbours) {
  const { p } = i;
  const room = sideRoom(p, i.v) * i.boldness;
  const c = Math.cos(i.heading), n = Math.sin(i.heading);
  let worst = 0;
  for (const j of neighbours) {
    if (j === i || (j.x - i.x) * c + (j.y - i.y) * n < -1) continue;
    i.movement.path.project(j.x, j.y, projected);
    if (projected.s <= i.s) continue;
    // Too far to the side, whichever way it is turned.
    const widest = (i.width + j.length + j.width) / 2 + Math.max(room, 0.03);
    if (Math.abs(projected.d - i.d) > widest && Math.abs(projected.d - target) > widest) continue;
    viewFrom(i, j, view);
    const touch = i.width / 2 + view.halfWidth;
    const near = Math.abs(view.d - i.d) < touch + 0.03 && view.gap < i.v + 1;
    const wanted = Math.abs(view.d - target) < touch + room;
    if (!near && !wanted) continue;
    if (view.gap < -0.3) {
      // Already side by side, though closer than anyone likes: go on at walking pace.
      worst = Math.max(worst, 2 * (i.v - 1));
      continue;
    }
    if (view.gap > 2 && Math.abs(view.across) > 1.5) {
      // Crossing traffic that will be gone by the time this vehicle gets there.
      const later = view.d + view.across * (view.gap / Math.max(i.v, 2));
      if (Math.abs(later - target) > touch + room) continue;
    }
    // Beside something slower, keep only as much speed as the room allows.
    const fits = near ? 0 : (Math.abs(view.d - target) - touch - p.sideGap * i.boldness) / p.sideGapPerSpeed;
    const k = fits > Math.max(view.along, 0.5)
      ? Math.max(0, i.v * i.v - fits * fits) / (2 * Math.max(view.gap, 1))
      : closingPenalty(p, i.v, view.gap, Math.max(view.along, -2));
    if (k > worst) worst = k;
  }
  return worst;
}

/** Turns that wait for a gap: a right turn without a light, or a left turn across oncoming traffic. */
export const gapTurn = (v) => (v.movement.turn === 'right' ? v.light === 'free' : v.movement.turn === 'left');

/**
 * True when driver i, already in the junction, should let vehicle j go first.
 * `claim` is the moment a vehicle took its turn, and the earlier claim goes
 * first, so two vehicles never both wait for each other. The one exception is
 * a turn that went ahead of a vehicle which was itself held up: that vehicle
 * then waits.
 */
export function givesWay(i, j) {
  if (i.wentAheadOf.has(j.id)) return false;
  if (j.wentAheadOf.has(i.id)) return true;
  return i.claim !== j.claim ? i.claim > j.claim : i.id > j.id;
}

const LOOK = 4.5;       // seconds looked ahead for crossing traffic
const LOOK_STEP = 0.3;

/**
 * Looks a few seconds ahead along both paths. Returns the distance vehicle i
 * can still travel before it would meet j, or Infinity.
 */
export function distanceToMeeting(i, j, buffer, look = LOOK) {
  const dx = i.x - j.x, dy = i.y - j.y;
  const reach = (i.v + 3 + j.v) * look + 8;
  if (dx * dx + dy * dy > reach * reach) return Infinity;
  const push = j.claim < Infinity ? 1 : Math.min(Math.max(j.a, 0), 1);
  const boxI = poseI, boxJ = poseJ;
  boxI.length = i.length; boxI.width = i.width + 0.3 * i.boldness;
  boxJ.length = j.length + 2 * buffer * j.v; boxJ.width = j.width + 0.3 * i.boldness;
  let si = 0, vi = i.v, sj = 0, vj = j.v;
  for (let t = 0; t <= look; t += LOOK_STEP) {
    i.movement.path.bodyAt(i.s + si, i.d, i.length, boxI);
    j.movement.path.bodyAt(j.s + sj, j.d, j.length, boxJ);
    if (meet(boxI, boxJ)) return si;
    vi = Math.min(vi + i.p.accel * LOOK_STEP, i.desiredSpeed, 7);
    si += vi * LOOK_STEP;
    vj = Math.min(vj + push * LOOK_STEP, j.desiredSpeed);
    sj += vj * LOOK_STEP;
  }
  return Infinity;
}

const wayPoses = [];

const SWEEP = 14;       // metres of a standing vehicle's way that others keep clear

/**
 * Distance vehicle i can travel before it stands in the way vehicle j still
 * has to go, whenever j gets there. Infinity if it never does, or if it is
 * standing there already and can only clear it by driving on.
 */
export function distanceToWay(i, j, sweep = SWEEP, look = Math.min(12, (i.v * i.v) / i.p.brake + 5)) {
  const dx = i.x - j.x, dy = i.y - j.y;
  if (Math.hypot(dx, dy) > sweep + look + 8) return Infinity;
  const boxI = poseI;
  boxI.length = i.length; boxI.width = i.width + 0.2;
  const way = Math.min(sweep, j.movement.exitS + j.length / 2 - j.s);
  const reach = (i.length + boxI.width + j.length + j.width + 0.2) / 2 + 0.01;
  let known = 0;
  for (let si = 0; si <= look; si += 0.8) {
    i.movement.path.bodyAt(i.s + si, i.d, i.length, boxI);
    for (let sj = 0; sj <= way; sj += 1) {
      if (sj === known) {
        const box = wayPoses[known++] ??= { x: 0, y: 0, heading: 0, length: 0, width: 0 };
        box.length = j.length; box.width = j.width + 0.2;
        j.movement.path.bodyAt(j.s + sj, j.d, j.length, box);
      }
      const boxJ = wayPoses[sj];
      const ax = boxJ.x - boxI.x, ay = boxJ.y - boxI.y;
      if (ax * ax + ay * ay > reach * reach) continue;
      if (meet(boxI, boxJ)) return si === 0 ? Infinity : si;
    }
  }
  return Infinity;
}

const corner = {};

/**
 * Where, on its own path, the front of a turning vehicle first reaches ground
 * used by the straight-on traffic `other`. `lo` and `hi` bound that ground,
 * as offsets from the other path.
 */
export function waitingPlace(m, other, lo, hi, length, width, d) {
  const box = poseI;
  for (let front = m.stopS; front < m.exitS; front += 0.25) {
    m.path.bodyAt(front - length / 2, d, length, box);
    const c = Math.cos(box.heading), n = Math.sin(box.heading);
    for (const w of [-width / 2, width / 2]) {
      other.path.project(box.x + c * length / 2 - n * w, box.y + n * length / 2 + c * w, corner);
      if (corner.d > lo && corner.d < hi) return front - 0.4;
    }
  }
  return m.exitS;
}

/**
 * Offset a long vehicle needs in a right-hand bend so that its middle, which
 * cuts the corner, stays off the kerb.
 */
export function wideTurn(v) {
  const { path } = v.movement;
  const inside = path.radius + v.width / 2 + 0.2;
  return Math.hypot(inside, v.length / 2) - path.radius;
}
