// Decides who arrives, when, and where they are going.

import { randomStream, normal } from './rng.js';
import { VEHICLE_TYPES } from './vehicles.js';

/**
 * Arrivals for each movement and type are independent and random in time
 * (a Poisson process). Every pair has its own random stream, so two designs
 * run with the same seed meet exactly the same traffic.
 */
export class Demand {
  constructor(counts, { seed, scale = 1, random = randomStream }) {
    this.streams = [];
    this.nextId = 1;
    for (const [movement, byType] of Object.entries(counts)) {
      for (const [type, perHour] of Object.entries(byType)) {
        const stream = { movement, type, perHour, random: random(seed, `${movement}/${type}`), unit: 0, next: 0 };
        // `unit` is the arrival time at a rate of one an hour, so the order of
        // arrivals stays the same when the amount of traffic is changed.
        this.streams.push(stream);
      }
    }
    this.scale = scale;
    for (const s of this.streams) this.advance(s, 0);
  }

  advance(stream, from) {
    const gap = -Math.log(1 - stream.random());
    const rate = stream.perHour * this.scale / 3600;
    stream.unit = gap;
    stream.next = rate > 0 ? from + gap / rate : Infinity;
  }

  /** Changes the amount of traffic from time t on. */
  setScale(scale, t) {
    const old = this.scale;
    this.scale = scale;
    for (const s of this.streams) {
      const rate = s.perHour * scale / 3600;
      if (rate <= 0) { s.next = Infinity; continue; }
      if (s.next === Infinity) s.next = t + s.unit / rate;
      else s.next = t + (s.next - t) * old / scale;
    }
  }

  /** All vehicles that arrive up to time t, earliest first. */
  upTo(t) {
    const out = [];
    for (const s of this.streams) {
      while (s.next <= t) {
        const p = VEHICLE_TYPES[s.type];
        out.push({
          movement: s.movement, type: s.type, arrival: s.next,
          desiredSpeed: normal(s.random, p.speed, p.speedSd),
          place: s.random(),            // where across the road it prefers to be
        });
        this.advance(s, s.next);
      }
    }
    out.sort((a, b) => a.arrival - b.arrival);
    for (const v of out) v.id = this.nextId++;
    return out;
  }
}
