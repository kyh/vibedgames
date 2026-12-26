/** A long job cut into slices: each `next()` does one. */
export type Work = Generator<undefined, void>;

/** Do whatever is left of a job now. */
export const finish = (work: Work) => {
  while (work.next().done !== true) {
    continue;
  }
};

/** Jobs done a few milliseconds a frame, so that nothing heavy is left for the moment it is needed. */
export class Backlog {
  private readonly jobs = new Map<string, Work>();
  private readonly done = new Set<string>();

  /** Put a job in line, once. */
  want(key: string, start: () => Work) {
    if (!this.done.has(key) && !this.jobs.has(key)) {
      this.jobs.set(key, start());
    }
  }

  /** Work for `ms`, on the oldest job first. */
  step(ms: number) {
    const until = performance.now() + ms;

    for (const [key, work] of this.jobs) {
      while (performance.now() < until) {
        if (work.next().done === true) {
          this.jobs.delete(key);
          this.done.add(key);
          break;
        }
      }
    }
  }

  /** The job is needed now: finish it, or do all of it. */
  need(key: string, start: () => Work) {
    if (!this.done.has(key)) {
      finish(this.jobs.get(key) ?? start());
      this.jobs.delete(key);
    }
  }

  /** What it made is gone or spent: another call would make it again. */
  forget(key: string) {
    this.jobs.delete(key);
    this.done.delete(key);
  }

  clear() {
    this.jobs.clear();
    this.done.clear();
  }
}
