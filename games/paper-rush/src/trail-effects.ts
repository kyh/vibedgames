import { Vector3 } from "three";
import { ink, white } from "./ink-effects.ts";
import type { InkBatch } from "./ink-effects.ts";

export class Trail {
  private readonly points = Array.from({ length: 16 }, () => ({ age: 1, p: new Vector3() }));
  private cursor = 0;
  private delay = 0;
  private tint = ink;

  reset() {
    for (const sample of this.points) {
      sample.age = 1;
    }

    this.delay = 0;
  }
  draw(batch: InkBatch, dt: number, tip: Vector3 | null, tint: number, width: number) {
    const last = this.points.at(this.cursor);
    this.delay -= dt;

    if (tip && last && this.delay <= 0) {
      if (tip.distanceToSquared(last.p) > 12) {
        this.reset();
      }

      this.cursor = (this.cursor + 1) % this.points.length;
      const sample = this.points.at(this.cursor);

      if (sample) {
        sample.p.copy(tip);
        sample.age = 0;
      }

      this.tint = tint;
      this.delay = 0.014;
    }

    let previous = tip;

    for (let i = 0; i < this.points.length; i += 1) {
      const sample = this.points.at(this.cursor - i);

      if (!sample || sample.age >= 0.195) {
        break;
      }

      if (previous && previous.distanceToSquared(sample.p) > 0.0001) {
        const near = Math.min(1, sample.p.distanceTo(batch.eye) * 0.5);
        const taper = (1 - sample.age / 0.195) * near;
        batch.stroke(
          sample.p,
          previous,
          width * taper,
          width * (taper + 0.09),
          this.tint,
          taper * 0.78,
        );
        batch.stroke(sample.p, previous, width * taper * 0.33, width * taper * 0.42, white, taper);
      }

      previous = sample.p;
    }

    for (const sample of this.points) {
      sample.age += dt;
    }
  }
}
