import { HOP_HEIGHT, JUMP_MS } from "../data/config.ts";

const SAME_HOP_MS = 60;
const FALLS = 34;

/** How high a hero is above the ground. A leap or a hover called in mid-air
 *  carries on from the height the hop had reached, and always comes down on time. */
export class Hop {
  private until = 0;
  private start = 0;
  private from = 0;
  private height = 0;
  private fellAt = -1;

  at(until: number, now: number) {
    this.fellAt = -1;

    if (until <= now) {
      this.until = 0;
      this.height = 0;

      return 0;
    }

    if (this.until === 0 || Math.abs(until - this.until) > SAME_HOP_MS || now < this.start) {
      this.from = this.height;
      this.start = now;
    }

    this.until = until;
    const whole = Math.max(1, until - this.start);
    const t = (now - this.start) / whole;
    const long = Math.min(1, whole / JUMP_MS);
    const fall = this.from * (1 - t ** (1 + long));
    const rise = Math.sin(t * Math.PI) * long * Math.max(0, HOP_HEIGHT - this.from);
    this.height = fall + rise;

    return this.height;
  }

  /** Killed in mid-air: the body drops from where it was. */
  fall(now: number) {
    if (this.fellAt < 0 || now < this.fellAt) {
      this.fellAt = now;
      this.from = this.height;
      this.until = 0;
    }

    this.height = Math.max(0, this.from - FALLS * ((now - this.fellAt) / 1000) ** 2);

    return this.height;
  }
}
