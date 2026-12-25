import { boxesOverlap } from '../src/sim/geometry.js';

/** Overlapping pairs, found by testing every pair without the simulation's own search. */
export function overlappingPairs(vehicles) {
  const pairs = [];
  for (let i = 0; i < vehicles.length; i++) {
    for (let j = i + 1; j < vehicles.length; j++) {
      if (boxesOverlap(vehicles[i], vehicles[j])) pairs.push([vehicles[i].id, vehicles[j].id]);
    }
  }
  return pairs;
}

/** A copy of a design with other traffic, and optionally another signal plan. */
export function withDemand(design, demand, signal = design.signal) {
  return { ...design, demand, signal };
}

export const alwaysGreen = (movements) => ({
  yellow: 0, allRed: 0, free: movements, phases: [{ green: 60, movements }],
});

export function runFor(sim, seconds, each = () => {}) {
  const steps = Math.round(seconds / sim.dt);
  for (let i = 0; i < steps; i++) { sim.step(); each(sim, i); }
  return sim;
}
