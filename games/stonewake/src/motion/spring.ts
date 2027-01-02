/** A spring that is struck and rings out: critically damped or a little livelier. */
export class Spring {
  value = 0;

  private rate = 0;

  private readonly decay: number;

  private readonly swing: number;

  /** Swings `frequency` times a second. `damping` 1 comes to rest without swinging. */
  constructor(frequency: number, damping: number) {
    const pace = 2 * Math.PI * frequency;
    this.decay = pace * damping;
    this.swing = pace * Math.sqrt(Math.max(1e-6, 1 - damping * damping));
  }

  strike(rate: number) {
    this.rate += rate;
  }

  step(goal: number, dt: number) {
    const left = Math.exp(-this.decay * dt);
    const c = Math.cos(this.swing * dt);
    const s = Math.sin(this.swing * dt) / this.swing;
    const off = this.value - goal;
    const pull = this.rate + this.decay * off;
    this.value = goal + left * (off * c + pull * s);
    this.rate = left * (this.rate * c - (this.decay * pull + this.swing * this.swing * off) * s);

    return this.value;
  }

  clear(value = 0) {
    this.value = value;
    this.rate = 0;
  }
}
