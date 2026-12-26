// Puts the scene, the vehicles and the traffic lights on a canvas.

import { Scene, pointOnArm } from './scene.js';
import { drawVehicle } from './vehicle-art.js';

const LIGHT = { green: '#35c46a', yellow: '#f2b632', red: '#e5483b' };
const PLATE = '#1b4b96';                       // the blue of Hanoi street name plates
export const FONT = 'Bahnschrift, "Segoe UI", "Helvetica Neue", Arial, "Liberation Sans", sans-serif';

export class Painter {
  /** @param makeCanvas creates an off-screen canvas of a given size */
  constructor(junction, makeCanvas) {
    this.makeCanvas = makeCanvas;
    this.camera = { x: 0, y: 0, scale: 10 };
    this.setJunction(junction);
  }

  setJunction(junction) {
    this.junction = junction;
    this.scene = new Scene(junction);
    this.backdropKey = '';
  }

  place(ctx, width, height) {
    const { x, y, scale } = this.camera;
    ctx.setTransform(scale, 0, 0, -scale, width / 2 - x * scale, height / 2 + y * scale);
  }

  toScreen(x, y, width, height) {
    const c = this.camera;
    return [width / 2 + (x - c.x) * c.scale, height / 2 - (y - c.y) * c.scale];
  }

  /**
   * @param part how far the picture is between the last two steps, 0 to 1
   * @param pixels device pixels for each CSS pixel, for text sizes
   */
  draw(ctx, width, height, sim, part, pixels = 1) {
    const c = this.camera;
    const key = [width, height, c.x, c.y, c.scale].join();
    if (key !== this.backdropKey) {
      // The fixed scene is only drawn again when the view changes.
      if (!this.backdrop || this.backdrop.width !== width || this.backdrop.height !== height) this.backdrop = this.makeCanvas(width, height);
      const b = this.backdrop.getContext('2d');
      this.place(b, width, height);
      this.scene.draw(b);
      this.backdropKey = key;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.backdrop, 0, 0);
    this.place(ctx, width, height);

    const halfW = width / 2 / c.scale + 8, halfH = height / 2 / c.scale + 8;
    for (const v of sim.vehicles) {
      const x = v.lastX === undefined ? v.x : v.lastX + (v.x - v.lastX) * part;
      const y = v.lastY === undefined ? v.y : v.lastY + (v.y - v.lastY) * part;
      if (Math.abs(x - c.x) > halfW || Math.abs(y - c.y) > halfH) continue;
      const turn = v.lastHeading === undefined ? 0 : v.heading - v.lastHeading;
      const h = v.heading - Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - part);
      drawVehicle(ctx, v, x, y, h, c.scale / pixels, sim.time);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.drawLights(ctx, width, height, sim, pixels);
    this.drawPlates(ctx, width, height, pixels);
  }

  /** Lights with the seconds left, as on many Hanoi junctions. */
  drawLights(ctx, width, height, sim, pixels) {
    const size = Math.min(26, Math.max(12, this.camera.scale / pixels * 1.7)) * pixels;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const arm of Object.values(this.junction.arms)) {
      const groups = [];
      for (const turn of ['left', 'through', 'right']) {
        const m = `${arm.id}.${turn}`;
        if (!this.junction.movements[m]) continue;
        const state = sim.signal.stateOf(m, sim.time);
        if (state !== 'free') groups.push({ turn, state, left: sim.signal.secondsToChange(m, sim.time) });
      }
      const [px, py] = this.toScreen(...pointOnArm(arm, arm.stopDistance + 1.5, arm.kerbIn + 2.4), width, height);
      groups.forEach((g, i) => {
        const x = px + (i - (groups.length - 1) / 2) * size * 1.25, y = py;
        ctx.fillStyle = '#16191b';
        ctx.fillRect(x - size * 0.6, y - size * 0.62, size * 1.2, size * 2.05);
        ctx.fillStyle = LIGHT[g.state];
        ctx.beginPath(); ctx.arc(x, y, size * 0.46, 0, 7); ctx.fill();
        this.arrow(ctx, x, y, size * 0.27, arm.outward + Math.PI + ({ left: Math.PI / 2, right: -Math.PI / 2 }[g.turn] ?? 0));
        ctx.fillStyle = LIGHT[g.state];
        ctx.font = `600 ${Math.round(size * 0.68)}px ${FONT}`;
        ctx.fillText(String(Math.ceil(g.left)), x, y + size * 0.98);
      });
    }
  }

  arrow(ctx, x, y, r, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-angle);
    ctx.strokeStyle = '#16191b';
    ctx.lineWidth = r * 0.42;
    ctx.beginPath();
    ctx.moveTo(-r, 0); ctx.lineTo(r * 0.9, 0);
    ctx.moveTo(r * 0.15, -r * 0.75); ctx.lineTo(r, 0); ctx.lineTo(r * 0.15, r * 0.75);
    ctx.stroke();
    ctx.restore();
  }

  drawPlates(ctx, width, height, pixels) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${12 * pixels}px ${FONT}`;
    for (const arm of Object.values(this.junction.arms)) {
      const text = arm.street.toUpperCase();
      const [x, y] = this.toScreen(...pointOnArm(arm, arm.stopDistance + 22, -arm.kerbOut - 5), width, height);
      const w = ctx.measureText(text).width + 16 * pixels, h = 22 * pixels;
      if (x < -w || x > width + w || y < -h || y > height + h) continue;
      ctx.fillStyle = PLATE;
      ctx.fillRect(x - w / 2, y - h / 2, w, h);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2 * pixels;
      ctx.strokeRect(x - w / 2 + 2 * pixels, y - h / 2 + 2 * pixels, w - 4 * pixels, h - 4 * pixels);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, x, y + pixels);
    }
  }
}
