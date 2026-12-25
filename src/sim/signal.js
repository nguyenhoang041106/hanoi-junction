// Fixed-time traffic lights.

export class SignalProgram {
  /** @param {{yellow:number, allRed:number, free:string[], phases:{green:number, movements:string[]}[]}} plan */
  constructor(plan) {
    this.plan = plan;
    this.free = new Set(plan.free ?? []);
    this.change = plan.yellow + plan.allRed;
    let t = 0;
    this.phases = plan.phases.map((p) => {
      const phase = { start: t, green: p.green, movements: new Set(p.movements) };
      t += p.green + this.change;
      return phase;
    });
    this.cycle = t;
  }

  /** The phase running at time t and the seconds since it started. */
  phaseAt(t) {
    const c = ((t % this.cycle) + this.cycle) % this.cycle;
    let index = this.phases.length - 1;
    while (index > 0 && c < this.phases[index].start) index--;
    return { index, elapsed: c - this.phases[index].start };
  }

  /** 'green', 'yellow', 'red', or 'free' when the movement has no light. */
  stateOf(movement, t) {
    if (this.free.has(movement)) return 'free';
    const { index, elapsed } = this.phaseAt(t);
    const phase = this.phases[index];
    if (!phase.movements.has(movement)) return 'red';
    if (elapsed < phase.green) return 'green';
    const next = this.phases[(index + 1) % this.phases.length];
    if (next.movements.has(movement)) return 'green';
    return elapsed < phase.green + this.plan.yellow ? 'yellow' : 'red';
  }

  /** Seconds until the movement's light changes, or null when it never does. */
  secondsToChange(movement, t) {
    const now = this.stateOf(movement, t);
    if (now === 'free') return null;
    const { index, elapsed } = this.phaseAt(t);
    const base = t - elapsed - this.phases[index].start;
    let first = null;
    for (let cycle = 0; cycle < 2; cycle++) {
      for (const p of this.phases) {
        for (const edge of [p.start, p.start + p.green, p.start + p.green + this.plan.yellow]) {
          const at = base + cycle * this.cycle + edge;
          if (at > t + 1e-9 && this.stateOf(movement, at + 1e-6) !== now && (first === null || at < first)) first = at;
        }
      }
    }
    return first === null ? null : first - t;
  }
}
