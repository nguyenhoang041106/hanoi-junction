// Moving and zooming the map. All pictures share one camera, so two designs
// always show the same place.

export const pixels = () => window.devicePixelRatio || 1;

export class MapView {
  constructor() {
    this.camera = { x: 0, y: 0, scale: 10 };
    this.reach = 200;                          // metres from the middle that the map may be moved
  }

  /** Fits the canvas to its place on the page. */
  fit(canvas) {
    const box = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(box.width * pixels())), height = Math.max(1, Math.round(box.height * pixels()));
    if (canvas.width === width && canvas.height === height) return 1;
    const factor = canvas.fitted ? Math.sqrt((width * height) / (canvas.width * canvas.height)) : 1;
    canvas.width = width;
    canvas.height = height;
    canvas.fitted = true;
    return factor;
  }

  /** Shows the junction and the first queue of every road. */
  home(canvas) {
    this.fit(canvas);
    const { width, height } = canvas;
    this.camera = { x: 0, y: 0, scale: width < height ? Math.max(width / 110, height / 170) : Math.max(width / 130, height / 100) };
  }

  zoom(canvas, factor, x, y) {
    const c = this.camera;
    const scale = Math.min(60 * pixels(), Math.max(canvas.width / 420, c.scale * factor));
    const wx = c.x + (x - canvas.width / 2) / c.scale, wy = c.y - (y - canvas.height / 2) / c.scale;
    this.camera = { x: wx - (x - canvas.width / 2) / scale, y: wy + (y - canvas.height / 2) / scale, scale };
  }

  move(dx, dy) {
    const c = this.camera;
    const keep = (v) => Math.min(this.reach, Math.max(-this.reach, v));
    this.camera = { x: keep(c.x - dx / c.scale), y: keep(c.y + dy / c.scale), scale: c.scale };
  }

  /** One finger or the mouse moves the map, two fingers or the wheel zoom it. */
  listen(canvas) {
    const fingers = new Map();
    canvas.addEventListener('pointerdown', (e) => {
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
      if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      const before = fingers.get(e.pointerId);
      if (!before) return;
      const p = pixels();
      if (fingers.size === 2) {
        const other = [...fingers].find(([id]) => id !== e.pointerId)[1];
        const box = canvas.getBoundingClientRect();
        const was = Math.hypot(before[0] - other[0], before[1] - other[1]);
        const is = Math.hypot(e.clientX - other[0], e.clientY - other[1]);
        if (was > 5) this.zoom(canvas, is / was, ((e.clientX + other[0]) / 2 - box.left) * p, ((e.clientY + other[1]) / 2 - box.top) * p);
      } else {
        this.move((e.clientX - before[0]) * p, (e.clientY - before[1]) * p);
      }
      fingers.set(e.pointerId, [e.clientX, e.clientY]);
    });
    for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, (e) => fingers.delete(e.pointerId));
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const box = canvas.getBoundingClientRect();
      this.zoom(canvas, Math.exp(-e.deltaY * 0.0015), (e.clientX - box.left) * pixels(), (e.clientY - box.top) * pixels());
    }, { passive: false });
    canvas.addEventListener('keydown', (e) => {
      const push = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
      if (push) this.move(push[0] * pixels(), push[1] * pixels());
      else if (e.key === '+' || e.key === '=') this.zoom(canvas, 1.2, canvas.width / 2, canvas.height / 2);
      else if (e.key === '-') this.zoom(canvas, 1 / 1.2, canvas.width / 2, canvas.height / 2);
      else return;
      e.preventDefault();
    });
  }
}
