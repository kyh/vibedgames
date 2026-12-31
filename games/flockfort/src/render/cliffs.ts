import * as THREE from "three";

import { seeded } from "../shared/random.ts";
import type { Ramp, Relief } from "../sim/relief.ts";
import { Tier } from "./brows.ts";
import type { Brow } from "./brows.ts";
import { lie } from "./lie.ts";
import { PAINT as P } from "./palette.ts";
import { block, hewn, part, weld } from "./shapes.ts";
import { Sheet } from "./sheet.ts";

const WHITE = new THREE.Color("#ffffff");
const DEEP = new THREE.Color("#5d5674");
const BACK = [0, 1] as const;

const LIP = [
  { down: 0.02, out: -0.3 },
  { down: -0.03, out: -0.06 },
  { down: 0.04, out: 0.2 },
  { down: 0.17, out: 0.27 },
] as const;

const COURSES = [
  { foot: -0.06, high: 0.64, out: 0.7, wide: 1.25 },
  { foot: 0.46, high: 0.58, out: 0.58, wide: 1.02 },
] as const;

const TONES = [P.stone, P.stoneLight, "#b3a9ae", P.stone, P.stoneDark, "#bdb6bd"] as const;

const TREADS = ["#e2dcda", "#cdc5cb", "#eeeae2", "#bfb6c0", "#d8cfc8"] as const;
const RISER = new THREE.Color("#7a6276");
const CREASE = "#5d5173";
const STAIRS = 4;
const KERBS = 5;
const ENDS = 0.26;
const BED = 0.45;

/** Where the front of a cliff's stone stands, how it is turned and how large it is. */
export interface Slab {
  x: number;
  y: number;
  z: number;
  turn: number;
  wide: number;
  high: number;
  deep: number;
  /** How bright its paint is, from 0 to 1; whole when left out. */
  glow?: number;
}

const loft = (
  sheet: Sheet,
  loop: Brow[],
  rows: number,
  place: (b: Brow, row: number) => readonly [out: number, y: number],
  tone: THREE.Color,
) => {
  const first = sheet.count;

  for (const b of loop) {
    for (let r = 0; r < rows; r += 1) {
      const [out, y] = place(b, r);
      sheet.spot(b.x + b.nx * out, y, b.z + b.nz * out, tone);
    }
  }

  for (let i = 0; i < loop.length; i += 1) {
    const [a, b] = [first + i * rows, first + ((i + 1) % loop.length) * rows];

    for (let r = 0; r < rows - 1; r += 1) {
      sheet.quad(a + r, b + r, a + r + 1, b + r + 1);
    }
  }
};

const lip = (b: Brow, row: number) => {
  const { down, out } = LIP[LIP.length - 1 - row] ?? LIP[0];
  const drop = Math.min(1, (b.top - b.foot) / 0.5);
  const hem = 0.5 + Math.abs(Math.sin(b.along * 2.6 + Math.sin(b.along * 0.9) * 1.4)) * 1.5;

  return [
    out > 0 ? out * drop * (b.stairs ? 0.4 : 1) : out,
    (b.stairs ? -0.24 : 0) + b.top - down * hem * drop,
  ] as const;
};

const back = (b: Brow, row: number) => [0.02, row === 0 ? b.foot - 0.05 : b.top - 0.02] as const;

const wallUp = (tier: Tier, loop: Brow[], rng: () => number) => {
  const slabs: Slab[] = [];
  const long = (loop.at(-1)?.along ?? 0) + 0.2;

  for (const { foot, high, out, wide } of COURSES) {
    const many = Math.max(4, Math.round(long / wide));

    for (let i = 0; i < many; i += 1) {
      const along = ((i + (rng() - 0.5) * 0.4) / many + 1) % 1;
      const b = loop[Math.floor(along * loop.length)];
      const drop = b ? b.top - b.foot : 0;

      if (b && drop > (foot > 0 ? 0.7 : 0.18)) {
        const grown = 0.9 + rng() * 0.32;
        const jut = tier.farFrom(b.x + b.nx * out, b.z + b.nz * out) - out;
        const front = out - Math.max(0, jut) + (rng() - 0.5) * 0.12;
        slabs.push({
          deep: 0.62 + rng() * 0.24,
          high: high * drop * grown,
          turn: Math.atan2(b.nx, b.nz) + (rng() - 0.5) * 0.34,
          wide: (long / many) * (1.02 + rng() * 0.26),
          x: b.x + b.nx * front,
          y: b.foot + foot * drop,
          z: b.z + b.nz * front,
        });
      }
    }
  }

  return slabs;
};

/** The stones cliffs are built from, each one tile big with its foot on the ground. */
export const slabStones = () =>
  TONES.map((tone, i) =>
    part(hewn(1, 1, 1, i * 2.7 + 1.3), tone, { at: [0, 0.5, -0.5], wash: 0.8 }),
  );

const riser = (g: THREE.BufferGeometry) => {
  const normal = g.getAttribute("normal");
  const color = g.getAttribute("color");
  const mix = new THREE.Color();

  for (let i = 0; i < normal.count; i += 1) {
    mix.fromBufferAttribute(color, i);
    mix.lerp(RISER, Math.min(1, Math.max(0, 0.8 - normal.getY(i)) * 1.6) * 0.72);
    color.setXYZ(i, mix.r, mix.g, mix.b);
  }

  return g;
};

/** The worn treads stairs are laid from: tops level with the ground, fronts and backs in shade. */
export const stairStones = () =>
  TREADS.map((tone, i) =>
    weld([
      riser(
        part(block(1, 0.6, 1, 0.12), tone, {
          at: [0, -0.3, 0],
          wash: 0.5,
          wobble: 0.045 + (i % 3) * 0.012,
        }),
      ),
      part(block(0.97, 0.3, 0.24, 0.03), CREASE, { at: [0, -0.49, 0.5], wash: 0 }),
    ]),
  );

const flight = (ramp: Ramp) => {
  const { deep, dx, dy, wide, x, y } = ramp;
  const [w, h] = dx === 0 ? [wide, deep] : [deep, wide];

  return (across: number, along: number) => ({
    x: x + w / 2 + dx * along - dy * across,
    z: y + h / 2 + dy * along + dx * across,
  });
};

const treads = (ramp: Ramp, rng: () => number) => {
  const { deep, dx, dy, wide } = ramp;
  const place = flight(ramp);
  const run = deep / STAIRS;
  const dim = dy > 0 ? 0.36 : 0.62;

  return Array.from({ length: STAIRS }, (_, step) => {
    const along = (step + 0.5) * run - deep / 2;
    const [a, b] = [0.24 + rng() * 0.18, 0.58 + rng() * 0.2];
    const ends = step === 0 ? 0 : dx * ENDS;
    const long = wide - (dx === 0 ? 0.3 : 0.16) + Math.abs(ends);

    const cuts = (step % 3 === 1 ? [0, (a + b) / 2, 1] : [0, a, b, 1]).map(
      (k) => (k - 0.5) * long + ends / 2,
    );

    return cuts.slice(1).map((end, n) => {
      const from = cuts[n] ?? 0;
      const last = step === STAIRS - 1;
      const spot = place((from + end) / 2, along + (last ? -0.12 : (rng() - 0.5) * 0.08));
      const high = place(0, along + run * (last ? 0.46 : 0.2));

      return {
        ...spot,
        deep: run * 1.42,
        glow: dim + ((1 - dim) * step) / (STAIRS - 1) + (rng() - 0.5) * 0.08,
        high: 1,
        turn: Math.atan2(-dx, -dy) + (rng() - 0.5) * 0.06,
        wide: end - from + 0.03,
        y: lie(high.x, high.z) + (last ? 0.03 : 0.1 + rng() * 0.04),
      };
    });
  }).flat();
};

const kerbs = (ramp: Ramp, rng: () => number) => {
  const { deep, dx, dy, wide } = ramp;
  const place = flight(ramp);

  return [-1, 1].flatMap((side) =>
    (dx === side ? [0, KERBS - 1] : [...Array.from({ length: KERBS }).keys()]).map((i) => {
      const along = ((i + 0.5) / KERBS - 0.5) * (deep + 0.7) + (rng() - 0.5) * 0.14;
      const inner = place(side * (wide / 2 - 0.3), Math.min(deep / 2, along));
      const spot = place(side * (wide / 2 + 0.2), along);
      const big = i === 0 || i === KERBS - 1 ? 1.25 : 0.85 + rng() * 0.3;

      return {
        ...spot,
        deep: 0.52 * big,
        high: 0.74 * big,
        turn: Math.atan2(-dy * side, dx * side) + (rng() - 0.5) * 0.4,
        wide: 0.9 * big,
        y: lie(inner.x, inner.z) - 0.36,
      };
    }),
  );
};

/** Where grass grows at the foot of a map's kerbs. */
export const kerbGrass = (relief: Relief, seed: number) => {
  const rng = seeded(seed + 401);

  const tuftAt = (ramp: Ramp, across: number, along: number) => ({
    ...flight(ramp)(across, along),
    size: 0.8 + rng() * 0.6,
    turn: rng() - 0.5,
  });

  return relief.ramps.flatMap((ramp) =>
    [-1, 1].flatMap((side) => [
      ...Array.from({ length: 9 }, () =>
        tuftAt(
          ramp,
          side * (ramp.wide / 2 + 0.62 + rng() * 0.24),
          (rng() - 0.56) * (ramp.deep + 1),
        ),
      ),
      ...Array.from({ length: 4 }, () =>
        tuftAt(
          ramp,
          side * (0.9 + rng() * (ramp.wide / 2 - 1.1)),
          ramp.deep / 2 + 0.08 + rng() * 0.1,
        ),
      ),
    ]),
  );
};

/** Where the stones of a map's stairs lie: a flight of treads up each ramp, and the kerbs beside it. */
export const stairsOf = (relief: Relief, seed: number) => {
  const rng = seeded(seed + 211);

  return {
    kerbs: relief.ramps.flatMap((ramp) => kerbs(ramp, rng)),
    treads: relief.ramps.flatMap((ramp) => treads(ramp, rng)),
  };
};

const paved = (relief: Relief, x: number, z: number) =>
  relief.ramps.some((ramp) => {
    const [w, h] = ramp.dx === 0 ? [ramp.wide, ramp.deep] : [ramp.deep, ramp.wide];

    return x > ramp.x && x < ramp.x + w && z > ramp.y && z < ramp.y + h;
  });

const underlay = (sheet: Sheet, ramp: Ramp) => {
  const place = flight(ramp);
  const { deep, dx, dy, wide } = ramp;
  const first = sheet.count;

  for (let i = 0; i <= 12; i += 1) {
    const along = (i / 12 - 0.5) * (deep - 0.04);

    for (const side of [-1, 1]) {
      const { x, z } = place(side * (wide / 2 - 0.12), along);
      const inner = place(side * (wide / 2 - 0.3), along);
      sheet.spot(x, lie(inner.x, inner.z) - 0.02, z, RISER);
    }
  }

  for (let i = 0; i < 12; i += 1) {
    const a = first + i * 2;

    if (dx + dy > 0 === (dx === 0)) {
      sheet.quad(a, a + 2, a + 1, a + 3);
    } else {
      sheet.quad(a, a + 1, a + 2, a + 3);
    }
  }
};

/** The hills of a map: grass tops with a hanging lip, the dark behind the stones, and the stones. */
export const cutHills = (relief: Relief, seed: number) => {
  const rng = seeded(seed + 97);
  const lawn = new Sheet();
  const dark = new Sheet();
  const brows: Brow[] = [];
  const slabs: Slab[] = [];

  for (const level of [1, 2]) {
    const tier = new Tier(relief, level);

    for (let i = 0; i < tier.tops.length; i += 3) {
      const from = lawn.count;

      for (const [x, z] of tier.tops.slice(i, i + 3)) {
        lawn.spot(x, tier.topAt(x, z) - (paved(relief, x, z) ? BED : 0), z, WHITE);
      }

      lawn.tri(from, from + 1, from + 2);
    }

    for (const loop of tier.loops) {
      brows.push(...loop);
      loft(lawn, loop, LIP.length, lip, WHITE);
      loft(dark, loop, BACK.length, back, DEEP);
      slabs.push(...wallUp(tier, loop, rng));
    }
  }

  for (const ramp of relief.ramps) {
    underlay(dark, ramp);
  }

  return { brows, dark: dark.done(), lawn: lawn.done(true), slabs };
};
