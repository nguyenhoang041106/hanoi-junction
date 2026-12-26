// Draws everything that does not move: ground, houses, trees, roads and road
// markings. All drawing is in metres, x to the east and y to the north; the
// caller sets the canvas scale.

import { randomStream } from '../sim/rng.js';
import { drawParked } from './vehicle-art.js';

export const COLOUR = {
  ground: '#c9c4b4', pavement: '#ddd6c6', kerb: '#f2ecdd', road: '#54585c', roadEdge: '#4b4f53',
  line: '#eeeae0', yellow: '#e3b23c', planting: '#7d9a63', plantingDark: '#648050',
  roofs: ['#b4634a', '#a6533d', '#c17a57', '#8f9a9b', '#a9aca6', '#6d8ea3', '#7f9f8c', '#cfc3aa', '#bdb49f', '#d9cfb8'],
  awnings: ['#2f6f8f', '#b8453a', '#3f7d58', '#d08a2e', '#e4ddcb', '#5a6b86'],
  steel: '#dfe5e8', steelLight: '#ffffff', steelDark: '#a9b3b8', lamp: '#6b7175', shadow: 'rgba(40, 38, 30, 0.22)',
};
const PAVEMENT = 5;      // metres of pavement between a road and the houses

/** Unit vectors of an arm: outwards, and to the right of a driver coming in. */
function axes(arm) {
  const ux = Math.cos(arm.outward), uy = Math.sin(arm.outward);
  return { ux, uy, rx: -uy, ry: ux };
}

/** A point `out` metres from the centre and `right` metres right of the incoming driver. */
function at(arm, out, right) {
  const { ux, uy, rx, ry } = axes(arm);
  return [ux * out + rx * right, uy * out + ry * right];
}

function quad(ctx, arm, out0, out1, right0, right1) {
  ctx.beginPath();
  ctx.moveTo(...at(arm, out0, right0));
  ctx.lineTo(...at(arm, out1, right0));
  ctx.lineTo(...at(arm, out1, right1));
  ctx.lineTo(...at(arm, out0, right1));
  ctx.closePath();
}

function line(ctx, arm, out0, out1, right0, right1 = right0) {
  ctx.beginPath();
  ctx.moveTo(...at(arm, out0, right0));
  ctx.lineTo(...at(arm, out1, right1));
  ctx.stroke();
}

export class Scene {
  constructor(junction) {
    this.junction = junction;
    this.reach = 0;
    for (const arm of Object.values(junction.arms)) {
      arm.kerbIn = arm.median / 2 + arm.widthIn;
      arm.kerbOut = arm.median / 2 + arm.widthOut;
      this.reach = Math.max(this.reach, arm.stopDistance + junction.approachLength);
    }
    this.corners = this.findCorners();
    this.houses = this.placeHouses();
    this.trees = this.placeTrees();
    this.lamps = this.placeLamps();
    this.parked = this.placeParked();
    this.wear = this.placeWear();
  }

  /** The four places where the kerb of one road bends into the next. */
  findCorners() {
    const arms = Object.values(this.junction.arms);
    const corners = [];
    for (const a of arms) {
      for (const b of arms) {
        const { ux, uy, rx, ry } = axes(a);
        const v = axes(b);
        // b leaves to the right of a driver coming in along a.
        if (Math.abs(v.ux - rx) > 0.01 || Math.abs(v.uy - ry) > 0.01) continue;
        const x = rx * a.kerbIn + ux * b.kerbOut, y = ry * a.kerbIn + uy * b.kerbOut;
        corners.push({ a, b, x, y, ux, uy, vx: rx, vy: ry });
      }
    }
    return corners;
  }

  placeHouses() {
    const rnd = randomStream(7, 'houses');
    const houses = [];
    for (const c of this.corners) {
      // Narrow tube houses in rows, back to back, filling the block.
      const start = PAVEMENT;
      const limit = this.reach + 20;
      for (let row = start, n = 0; row < limit; n++) {
        const depth = 11 + rnd() * 5;
        for (let along = start; along < limit;) {
          const front = 4 + rnd() * 3.2;
          if (rnd() > 0.05) {
            houses.push({
              x: c.x + c.ux * row + c.vx * along, y: c.y + c.uy * row + c.vy * along,
              ax: c.ux, ay: c.uy, bx: c.vx, by: c.vy, depth: depth - 0.4, front: front - 0.25,
              roof: COLOUR.roofs[Math.floor(rnd() * COLOUR.roofs.length)],
              tank: rnd() < 0.45, ridge: rnd() < 0.5, place: rnd(), street: n === 0, awning: rnd(),
            });
          }
          along += front;
        }
        row += depth + (n % 2 ? 4.5 : 0);
      }
    }
    return houses;
  }

  placeTrees() {
    const rnd = randomStream(3, 'trees');
    const trees = [];
    for (const arm of Object.values(this.junction.arms)) {
      for (const [kerb, side] of [[arm.kerbIn, 1], [arm.kerbOut, -1]]) {
        for (let out = arm.stopDistance + 9; out < this.reach + 15; out += 8 + rnd() * 5) {
          const r = 1.5 + rnd() * 0.9;
          const [x, y] = at(arm, out, side * (kerb + r + 0.1 + rnd() * 0.3));      // never over the road
          const leaves = Array.from({ length: 9 }, () => ({ a: rnd() * 6.3, far: 0.3 + rnd() * 0.42, r: 0.3 + rnd() * 0.16, light: rnd() }));
          trees.push({ x, y, r, tone: rnd(), leaves });
        }
      }
    }
    return trees;
  }

  /** Street lamps on both pavements, opposite each other in turn. */
  placeLamps() {
    const lamps = [];
    for (const arm of Object.values(this.junction.arms)) {
      for (let out = arm.stopDistance + 1, n = 0; out < this.reach + 30; out += 16, n++) {
        const side = n % 2 ? 1 : -1, kerb = n % 2 ? arm.kerbIn : arm.kerbOut;
        const [x, y] = at(arm, out, side * (kerb + 0.6));
        const [lightX, lightY] = at(arm, out, side * (kerb - 2.5));
        lamps.push({ x, y, lightX, lightY });
      }
    }
    return lamps;
  }

  /** Rows of motorbikes parked in front of the houses. */
  placeParked() {
    const rnd = randomStream(11, 'parked');
    const parked = [];
    for (const c of this.corners) {
      for (const [ax, ay, bx, by] of [[c.ux, c.uy, c.vx, c.vy], [c.vx, c.vy, c.ux, c.uy]]) {
        for (let along = PAVEMENT + 3 + rnd() * 6; along < this.reach + 15; along += 3 + rnd() * 14) {
          const heading = Math.atan2(by, bx) + (rnd() < 0.5 ? Math.PI : 0) + (rnd() - 0.5) * 0.5;
          for (let n = 2 + Math.floor(rnd() * 7); n > 0; n--, along += 0.95 + rnd() * 0.12) {
            const far = PAVEMENT - 1.25 - rnd() * 0.15;
            parked.push({ id: Math.floor(rnd() * 1000), x: c.x + ax * along + bx * far, y: c.y + ay * along + by * far, heading, length: 1.9, width: 0.72 });
          }
        }
      }
    }
    return parked;
  }

  /** Manholes and repaired patches, so the asphalt does not look new. */
  placeWear() {
    const rnd = randomStream(13, 'wear');
    const wear = [];
    for (const arm of Object.values(this.junction.arms)) {
      for (let out = 6 + rnd() * 10; out < this.reach + 40; out += 9 + rnd() * 18) {
        const right = -arm.kerbOut + 1.5 + rnd() * (arm.kerbOut + arm.kerbIn - 3);
        if (Math.abs(right) < arm.median / 2 + 1) continue;
        wear.push(rnd() < 0.45 ? { arm, out, right, hole: true } : { arm, out, right, length: 2 + rnd() * 7, width: 0.8 + rnd() * 1.4 });
      }
    }
    return wear;
  }

  /** @param view the part to draw: middle x and y, half width and height in metres, and how many pixels a metre gets */
  draw(ctx, view = { x: 0, y: 0, halfWidth: Infinity, halfHeight: Infinity, detail: 10 }) {
    this.seen = (thing, size) => Math.abs(thing.x - view.x) < view.halfWidth + size && Math.abs(thing.y - view.y) < view.halfHeight + size;
    this.fine = view.detail > 5;
    const far = this.reach + 60;
    ctx.fillStyle = COLOUR.ground;
    ctx.fillRect(-far, -far, 2 * far, 2 * far);
    this.drawBlocks(ctx);
    this.drawRoads(ctx);
    this.drawWear(ctx);
    for (const arm of Object.values(this.junction.arms)) this.drawMarkings(ctx, arm);
    for (const p of this.parked) if (this.seen(p, 2)) drawParked(ctx, p);
    this.drawTrees(ctx);
    this.drawLamps(ctx);
  }

  drawBlocks(ctx) {
    const far = this.reach + 60;
    for (const c of this.corners) {
      ctx.fillStyle = COLOUR.pavement;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + c.ux * far, c.y + c.uy * far);
      ctx.lineTo(c.x + c.ux * far + c.vx * PAVEMENT, c.y + c.uy * far + c.vy * PAVEMENT);
      ctx.lineTo(c.x + (c.ux + c.vx) * PAVEMENT, c.y + (c.uy + c.vy) * PAVEMENT);
      ctx.lineTo(c.x + c.vx * far + c.ux * PAVEMENT, c.y + c.vy * far + c.uy * PAVEMENT);
      ctx.lineTo(c.x + c.vx * far, c.y + c.vy * far);
      ctx.fill();
    }
    if (this.fine) this.drawPaving(ctx);
    ctx.fillStyle = COLOUR.shadow;
    const houses = this.houses.filter((h) => this.seen(h, 20));
    for (const h of houses) this.houseShape(ctx, h, 0.9, -0.9);
    for (const h of houses) this.drawHouse(ctx, h);
  }

  /** Joints between the paving stones. */
  drawPaving(ctx) {
    ctx.strokeStyle = 'rgba(120, 108, 82, 0.16)';
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    const far = this.reach + 60;
    for (const c of this.corners) {
      for (const [ax, ay, bx, by] of [[c.ux, c.uy, c.vx, c.vy], [c.vx, c.vy, c.ux, c.uy]]) {
        const line = (p, q, p1, q1) => { ctx.moveTo(c.x + ax * p + bx * q, c.y + ay * p + by * q); ctx.lineTo(c.x + ax * p1 + bx * q1, c.y + ay * p1 + by * q1); };
        for (let q = 1.25; q < PAVEMENT; q += 1.25) line(q, q, far, q);
        for (let p = 1.25; p < this.reach + 25; p += 1.25) line(p, 0, p, Math.min(p, PAVEMENT));
      }
    }
    ctx.stroke();
  }

  drawHouse(ctx, h) {
    const point = (a, b) => [h.x + h.ax * a * h.depth + h.bx * b * h.front, h.y + h.ay * a * h.depth + h.by * b * h.front];
    const area = (a0, a1, b0, b1, colour) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(...point(a0, b0)); ctx.lineTo(...point(a1, b0)); ctx.lineTo(...point(a1, b1)); ctx.lineTo(...point(a0, b1));
      ctx.fill();
    };
    const strokes = (colour, width, lines) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const [a0, b0, a1, b1] of lines) { ctx.moveTo(...point(a0, b0)); ctx.lineTo(...point(a1, b1)); }
      ctx.stroke();
    };
    area(0, 1, 0, 1, h.roof);
    const lit = h.bx - h.by < 0;                       // light comes from the north-west
    if (h.ridge) {
      // A pitched roof: one side in the light, sheets running down from the ridge.
      area(0, 1, lit ? 0 : 0.5, lit ? 0.5 : 1, 'rgba(255, 250, 230, 0.15)');
      area(0, 1, lit ? 0.5 : 0, lit ? 1 : 0.5, 'rgba(25, 20, 15, 0.13)');
      if (this.fine) strokes('rgba(30, 26, 20, 0.10)', 0.06, Array.from({ length: 11 }, (_, i) => [(i + 1) / 12, 0.02, (i + 1) / 12, 0.98]));
      strokes('rgba(255, 250, 235, 0.45)', 0.16, [[0, 0.5, 1, 0.5]]);
    } else {
      // A flat roof with a low wall, the stair house and sometimes plants.
      strokes('rgba(255, 252, 240, 0.40)', 0.22, [[0.01, 0.03, 0.99, 0.03], [0.99, 0.03, 0.99, 0.97], [0.99, 0.97, 0.01, 0.97], [0.01, 0.97, 0.01, 0.03]]);
      const a = 0.52 + h.place * 0.2;
      area(a + 0.03, a + 0.28, 0.34, 0.98, 'rgba(30, 26, 20, 0.22)');
      area(a, a + 0.25, 0.4, 0.97, 'rgba(255, 252, 240, 0.42)');
      if (h.awning > 0.6) {
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = i % 2 ? COLOUR.planting : COLOUR.plantingDark;
          ctx.beginPath(); ctx.arc(...point(0.08 + (i >> 1) * 0.075, 0.16 + (i % 2) * 0.13), 0.42, 0, 7); ctx.fill();
        }
      }
    }
    if (h.tank) this.drawTank(ctx, ...point(0.2 + h.place * 0.2, 0.72));
    if (h.street && h.awning < 0.75) {
      // An awning over the pavement in front of the shop.
      const out = -1.1 / h.depth, colour = COLOUR.awnings[Math.floor(h.awning * 8) % COLOUR.awnings.length];
      area(out - 0.03, 0, 0.1, 0.96, COLOUR.shadow);
      area(out, 0, 0.06, 0.94, colour);
      strokes('rgba(255, 255, 255, 0.35)', 0.16, [0.2, 0.4, 0.6, 0.8].map((b) => [out, b, 0, b]));
    }
  }

  /** The lying steel water tank found on most roofs. */
  drawTank(ctx, x, y) {
    ctx.fillStyle = COLOUR.shadow;
    ctx.fillRect(x - 0.55, y - 0.85, 1.7, 1);
    for (const [colour, y0, h] of [[COLOUR.steelDark, 0, 1], [COLOUR.steel, 0.18, 0.72], [COLOUR.steelLight, 0.5, 0.22]]) {
      ctx.fillStyle = colour;
      ctx.fillRect(x - 0.8, y - 0.5 + y0, 1.7, h);
    }
  }

  houseShape(ctx, h, dx, dy) {
    const x = h.x + dx, y = h.y + dy;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + h.ax * h.depth, y + h.ay * h.depth);
    ctx.lineTo(x + h.ax * h.depth + h.bx * h.front, y + h.ay * h.depth + h.by * h.front);
    ctx.lineTo(x + h.bx * h.front, y + h.by * h.front);
    ctx.fill();
  }

  drawRoads(ctx) {
    const arms = Object.values(this.junction.arms);
    const far = this.reach + 60;
    const radius = this.junction.curbRadius;
    // The same shape twice: first a little larger as the kerb, then the road.
    for (const [grow, colour] of [[0.3, COLOUR.kerb], [0, COLOUR.road]]) {
      ctx.fillStyle = colour;
      for (const arm of arms) {
        quad(ctx, arm, -1, far, -arm.kerbOut - grow, arm.kerbIn + grow);
        ctx.fill();
      }
      for (const c of this.corners) {
        const r = radius;
        const cx = c.x + (c.ux + c.vx) * r, cy = c.y + (c.uy + c.vy) * r;
        const from = Math.atan2(-c.vy, -c.vx);
        ctx.beginPath();
        ctx.moveTo(c.x - (c.ux + c.vx), c.y - (c.uy + c.vy));
        ctx.lineTo(c.x + c.ux * r - c.vx, c.y + c.uy * r - c.vy);
        ctx.lineTo(c.x + c.ux * r, c.y + c.uy * r);
        // Quarter circle from the side of one road to the side of the next.
        const steps = 14;
        const turn = Math.sign((-c.vx) * (-c.uy) - (-c.vy) * (-c.ux)) || 1;
        for (let i = 0; i <= steps; i++) {
          const a = from + turn * (i / steps) * Math.PI / 2;
          ctx.lineTo(cx + Math.cos(a) * (r - grow), cy + Math.sin(a) * (r - grow));
        }
        ctx.lineTo(c.x + c.vx * r - c.ux, c.y + c.vy * r - c.uy);
        ctx.fill();
      }
    }
  }

  drawWear(ctx) {
    const { laneWidth } = this.junction;
    const far = this.reach + 60;
    // Where most wheels go, the asphalt is darker.
    ctx.fillStyle = 'rgba(20, 22, 24, 0.07)';
    for (const arm of Object.values(this.junction.arms)) {
      for (let i = 0; i < arm.lanes.length; i++) { quad(ctx, arm, arm.stopDistance, far, arm.median / 2 + (i + 0.22) * laneWidth, arm.median / 2 + (i + 0.78) * laneWidth); ctx.fill(); }
      for (let i = 0; i < arm.lanesOut; i++) { quad(ctx, arm, arm.stopDistance, far, -arm.median / 2 - (i + 0.22) * laneWidth, -arm.median / 2 - (i + 0.78) * laneWidth); ctx.fill(); }
    }
    for (const w of this.wear) {
      if (w.hole) {
        const [x, y] = at(w.arm, w.out, w.right);
        ctx.fillStyle = '#43474a';
        ctx.beginPath(); ctx.arc(x, y, 0.42, 0, 7); ctx.fill();
        ctx.strokeStyle = '#6a6e71';
        ctx.lineWidth = 0.07;
        ctx.beginPath(); ctx.arc(x, y, 0.36, 0, 7); ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(25, 27, 30, 0.16)';
        quad(ctx, w.arm, w.out, w.out + w.length, w.right - w.width / 2, w.right + w.width / 2);
        ctx.fill();
      }
    }
  }

  drawLamps(ctx) {
    for (const l of this.lamps) {
      const dx = Math.sign(Math.round(l.lightX - l.x)), dy = Math.sign(Math.round(l.lightY - l.y));
      ctx.strokeStyle = COLOUR.lamp;
      ctx.lineWidth = 0.14;
      ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(l.x + dx * 0.55, l.y + dy * 0.55); ctx.stroke();
      ctx.fillStyle = COLOUR.lamp;
      ctx.beginPath(); ctx.arc(l.x, l.y, 0.2, 0, 7); ctx.fill();
    }
  }

  drawMarkings(ctx, arm) {
    const { laneWidth } = this.junction;
    const stop = arm.stopDistance;
    const far = this.reach + 60;
    ctx.lineCap = 'butt';

    // Between the two directions.
    if (arm.median >= 0.8) {
      ctx.fillStyle = COLOUR.kerb;
      quad(ctx, arm, stop + 1, far, -arm.median / 2, arm.median / 2);
      ctx.fill();
      ctx.fillStyle = COLOUR.planting;
      quad(ctx, arm, stop + 1.4, far, -arm.median / 2 + 0.2, arm.median / 2 - 0.2);
      ctx.fill();
      ctx.fillStyle = COLOUR.plantingDark;
      const bush = Math.min(0.55, arm.median / 2 - 0.25);
      for (let out = stop + 2.4; out < far; out += 2.1) { ctx.beginPath(); ctx.arc(...at(arm, out, 0), bush, 0, 7); ctx.fill(); }
    } else {
      ctx.strokeStyle = COLOUR.yellow;
      ctx.lineWidth = 0.14;
      for (const side of [-0.14, 0.14]) line(ctx, arm, stop, far, side);
    }

    // Lanes. The last stretch before the stop line may not be crossed.
    ctx.strokeStyle = COLOUR.line;
    ctx.lineWidth = 0.15;
    for (let i = 1; i < arm.lanes.length; i++) {
      const right = arm.median / 2 + i * laneWidth;
      line(ctx, arm, stop, stop + 28, right);
      ctx.setLineDash([3, 4]);
      line(ctx, arm, stop + 32, far, right);
      ctx.setLineDash([]);
    }
    ctx.setLineDash([3, 4]);
    for (let i = 1; i < arm.lanesOut; i++) line(ctx, arm, stop + 2, far, -arm.median / 2 - i * laneWidth);
    ctx.setLineDash([]);

    // Stop line and zebra crossing.
    ctx.fillStyle = COLOUR.line;
    quad(ctx, arm, stop - 0.45, stop, arm.median / 2, arm.kerbIn - 0.15);
    ctx.fill();
    const from = arm.kerbLine + 2.4;
    const to = Math.min(from + 4, stop - 1.4);
    if (to - from > 1.5) {
      for (let right = -arm.kerbOut + 0.4; right < arm.kerbIn - 0.5; right += 1) {
        quad(ctx, arm, from, to, right, right + 0.5);
        ctx.fill();
      }
    }

    arm.lanes.forEach((use, i) => {
      for (const out of [stop + 7, stop + 40]) this.drawArrow(ctx, arm, out, arm.median / 2 + (i + 0.5) * laneWidth, use.split('+'));
    });
  }

  drawArrow(ctx, arm, out, right, turns) {
    ctx.save();
    const [x, y] = at(arm, out, right);
    ctx.translate(x, y);
    ctx.rotate(arm.outward + Math.PI);                 // now +x is the driving direction
    ctx.strokeStyle = COLOUR.line;
    ctx.fillStyle = COLOUR.line;
    ctx.lineWidth = 0.18;
    ctx.beginPath(); ctx.moveTo(-1.8, 0); ctx.lineTo(0.2, 0); ctx.stroke();
    const head = (px, py, angle) => {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle);
      ctx.beginPath(); ctx.moveTo(1.1, 0); ctx.lineTo(0, 0.42); ctx.lineTo(0, -0.42); ctx.fill();
      ctx.restore();
    };
    for (const turn of turns) {
      if (turn === 'through') {
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(1.1, 0); ctx.stroke();
        head(1, 0, 0);
      } else {
        const side = turn === 'left' ? 1 : -1;
        ctx.beginPath(); ctx.moveTo(-0.3, 0); ctx.quadraticCurveTo(0.3, 0, 0.3, 0.55 * side); ctx.stroke();
        head(0.3, 0.45 * side, side * Math.PI / 2);
      }
    }
    ctx.restore();
  }

  drawTrees(ctx) {
    const disc = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
    ctx.fillStyle = COLOUR.shadow;
    const trees = this.trees.filter((t) => this.seen(t, 4));
    for (const t of trees) disc(t.x + 0.6, t.y - 0.6, t.r * 0.95);
    for (const t of trees) {
      const [base, other] = t.tone < 0.5 ? [COLOUR.plantingDark, COLOUR.planting] : ['#577347', COLOUR.plantingDark];
      ctx.fillStyle = base;
      disc(t.x, t.y, t.r * 0.86);
      for (const l of this.fine ? t.leaves : []) {
        ctx.fillStyle = l.light < 0.5 ? base : other;
        disc(t.x + Math.cos(l.a) * l.far * t.r, t.y + Math.sin(l.a) * l.far * t.r, Math.min(l.r, 1 - l.far) * t.r);
      }
      ctx.fillStyle = 'rgba(255, 255, 220, 0.17)';
      disc(t.x - t.r * 0.28, t.y + t.r * 0.28, t.r * 0.42);
    }
  }
}

export { at as pointOnArm };
