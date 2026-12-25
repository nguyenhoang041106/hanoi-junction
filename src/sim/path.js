// A path is a reference line made of a straight, an optional quarter circle
// and another straight. A vehicle's place on it is (s, d): s is the distance
// along the line, d is the offset to the left of it (negative is to the right).

const QUARTER = Math.PI / 2;

export class Path {
  /**
   * @param {object} o
   * @param {number} o.x start point
   * @param {number} o.y start point
   * @param {number} o.heading start direction in radians
   * @param {number} o.lead length of the first straight
   * @param {'left'|'right'|null} [o.turn] direction of the quarter circle
   * @param {number} [o.radius] radius of the quarter circle
   * @param {number} [o.tail] length of the last straight
   */
  constructor({ x, y, heading, lead, turn = null, radius = 0, tail = 0 }) {
    this.turn = turn;
    this.sign = turn === 'left' ? 1 : turn === 'right' ? -1 : 0;
    this.radius = radius;
    this.arcStart = turn ? lead : Infinity;
    this.arcEnd = turn ? lead + radius * QUARTER : Infinity;
    this.length = turn ? this.arcEnd + tail : lead + tail;

    this.x0 = x; this.y0 = y;
    this.h0 = heading;
    this.tx0 = Math.cos(heading); this.ty0 = Math.sin(heading);
    if (turn) {
      const ax = x + this.tx0 * lead;
      const ay = y + this.ty0 * lead;
      // Centre of the circle: one radius to the inside of the bend.
      this.cx = ax - this.ty0 * radius * this.sign;
      this.cy = ay + this.tx0 * radius * this.sign;
      this.h1 = heading + this.sign * QUARTER;
      this.tx1 = Math.cos(this.h1); this.ty1 = Math.sin(this.h1);
      // End of the circle, where the last straight starts.
      this.x1 = this.cx + this.ty1 * radius * this.sign;
      this.y1 = this.cy - this.tx1 * radius * this.sign;
    }
  }

  /** Position and direction of the point (s, d). Writes into `out` if given. */
  poseAt(s, d, out = {}) {
    if (s <= this.arcStart) {
      out.x = this.x0 + this.tx0 * s - this.ty0 * d;
      out.y = this.y0 + this.ty0 * s + this.tx0 * d;
      out.heading = this.h0;
    } else if (s < this.arcEnd) {
      const h = this.h0 + this.sign * (s - this.arcStart) / this.radius;
      const r = this.radius - this.sign * d;
      out.x = this.cx + Math.sin(h) * r * this.sign;
      out.y = this.cy - Math.cos(h) * r * this.sign;
      out.heading = h;
    } else {
      const t = s - this.arcEnd;
      out.x = this.x1 + this.tx1 * t - this.ty1 * d;
      out.y = this.y1 + this.ty1 * t + this.tx1 * d;
      out.heading = this.h1;
    }
    return out;
  }

  /**
   * Centre and direction of a vehicle of this length. The front and the back
   * of a long vehicle both stay on the path, so in a bend its middle cuts the
   * corner and its tail does not swing out.
   */
  bodyAt(s, d, length, out = {}) {
    const half = length / 2;
    if (length < 3 || s + half <= this.arcStart || s - half >= this.arcEnd) return this.poseAt(s, d, out);
    const reach = half / this.stretch(s, d);
    this.poseAt(s + reach, d, out);
    const fx = out.x, fy = out.y;
    this.poseAt(s - reach, d, out);
    out.heading = Math.atan2(fy - out.y, fx - out.x);
    out.x = (out.x + fx) / 2;
    out.y = (out.y + fy) / 2;
    return out;
  }

  /** The (s, d) of a point in the plane, and the path's direction there. */
  project(x, y, out = {}) {
    const rx = x - this.x0, ry = y - this.y0;
    const along = rx * this.tx0 + ry * this.ty0;
    if (along <= this.arcStart) {
      out.s = along;
      out.d = -rx * this.ty0 + ry * this.tx0;
      out.heading = this.h0;
      return out;
    }
    const ex = x - this.x1, ey = y - this.y1;
    const past = ex * this.tx1 + ey * this.ty1;
    if (past >= 0) {
      out.s = this.arcEnd + past;
      out.d = -ex * this.ty1 + ey * this.tx1;
      out.heading = this.h1;
      return out;
    }
    const qx = x - this.cx, qy = y - this.cy;
    // Angle travelled round the circle, measured from the start of the bend.
    const forward = qx * this.tx0 + qy * this.ty0;
    const outward = (qx * this.ty0 - qy * this.tx0) * this.sign;
    const angle = Math.atan2(forward, outward);
    out.s = this.arcStart + angle * this.radius;
    out.d = this.sign * (this.radius - Math.hypot(qx, qy));
    out.heading = this.h0 + this.sign * angle;
    return out;
  }

  /** Metres really travelled at offset d for each metre of the reference line. */
  stretch(s, d) {
    if (s <= this.arcStart || s >= this.arcEnd) return 1;
    return (this.radius - this.sign * d) / this.radius;
  }
}
