// Puts the scene, the vehicles and the traffic lights on a canvas.

import { Scene, pointOnArm, COLOUR } from './scene.js';
import { drawVehicle, drawLamps } from './vehicle-art.js';

const LIGHT = { green: '#35c46a', yellow: '#f2b632', red: '#e5483b' };
const NIGHT = { dark: '#39426b', lamp: [255, 190, 112], head: [255, 236, 190], coarse: 4, lampReach: 15, beam: 15 };
const PLATE = '#1b4b96';                       // the blue of Hanoi street name plates
export const FONT = 'Bahnschrift, "Segoe UI", "Helvetica Neue", Arial, "Liberation Sans", sans-serif';

export class Painter {
  /** @param makeCanvas creates an off-screen canvas of a given size */
  constructor(junction, makeCanvas) {
    this.makeCanvas = makeCanvas;
    this.camera = { x: 0, y: 0, scale: 10 };
    this.night = false;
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
      // The scene ends somewhere: beyond it there is plain ground, not the picture before.
      b.setTransform(1, 0, 0, 1, 0, 0);
      b.fillStyle = COLOUR.ground;
      b.fillRect(0, 0, width, height);
      this.place(b, width, height);
      this.scene.draw(b, { x: c.x, y: c.y, halfWidth: width / 2 / c.scale, halfHeight: height / 2 / c.scale, detail: c.scale / pixels });
      this.backdropKey = key;
      this.glow = null;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.backdrop, 0, 0);
    this.place(ctx, width, height);

    const seen = [];
    const halfW = width / 2 / c.scale + 8, halfH = height / 2 / c.scale + 8;
    for (const v of sim.vehicles) {
      const x = v.lastX === undefined ? v.x : v.lastX + (v.x - v.lastX) * part;
      const y = v.lastY === undefined ? v.y : v.lastY + (v.y - v.lastY) * part;
      if (Math.abs(x - c.x) > halfW || Math.abs(y - c.y) > halfH) continue;
      const turn = v.lastHeading === undefined ? 0 : v.heading - v.lastHeading;
      const h = v.heading - Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - part);
      drawVehicle(ctx, v, x, y, h, c.scale / pixels, sim.time);
      seen.push([v, x, y, h]);
    }
    if (this.night) this.darken(ctx, width, height, seen);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.drawLights(ctx, width, height, sim, pixels);
    this.drawPlates(ctx, width, height, pixels);
  }

  /**
   * The night: a small picture of how much light falls where, first the lamps,
   * then the headlights, laid over the day picture by multiplying.
   */
  darken(ctx, width, height, seen) {
    const c = this.camera, small = 1 / NIGHT.coarse;
    const w = Math.ceil(width * small), h = Math.ceil(height * small);
    const place = (g) => g.setTransform(c.scale * small, 0, 0, -c.scale * small, (width / 2 - c.x * c.scale) * small, (height / 2 + c.y * c.scale) * small);
    if (!this.glow) {
      // The street lamps stay where they are until the view changes.
      this.glow = this.makeCanvas(w, h);
      this.light = this.makeCanvas(w, h);
      const g = this.glow.getContext('2d');
      g.fillStyle = NIGHT.dark;
      g.fillRect(0, 0, w, h);
      place(g);
      g.globalCompositeOperation = 'lighter';
      for (const { lightX, lightY } of this.scene.lamps) {
        const round = g.createRadialGradient(lightX, lightY, 0, lightX, lightY, NIGHT.lampReach);
        const [r, gr, b] = NIGHT.lamp;
        for (const [at, strength] of [[0, 0.62], [0.35, 0.36], [0.7, 0.1], [1, 0]]) round.addColorStop(at, `rgba(${r}, ${gr}, ${b}, ${strength})`);
        g.fillStyle = round;
        g.fillRect(lightX - NIGHT.lampReach, lightY - NIGHT.lampReach, 2 * NIGHT.lampReach, 2 * NIGHT.lampReach);
      }
    }
    this.beam ??= this.makeBeam();
    const g = this.light.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.drawImage(this.glow, 0, 0);
    place(g);
    g.globalCompositeOperation = 'lighter';
    for (const [v, x, y, heading] of seen) {
      const size = v.type === 'motorbike' ? 0.75 : 1;
      g.save();
      g.translate(x, y);
      g.rotate(heading);
      g.drawImage(this.beam, v.length / 2 - 0.3, -NIGHT.beam * size / 2, NIGHT.beam * size, NIGHT.beam * size);
      g.restore();
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(this.light, 0, 0, w * NIGHT.coarse, h * NIGHT.coarse);
    ctx.restore();
    for (const [v, x, y, heading] of seen) drawLamps(ctx, v, x, y, heading);
  }

  /** The light of one vehicle, pointing right, as a picture that is used for all of them. */
  makeBeam() {
    const n = 64, canvas = this.makeCanvas(n, n), g = canvas.getContext('2d');
    const image = g.createImageData(n, n);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) / n, y = (j + 0.5) / n - 0.5;
        const spread = 0.045 + x * 0.17;
        const strength = Math.min(1, x * 9) * (1 - x) ** 1.4 * Math.exp(-((y / spread) ** 2)) * 0.55;
        image.data.set([...NIGHT.head, Math.round(255 * strength)], 4 * (j * n + i));
      }
    }
    g.putImageData(image, 0, 0);
    return canvas;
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
        if (g.left === null) return;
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
