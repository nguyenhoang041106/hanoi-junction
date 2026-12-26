// Riders who have to make room for someone, with others standing right behind
// them. In each of these runs a few vehicles once stood in the junction for good.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/sim/simulation.js';
import { tranThaiTong } from '../src/data/tran-thai-tong.js';
import { quangTrung } from '../src/data/quang-trung.js';
import { voChiCong } from '../src/data/vo-chi-cong.js';
import { draftOf, buildDesign, toggleArrow, banTurns } from '../src/design/edit.js';

// The jams were found with an earlier way of drawing random numbers, kept here
// so that each run still meets the traffic that once locked it up.
function earlierStream(seed, name) {
  let h = 2166136261 ^ seed;
  for (const ch of name) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let z = Math.imul(a ^ (a >>> 15), 1 | a);
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

function without(turns) {
  const draft = draftOf(tranThaiTong);
  for (const [arm, turn] of turns) toggleArrow(draft, arm, 0, turn);
  return buildDesign(tranThaiTong, draft);
}
const noLeftFromSide = without([['C', 'left'], ['D', 'left']]);
const noLeftFromMain = without([['A', 'left'], ['A', 'through'], ['B', 'left'], ['B', 'through']]);

// Many lanes from the south, north and east, and a single one from the west.
const ownLanes = (() => {
  const draft = draftOf(tranThaiTong);
  Object.assign(draft.arms.A, { lanes: [['left'], ['through'], ['through', 'right'], ['right']], lanesOut: 3 });
  Object.assign(draft.arms.B, { lanes: [['left'], ['through'], ['through', 'right']], lanesOut: 4 });
  Object.assign(draft.arms.C, { lanes: [['left', 'through'], ['through', 'right'], ['right']], lanesOut: 3 });
  Object.assign(draft.arms.D, { lanes: [['through', 'right']], lanesOut: 3 });
  draft.rightFree = false;
  draft.steps = [
    { green: 34, go: ['A.left', 'B.left'] },
    { green: 38, go: ['C.left', 'C.through', 'D.left', 'D.through', 'C.right', 'D.right'] },
    { green: 22, go: ['A.through', 'B.through', 'A.right', 'B.right'] },
  ];
  return buildDesign(tranThaiTong, draft);
})();

const noLeftFromXuanLa = (() => {
  const draft = draftOf(voChiCong);
  banTurns(draft, voChiCong.ideas[1].ban);
  return buildDesign(voChiCong, draft);
})();

for (const [name, design, seed, end, scale = 0.35] of [
  ['a rider beside a turning bus', noLeftFromSide, 4, 470],
  ['a row of riders beside a turning bus', noLeftFromSide, 8, 1030],
  ['two riders nose to nose, one with another behind', noLeftFromMain, 8, 980],
  ['a car nose to nose with a bus that turns left', ownLanes, 506, 1100, 0.3],
  ['a rider who leans against the car behind the bus', quangTrung, 1, 400, 0.7],
  ['a rider between the kerb and a bus that turns right', noLeftFromXuanLa, 3, 940, 0.25],
  ['a rider beside the tail of a bus that turns right', noLeftFromSide, 42, 680, 0.7],
]) {
  test(`${name}: they make room`, () => {
    const sim = new Simulation(design, { seed, scale, random: earlierStream });
    while (sim.time < end) {
      sim.step();
      if (sim.steps % 50) continue;
      const stuck = sim.vehicles.filter((v) => v.enteredAt < Infinity && v.stuck > 75);
      assert.deepEqual(stuck.map((v) => `${v.type} ${v.movement.key}`), [], `at ${sim.time.toFixed(0)} s`);
    }
  });
}
