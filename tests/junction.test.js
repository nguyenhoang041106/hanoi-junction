import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildJunction } from '../src/sim/junction.js';
import { SignalProgram } from '../src/sim/signal.js';
import { tranThaiTong } from '../src/data/tran-thai-tong.js';

const junction = buildJunction(tranThaiTong);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not close to ${b}`);

test('every arm has a left, a through and a right movement', () => {
  assert.equal(Object.keys(junction.movements).length, 12);
  assert.equal(junction.movements['A.right'].to, 'C');
  assert.equal(junction.movements['A.through'].to, 'B');
  assert.equal(junction.movements['A.left'].to, 'D');
  assert.equal(junction.movements['C.right'].to, 'B');
  assert.equal(junction.movements['D.left'].to, 'B');
});

test('traffic keeps to the right-hand side of the road', () => {
  const m = junction.movements['A.through'];           // northbound
  const mid = (m.inLo + m.inHi) / 2;
  assert.ok(m.path.poseAt(10, mid).x > 0);             // east side when going north
  const west = junction.movements['A.left'];
  assert.ok(west.path.poseAt(west.path.length - 1, (west.outLo + west.outHi) / 2).y > 0); // north side when going west
});

test('movements that leave by the same arm use the same road surface', () => {
  const left = junction.movements['D.left'], through = junction.movements['A.through'], right = junction.movements['C.right'];
  for (const [pick, edge] of [['outHi', 'left edge'], ['outLo', 'right edge']]) {
    const xs = [left, through, right].map((m) => m.path.poseAt(m.path.length, m[pick]).x);
    near(xs[0], xs[1]); near(xs[1], xs[2]);
    assert.ok(edge);
  }
});

test('lane centres are inside the lanes that allow the turn', () => {
  assert.deepEqual(junction.movements['A.left'].lanes, [0]);
  assert.deepEqual(junction.movements['A.through'].lanes, [1, 2]);
  assert.deepEqual(junction.movements['A.right'].lanes, [2]);
  const m = junction.movements['A.through'];
  near(m.laneCentre(0), m.inHi - 1.75);
  near(m.laneCentre(2), m.inLo + 1.75);
});

test('the published plan runs in 142 seconds', () => {
  const s = new SignalProgram(tranThaiTong.signal);
  assert.equal(s.cycle, 142);
});

test('lights go green, yellow, red, and repeat each cycle', () => {
  const s = new SignalProgram(tranThaiTong.signal);
  assert.equal(s.stateOf('A.left', 0), 'green');
  assert.equal(s.stateOf('A.left', 44.9), 'green');
  assert.equal(s.stateOf('A.left', 45.5), 'yellow');
  assert.equal(s.stateOf('A.left', 48.5), 'red');
  assert.equal(s.stateOf('C.through', 48.5), 'red');
  assert.equal(s.stateOf('C.through', 49.5), 'green');
  assert.equal(s.stateOf('A.left', 142 + 10), 'green');
  assert.equal(s.stateOf('A.right', 100), 'free');
});

test('a movement green in two phases in a row stays green between them', () => {
  const s = new SignalProgram({ yellow: 3, allRed: 1, free: [], phases: [
    { green: 10, movements: ['A.through', 'A.left'] },
    { green: 10, movements: ['A.through', 'B.through'] },
    { green: 10, movements: ['C.through'] },
  ] });
  assert.equal(s.stateOf('A.through', 11), 'green');
  assert.equal(s.stateOf('A.left', 11), 'yellow');
  assert.equal(s.stateOf('A.through', 25), 'yellow');
});

test('two movements that cross are never green together unless a phase says so', () => {
  const s = new SignalProgram(tranThaiTong.signal);
  for (let t = 0; t < s.cycle; t += 0.1) {
    const moving = (k) => s.stateOf(k, t) !== 'red';
    assert.ok(!(moving('A.through') && moving('C.through')), `both moving at ${t}`);
    assert.ok(!(moving('A.left') && moving('B.through')), `both moving at ${t}`);
  }
});
