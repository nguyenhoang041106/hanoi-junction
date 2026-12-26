// Riders who have to make room for someone, with others standing right behind
// them. In each of these runs a few vehicles once stood in the junction for good.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../src/sim/simulation.js';
import { randomStream } from '../src/sim/rng.js';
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

// Quang Trung - Lê Trọng Tấn with its first ready-made idea.
const quangTrungIdea = (() => {
  const draft = draftOf(quangTrung);
  banTurns(draft, quangTrung.ideas[0].ban);
  return buildDesign(quangTrung, draft);
})();

// Several lanes that all turn right, under the lights.
const rightTurnLanes = (() => {
  const draft = draftOf(tranThaiTong);
  Object.assign(draft.arms.A, { lanes: [['right'], ['right']], lanesOut: 3 });
  Object.assign(draft.arms.B, { lanes: [['left'], ['through'], ['through', 'right']], lanesOut: 3 });
  Object.assign(draft.arms.C, { lanes: [['left', 'through'], ['through', 'right'], ['right']] });
  draft.rightFree = false;
  draft.steps = [
    { green: 51, go: ['A.left', 'B.left', 'A.through'] },
    { green: 37, go: ['C.left', 'C.through', 'D.left', 'D.through', 'C.right', 'D.right'] },
    { green: 41, go: ['A.through', 'B.through', 'A.right', 'B.right'] },
  ];
  return buildDesign(tranThaiTong, draft);
})();
const onlyRight = (() => {
  const draft = draftOf(tranThaiTong);
  Object.assign(draft.arms.A, { lanes: [['through'], ['through'], ['through', 'right']], lanesOut: 4 });
  Object.assign(draft.arms.B, { lanes: [['right'], ['right'], ['right']], lanesOut: 3 });
  draft.arms.D.lanesOut = 3;
  draft.rightFree = false;
  draft.steps = [
    { green: 49, go: ['A.left', 'B.left'] },
    { green: 5, go: ['C.left', 'C.through', 'D.left', 'D.through', 'C.right', 'D.right'] },
    { green: 48, go: ['A.through', 'B.through', 'A.right', 'B.right'] },
  ];
  return buildDesign(tranThaiTong, draft);
})();

const shorterGreens = (() => {
  const draft = draftOf(tranThaiTong);
  for (const step of draft.steps) step.green = Math.round(step.green * 0.6);
  return buildDesign(tranThaiTong, draft);
})();

const extraRightLanes = (() => {
  const draft = draftOf(tranThaiTong);
  Object.assign(draft.arms.A, { lanes: [['left'], ['through', 'right']], lanesOut: 3 });
  Object.assign(draft.arms.B, { lanes: [['left'], ['through'], ['through', 'right'], ['right']], lanesOut: 3 });
  for (const arm of ['C', 'D']) draft.arms[arm].lanes = [['left', 'through'], ['through', 'right'], ['right']];
  draft.steps = [
    { green: 44, go: ['C.left', 'C.through', 'D.left', 'D.through'] },
    { green: 22, go: ['A.left', 'B.left'] },
    { green: 15, go: ['A.through', 'B.through'] },
  ];
  return buildDesign(tranThaiTong, draft);
})();

for (const [name, design, seed, end, scale = 0.35, random = earlierStream] of [
  ['a rider beside a turning bus', noLeftFromSide, 4, 470],
  ['a row of riders beside a turning bus', noLeftFromSide, 8, 1030],
  ['two riders nose to nose, one with another behind', noLeftFromMain, 8, 980],
  ['a car nose to nose with a bus that turns left', ownLanes, 506, 1100, 0.3],
  ['a rider who leans against the car behind the bus', quangTrung, 1, 400, 0.7],
  ['a rider between the kerb and a bus that turns right', noLeftFromXuanLa, 3, 940, 0.25],
  ['a rider beside the tail of a bus that turns right', noLeftFromSide, 42, 680, 0.7],
  ['riders right behind a car that has to go back', quangTrungIdea, 15, 480, 0.6, randomStream],
  ['a car and a bus that turn right side by side', rightTurnLanes, 129, 400, 0.28],
  ['a rider beside a bus, with a car behind', onlyRight, 141, 220, 0.28],
  ['a rider between the kerb and the front corner of a car', shorterGreens, 8, 560, 0.3, randomStream],
  ['a truck that turns right with riders at its tail', extraRightLanes, 252, 890, 0.3, randomStream],
]) {
  test(`${name}: they make room`, () => {
    const sim = new Simulation(design, { seed, scale, random });
    while (sim.time < end) {
      sim.step();
      if (sim.steps % 50) continue;
      const stuck = sim.vehicles.filter((v) => v.enteredAt < Infinity && v.stuck > 75);
      assert.deepEqual(stuck.map((v) => `${v.type} ${v.movement.key}`), [], `at ${sim.time.toFixed(0)} s`);
    }
  });
}
