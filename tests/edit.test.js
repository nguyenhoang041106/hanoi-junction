import test from 'node:test';
import assert from 'node:assert/strict';
import { tranThaiTong } from '../src/data/tran-thai-tong.js';
import { draftOf, problems, buildDesign, cycleOf, activeSteps, toggleArrow, addLane, removeLane, setRightFree, moveStep, changes } from '../src/design/edit.js';
import { buildJunction } from '../src/sim/junction.js';

const start = () => draftOf(tranThaiTong);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('an unchanged draft gives back the same design', () => {
  assert.deepEqual(problems(tranThaiTong, start()), []);
  assert.deepEqual(plain(buildDesign(tranThaiTong, start())), plain(tranThaiTong));
});

test('building never changes the starting design', () => {
  const before = JSON.stringify(tranThaiTong);
  const d = start();
  d.steps[0].green = 20;
  toggleArrow(d, 'A', 0, 'left');
  addLane(d, 'C');
  buildDesign(tranThaiTong, d);
  assert.equal(JSON.stringify(tranThaiTong), before);
});

test('the cycle is the greens plus yellow and all red after every step', () => {
  assert.equal(cycleOf(tranThaiTong, start()), 142);         // as published
  const d = start();
  d.steps[2].green = 60;
  assert.equal(cycleOf(tranThaiTong, d), 162);
  assert.equal(buildDesign(tranThaiTong, d).signal.phases[2].green, 60);
});

test('a green time must be a whole number of seconds from 5 to 120', () => {
  for (const bad of [4, 121, 12.5, NaN]) {
    const d = start();
    d.steps[1].green = bad;
    assert.match(problems(tranThaiTong, d).join(), /Step 2.*5 to 120/, String(bad));
  }
});

test('steps can change places', () => {
  const d = start();
  moveStep(d, 2, -1);
  assert.deepEqual(buildDesign(tranThaiTong, d).signal.phases.map((p) => p.green), [45, 40, 45]);
  moveStep(d, 0, -1);                                           // already first
  assert.deepEqual(d.steps.map((s) => s.green), [45, 40, 45]);
});

test('roads that cross each other may not have green in the same step', () => {
  const d = start();
  d.steps[1].go.push('A.through');
  assert.match(problems(tranThaiTong, d).join(), /Step 2.*cross/);
});

test('every arrow on the road needs a green in some step', () => {
  const d = start();
  d.steps[2].go = ['A.through'];
  assert.match(problems(tranThaiTong, d).join(), /Trần Thái Tông \(north\).*straight.*no green/);
});

test('taking away the only left arrow bans the turn, and a step that serves nobody is skipped', () => {
  const d = start();
  toggleArrow(d, 'A', 0, 'left');
  toggleArrow(d, 'A', 0, 'through');
  assert.deepEqual(problems(tranThaiTong, d), []);
  const design = buildDesign(tranThaiTong, d);
  assert.deepEqual(design.arms.A.lanes, ['through', 'through', 'through+right']);
  assert.equal(buildJunction(design).movements['A.left'], undefined);
  assert.deepEqual(design.signal.phases[0].movements, ['B.left']);
  toggleArrow(d, 'B', 0, 'left');
  toggleArrow(d, 'B', 0, 'through');
  assert.deepEqual(activeSteps(d).map((s) => s.green), [45, 40]);
  assert.equal(buildDesign(tranThaiTong, d).signal.phases.length, 2);
  assert.equal(cycleOf(tranThaiTong, d), 93);
  // Allowing the turn again brings its step back.
  toggleArrow(d, 'B', 0, 'left');
  toggleArrow(d, 'B', 0, 'through');
  assert.equal(activeSteps(d).length, 3);
});

test('a lane without an arrow is refused', () => {
  const d = start();
  toggleArrow(d, 'A', 0, 'left');
  assert.match(problems(tranThaiTong, d).join(), /Trần Thái Tông \(south\).*lane 1.*arrow/);
});

test('arrows that would make drivers cross in front of each other are refused', () => {
  const d = start();
  toggleArrow(d, 'A', 0, 'right');
  assert.match(problems(tranThaiTong, d).join(), /Trần Thái Tông \(south\).*cross/);
  const e = start();
  toggleArrow(e, 'A', 1, 'left');                             // left from lanes 1 and 2 is fine
  assert.deepEqual(problems(tranThaiTong, e), []);
});

test('a design that leaves drivers no way to a road is refused', () => {
  const d = start();
  d.arms.A.lanes = [['through'], ['through'], ['right']];
  d.arms.B.lanes = [['left'], ['through'], ['through']];
  d.arms.C.lanes = [['left'], ['right']];
  assert.match(problems(tranThaiTong, d).join(), /Trần Thái Tông \(south\).*Duy Tân/);
});

test('lanes can be added and taken away, from one to five each way', () => {
  const d = start();
  addLane(d, 'C');
  assert.equal(d.arms.C.lanes.length, 3);
  assert.deepEqual(problems(tranThaiTong, d), []);
  addLane(d, 'C'); addLane(d, 'C'); addLane(d, 'C');
  assert.equal(d.arms.C.lanes.length, 5);
  for (let i = 0; i < 6; i++) removeLane(d, 'C');
  assert.equal(d.arms.C.lanes.length, 1);
  // The last lane takes over every turn, so nobody loses the way.
  assert.deepEqual(d.arms.C.lanes[0], ['left', 'through', 'right']);
  assert.deepEqual(problems(tranThaiTong, d), []);
  addLane(d, 'C', 'out');
  assert.equal(d.arms.C.lanesOut, 3);
  for (let i = 0; i < 6; i++) removeLane(d, 'C', 'out');
  assert.equal(d.arms.C.lanesOut, 1);
  removeLane(d, 'D');                                          // only one lane may go straight on into it
  assert.deepEqual(problems(tranThaiTong, d), []);
  assert.equal(buildDesign(tranThaiTong, d).arms.C.lanesOut, 1);
});

test('right turns can be put under the lights, beside straight traffic from the same road', () => {
  const d = start();
  setRightFree(d, false);
  assert.deepEqual(problems(tranThaiTong, d), []);
  const { signal } = buildDesign(tranThaiTong, d);
  assert.deepEqual(signal.free, []);
  assert.ok(signal.phases[1].movements.includes('C.right') && signal.phases[2].movements.includes('A.right'));
  assert.ok(!signal.phases[0].movements.includes('A.right'));
  setRightFree(d, true);
  assert.deepEqual(plain(buildDesign(tranThaiTong, d)), plain(tranThaiTong));
});

test('a plan in which nobody gets green is refused', () => {
  const d = start();
  d.steps = [];
  assert.notDeepEqual(problems(tranThaiTong, d), []);
});

test('every lane needs a lane to go on into', () => {
  const straight = start();
  removeLane(straight, 'B', 'out');
  assert.match(problems(tranThaiTong, straight).join(), /Trần Thái Tông \(south\).*lane 3.*straight.*only 2 lanes leave.*\(north\)/);
  const left = start();
  left.arms.A.lanes = [['left'], ['left'], ['left', 'through', 'right']];
  assert.match(problems(tranThaiTong, left).join(), /lane 3.*left.*only 2 lanes leave.*Duy Tân/);
  const right = start();
  right.arms.A.lanes = [['left', 'through', 'right'], ['right'], ['right']];
  assert.match(problems(tranThaiTong, right).join(), /lane 1.*right.*only 2 lanes leave.*Thành Thái/);
});

test('a lane that has nowhere to go says that lanes line up from the middle of the road', () => {
  const d = draftOf(tranThaiTong);
  removeLane(d, 'B', 'out');
  assert.match(problems(tranThaiTong, d).join(), /counted from the middle/);
});

test('every change that is made is told', () => {
  const d = start();
  setRightFree(d, false);
  const under = changes(tranThaiTong, d);
  d.steps[0].go.push('A.right');                                // right turns also go in step 1
  assert.notDeepEqual(changes(tranThaiTong, d), under);
  const e = start();
  toggleArrow(e, 'A', 0, 'left');
  toggleArrow(e, 'A', 0, 'through');
  const one = changes(tranThaiTong, e);
  toggleArrow(e, 'A', 1, 'right');
  toggleArrow(e, 'A', 1, 'through');
  toggleArrow(e, 'A', 2, 'through');
  assert.notDeepEqual(changes(tranThaiTong, e), one);
  const f = start();
  f.steps = [{ green: 45, go: ['A.left', 'B.left', 'A.through', 'B.through'] }];
  for (const arm of ['C', 'D']) f.arms[arm].lanes = [['right'], ['right']];
  assert.match(changes(tranThaiTong, f).join(), /: 1 step in/);
});

test('changes are told in words', () => {
  const d = start();
  assert.deepEqual(changes(tranThaiTong, d), []);
  d.steps[0].green = 30;
  toggleArrow(d, 'C', 0, 'left');
  addLane(d, 'D', 'out');
  const text = changes(tranThaiTong, d).join('\n');
  assert.match(text, /Step 1: green 30 s instead of 45 s/);
  assert.match(text, /Thành Thái: no left turn/);
  assert.match(text, /Duy Tân: 3 lanes out instead of 2/);
  setRightFree(d, false);
  moveStep(d, 0, 1);
  const more = changes(tranThaiTong, d).join('\n');
  assert.match(more, /right turns follow the lights/i);
  assert.match(more, /3 steps in another order or grouping, cycle 127 s/);
});
