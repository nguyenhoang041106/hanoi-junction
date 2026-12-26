// Draws one vehicle seen from above, in metres, driving towards +x.

const BIKE = ['#b3282d', '#1f2a33', '#e8e6df', '#2c5f8a', '#7c868c', '#3a3a3c', '#8a1f2b', '#4a7a6a'];
const SHIRT = ['#e7dcc4', '#3f6b8c', '#b9463c', '#2f3a40', '#7a9a5b', '#d8a23a', '#8b6f9c', '#f0efe9', '#4d8a86', '#c97f8e'];
const HELMET = ['#f4f4f0', '#d9433b', '#2d5fa6', '#22262a', '#e6b93a', '#7f8a90', '#e58fa0'];
const CAR = ['#f1f1ee', '#e4e4e0', '#24282c', '#8d9499', '#b7bcbf', '#8e2323', '#2b4a6f', '#59626a', '#cbb893'];
const GLASS = '#2a343b';

const pick = (list, id, step) => list[(id * step + (id >> 3)) % list.length];

function box(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.fill();
}

function disc(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }

/** The motorbike without anybody on it. */
function bike(ctx, v) {
  ctx.fillStyle = '#1d2023';
  ctx.fillRect(-0.95, -0.07, 1.9, 0.14);                               // wheels
  ctx.fillStyle = pick(BIKE, v.id, 5);
  box(ctx, -0.72, -0.17, 1.3, 0.34, 0.12);
  ctx.strokeStyle = '#2a2d30';
  ctx.lineWidth = 0.07;
  ctx.beginPath(); ctx.moveTo(0.42, -0.36); ctx.lineTo(0.5, 0); ctx.lineTo(0.42, 0.36); ctx.stroke();
}

function motorbike(ctx, v) {
  bike(ctx, v);
  const rider = (x, k) => {
    ctx.fillStyle = pick(SHIRT, v.id + k, 7);
    ctx.beginPath(); ctx.ellipse(x, 0, 0.19, 0.3, 0, 0, 7); ctx.fill();
    ctx.fillStyle = pick(HELMET, v.id + k, 3);
    disc(ctx, x + 0.06, 0, 0.16);
  };
  if (v.id % 10 < 3) rider(-0.42, 11);                                 // some carry a passenger
  else if (v.id % 10 === 9) {                                          // or goods
    ctx.fillStyle = pick(['#2f8f5b', '#d9832b', '#b08d5b'], v.id, 1);
    box(ctx, -0.86, -0.27, 0.54, 0.54, 0.05);
  }
  rider(-0.03, 0);
}

function car(ctx, v) {
  const L = v.length, W = v.width;
  ctx.fillStyle = pick(CAR, v.id, 5);
  box(ctx, -L / 2, -W / 2, L, W, 0.42);
  ctx.fillStyle = GLASS;
  box(ctx, -L * 0.36, -W * 0.41, L * 0.62, W * 0.82, 0.3);
  ctx.fillStyle = pick(CAR, v.id, 5);
  box(ctx, -L * 0.25, -W * 0.38, L * 0.36, W * 0.76, 0.18);
  ctx.fillStyle = '#fff7d8';
  ctx.fillRect(L / 2 - 0.22, W * 0.24, 0.16, 0.36);
  ctx.fillRect(L / 2 - 0.22, -W * 0.24 - 0.36, 0.16, 0.36);
}

function bus(ctx, v) {
  const L = v.length, W = v.width;
  ctx.fillStyle = '#e2ad2f';
  box(ctx, -L / 2, -W / 2, L, W, 0.3);
  ctx.fillStyle = '#b5342b';
  ctx.fillRect(-L / 2 + 0.3, -W / 2, L - 1.6, 0.32);
  ctx.fillRect(-L / 2 + 0.3, W / 2 - 0.32, L - 1.6, 0.32);
  ctx.fillStyle = GLASS;
  box(ctx, L / 2 - 0.75, -W * 0.43, 0.55, W * 0.86, 0.15);
  ctx.fillStyle = '#f3efe2';
  box(ctx, -L * 0.3, -W * 0.26, 2.2, W * 0.52, 0.15);
  box(ctx, L * 0.1, -W * 0.26, 1.6, W * 0.52, 0.15);
}

function truck(ctx, v) {
  const L = v.length, W = v.width;
  ctx.fillStyle = '#3d6e8f';
  box(ctx, L / 2 - 1.8, -W * 0.46, 1.8, W * 0.92, 0.22);
  ctx.fillStyle = GLASS;
  box(ctx, L / 2 - 0.7, -W * 0.4, 0.4, W * 0.8, 0.12);
  ctx.fillStyle = '#cfd3cd';
  ctx.fillRect(-L / 2, -W / 2, L - 2, W);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.lineWidth = 0.08;
  for (let x = -L / 2 + 1; x < L / 2 - 2; x += 1) { ctx.beginPath(); ctx.moveTo(x, -W / 2); ctx.lineTo(x, W / 2); ctx.stroke(); }
}

const ART = { motorbike, car, bus, truck };

/** `scale` is pixels a metre, `time` in seconds drives the indicators. */
export function drawVehicle(ctx, v, x, y, heading, scale, time) {
  ctx.save();
  ctx.translate(x + 0.18, y - 0.18);
  ctx.rotate(heading);
  if (scale > 5) {
    ctx.fillStyle = 'rgba(15, 18, 20, 0.28)';
    ctx.fillRect(-v.length / 2, -v.width / 2, v.length, v.width);
  }
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  if (scale < 4 && v.type === 'motorbike') {
    ctx.fillStyle = pick(SHIRT, v.id, 7);
    ctx.fillRect(-0.95, -0.35, 1.9, 0.7);
    ctx.restore();
    return;
  }
  ART[v.type](ctx, v);
  const back = -v.length / 2 + 0.05, side = v.type === 'motorbike' ? 0 : v.width / 2 - 0.4;
  if (v.nextA < -0.5 || v.v < 0.3) {
    ctx.fillStyle = '#ff4a3d';
    if (side) { ctx.fillRect(back, side - 0.1, 0.16, 0.42); ctx.fillRect(back, -side - 0.32, 0.16, 0.42); }
    else ctx.fillRect(back, -0.12, 0.14, 0.24);
  }
  const m = v.movement;
  if (m.turn !== 'through' && v.s < m.exitS && v.s > m.stopS - 60 && (time * 1.5 + v.place) % 1 < 0.5) {
    ctx.fillStyle = '#ffa51f';
    const w = (m.turn === 'left' ? 1 : -1) * (v.width / 2 - 0.12);
    disc(ctx, v.length / 2 - 0.25, w, v.type === 'motorbike' ? 0.1 : 0.17);
    disc(ctx, -v.length / 2 + 0.2, w, v.type === 'motorbike' ? 0.1 : 0.17);
  }
  ctx.restore();
}

export function drawParked(ctx, p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = 'rgba(40, 38, 30, 0.2)';
  ctx.rotate(p.heading);
  ctx.fillRect(-0.85, -0.3, 1.7, 0.6);
  bike(ctx, p);
  ctx.fillStyle = '#26292c';
  box(ctx, -0.6, -0.12, 0.7, 0.24, 0.1);                               // the seat
  ctx.restore();
}

/** The lamps themselves, drawn on top of the dark. */
export function drawLamps(ctx, v, x, y, heading) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  const wide = v.type === 'motorbike' ? [0] : [v.width * 0.33, -v.width * 0.33];
  const braking = v.nextA < -0.5 || v.v < 0.3;
  for (const side of wide) {
    ctx.fillStyle = '#fff6d6';
    disc(ctx, v.length / 2 - 0.12, side, 0.13);
    ctx.fillStyle = braking ? '#ff4433' : '#a8231c';
    disc(ctx, -v.length / 2 + 0.1, side, braking ? 0.16 : 0.11);
  }
  ctx.restore();
}
