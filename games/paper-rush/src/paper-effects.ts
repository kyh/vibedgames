import { Vector3 } from "three";
import { gold, ink, jade, turn, white } from "./ink-effects.ts";
import type { InkBatch } from "./ink-effects.ts";
import type { Point } from "./sim.ts";

export const pool = <T>(size: number, create: () => T) => {
  const items = Array.from({ length: size }, () => ({ age: 0, duration: 0, ...create() }));
  let cursor = 0;

  return {
    draw(dt: number, render: (item: T, t: number) => void) {
      for (const item of items) {
        if (item.age >= item.duration) {
          continue;
        }

        const t = item.age / item.duration;
        render(item, t);
        item.age += dt;
      }
    },
    emit(duration: number) {
      const item = items.at(cursor);

      if (!item) {
        throw new Error("Empty effect pool");
      }

      cursor = (cursor + 1) % size;
      item.duration = duration;
      item.age = 0;

      return item;
    },
    reset() {
      cursor = 0;

      for (const item of items) {
        item.duration = 0;
      }
    },
  };
};

type Kind = "shard" | "spark" | "cross" | "confetti";

interface Scrap {
  p: Vector3;
  v: Vector3;
  kind: Kind;
  tint: number;
  size: number;
  spin: number;
}

const createScrap: () => Scrap = () => ({
  kind: "shard",
  p: new Vector3(),
  size: 0,
  spin: 0,
  tint: ink,
  v: new Vector3(),
});

const folded = (batch: InkBatch, tint: number, alpha: number) => {
  batch.triangle(ink, alpha, -1, -0.4, 0.82, -0.56, 0.25, 1.28);
  batch.triangle(tint, alpha, -0.83, -0.31, 0.7, -0.44, 0.2, 1.04);
  batch.triangle(white, alpha, -0.83, -0.31, 0.27, -0.08, 0.2, 1.04);
};

const cross = (batch: InkBatch, alpha: number) => {
  batch.bar(ink, alpha, 0.45, 1);
  batch.bar(ink, alpha, 1, 0.45);
  batch.bar(jade, alpha, 0.31, 0.86);
  batch.bar(jade, alpha, 0.86, 0.31);
  batch.triangle(white, alpha, -0.3, 0.8, 0.3, 0.8, -0.25, 0.22);
};

export class Confetti {
  private readonly particles;
  private readonly tail = new Vector3();
  private readonly direction = new Vector3();
  private readonly scale: number;
  private readonly random: () => number;
  constructor(small: boolean, random: () => number) {
    this.random = random;
    this.scale = small ? 0.62 : 1;
    this.particles = pool(small ? 170 : 320, createScrap);
  }
  reset() {
    this.particles.reset();
  }
  burst(
    point: Point,
    tint: number,
    n: number,
    size: number,
    kind: Kind = "shard",
    normal?: Vector3,
  ) {
    const celebrate = kind === "confetti";
    const heal = kind === "cross";
    const spark = kind === "spark";
    const count = Math.ceil(n * this.scale);
    const start = this.random() * turn;

    for (let i = 0; i < count; i += 1) {
      const angle = start + (i * turn) / count;
      const height = this.random();
      const slow = celebrate || heal;
      const life = slow ? 0.7 + height * 0.58 : 0.25 + height * 0.38;
      const p = this.particles.emit(spark ? 0.12 + height * 0.12 : life);
      const radial = heal ? 0.4 : 1 + this.random() * 4;
      p.v.set(Math.cos(angle) * radial, height * 5, Math.sin(angle) * radial);
      p.p.copy(point);

      if (heal) {
        p.p.addScaledVector(p.v, 1.8);
        p.p.y = point.y - 0.9 + this.random() * 0.5;
        p.v.y = 1.3 + height;
      }

      if (celebrate) {
        p.v.y += 4;
      }

      if (normal) {
        if (p.v.dot(normal) < 0) {
          p.v.reflect(normal);
        }

        p.v.addScaledVector(normal, 0.7);
      }

      p.tint = tint;

      if (i % 3 === 0) {
        p.tint = celebrate ? gold : ink;
      }

      p.size = size * (0.5 + this.random() * 0.62);
      p.spin = angle;
      p.kind = kind;
    }
  }

  draw(batch: InkBatch, dt: number, reduce: boolean) {
    this.particles.draw(dt, (bit, t) => {
      const { p, v, tint, size, spin, kind } = bit;
      const heal = kind === "cross";
      const spark = kind === "spark";
      const d = p.distanceTo(batch.eye);
      const scale = Math.min(size, d * 0.069) * Math.min(1, (1 - t) * 3);
      const clip = Math.min(1, Math.max(0, (d - 0.44) * 1.8));
      const opacity = clip * (reduce ? 0.47 : 1);

      if (spark) {
        this.tail.copy(p).addScaledVector(v, -0.065 * (1 - t));
        batch.stroke(this.tail, p, 0, scale, tint, opacity);
      } else if (heal) {
        batch.face(p, scale, 0.08 * Math.sin(spin + t * 4));
        cross(batch, opacity);
      } else {
        const roll = reduce ? 0 : t * 8;
        batch.face(p, scale, spin + roll, Math.cos(spin - roll));
        folded(batch, tint, opacity);
      }

      if (!heal) {
        v.y -= dt * 12;
      }

      if (!heal && p.y <= 0.035 && v.y < 0) {
        v.multiplyScalar(0.48);
        v.y *= -0.62;
      }

      this.direction.copy(v);

      if (reduce) {
        this.direction.multiplyScalar(0.37);
      }

      p.addScaledVector(this.direction, dt);
      p.y = Math.max(0.035, p.y);
    });
  }
}
