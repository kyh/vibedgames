import { Vector3 } from "three";
import type { Object3D } from "three";
import { InkBatch, ink, turn, white } from "./ink-effects.ts";
import { chest } from "./motion.ts";
import { pool } from "./paper-effects.ts";
import type { Actor, Point } from "./sim.ts";
import { spells } from "./spell-effects.ts";

type Slot = "shift" | "ability";

interface Cast {
  caster: Actor | null;
  start: Vector3;
  slot: Slot;
}

const radial = (p: Vector3, origin: Point, angle: number, radius: number, y: number) =>
  p.set(origin.x + Math.sin(angle) * radius, origin.y + y, origin.z - Math.cos(angle) * radius);

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const spread = (t: number) => 1 - (1 - t) ** 4;
const up = new Vector3(0, 1, 0);

export class CastArt {
  readonly foreground = new InkBatch(1200);
  private readonly anchors = Array.from({ length: 6 }, () => new Vector3());
  private readonly hands: (Object3D | undefined)[] = [];
  private readonly casts = pool<Cast>(12, () => ({
    caster: null,
    slot: "ability",
    start: new Vector3(),
  }));
  private readonly origin = new Vector3();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly c = new Vector3();
  private readonly tip = new Vector3();
  private readonly sections: number;
  private readonly camera = new Vector3();
  private readonly world: InkBatch;
  private time = 1;
  private slot: Slot = "ability";

  constructor(world: InkBatch, small: boolean) {
    this.sections = small ? 8 : 12;
    this.world = world;
  }

  reset() {
    this.casts.reset();
    this.hands.length = 0;
    this.time = 1;
    this.foreground.mesh.visible = false;
  }

  bind(id: number, hand: Object3D | undefined) {
    this.hands[id] = hand;
  }

  socket(id: number) {
    return id === 0 ? this.origin : this.anchors[id];
  }

  emit(actor: Actor, slot: Slot) {
    if (actor.id === 0) {
      this.time = 0;
      this.slot = slot;
    }

    const cast = this.casts.emit(slot === "shift" ? 0.6 : 0.72);
    this.socket(actor.id)?.copy(chest(actor));
    cast.caster = actor;
    cast.slot = slot;
    cast.start.copy(actor);
  }

  private slice(tint: number, opacity: number) {
    const { a, b, c, world } = this;
    const d = Math.min(a.distanceTo(world.eye), b.distanceTo(world.eye), c.distanceTo(world.eye));
    const alpha = opacity * clamp((d - 0.75) * 1.33);

    if (alpha > 0.01) {
      world.fold(a, b, c, tint, alpha);
    }
  }

  private fault(origin: Point, radius: number, t: number, tint: number, alpha: number) {
    const { a, b, c, tip, sections, world } = this;
    const progress = spread(t);
    const r = radius * (0.18 + 0.82 * progress);
    const lift = Math.sin(Math.PI * progress) * 0.44 + (1 - t) * 0.45;

    for (let i = 0; i < sections; i += 1) {
      const angle = (turn * (i + 0.25)) / sections;
      const length = r - (i % 2) * 0.62;
      radial(a, origin, angle, length * 0.35, 0.046);
      radial(b, origin, angle - 0.09, length * 0.72, 0.046);
      radial(c, origin, angle + 0.02, length, 0.046);
      world.filament(a, b, 0.015, 0.051, tint, alpha);
      world.filament(b, c, 0.051, 0.013, tint, alpha);
      radial(tip, origin, angle, length + 0.46, 0.045);
      world.stroke(c, tip, 0.04, 0, ink, alpha);
      a.copy(c);
      radial(b, origin, angle - 0.085, length - 0.42, 0.04);
      radial(c, origin, angle + 0.07, length + 0.25, lift * (i % 2 ? 0.44 : 1));
      this.slice(tint, alpha);
      radial(b, origin, angle + 0.085, length - 0.31, 0.04);
      this.slice(tint, alpha * 0.6);
    }
  }

  private surf(origin: Point, range: number, t: number, tint: number, alpha: number) {
    const { a, b, c, tip, sections, world } = this;
    const inward = range < 0;
    const progress = inward ? 1 - t * t : spread(t);
    const r = Math.abs(range) * (0.16 + 0.84 * progress);
    const step = turn / sections;

    for (let i = 0; i < sections; i += 1) {
      const angle = step * i + t * (inward ? -0.88 : 0.51);
      const h = (i % 2 ? 1.02 : 0.6) * (1 - t * t);
      radial(a, origin, angle, r, 0.06);
      radial(b, origin, angle + step * 0.94, r, 0.06);
      radial(c, origin, angle + step * 1.18, r - 0.4, h);
      this.slice(tint, alpha * 0.76);
      radial(b, origin, angle + step * 0.83, r - 0.73, 0.06);
      this.slice(tint, alpha * 0.54);
      radial(tip, origin, angle + step * 1.37, r - 0.23, h * 0.71);
      world.filament(c, tip, 0.064, 0, tint, alpha);
      a.copy(c);
      radial(b, origin, angle + step * 1.25, r - 0.31, h * 1.2);
      radial(c, origin, angle + step * 1.6, r - 0.1, h * 1.21 + t * 0.37);
      this.slice(white, alpha);
    }
  }

  private beat(origin: Point, range: number, t: number, tint: number, alpha: number) {
    const { a, b, c, sections, world } = this;
    const r = range * (0.16 + 0.84 * spread(t));
    const step = turn / sections;
    const level = 0.17 + t * 0.25;
    radial(a, origin, 0, r, level);

    for (let i = 0; i < sections; i += 1) {
      const angle = i * step;
      const amplitude = (0.56 + 0.22 * Math.sin(i * 2 + t * 9)) * (1 - t * t);
      radial(b, origin, angle + step * 0.34, r, level);
      radial(c, origin, angle + step * 0.44, r, level + amplitude);
      world.filament(a, b, 0.045, 0.045, tint, alpha);
      world.filament(b, c, 0.064, 0.025, tint, alpha);
      radial(b, origin, angle + step * 0.6, r, 0.036);
      world.filament(c, b, 0.04, 0.06, tint, alpha);
      radial(a, origin, angle + step, r, level);
      world.filament(b, a, 0.06, 0.045, tint, alpha);
    }
  }

  private petals(origin: Point, range: number, t: number, tint: number, alpha: number) {
    const { a, b, c, sections } = this;
    const inward = range < 0;
    const r = Math.abs(range) * (0.16 + 0.84 * (inward ? (1 - t) ** 2 : spread(t)));
    const step = turn / sections;

    for (let i = 0; i < sections; i += 1) {
      const angle = step * i + t * (inward ? 1.2 : -0.45);
      const radius = r * (i % 2 ? 0.68 : 1);
      const height = (0.64 + 0.23 * Math.sin(i * 7)) * (inward ? 1 - t : 1 + t * 0.3);
      const y = 0.058 + (inward ? 0.48 * t : t * t * 0.5);
      radial(a, origin, angle, radius, y);
      radial(b, origin, angle + step * 0.12, radius * 0.94, y + height * 0.52);
      radial(c, origin, angle + step * 0.26, radius + (inward ? -0.71 : 0.35), y + height);
      this.slice(tint, alpha);
      radial(b, origin, angle + step * 0.34, radius * 0.95, y + height * 0.42);
      this.slice(tint, alpha * 0.81);
    }
  }

  private shell(actor: Actor, t: number, tint: number, alpha: number) {
    const { a, b, c } = this;
    const overhead = actor.hero === 9;
    const reverse = actor.hero === 4;
    const progress = reverse ? 1 - spread(t) : spread(t);
    const r = (overhead ? 0.42 : 0.77) + progress * (reverse ? 1.52 : 0.42);
    const y = overhead ? 1.96 + t * 0.42 : 0.18;
    const step = turn / 8;

    for (let i = 0; i < 8; i += 1) {
      if (actor.id === 0 && i === 0) {
        continue;
      }

      const angle = step * i - actor.yaw + t * 0.19;
      const h = overhead ? 0.32 + (i % 2) * 0.34 : 1.09;
      radial(a, actor, angle, r * 0.9, y);
      radial(b, actor, angle + step * 0.44, r, y + h * 0.45);
      radial(c, actor, angle, r * (overhead ? 1.55 : 0.91), y + h);
      this.slice(tint, alpha * 0.78);
      radial(b, actor, angle - step * 0.44, r, y + h * 0.45);
      this.slice(tint, alpha * 0.5);
    }
  }

  private wings(actor: Actor, t: number, tint: number, alpha: number) {
    const { a, b, c } = this;
    const backwards = actor.hero === 6;
    const yaw = -actor.yaw + (backwards ? Math.PI : 0);

    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        const angle = yaw + side * (1.13 + i * 0.12);
        const h = 1.55 - i * 0.37;
        radial(a, actor, angle, 0.34, h);
        radial(b, actor, angle + side * 0.32, 0.81, h - 0.24);
        radial(c, actor, angle + side * 1.5, 1.65 + spread(t) - i * 0.31, h + t * 0.42);
        this.slice(tint, alpha);
      }
    }
  }

  blade(model: Object3D, tint: number) {
    const { a, b, c, world } = this;

    if (model.scale.x < 0.48) {
      return;
    }

    model.updateMatrix();

    for (const side of [-1, 1]) {
      c.set(0.8 * side, 0.05, 0.32);
      a.copy(c).applyMatrix4(model.matrix);
      world.star(a, model.scale.x * 0.135, tint, 0.94, model.rotation.y);

      for (let i = 0; i < 5; i += 1) {
        b.copy(c)
          .applyAxisAngle(up, -(i + 1) * 0.33)
          .applyMatrix4(model.matrix);
        const alpha = 1 - i / 5;
        world.filament(a, b, 0.045 * alpha, 0.009 * (4 - i), tint, alpha);
        a.copy(b);
      }
    }
  }

  private discharge(origin: Point, radius: number, t: number, tint: number, alpha: number) {
    const { a, b, c, sections, world } = this;
    const r = radius * (0.32 + spread(t) * 0.68);
    const step = turn / sections;

    for (let i = 0; i < sections; i += 1) {
      const angle = i * step + 0.21;
      const length = r * (i % 2 ? 0.74 : 1);
      radial(a, origin, angle, 0.54, 0.46);
      radial(b, origin, angle + 0.18, length * 0.68, 0.21);
      radial(c, origin, angle - 0.09, length * 0.54, 0.47);
      world.filament(a, b, 0, 0.043, tint, alpha);
      world.filament(b, c, 0.043, 0.067, tint, alpha);
      radial(a, origin, angle + 0.18, length, 0.23 + (i % 2) * 0.52);
      world.filament(c, a, 0.067, 0, tint, alpha);
    }
  }

  private focus(t: number, tint: number, opacity: number) {
    const { a, b, c, foreground } = this;
    const r = 0.08 + (1 - t) ** 4 * 0.27;

    for (const x of [-1, 1]) {
      for (const y of [-1, 1]) {
        a.set(r * x, r * y, -1);
        b.set(r * x * 0.36, r * y, -1);
        c.set(r * x, r * y * 0.36, -1);
        foreground.filament(a, b, 0.0048, 0, tint, opacity);
        foreground.filament(a, c, 0.0048, 0, tint, opacity);
      }
    }
  }

  hand(actor: Actor, seal: Object3D | undefined, dt: number, reduced: boolean) {
    const { a, b, c, origin, foreground, time, slot } = this;
    this.time = Math.min(1, time + dt / 0.4);

    if (time >= 1 || !seal || !seal.visible || actor.hp <= 0 || reduced) {
      foreground.mesh.visible = false;

      return null;
    }

    const { hero } = actor;
    const { tint } = spells[hero];
    const shift = slot === "shift";
    const focus = spells[hero][slot] < 0;
    const m = spread(time);
    const opacity = clamp((1 - time) * 3) * clamp(time * 7);
    const count = hero === 1 || hero === 4 ? 6 : 9;
    const step = turn / count;
    const r = 0.092 + 0.053 * (focus ? 1 - m : m);
    seal.getWorldPosition(origin);
    foreground.begin(this.camera, 0, 0);

    if (hero === 6 && !shift) {
      this.focus(time, tint, opacity);
    }

    for (let i = 0; i < count; i += 1) {
      const angle = i * step + 0.17 + time * (shift ? 1.9 : -1.3);
      const x = Math.cos(angle);
      const y = Math.sin(angle);
      const pulse = 0.5 + 0.5 * Math.sin(i * 4 + time * 8);
      const reach = r + 0.023 + pulse * 0.048;
      a.set(x * r, y * r, -0.04).add(origin);
      b.set(x * r - y * 0.039, y * r + x * 0.039, -0.045).add(origin);
      c.set(x * reach - y * 0.043, y * reach + x * 0.043, -0.11 * pulse).add(origin);

      if (hero === 7 || hero === 5) {
        b.set((x * 0.77 - y * 0.14) * r, (y * 0.77 + x * 0.14) * r, -0.065).add(origin);
        foreground.filament(origin, b, 0, 0.006, tint, opacity);
        foreground.filament(b, a, 0.006, 0.009, tint, opacity);
        foreground.filament(a, c, 0.009, 0, tint, opacity);
      } else if (hero === 1 || hero === 4 || hero === 9) {
        const h = angle + step * 0.67;
        b.set(Math.cos(h) * r, Math.sin(h) * r, -0.04).add(origin);
        foreground.filament(a, b, 0.002, 0.006, tint, opacity);
        foreground.fold(a, b, c, tint, opacity);
      } else {
        foreground.fold(a, b, c, tint, opacity);
      }

      if (i % 2 === 0) {
        c.x += x * 0.08 * time;
        c.y += (hero === 2 ? 0.15 : y * 0.08) * time;
        foreground.face(c, 0.009 + pulse * 0.012, angle);
        foreground.bar(ink, opacity, 0.19, 1);
        foreground.bar(tint, opacity, 1, 0.21);
        foreground.bar(white, opacity, 0.27, 0.36);
      }
    }

    foreground.finish();

    return origin;
  }

  draw(dt: number, reduced: boolean, sparks = this.world) {
    this.casts.draw(dt, ({ caster, slot, start }, age) => {
      if (!caster) {
        return;
      }

      const { hero } = caster;
      const { tint } = spells[hero];
      const range = spells[hero][slot];
      const shift = slot === "shift";
      const alpha = (reduced ? 0.42 : 1) * Math.min(1, (1 - age) * 1.55);
      const t = reduced ? 0.28 : age;
      const hand = this.hands[caster.id];
      const anchor = this.anchors[caster.id];

      if (hand && anchor && caster.hp > 0 && age < 0.62) {
        hand.getWorldPosition(anchor);
        const size = Math.min(0.24, anchor.distanceTo(this.world.eye) * 0.039);
        sparks.star(anchor, size * (1 - age), tint, alpha, t * 3);
      }

      if (hero === 1 && !shift) {
        this.fault(start, range, t, tint, alpha);
      } else if (hero === 8) {
        this.surf(start, range, t, tint, alpha);
      } else if (hero === 5) {
        this.beat(start, range, t, tint, alpha);
      } else if (hero === 7) {
        this.discharge(start, range, t, tint, alpha);
      } else if (hero === 2 || (hero === 3 && !shift)) {
        this.petals(start, range, t, tint, alpha);
      } else if (hero === 9 || hero === 1 || (hero === 4 && !shift)) {
        this.shell(caster, t, tint, alpha);
      } else {
        this.wings(caster, t, tint, alpha);
      }
    });
  }
}
