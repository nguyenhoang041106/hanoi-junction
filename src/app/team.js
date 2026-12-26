// Shares the runs of a comparison among web workers, so that they are
// calculated at the same time. The runs do not depend on each other, so the
// figures are the same as when one processor does them one after the other.

const PATIENCE = 10000;       // milliseconds without any answer before the page does the work itself

export class Team {
  /**
   * @param make starts a worker; may throw where the browser does not allow it
   * @param size how many workers at most
   */
  constructor(comparison, make, size) {
    this.comparison = comparison;
    this.waiting = comparison.open();
    this.members = [];
    this.failed = false;
    this.answered = false;
    this.onprogress = () => {};
    this.onend = () => {};
    try {
      while (this.members.length < Math.min(size, this.waiting.length)) this.members.push(make());
      for (const worker of this.members) {
        worker.onmessage = ({ data }) => this.hear(worker, data);
        worker.onerror = (event) => { event.preventDefault?.(); this.fail(); };
      }
      for (const worker of this.members) this.next(worker);
    } catch {
      this.fail();
    }
  }

  next(worker) {
    const index = this.waiting.shift();
    if (index !== undefined) worker.postMessage({ index, ...this.comparison.job(index) });
  }

  hear(worker, { index, progress, outcome }) {
    if (!this.members.includes(worker)) return;            // a last word from a worker that was stopped
    this.answered = true;
    if (!outcome) this.comparison.note(index, progress);
    else {
      this.comparison.take(index, outcome);
      this.next(worker);
    }
    this.onprogress();
    if (this.comparison.done) this.stop(true);
  }

  /** Gives up when no worker has answered after a while. */
  check(milliseconds) {
    if (!this.answered && milliseconds > PATIENCE) this.fail();
  }

  /** What is finished stays; the comparison itself can do the rest. */
  fail() {
    this.failed = true;
    this.stop(true);
  }

  stop(ended = false) {
    for (const worker of this.members) worker.terminate();
    this.members = [];
    if (ended) this.onend();
  }
}
