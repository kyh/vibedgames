import * as T from "three";
import { crack } from "./cracks.ts";
import { dust, dustRing } from "./dust.ts";
import { rubble } from "./rubble.ts";
import { slab } from "./slabs.ts";
import type { Stage } from "./types.ts";

interface Breaking {
  at: T.Vector3;
  color?: T.ColorRepresentation;
  heat?: number;
  hold?: number;
  rise?: number;
  mess?: number;
  delay?: number;
}

export interface CraterOptions extends Breaking {
  /** Metres to the outer rim. The cracks run a little further. */
  radius: number;
  /** For a cone: its direction and the radians to each side. */
  way?: T.Vector3;
  arc?: number;
  /** Seconds the break takes to run from the middle to the rim. Default 0.1. */
  spread?: number;
}

export interface FurrowOptions extends Breaking {
  way: T.Vector3;
  length: number;
  /** Half its width in metres. */
  radius: number;
  /** Seconds the wave takes from end to end. Default 0.45. */
  travel?: number;
}

const point = new T.Vector3();
const side = new T.Vector3();
const out = new T.Vector3();
const lump = new T.Vector3();
const ember = new T.Color();
const mix = T.MathUtils.lerp;

const between = (a: number, b: number) => mix(a, b, Math.random());

const settle = (stage: Stage, at: T.Vector3, size: number, delay: number) => {
  dust(stage, { at, count: 1, delay, density: 0.32, life: [0.7, 1.1], size, speed: 0.4 });
};

const RINGS = [
  { from: 0.2, many: 9, size: 0.3, tall: 0.55, tilt: 0.5, to: 0.44 },
  { from: 0.46, many: 15, size: 0.56, tall: 1.15, tilt: 1, to: 0.7 },
  { from: 0.64, many: 20, size: 0.5, tall: 1, tilt: 0.85, to: 0.92 },
  { from: 0.9, many: 13, size: 0.3, tall: 0.45, tilt: 0.4, to: 1.2 },
];

const partOf = (arc: number) => Math.min(1, arc / Math.PI) ** 0.55;

const plates = (stage: Stage, options: CraterOptions) => {
  const { arc = Math.PI, at, delay = 0, heat = 0, hold = 2.4, radius, rise = 1 } = options;
  const { spread = 0.1, way } = options;
  const whole = arc >= Math.PI;
  const heading = way ? Math.atan2(way.z, way.x) : 0;
  const grand = Math.min(1.25, 0.62 + radius * 0.12) * rise;

  const crowd = (0.55 + radius * 0.19) * (stage.low ? 0.55 : 1) * partOf(arc);

  for (const ring of RINGS) {
    const many = Math.max(3, Math.round(ring.many * crowd));
    const start = Math.random() * 6;

    for (let i = 0; i < many; i += 1) {
      const turn = whole
        ? start + ((i + between(-0.35, 0.35)) / many) * Math.PI * 2
        : heading + ((i + Math.random()) / many - 0.5) * 2 * arc * 0.92;

      const far = between(ring.from, ring.to) * radius;
      const big = between(0.5, 1) ** 1.4 * (Math.random() < 0.18 ? 1.45 : 1);
      const width = ring.size * grand * big;
      const stands = hold * between(0.72, 1.05) + (1 - far / radius) * 0.25;
      const over = Math.random() < 0.2 ? Math.PI : 0;
      const wait = delay + (far / radius) * spread + Math.random() * 0.035;

      slab(stage, {
        delay: wait,
        ember,
        heat,
        hold: stands,
        lean: turn + Math.PI + over + between(-0.55, 0.55),
        lift: ring.tall * width * between(0.35, 0.85),
        sinks: between(0.45, 0.8),
        thick: width * between(0.4, 0.75),
        tilt: ring.tilt * between(0.45, 1.35) * (over ? 0.5 : 1),
        width,
        x: at.x + Math.cos(turn) * far,
        z: at.z + Math.sin(turn) * far,
      });

      if (i % 4 === 0) {
        point.set(at.x + Math.cos(turn) * far, 0.1, at.z + Math.sin(turn) * far);
        settle(stage, point, width * 0.9, wait + stands + 0.15);
      }
    }
  }
};

const litter = (stage: Stage, options: CraterOptions) => {
  const { arc = Math.PI, at, delay = 0, heat = 0, hold = 2.4, mess = 1, radius } = options;
  const { spread = 0.1, way } = options;
  const whole = arc >= Math.PI;
  point.copy(at).setY(0.1);

  const cast = whole
    ? undefined
    : out
        .copy(way ?? at)
        .setY(0.9)
        .normalize();

  rubble(stage, {
    at: point,
    count: (10 + radius * 9) * mess * partOf(arc),
    delay,
    heat: heat * 0.6,
    life: [hold * 0.5, hold * 1.1],
    radius: radius * 0.45,
    size: [0.025, 0.075 + 0.018 * radius],
    speed: [2.5, 5 + radius * 0.75],
    spread: whole ? 0.75 : 0.5,
    way: cast,
  });

  if (cast) {
    for (let i = 0.25; i <= 0.9; i += 0.2) {
      dust(stage, {
        at: lump.copy(point).addScaledVector(way ?? cast, radius * i),
        count: 4 * mess,
        delay: delay + i * spread,
        density: 0.32,
        life: [0.6, 1.2],
        over: 0.06,
        radius: radius * i * Math.sin(Math.min(arc, 1.5)) * 0.8,
        size: [0.35, 0.5 + radius * 0.1],
        speed: [1.5, 4],
        spread: 0.6,
        way: cast,
      });
    }

    return;
  }

  dustRing(stage, {
    at: point,
    count: (9 + radius * 3) * mess,
    delay: delay + 0.02,
    density: 0.42,
    drag: 3,
    life: [0.7, 1.5],
    radius: radius * 0.4,
    size: [0.35 + radius * 0.08, 0.55 + radius * 0.16],
    speed: [radius * 0.9, radius * 2],
  });

  dust(stage, {
    at: point,
    count: 5 * mess,
    delay,
    density: 0.4,
    drag: 2.6,
    life: [0.6, 1.2],
    radius: radius * 0.25,
    size: [0.4, 0.5 + radius * 0.14],
    speed: [1.5, 2.5 + radius * 0.5],
    spread: 0.6,
  });
};

/**
 * Something lands so hard that the floor gives way: a crushed middle, a rim of slabs torn up and
 * turned to face the blow, cracks that run on past them, stones and dust. For a circle or a cone.
 */
export const crater = (stage: Stage, options: CraterOptions) => {
  const { arc = Math.PI, at, delay = 0, heat = 0, hold = 2.4, mess = 1, radius } = options;
  const { spread = 0.1, way } = options;
  ember.set(options.color ?? "#ff5a1c");

  crack(stage, {
    arc: arc >= Math.PI ? 4 : arc,
    at,
    color: ember,
    delay,
    heat,
    life: hold + 2.6,
    radius: radius * 1.5,
    spread: spread * 1.6,
    way,
  });

  plates(stage, options);

  if (mess > 0) {
    litter(stage, options);
  }
};

/** A wave of broken floor that runs from `at` along `way`, higher as it goes, with a cleft behind it. */
export const furrow = (stage: Stage, options: FurrowOptions) => {
  const { at, delay = 0, heat = 0, hold = 2.2, length, mess = 1, radius, rise = 1 } = options;
  const { travel = 0.45, way } = options;
  ember.set(options.color ?? "#ff5a1c");
  side.set(-way.z, 0, way.x);
  const heading = Math.atan2(way.z, way.x);

  crack(stage, {
    at,
    color: ember,
    delay,
    heat,
    length,
    life: hold + 2.6,
    radius: radius * 1.15,
    spread: travel,
    way,
  });

  const steps = Math.max(4, Math.round((length / (0.42 + radius * 0.16)) * (stage.low ? 0.6 : 1)));

  for (let i = 0; i < steps; i += 1) {
    const along = (i + between(0.1, 0.9)) / steps;
    const wait = delay + along * travel;
    const swell = mix(0.62, 1.15, along ** 0.8) * rise * Math.min(1.2, 0.5 + radius * 0.42);

    for (const hand of [-1, 1]) {
      const off = hand * radius * between(0.24, 0.86);
      const width = between(0.3, 0.62) * swell * (Math.random() < 0.15 ? 1.4 : 1);
      point
        .copy(at)
        .addScaledVector(way, along * length)
        .addScaledVector(side, off);

      slab(stage, {
        delay: wait + Math.abs(off / radius) * 0.05 + Math.random() * 0.03,
        ember,
        heat,
        hold: hold * between(0.75, 1.05),
        lean: heading + Math.PI - hand * between(0.5, 1.5),
        lift: width * between(0.3, 0.75),
        sinks: between(0.45, 0.8),
        thick: width * between(0.34, 0.6),
        tilt: between(0.35, 1.05),
        width,
        x: point.x,
        z: point.z,
      });
    }

    if (i % 2 === 0 && mess > 0) {
      point
        .copy(at)
        .addScaledVector(way, along * length)
        .setY(0.1);
      out.copy(way).multiplyScalar(0.7).setY(1).normalize();

      dust(stage, {
        at: point,
        count: 2 * mess,
        delay: wait + 0.03,
        density: 0.36,
        life: [0.6, 1.2],
        radius: radius * 0.6,
        size: [0.35, 0.45 + radius * 0.35],
        speed: [1, 3],
        spread: 0.8,
        way: out,
      });

      rubble(stage, {
        at: point,
        count: 4 * mess,
        delay: wait,
        heat: heat * 0.6,
        life: [hold * 0.5, hold],
        radius: radius * 0.5,
        size: [0.02, 0.085],
        speed: [2.5, 6],
        spread: 0.7,
        way: out,
      });

      settle(stage, point, 0.5, wait + hold + 0.2);
    }
  }
};
