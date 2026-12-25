// Finds nearby vehicles without looking at every one: the ground is split
// into square cells, and only the cells around a point are searched.

export class Grid {
  constructor(reach, cell = 6) {
    this.cell = cell;
    this.reach = reach;
    this.size = Math.ceil((2 * reach) / cell) + 1;
    this.heads = new Int32Array(this.size * this.size);
    this.nextInCell = new Int32Array(1024);
    this.items = [];
  }

  index(c) {
    return Math.min(this.size - 1, Math.max(0, Math.floor((c + this.reach) / this.cell)));
  }

  rebuild(items) {
    this.items = items;
    this.heads.fill(-1);
    if (this.nextInCell.length < items.length) this.nextInCell = new Int32Array(items.length * 2);
    for (let i = items.length - 1; i >= 0; i--) {
      const at = this.index(items[i].y) * this.size + this.index(items[i].x);
      this.nextInCell[i] = this.heads[at];
      this.heads[at] = i;
    }
  }

  /** Fills `out` with the items whose cell touches the square around (x, y). */
  near(x, y, radius, out) {
    out.length = 0;
    const x0 = this.index(x - radius), x1 = this.index(x + radius);
    const y0 = this.index(y - radius), y1 = this.index(y + radius);
    for (let gy = y0; gy <= y1; gy++) {
      for (let gx = x0; gx <= x1; gx++) {
        for (let i = this.heads[gy * this.size + gx]; i >= 0; i = this.nextInCell[i]) out.push(this.items[i]);
      }
    }
    return out;
  }
}
