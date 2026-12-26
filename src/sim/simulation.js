// The simulation itself: moves every vehicle forward in steps of a tenth of a
// second. It knows nothing about the screen, so it also runs without one.

import { buildJunction, wayRound } from './junction.js';
import { SignalProgram } from './signal.js';
import { Demand } from './demand.js';
import { VEHICLE_TYPES } from './vehicles.js';
import { Grid } from './grid.js';
import { boxesOverlap } from './geometry.js';
import {
  freeAccel, closingPenalty, bendLimit, edgeGap, vehiclesAhead, viewOf, gapTurn, givesWay,
  distanceToMeeting, distanceToWay, waitingPlace, wideTurn,
} from './driver.js';
import { chooseOffset } from './filtering.js';

const STOPPED = 0.5;            // m/s; slower than this counts as standing still
const LONG = 6;                 // metres; buses and trucks sweep over the place of riders beside them
const MOST_HELD = 12;           // seconds one who made room waits for the other to go past

// Drivers whose turn is banned drive on, turn back `distance` metres past the
// stop line and come in again. `time` is what turning back itself costs. Assumed.
export const TURN_BACK = { distance: 250, time: 10 };

export class Simulation {
  constructor(design, { seed = 1, scale = 1, dt = 0.1, random } = {}) {
    this.design = design;
    this.dt = dt;
    this.junction = buildJunction(design);
    this.signal = new SignalProgram(design.signal);
    this.demand = new Demand(design.demand, { seed, scale, random });
    this.steps = 0;
    this.time = 0;
    this.vehicles = [];
    this.finished = [];
    this.arrived = 0;
    this.moves = 0;
    this.blockedMoves = 0;
    this.entry = {};
    this.returning = [];
    this.waysRound = {};
    this.opposite = {};
    let reach = 0;
    for (const arm of Object.values(this.junction.arms)) {
      this.entry[arm.id] = [];
      reach = Math.max(reach, arm.stopDistance + this.junction.approachLength, arm.stopDistance + this.junction.exitLength);
    }
    const { movements, banned } = this.junction;
    for (const m of [...Object.values(movements), ...Object.values(banned)]) if (m.turn === 'through') this.opposite[m.from] = m.to;
    for (const key of Object.keys(banned)) this.waysRound[key] = wayRound(this.junction, key);
    this.grid = new Grid(reach + 10);
    this.waitingPlaces = new Map();
    this.near = [];
    this.view = {};
    this.trial = {};
  }

  waitingToEnter() {
    let n = 0;
    for (const q of Object.values(this.entry)) n += q.length;
    return n;
  }

  /** Vehicles beyond the map, on their way back to the junction. */
  goingRound() {
    return this.returning.length;
  }

  step() {
    const now = this.time;
    for (const a of this.demand.upTo(now)) {
      const way = this.waysRound[a.movement];
      if (way) Object.assign(a, { wanted: a.movement, movement: way[0].key, next: way[1].key });
      const movement = this.junction.movements[a.movement];
      if (!movement) continue;                                   // no way to get there at all
      this.arrived++;
      this.entry[movement.from].push(a);
    }
    if (this.returning.some((a) => a.back <= now)) {
      for (const a of this.returning) if (a.back <= now) this.entry[this.junction.movements[a.movement].from].push(a);
      this.returning = this.returning.filter((a) => a.back > now);
    }
    this.grid.rebuild(this.vehicles);
    for (const id of Object.keys(this.entry)) this.letIn(this.entry[id]);
    this.grid.rebuild(this.vehicles);

    for (const v of this.vehicles) v.light = this.signal.stateOf(v.movement.key, now);
    for (const v of this.vehicles) this.decide(v);
    for (const v of this.vehicles) this.move(v);

    this.steps++;
    this.time = this.steps * this.dt;
    this.vehicles = this.vehicles.filter((v) => !this.leaves(v));
  }

  /** Puts arrivals on the road where there is room for them. */
  letIn(queue) {
    // One that finds no room holds up only those like it: the others sort
    // themselves into their lanes before they reach the edge of the map.
    const full = new Set();
    for (let n = 0; n < queue.length && full.size < 8;) {
      const kind = `${queue[n].movement} ${queue[n].type}`;
      const v = full.has(kind) ? null : this.place(queue[n]);
      if (!v) { full.add(kind); n++; continue; }
      queue.splice(n, 1);
      this.vehicles.push(v);
      this.grid.rebuild(this.vehicles);
    }
  }

  place(a) {
    const p = VEHICLE_TYPES[a.type];
    const movement = this.junction.movements[a.movement];
    let best = null, bestGap = -Infinity;
    for (const d of this.entryOffsets(a, p, movement)) {
      const v = {
        id: a.id, type: a.type, p, movement, length: p.length, width: p.width,
        desiredSpeed: a.desiredSpeed, place: a.place, arrival: a.arrival,
        wanted: a.wanted ?? a.movement, next: a.next ?? null, stoppedTime: a.stoppedTime ?? 0,
        s: p.length / 2, d, v: a.desiredSpeed, a: 0, lateral: 0, lean: 0,
        x: 0, y: 0, heading: 0,
        light: 'red', enteredAt: Infinity, mayGo: false, crossSlow: 0, claim: Infinity, wentAheadOf: new Set(), stuck: 0, backing: 0, pinnedBy: null, lettingOut: null, held: 0, boldness: 1, targetD: d,
      };
      movement.path.bodyAt(v.s, d, v.length, v);
      if (!this.fits(v)) continue;
      const gap = this.roomAhead(v);
      if (gap > bestGap) { bestGap = gap; best = v; }
      if (gap > 40) break;
    }
    if (!best || bestGap < best.p.standGap + 0.3) return null;
    // Arrive no faster than allows a normal stop behind whatever is ahead.
    best.v = Math.min(best.desiredSpeed, Math.sqrt(2 * p.brake * 0.6 * Math.max(0, bestGap - p.standGap)));
    const direct = this.junction.banned[best.wanted];
    // The offsets of the two ways are measured from different lines.
    best.freeTime = a.freeTime ?? this.freeTime(direct ? { ...best, movement: direct, d: best.d + direct.inHi - movement.inHi } : best);
    return best;
  }

  /** Offsets at which a new vehicle may enter, the preferred one first. */
  entryOffsets(a, p, m) {
    if (a.type !== 'motorbike') {
      const lanes = m.lanes.map(a.type === 'car' ? m.carOffset : m.laneCentre);
      const first = Math.floor(a.place * lanes.length);
      return [...lanes.slice(first), ...lanes.slice(0, first)];
    }
    const { low, high } = this.riderBand(m);
    const strips = Math.max(1, Math.floor((high - low) / 1.15));
    const width = (high - low) / strips;
    const first = Math.floor(a.place * strips);
    const out = [];
    for (let k = 0; k < Math.min(strips, 5); k++) out.push(low + (((first + k * 2) % strips) + 0.5) * width);
    return out;
  }

  /** The part of the approach road that riders of a movement use. */
  riderBand(m) {
    if (m.band) return m.band;
    let high = m.laneCentre(m.lanes[0]) + this.junction.laneWidth / 2;
    let low = m.laneCentre(m.lanes[m.lanes.length - 1]) - this.junction.laneWidth / 2;
    // Where a lane serves two movements, riders already keep to their own side.
    const uses = this.design.arms[m.from].lanes;
    const third = this.junction.laneWidth / 3;
    if (m.turn === 'right' && uses[m.lanes[0]] !== 'right') high -= third;
    if (m.turn === 'left' && uses[m.lanes[m.lanes.length - 1]] !== 'left') low += third;
    if (m.turn === 'through') {
      // With a lane of their own they leave more of a shared lane to those who turn.
      const leave = m.lanes.some((i) => uses[i] === 'through') ? 2 * third : third;
      if (uses[m.lanes[0]].includes('left')) high -= leave;
      if (uses[m.lanes[m.lanes.length - 1]].includes('right')) low += leave;
    }
    m.band = { low, high };
    return m.band;
  }

  /** Clear distance in front of a vehicle that is about to enter. */
  roomAhead(v) {
    let gap = 60;
    for (const j of this.grid.near(v.x, v.y, 60, this.near)) {
      if (j.movement.from !== v.movement.from || j.enteredAt < Infinity) continue;
      const m = j.movement;
      // Offsets of different movements are measured from different lines.
      const dj = j.d + (v.movement.inHi - m.inHi);
      if (Math.abs(dj - v.d) < (j.width + v.width) / 2 + 0.2) gap = Math.min(gap, j.s - j.length / 2 - (v.s + v.length / 2));
    }
    return gap;
  }

  /** Travel time of the same vehicle with no traffic and no red light. */
  freeTime(v) {
    const ghost = { ...v, v: v.desiredSpeed };
    let t = 0;
    while (ghost.s < ghost.movement.path.length) {
      const a = freeAccel(ghost.p, ghost.v, Math.min(ghost.desiredSpeed, bendLimit(ghost)));
      const next = Math.max(0.5, ghost.v + a * this.dt);
      ghost.s += ((ghost.v + next) / 2) * this.dt / ghost.movement.path.stretch(ghost.s, ghost.d);
      ghost.v = next;
      t += this.dt;
    }
    return t;
  }

  decide(v) {
    const { p, movement: m } = v;
    const front = v.s + v.length / 2;
    const entered = v.enteredAt < Infinity;
    v.boldness = entered ? Math.max(0, 1 - v.stuck / 8) : 1;
    let accel = freeAccel(p, v.v, Math.min(v.desiredSpeed, bendLimit(v)));
    let slow = 0;

    // The light.
    if (!entered && (v.light === 'red' || v.light === 'yellow')) {
      const gap = m.stopS - front;
      const needed = (v.v * v.v) / (2 * Math.max(gap, 0.01));
      if (v.light === 'red' || needed < 3) slow = Math.max(slow, closingPenalty(p, v.v, gap, 0, 0.3));
    }
    const look = 8 + v.v * 3;
    this.grid.near(v.x + Math.cos(v.heading) * look / 2, v.y + Math.sin(v.heading) * look / 2, look / 2 + 5, this.near);
    v.targetD = this.sideTarget(v);
    // The edge of the road.
    const edge = edgeGap(v, v.d);
    if (edge < 30) slow = Math.max(slow, closingPenalty(p, v.v, Math.max(edge, 0.3), 1, 0.3));

    slow = Math.max(slow, vehiclesAhead(v, v.targetD, this.near));
    // Drivers judge crossing traffic about three times a second, not all at once.
    if (v.s < m.exitS) {
      if ((this.steps + v.id) % 3 === 0) {
        v.crossSlow = v.claim < Infinity ? this.crossingTraffic(v) : this.waitForTurn(v);
        if (m.turn !== 'through' && front > m.stopS - 6 && v.s < m.path.arcEnd) v.crossSlow = Math.max(v.crossSlow, this.insideTraffic(v));
      }
      slow = Math.max(slow, v.crossSlow);
    }

    v.nextA = Math.max(accel - slow, -p.hardBrake);
  }

  /**
   * Keeps a vehicle at its gate until its way through is clear. The gate is
   * the stop line or, for a turn that waits for a gap, a place inside the
   * junction just short of the traffic it gives way to.
   */
  waitForTurn(v) {
    const { stopS } = v.movement;
    const outside = v.enteredAt === Infinity;
    if (v.light === 'red' && outside) return 0;
    const front = v.s + v.length / 2;
    const reach = (v.v * v.v) / (1.2 * v.p.brake) + 3;
    const waitAt = (gate) => {
      const gap = gate - front;
      const tooLate = gap > 0.3 && (v.v * v.v) / (2 * gap) > 0.8 * v.p.hardBrake;
      return tooLate ? 0 : closingPenalty(v.p, v.v, gap, 0, 0.2);
    };
    const gate = Math.max(this.waitAt(v), stopS);
    let slow = 0;
    if (gate - front < reach) {
      v.mayGo = this.wayIsClear(v);
      if (!v.mayGo) slow = waitAt(gate);
      // From here on it could no longer stop comfortably, so it takes its turn.
      else if (gate - front < (v.v * v.v) / (1.6 * v.p.brake) + 0.5 && v.light !== 'yellow') v.claim = this.time;
    }
    if (outside && v.light !== 'free' && gate > stopS && stopS - front < reach && this.othersStillInside(v)) {
      v.claim = Infinity;
      slow = Math.max(slow, waitAt(stopS));
    }
    if (outside && v.length > 3 && stopS - front < reach && this.besideLongTurn(v)) slow = Math.max(slow, waitAt(stopS));
    return slow;
  }

  /** True when a bus or truck and v would turn side by side, for which the corner has no room. */
  besideLongTurn(v) {
    const m = v.movement;
    if (m.turn === 'through') return false;
    return this.grid.near(v.x, v.y, 30, this.near).some((j) => j.movement === m && j.enteredAt < Infinity && j.length > 3
      && (v.length > LONG || j.length > LONG) && j.s - j.length / 2 < m.path.arcEnd && Math.abs(j.d - v.d) > 1.5);
  }

  /** True when a vehicle of the previous green still has to cross v's way. */
  othersStillInside(v) {
    const m = v.movement;
    for (const j of this.grid.near(v.x, v.y, 45, this.near)) {
      if (j.enteredAt === Infinity || j.s > j.movement.exitS + 3 || j.light === 'free') continue;
      if (j.movement.from === m.from || j.movement.from === this.opposite[m.from]) continue;
      if (j.v > 3 ? distanceToMeeting(v, j, 0.3) < Infinity : this.crosses(v, j)) return true;
    }
    return false;
  }

  /** True when the ways that v and j still have to go through the junction touch. */
  crosses(v, j) {
    return this.inTheWay(v, j) || distanceToWay(v, j, 40, v.movement.exitS - v.s) < Infinity;
  }

  /** True when vehicle v can start through the junction without getting in anyone's way. */
  wayIsClear(v) {
    const m = v.movement;
    const buffer = 0.8 * Math.max(0, 1 - v.stuck / 15);
    const look = v.length > 4 ? 7 : 4.5;
    const turning = gapTurn(v);
    v.wentAheadOf.clear();
    for (const j of this.grid.near(v.x, v.y, 45, this.near)) {
      if (j === v || j.s > j.movement.exitS + 3) continue;
      const claimed = j.claim < Infinity, inside = j.enteredAt < Infinity;
      if (j.movement.from === m.from) {
        // Behind a turn that still waits, or something at a standstill.
        if (j.s > v.s && !turning && ((claimed && j.v < 1) || (!claimed && gapTurn(j))) && this.inTheWay(v, j)) return false;
        continue;
      }
      const opposite = this.opposite[m.from] === j.movement.from;
      if (claimed) {
        if (j.v >= 2) {
          if (distanceToMeeting(v, j, buffer, look) < Infinity) return false;
          if (turning && this.passesFirst(v, j)) v.wentAheadOf.add(j.id);
        } else if (this.crosses(v, j)) {
          const heldUp = opposite && turning && j.v < 0.3 && j.stuck > 1.5 && j.nextA < 0.1 && !this.inTheWay(v, j);
          if (!heldUp) return false;
          v.wentAheadOf.add(j.id);
        }
      } else if (inside) {
        if (j.light !== 'free' && j.light !== 'green') {
          // Left over from the previous green: it goes first.
          if (v.enteredAt === Infinity && this.crosses(v, j)) return false;
        } else if (j.v < 0.3 && this.inTheWay(v, j)) return false;
      } else if (turning) {
        if (j.light === 'red' || j.light === 'free' || (j.light === 'yellow' && j.nextA < -1)) continue;
        if (m.turn === 'left' && !opposite) continue;                    // the next green waits
        if (gapTurn(j) && m.turn !== 'right') continue;
        const heldUp = j.v < 0.3 && j.nextA < 0.1;
        if (!heldUp && distanceToMeeting(v, j, buffer, look) < Infinity) return false;
        if (heldUp || this.passesFirst(v, j)) v.wentAheadOf.add(j.id);
      }
    }
    return true;
  }

  /** True when v, setting off now, reaches the place where the two ways cross before j does. */
  passesFirst(v, j) {
    const mine = distanceToWay(v, j, 40, v.movement.exitS - v.s);
    if (mine === Infinity) return false;
    const other = distanceToWay(j, v, 40, 40);
    const a = v.p.accel;
    return (Math.sqrt(v.v * v.v + 2 * a * mine) - v.v) / a < other / j.v;
  }

  /** True when j stands on the strip of road that v is about to use. */
  inTheWay(v, j) {
    const m = v.movement;
    viewOf(v, j, this.view);
    if (this.view.s < v.s || this.view.s - this.view.halfLength > m.exitS + 2) return false;
    return Math.abs(this.view.d - v.d) < v.width / 2 + this.view.halfWidth + 0.15;
  }

  /** A turning driver lets those pass who go straight on along the inside of the turn. */
  insideTraffic(v) {
    const m = v.movement;
    let slow = 0;
    for (const j of this.grid.near(v.x, v.y, 14, this.near)) {
      const o = j.movement;
      if (j === v || o.from !== m.from || (o.turn !== 'through' && !(o === m && v.length > 4 && j.length < 3))) continue;
      if (j.v < 0.3 && j.nextA < 0.1) continue;                         // held up itself
      const side = (j.d - o.inHi) - (v.d - m.inHi);              // positive when j is nearer the median
      if ((m.turn === 'right' ? -side : side) < 0 || j.s - o.stopS > v.s - m.stopS + 2) continue;
      const room = j.v < 2 ? distanceToWay(v, j) : distanceToMeeting(v, j, 0.3, 2.5);
      if (room < Infinity) slow = Math.max(slow, closingPenalty(v.p, v.v, Math.max(room - 0.4, 0.2), 0, 0.3));
    }
    return slow;
  }

  /** Slowing down for others inside the junction whose way crosses this one's. */
  crossingTraffic(v) {
    let slow = 0;
    for (const j of this.grid.near(v.x, v.y, 32, this.near)) {
      if (j.movement.from === v.movement.from || j.claim === Infinity || j.s > j.movement.exitS) continue;
      if (!givesWay(v, j)) {
        // The one with right of way only reacts to a meeting that is about to happen.
        if (j.v < 0.3) continue;
        const room = distanceToMeeting(v, j, 0, 1.2);
        if (room < Infinity) slow = Math.max(slow, closingPenalty(v.p, v.v, Math.max(room - 0.4, 0.2), 0, 0.2));
        continue;
      }
      // When several wait for each other in a ring, the first to lose patience goes.
      if (j.v < 0.3 && v.stuck > 4 + (v.id % 7) * 0.5) continue;
      // At speed, judge by when they would meet. A slow driver just stays out of the way.
      const room = j.v < 2 || v.v < 2.5 ? distanceToWay(v, j) : distanceToMeeting(v, j, 0.3);
      if (room === Infinity) continue;
      const gap = room - 0.4;
      if (gap > 0.3 && (v.v * v.v) / (2 * gap) > 0.8 * v.p.hardBrake) continue;   // too late to stop
      slow = Math.max(slow, closingPenalty(v.p, v.v, Math.max(gap, 0.2), 0, 0.4));
    }
    return slow;
  }

  /** Where a turning vehicle waits for its gap: just short of the traffic it gives way to. */
  waitAt(v) {
    const m = v.movement;
    if (m.turn === 'through') return m.stopS;
    const key = `${m.key} ${v.type} ${Math.round(v.d * 4)}`;
    let place = this.waitingPlaces.get(key);
    if (place === undefined) {
      place = m.exitS;
      for (const o of Object.values(this.junction.movements)) {
        if (o.turn !== 'through' || o.from === m.from) continue;
        if (m.turn === 'left' && o.from !== this.opposite[m.from]) continue;
        if (m.turn === 'right' && o.to !== m.to) continue;
        const [lo, hi] = m.turn === 'left' ? [o.inLo, o.inHi] : [o.outLo, o.outHi];
        place = Math.min(place, waitingPlace(m, o, lo, hi, v.length, v.width, Math.round(v.d * 4) / 4));
      }
      if (place === m.exitS) place = m.stopS;
      this.waitingPlaces.set(key, place);
    }
    return place;
  }

  /** The offset the driver steers towards. Uses the neighbours found in decide(). */
  sideTarget(v) {
    const m = v.movement;
    if (v.type === 'motorbike' && (v.s < m.stopS || v.s > m.exitS || m.turn === 'through')) {
      if ((this.steps + v.id) % 5) return v.targetD;
      const half = v.width / 2 + 0.15;
      if (v.s < m.stopS) {
        const { low, high } = this.riderBand(m);
        const stopGap = v.light === 'red' ? m.stopS - v.s - v.length / 2 : Infinity;
        return chooseOffset(v, low + half, high - half, this.near, stopGap);
      }
      return chooseOffset(v, Math.max(m.lowAt(v.s), m.outLo) + half, Math.min(m.highAt(v.s), m.outHi) - half, this.near);
    }
    if (m.turn === 'right' && v.length > 4 && v.s > m.path.arcStart - 25 && v.s < m.path.arcEnd) return Math.max(v.targetD, wideTurn(v));
    if (v.s < m.stopS) return v.targetD;
    if (v.type !== 'motorbike') return m.nearestExitLane(v.targetD);
    const half = v.width / 2 + 0.15;
    return Math.min(Math.max(v.targetD, m.outLo + half), m.outHi - half);
  }

  move(v) {
    const { dt } = this;
    const path = v.movement.path;
    const speed = Math.max(0, v.v + v.nextA * dt);
    const ahead = ((v.v + speed) / 2) * dt;
    const steer = v.type === 'motorbike' ? (speed < 2 ? 0.5 : 0.25) : 0.15;
    const wish = Math.max(-1, Math.min(1, (v.targetD - v.d) / 1.2));
    const lateral = Math.max(-steer * speed, Math.min(steer * speed, wish));
    v.lateral += Math.max(-2 * dt, Math.min(2 * dt, lateral - v.lateral));
    if (Math.abs(v.lateral) > steer * speed) v.lateral = Math.sign(v.lateral) * steer * speed;

    if (this.stepsBack(v)) return;
    this.moves++;
    const s = v.s + ahead / path.stretch(v.s, v.d);
    const lean = speed > 0.3 ? Math.atan2(v.lateral, Math.max(speed, 1)) : v.lean;
    const free = this.tryPose(v, s, v.d + v.lateral * dt, lean) || this.tryPose(v, s, v.d, v.lean);
    if (free) {
      v.a = (speed - v.v) / dt;
      v.v = speed;
      v.pinnedBy = null;
    } else {
      if (ahead > 1e-3) this.blockedMoves++;
      v.a = -v.v / dt;
      v.v = 0;
      v.lateral = 0;
    }
    if (v.v < STOPPED) { v.stoppedTime += dt; v.stuck += dt; } else v.stuck = Math.max(0, v.stuck - 4 * dt);
    if (v.enteredAt === Infinity && v.s + v.length / 2 > v.movement.stopS) {
      v.enteredAt = this.time;
      v.stuck = 0;
    }
    if (v.claim === Infinity && v.enteredAt < Infinity && v.s + v.length / 2 > this.waitAt(v)) v.claim = this.time;
    if (v.enteredAt === Infinity && v.light === 'red') v.claim = Infinity;
  }

  /**
   * Someone who stands nose to nose with a vehicle from another road goes back
   * a little: riders walk the motorbike back and to one side, to the right
   * unless the way past is on the left. Of two that touch, the shorter rolls back.
   */
  stepsBack(v) {
    // Before the stop line only a rider beside someone who is turning already has to.
    if (v.enteredAt === Infinity && v.backing <= 0 && !(v.type === 'motorbike' && v.pinnedBy?.enteredAt < Infinity)) return false;
    if (v.backing <= 0) {
      if (v.backing < 0) v.backing = Math.min(0, v.backing + this.dt);
      if (v.backing < 0 || v.stuck < 5 || v.v > 0.05) return false;
      const other = this.isPinned(v) ? v.pinnedBy : this.faces(v);
      if (!other) return false;
      v.backing = 2.5;
      v.lettingOut = v.type === 'motorbike' && other.length < LONG ? null : other;
      v.pinnedBy = null;
    }
    v.backing = Math.max(0, v.backing - this.dt);
    if (v.backing === 0) {
      // A car, or a rider beside a long vehicle, goes on until it is out of the other's way.
      const other = v.lettingOut;
      if (other && (this.inTheWay(other, v) || (other.pinnedBy === v && other.nextA > 0))) v.backing = this.dt;
      else if (other && other.s < other.movement.exitS && this.inTheWay(v, other) && v.held < MOST_HELD) {
        // Out of the way: stand still until the other has gone past.
        v.held += this.dt;
        v.backing = this.dt;
        return this.standsStill(v);
      } else { v.stuck = 0; v.held = 0; }
    }
    const m = v.movement, step = 0.35 * this.dt;
    const half = v.width / 2 + 0.1;
    const toLeft = v.targetD > v.d + 0.3;
    const beside = (d) => (v.type === 'motorbike' && d < m.highAt(v.s) - half && d > m.lowAt(v.s) + half ? d : v.d);
    const side = beside(v.d + (toLeft ? step : -step));
    let back = this.tryPose(v, v.s - step, side, v.lean) || this.tryPose(v, v.s - step, v.d, v.lean);
    const behind = v.pinnedBy;
    let beyond = behind;
    // Leaning against somebody on that side: straighten up and go back along the other side.
    if (!back && v.type === 'motorbike') {
      back = this.tryPose(v, v.s - step, beside(v.d + (toLeft ? -step : step)), v.lean * 0.9);
      beyond = v.pinnedBy;
    }
    if (!back) {
      // No room behind either: try again in a while, soon if a rider there makes room.
      if (side === v.d || !this.tryPose(v, v.s, side, v.lean)) {
        v.backing = this.passesOn(v, behind) || this.passesOn(v, beyond) ? -0.5 : -2;
      }
    } else if (Math.abs(v.targetD - v.d) < 0.3 || v.movement.turn !== 'through') v.targetD = v.d;
    return this.standsStill(v);
  }

  /** Not driving on: at a standstill, or walking or rolling back. */
  standsStill(v) {
    v.v = 0; v.a = 0; v.lateral = 0;
    v.stoppedTime += this.dt;
    return true;
  }

  /** Asks whoever stands right behind v to go back as well. */
  passesOn(v, j) {
    if (!j || j.movement.from !== v.movement.from || j.s > v.s || j.v > 0.05) return false;
    if (j.backing <= 0) { j.backing = 2.5; j.lettingOut = v.lettingOut; }
    return true;
  }

  /**
   * True when this vehicle wants to go on but touches one that it should let
   * out: a longer one or, after a while, any that only waits for room itself
   * or that has not come free by going back.
   */
  isPinned(v) {
    const j = v.pinnedBy;
    if (!j || v.nextA <= 0 || (j.movement.from === v.movement.from && v.stuck < 10)) return false;
    return (v.length - j.length || v.id - j.id) < 0 || (j.nextA < 0 && v.stuck > 10) || (j.pinnedBy === v && v.length < LONG && v.stuck > 20);
  }

  /** Someone from another road who stands right in front of v, which has to make room; drivers wait longer than riders before they do. */
  faces(v) {
    if (v.nextA > 0.05 || (v.type !== 'motorbike' && v.stuck < 20)) return null;
    for (const j of this.grid.near(v.x, v.y, 8, this.near)) {
      if (j === v || j.movement.from === v.movement.from || j.v > 0.5) continue;
      const { gap, d, s, halfWidth } = viewOf(v, j, this.view);
      if (s > v.s && gap < 1.8 && Math.abs(d - v.d) < v.width / 2 + halfWidth + 0.1) return j;
    }
    return null;
  }

  /** True when the box, a vehicle or a place for one, touches no other vehicle than `self`. */
  fits(box, self = box) {
    const size = box.length + box.width;
    for (const j of this.grid.near(box.x, box.y, box.length / 2 + 7, this.near)) {
      const dx = j.x - box.x, dy = j.y - box.y, reach = (size + j.length + j.width) / 2 + 0.01;
      if (dx * dx + dy * dy > reach * reach) continue;
      if (j !== self && boxesOverlap(box, j)) { self.pinnedBy = j; return false; }
    }
    return true;
  }

  /** Moves the vehicle there, unless it would then overlap another one. */
  tryPose(v, s, d, lean) {
    const box = v.movement.path.bodyAt(s, d, v.length, this.trial);
    box.heading += lean;
    box.length = v.length; box.width = v.width;
    if (!this.fits(box, v)) return false;
    v.s = s; v.d = d; v.lean = lean;
    v.x = box.x; v.y = box.y; v.heading = box.heading;
    return true;
  }

  leaves(v) {
    if (v.s < v.movement.path.length) return false;
    if (v.next) {
      const outside = 2 * TURN_BACK.distance - this.junction.exitLength - this.junction.approachLength;
      this.returning.push({
        id: v.id, type: v.type, desiredSpeed: v.desiredSpeed, place: v.place, arrival: v.arrival, freeTime: v.freeTime,
        stoppedTime: v.stoppedTime, wanted: v.wanted, movement: v.next, back: this.time + outside / v.desiredSpeed + TURN_BACK.time,
      });
      return true;
    }
    this.finished.push({
      id: v.id, type: v.type, movement: v.wanted, arrival: v.arrival, left: this.time,
      desiredSpeed: v.desiredSpeed, freeTime: v.freeTime, stopped: v.stoppedTime,
      delay: this.time - v.arrival - v.freeTime,
    });
    return true;
  }
}
