import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Path } from '../src/sim/path.js';
import { boxesOverlap } from '../src/sim/geometry.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} is not close to ${b}`);

test('a straight path goes along its heading, and positive offset is to the left', () => {
  const p = new Path({ x: 0, y: 0, heading: Math.PI / 2, lead: 50 });
  const q = p.poseAt(10, 2);
  close(q.x, -2); close(q.y, 10); close(q.heading, Math.PI / 2);
  close(p.length, 50);
});

test('a left turn ends one radius forward and one radius to the left', () => {
  const p = new Path({ x: 0, y: 0, heading: Math.PI / 2, lead: 20, turn: 'left', radius: 10, tail: 30 });
  const q = p.poseAt(20 + 5 * Math.PI, 0);
  close(q.x, -10); close(q.y, 30); close(q.heading, Math.PI);
});

test('a right turn ends one radius forward and one radius to the right', () => {
  const p = new Path({ x: 0, y: 0, heading: Math.PI / 2, lead: 20, turn: 'right', radius: 10, tail: 30 });
  const q = p.poseAt(20 + 5 * Math.PI + 30, 0);
  close(q.x, 40); close(q.y, 30); close(q.heading, 0);
});

test('projecting a point on the path gives back the same distance and offset', () => {
  for (const turn of [null, 'left', 'right']) {
    const p = new Path({ x: 3, y: -4, heading: 0.0, lead: 25, turn, radius: 12, tail: 40 });
    const sign = turn === 'left' ? -1 : 1;
    for (let s = 0.5; s < p.length; s += 1.7) {
      for (const d of [0, 1.5, 6]) {
        const q = p.poseAt(s, sign * d);
        const back = p.project(q.x, q.y);
        close(back.s, s, 1e-6); close(back.d, sign * d, 1e-6);
      }
    }
  }
});

test('distance along the reference line is stretched to the real distance on a bend', () => {
  const p = new Path({ x: 0, y: 0, heading: 0, lead: 10, turn: 'right', radius: 8, tail: 10 });
  close(p.stretch(5, 4), 1);
  close(p.stretch(12, 4), 12 / 8);
});

test('rotated boxes overlap only when they really touch', () => {
  const a = { x: 0, y: 0, heading: 0, length: 4, width: 2 };
  assert.equal(boxesOverlap(a, { x: 3.9, y: 0, heading: 0, length: 4, width: 2 }), true);
  assert.equal(boxesOverlap(a, { x: 4.1, y: 0, heading: 0, length: 4, width: 2 }), false);
  // Corner to corner: the circles around the boxes meet, the boxes do not.
  assert.equal(boxesOverlap(a, { x: 3, y: 2.6, heading: Math.PI / 4, length: 2, width: 0.5 }), false);
  assert.equal(boxesOverlap(a, { x: 2.2, y: 1.2, heading: Math.PI / 4, length: 2, width: 0.5 }), true);
});

test('a bus in a bend keeps its front and back on the path, so its tail does not swing out', () => {
  const path = new Path({ x: 0, y: 0, heading: 0, lead: 30, turn: 'left', radius: 12, tail: 30 });
  for (let s = 10; s < path.length - 10; s += 0.5) {
    const b = path.bodyAt(s, -1, 11);
    for (const end of [5.5, -5.5]) {
      const at = path.project(b.x + Math.cos(b.heading) * end, b.y + Math.sin(b.heading) * end);
      assert.ok(Math.abs(at.d + 1) < 0.75, `end is ${at.d + 1} m off at s = ${s}`);
    }
  }
});
