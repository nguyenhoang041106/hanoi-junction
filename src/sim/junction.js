// Turns a design (plain data) into road geometry: one path for each movement,
// with the width of road a vehicle may use along it.
//
// Arms meet at right angles at (0, 0). x points east and y points north.
// Traffic drives on the right, as in Vietnam.

import { Path } from './path.js';

const OUTWARD = { south: -Math.PI / 2, east: 0, north: Math.PI / 2, west: Math.PI };
const CLOCKWISE = ['north', 'east', 'south', 'west'];
const KERB_STRIP = 0.4;        // metres; assumed
export const TURNS = ['left', 'through', 'right'];

/** The side a driver leaves by after entering from `side` and turning. */
function exitSide(side, turn) {
  const steps = { left: 1, through: 2, right: 3 }[turn];
  return CLOCKWISE[(CLOCKWISE.indexOf(side) + steps) % 4];
}

export function buildJunction(design) {
  const { laneWidth, curbRadius, approachLength, exitLength } = design;
  const arms = {};
  const bySide = {};
  for (const [id, a] of Object.entries(design.arms)) {
    const arm = {
      id, side: a.side, street: a.street, lanes: a.lanes, median: a.median,
      widthIn: a.lanes.length * laneWidth,
      widthOut: a.lanesOut * laneWidth,
      lanesOut: a.lanesOut,
      outward: OUTWARD[a.side],
    };
    // How far this road reaches to each side of its own axis.
    arm.halfWidth = a.median / 2 + Math.max(arm.widthIn, arm.widthOut);
    arms[id] = arm;
    bySide[a.side] = arm;
  }
  for (const arm of Object.values(arms)) {
    const i = CLOCKWISE.indexOf(arm.side);
    const crossing = [bySide[CLOCKWISE[(i + 1) % 4]], bySide[CLOCKWISE[(i + 3) % 4]]].filter(Boolean);
    // Distance from the centre to the stop line: past the crossing road and the rounded corner.
    arm.kerbLine = Math.max(...crossing.map((c) => c.halfWidth));
    arm.stopDistance = arm.kerbLine + curbRadius;
  }

  const movements = {}, banned = {};
  for (const arm of Object.values(arms)) {
    for (const turn of TURNS) {
      const target = bySide[exitSide(arm.side, turn)];
      const allowed = arm.lanes.map((use, i) => (use.split('+').includes(turn) ? i : -1)).filter((i) => i >= 0);
      if (!target) continue;
      const key = `${arm.id}.${turn}`;
      const build = (lanes) => buildMovement({ key, arm, target, turn, allowed: lanes, laneWidth, approachLength, exitLength });
      // A turn that no lane serves is still measured, to know how long the direct way would take.
      if (allowed.length) movements[key] = build(allowed);
      else banned[key] = build([turn === 'right' ? arm.lanes.length - 1 : 0]);
    }
  }
  return { design, arms, movements, banned, laneWidth, curbRadius, approachLength, exitLength };
}

const WAYS_ROUND = {
  left: [['through', 'right'], ['right', 'through']],
  right: [['through', 'left'], ['left', 'through']],
  through: [['right', 'right'], ['left', 'left']],
};

/**
 * How a driver whose turn is banned still gets there: a first movement, a turn
 * back further along that road, and a second movement. Null when no way exists.
 */
export function wayRound(junction, key) {
  const [from, turn] = key.split('.');
  const wanted = junction.banned[key];
  if (!wanted) return null;
  for (const [first, second] of WAYS_ROUND[turn]) {
    const a = junction.movements[`${from}.${first}`];
    const b = a && junction.movements[`${a.to}.${second}`];
    if (b && b.to === wanted.to) return [a, b];
  }
  return null;
}

function buildMovement({ key, arm, target, turn, allowed, laneWidth, approachLength, exitLength }) {
  const heading = arm.outward + Math.PI;
  const tx = Math.cos(heading), ty = Math.sin(heading);
  // The reference line follows the kerb for right turns and the median for
  // the others, so it stays on the road even when the roads differ in width.
  const alongKerb = turn === 'right';
  const side = arm.median / 2 + (alongKerb ? arm.widthIn : 0);   // metres right of the arm's axis
  const back = arm.stopDistance + approachLength;
  const start = { x: -tx * back + ty * side, y: -ty * back - tx * side, heading };

  let path;
  if (turn === 'through') {
    path = new Path({ ...start, lead: approachLength + arm.stopDistance + target.stopDistance + exitLength });
  } else {
    const exitOffset = target.median / 2 + (alongKerb ? target.widthOut : 0);
    // Distances from the corner, where the two reference lines meet, back to
    // this arm's stop line and forward to the other arm's stop line.
    const before = arm.stopDistance + (alongKerb ? -exitOffset : exitOffset);
    const after = target.stopDistance + (alongKerb ? -side : side);
    const radius = alongKerb ? Math.min(before, after) : Math.min(before, after) * 0.8;
    path = new Path({
      ...start, turn, radius,
      lead: approachLength + before - radius,
      tail: after - radius + exitLength,
    });
  }

  const inLo = alongKerb ? 0 : -arm.widthIn;
  const outLo = alongKerb ? 0 : -target.widthOut;
  const inHi = inLo + arm.widthIn;
  const outHi = outLo + target.widthOut;
  const stopS = approachLength;
  const exitS = path.length - exitLength;

  return {
    key, from: arm.id, to: target.id, turn, path, lanes: allowed,
    stopS, exitS, inLo, inHi, outLo, outHi,
    /** Centre of incoming lane i, counted from the median. */
    laneCentre: (i) => inHi - (i + 0.5) * laneWidth,
    /** Where a car keeps in lane i: a little to the left in the outer lanes, which leaves riders a strip along the kerb. */
    carOffset: (i) => inHi - (i + 0.5) * laneWidth + (i ? KERB_STRIP * i / (arm.lanes.length - 1) : 0),
    /** Centre of the outgoing lane nearest to offset d. */
    nearestExitLane(d) {
      const i = Math.round((outHi - d) / laneWidth - 0.5);
      return outHi - (Math.min(Math.max(i, 0), target.lanesOut - 1) + 0.5) * laneWidth;
    },
    /** Lowest and highest offset that is still road at distance s. */
    lowAt: (s) => between(s, stopS, exitS, inLo, outLo),
    highAt: (s) => between(s, stopS, exitS, inHi, outHi),
  };
}

function between(s, s0, s1, a, b) {
  if (s <= s0) return a;
  if (s >= s1) return b;
  return a + (b - a) * (s - s0) / (s1 - s0);
}
