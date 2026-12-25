// Draws the junction at a chosen moment to a PNG, without a browser.
// node tools/picture.mjs out.png [seconds] [traffic share] [seed] [metres wide]

import fs from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { Simulation } from '../src/sim/simulation.js';
import { tranThaiTong } from '../src/data/tran-thai-tong.js';
import { Painter } from '../src/app/painter.js';

const [out, seconds = '180', scale = '0.5', seed = '1', metres = '100'] = process.argv.slice(2);
if (!out) { console.error('usage: node tools/picture.mjs out.png [seconds] [traffic share] [seed] [metres wide]'); process.exit(1); }

const sim = new Simulation(tranThaiTong, { seed: Number(seed), scale: Number(scale) });
while (sim.time < Number(seconds)) sim.step();

const width = 1600, height = 1000;
const canvas = createCanvas(width, height);
const painter = new Painter(sim.junction, (w, h) => createCanvas(w, h));
painter.camera = { x: 0, y: 0, scale: width / Number(metres) };
painter.draw(canvas.getContext('2d'), width, height, sim, 1);
fs.writeFileSync(out, canvas.toBuffer('image/png'));
