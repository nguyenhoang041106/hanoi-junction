// Waiting times and queues, summed up from a running simulation.
//
// A vehicle's wait is the time from reaching the edge of the map until it
// leaves, minus the time the same vehicle needs with an empty road and a green
// light. It includes any time spent queueing beyond the edge of the map.

const STANDING = 1;           // m/s; slower counts as queueing

const empty = () => ({ count: 0, sum: 0, mean: null });

function add(group, wait) {
  group.count++;
  group.sum += wait;
  group.mean = group.sum / group.count;
}

/**
 * Average waits of the vehicles that arrived after `from` seconds and have
 * left again, for each road they came from and each type, and the queues now.
 */
export function waitingTimes(sim, from = 0) {
  const all = empty();
  const roads = {};
  for (const arm of Object.keys(sim.junction.arms)) {
    roads[arm] = { ...empty(), types: { motorbike: empty(), car: empty(), bus: empty(), truck: empty() }, queue: sim.entry[arm].length };
  }
  for (const f of sim.finished) {
    if (f.arrival < from) continue;
    const wait = Math.max(0, f.delay);
    const road = roads[f.movement.slice(0, f.movement.indexOf('.'))];
    add(all, wait);
    add(road, wait);
    add(road.types[f.type], wait);
  }
  for (const v of sim.vehicles) {
    if (v.enteredAt === Infinity && v.v < STANDING) roads[v.movement.from].queue++;
  }
  return { all, roads };
}
