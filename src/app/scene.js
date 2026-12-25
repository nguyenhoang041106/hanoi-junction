// Draws everything that does not move: ground, houses, trees, roads and road
// markings. All drawing is in metres, x to the east and y to the north; the
// caller sets the canvas scale.

import { randomStream } from '../sim/rng.js';

const COLOUR = {
  ground: '#c9c4b4', pavement: '#ddd6c6', kerb: '#f2ecdd', road: '#54585c', roadEdge: '#4b4f53',
  line: '#eeeae0', yellow: '#e3b23c', planting: '#7d9a63', plantingDark: '#648050',
  roofs: ['#b4634a', '#a6533d', '#c17a57', '#8f9a9b', '#a9aca6', '#6d8ea3', '#7f9f8c', '#cfc3aa', '#bdb49f', '#d9cfb8'],
  tank: '#e9edf0', shadow: 'rgba(40, 38, 30, 0.22)',
};
const PAVEMENT = 4;      // metres of pavement beside each road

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
      const start = PAVEMENT + 1;
      const limit = this.reach + 20;
      for (let row = start, n = 0; row < limit; n++) {
        const depth = 11 + rnd() * 5;
        for (let along = row < 14 ? start + (n ? 0 : 0) : start; along < limit;) {
          const front = 4 + rnd() * 3.2;
          if (rnd() > 0.05) {
            houses.push({
              x: c.x + c.ux * row + c.vx * along, y: c.y + c.uy * row + c.vy * along,
              ax: c.ux, ay: c.uy, bx: c.vx, by: c.vy, depth: depth - 0.4, front: front - 0.25,
              roof: COLOUR.roofs[Math.floor(rnd() * COLOUR.roofs.length)],
              tank: rnd() < 0.45, ridge: rnd() < 0.5, place: rnd(),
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
      for (const side of [arm.kerbIn + 1.6, -arm.kerbOut - 1.6]) {
        for (let out = arm.stopDistance + 9; out < this.reach + 15; out += 8 + rnd() * 5) {
          const [x, y] = at(arm, out, side + (rnd() - 0.5) * 0.5);
          trees.push({ x, y, r: 1.5 + rnd() * 1.1, tone: rnd() });
        }
      }
    }
    return trees;
  }

  draw(ctx) {
    const far = this.reach + 60;
    ctx.fillStyle = COLOUR.ground;
    ctx.fillRect(-far, -far, 2 * far, 2 * far);
    this.drawBlocks(ctx);
    this.drawRoads(ctx);
    for (const arm of Object.values(this.junction.arms)) this.drawMarkings(ctx, arm);
    this.drawTrees(ctx);
  }

  drawBlocks(ctx) {
    const far = this.reach + 60;
    for (const c of this.corners) {
      ctx.fillStyle = COLOUR.pavement;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + c.ux * far, c.y + c.uy * far);
      ctx.lineTo(c.x + c.ux * far + c.vx * (PAVEMENT + 1), c.y + c.uy * far + c.vy * (PAVEMENT + 1));
      ctx.lineTo(c.x + (c.ux + c.vx) * (PAVEMENT + 1), c.y + (c.uy + c.vy) * (PAVEMENT + 1));
      ctx.lineTo(c.x + c.vx * far + c.ux * (PAVEMENT + 1), c.y + c.vy * far + c.uy * (PAVEMENT + 1));
      ctx.lineTo(c.x + c.vx * far, c.y + c.vy * far);
      ctx.fill();
    }
    ctx.fillStyle = COLOUR.shadow;
    for (const h of this.houses) this.houseShape(ctx, h, 0.9, -0.9);
    for (const h of this.houses) {
      ctx.fillStyle = h.roof;
      this.houseShape(ctx, h, 0, 0);
      const point = (a, b) => [h.x + h.ax * a * h.depth + h.bx * b * h.front, h.y + h.ay * a * h.depth + h.by * b * h.front];
      ctx.strokeStyle = 'rgba(30, 26, 20, 0.28)';
      ctx.lineWidth = 0.12;
      ctx.beginPath();
      if (h.ridge) { ctx.moveTo(...point(0.03, 0.5)); ctx.lineTo(...point(0.97, 0.5)); }
      else { ctx.moveTo(...point(0.6 + h.place * 0.2, 0.05)); ctx.lineTo(...point(0.6 + h.place * 0.2, 0.95)); }
      ctx.stroke();
      if (h.tank) {
        // The steel water tank found on most roofs.
        const [x, y] = point(0.15 + h.place * 0.3, 0.72);
        ctx.fillStyle = COLOUR.shadow;
        ctx.fillRect(x - 0.4, y - 0.7, 1.3, 0.9);
        ctx.fillStyle = COLOUR.tank;
        ctx.fillRect(x - 0.6, y - 0.45, 1.3, 0.9);
      }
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
    ctx.fillStyle = COLOUR.shadow;
    for (const t of this.trees) { ctx.beginPath(); ctx.arc(t.x + 0.6, t.y - 0.6, t.r, 0, 7); ctx.fill(); }
    for (const t of this.trees) {
      ctx.fillStyle = t.tone < 0.5 ? COLOUR.planting : COLOUR.plantingDark;
      ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 230, 0.16)';
      ctx.beginPath(); ctx.arc(t.x - t.r * 0.25, t.y + t.r * 0.25, t.r * 0.55, 0, 7); ctx.fill();
    }
  }
}

export { at as pointOnArm };
