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

interface Row {
  out: number;
  up: number;
  tone: THREE.Color;
}

interface Cut {
  wide: readonly [number, number];
  seam: number;
  loose: number;
  rows: readonly Row[];
}

const row = (out: number, up: number, tone: string) =>
  ({ out, tone: new THREE.Color(tone), up }) satisfies Row;

const ROCK: Cut = {
  loose: 0.1,
  rows: [
    row(0.62, -0.04, "#716a8c"),
    row(0.56, 0.36, "#b6b0c0"),
    row(0.42, 0.42, "#8f89a6"),
    row(0.34, 0.84, "#bdb7c4"),
    row(0.2, 0.97, "#e4dedd"),
    row(0.06, 1.03, "#eee9e2"),
    row(-0.3, 1.02, "#eee9e2"),
  ],
  seam: 0.17,
  wide: [4, 8],
};

const EARTH: Cut = {
  loose: 0.05,
  rows: [
    row(0.6, -0.04, "#8a5a58"),
    row(0.52, 0.24, "#b27a58"),
    row(0.42, 0.46, "#cf9a66"),
    row(0.36, 0.58, "#ad7453"),
    row(0.27, 0.84, "#774a4c"),
    row(0.12, 1, "#774a4c"),
  ],
  seam: 0.09,
  wide: [3, 5],
};

const PAST = 0.62;
const DULL = new THREE.Color("#a39db1");
const CLEAR = 0.16;

const leanOf = (b: Brow) => 0.16 + 0.84 * Math.max(0, b.nz) ** 0.7;

const TURF = [
  { down: 0.02, out: -0.3 },
  { down: -0.03, out: -0.06 },
  { down: 0.05, out: 0.24 },
  { down: 0.27, out: 0.33 },
] as const;

const SHELF = [
  { down: 0.01, out: -0.3 },
  { down: 0.01, out: -0.12 },
  { down: 0.02, out: 0 },
  { down: 0.06, out: 0.03 },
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

const lip = (tier: Tier) => (b: Brow, at: number) => {
  const rows = b.stone ? SHELF : TURF;
  const { down, out } = rows[rows.length - 1 - at] ?? rows[0];
  const drop = Math.min(1, (b.top - b.foot) / 0.5);

  if (b.stairs && b.top - b.foot < 0.3 && out > 0) {
    return [out * 1.6, b.foot - 0.02] as const;
  }

  const hem = 0.5 + Math.abs(Math.sin(b.along * 2.6 + Math.sin(b.along * 0.9) * 1.4)) * 1.3;
  const top = out < 0 ? tier.topAt(b.x + b.nx * out, b.z + b.nz * out) : b.top;
  const laid = b.stairs && b.stone ? 0.24 : 0;

  return [
    out > 0 ? out * drop * Math.max(0.5, leanOf(b)) * (b.stairs ? 0.5 : 1) : out,
    top - laid - down * hem * drop,
  ] as const;
};

const pillars = (loop: Brow[], [least, most]: readonly [number, number], rng: () => number) => {
  const ends: number[] = [];

  for (
    let i = 0;
    i < loop.length - least / 2;
    i += least + Math.floor(rng() * (most - least + 1))
  ) {
    ends.push(i);
  }

  return ends.map((from, n) => ({ from, to: ends[n + 1] ?? loop.length }));
};

const rib = (
  tier: Tier,
  b: Brow,
  rows: readonly Row[],
  { back, step }: { back: number; step: number },
) => {
  const drop = b.top - b.foot;

  if (drop < 0.16) {
    return rows.map(() => [b.x - b.nx * 0.2, b.foot - 0.3, b.z - b.nz * 0.2] as const);
  }

  const full = Math.min(1, drop / 0.6);
  const lean = leanOf(b);
  const most = PAST * lean;
  const over = Math.max(0, tier.farFrom(b.x + b.nx * most, b.z + b.nz * most) - most + CLEAR);
  const laid = b.stairs && b.stone ? 0.24 : 0;

  return rows.map(({ out, up }) => {
    if (out < 0) {
      const [x, z] = [b.x + b.nx * out, b.z + b.nz * out];

      return [x, tier.topAt(x, z) + 0.035 - laid, z] as const;
    }

    const brow = up > 0.9;
    const far = (Math.min(PAST, out - back * (brow ? 0.5 : 1)) * lean - over) * full;
    const high = up > 0.1 && !brow ? up + step * 0.16 : up;

    return [b.x + b.nx * far, b.foot + high * drop - laid * high, b.z + b.nz * far] as const;
  });
};

const cutFace = (sheet: Sheet, tier: Tier, loop: Brow[], rng: () => number) => {
  const { loose, rows, seam, wide } = loop[0]?.stone === true ? ROCK : EARTH;
  const ribs: { bright: number; low: number; spots: (readonly [number, number, number])[] }[] = [];

  for (const { from, to } of pillars(loop, wide, rng)) {
    const [jut, step, bright] = [(rng() - 0.5) * loose * 2, rng() - 0.5, 0.92 + rng() * 0.16];

    for (const [n, along] of [0, 0.16, 0.5, 0.86].entries()) {
      const b = loop[Math.min(loop.length - 1, Math.round(from + (to - from) * along))];

      if (!b) {
        continue;
      }

      const plain = b.stone && b.nz < 0.25;
      const back = n === 0 ? seam : -jut - (rng() - 0.5) * loose;
      ribs.push({
        bright,
        low: b.stone ? Math.min(1, Math.max(0, 1.5 - (b.top - b.foot)) * 1.6) : 0,
        spots: rib(tier, b, rows, plain ? { back: 0, step: 0 } : { back, step }),
      });
    }
  }

  const tone = new THREE.Color();

  for (const [i, here] of ribs.entries()) {
    const next = ribs[(i + 1) % ribs.length] ?? here;

    for (let r = 0; r < rows.length - 1; r += 1) {
      const quad = [here.spots[r], next.spots[r], here.spots[r + 1], next.spots[r + 1]] as const;
      const at = sheet.count;
      tone.copy(rows[r]?.tone ?? WHITE);
      tone
        .lerp(DULL, r > 1 ? Math.max(here.low, next.low) : 0)
        .multiplyScalar(here.bright * (0.97 + rng() * 0.06));

      for (const k of [0, 1, 2, 1, 3, 2] as const) {
        const [x, y, z] = quad[k] ?? [0, 0, 0];
        sheet.spot(x, y, z, tone);
      }

      sheet.tri(at, at + 1, at + 2);
      sheet.tri(at + 3, at + 4, at + 5);
    }
  }
};

const rubble = (tier: Tier, loop: Brow[], rng: () => number) =>
  loop.flatMap((b, i) => {
    const every = b.stone ? 13 : 9;

    if (i % every !== 0 || b.stairs || b.top - b.foot < 0.7 || rng() < 0.35) {
      return [];
    }

    const size = 0.34 + rng() * 0.3;
    const high = b.stone || rng() < 0.6 ? -0.1 : 0.3 + rng() * 0.5;
    const out = (PAST - 0.12 - high * 0.28) * leanOf(b);
    const over = Math.max(0, tier.farFrom(b.x + b.nx * out, b.z + b.nz * out) - out + CLEAR);

    return [
      {
        deep: size,
        high: size * 0.9,
        turn: Math.atan2(b.nx, b.nz) + (rng() - 0.5) * 0.8,
        wide: size * 1.3,
        x: b.x + b.nx * (out - over),
        y: b.foot + high,
        z: b.z + b.nz * (out - over),
      },
    ];
  });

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

const postsOf = (dx: number, side: number) => {
  if (dx === 0) {
    return [...Array.from({ length: KERBS }).keys()];
  }

  return dx === side ? [0, KERBS - 1] : [0];
};

const kerbs = (ramp: Ramp, rng: () => number) => {
  const { deep, dx, dy, wide } = ramp;
  const place = flight(ramp);

  return [-1, 1].flatMap((side) =>
    postsOf(dx, side).map((i) => {
      const along = ((i + 0.5) / KERBS - 0.5) * (deep + 0.7) + (rng() - 0.5) * 0.14;
      const inner = place(side * (wide / 2 - 0.3), Math.min(deep / 2, along));
      const spot = place(side * (wide / 2 + 0.2), along);
      const big = i === 0 || i === KERBS - 1 ? 1.25 : 0.85 + rng() * 0.3;

      return {
        ...spot,
        deep: 0.52 * big,
        high: (dx === -side ? 0.46 : 0.74) * big,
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
      ...Array.from({ length: ramp.dx === -side ? 0 : 9 }, () =>
        tuftAt(
          ramp,
          side * (ramp.wide / 2 + 0.62 + rng() * 0.24),
          (rng() - 0.56) * (ramp.deep + 1),
        ),
      ),
      ...Array.from({ length: ramp.stone ? 4 : 0 }, () =>
        tuftAt(
          ramp,
          side * (0.9 + rng() * (ramp.wide / 2 - 1.1)),
          ramp.deep / 2 + 0.08 + rng() * 0.1,
        ),
      ),
    ]),
  );
};

/** Where mossy boulders mark both sides of a slope's foot, on the hills of grass. */
export const markers = (relief: Relief, seed: number) => {
  const rng = seeded(seed + 503);

  return relief.ramps.flatMap((ramp) =>
    ramp.stone
      ? []
      : [-1, 1].map((side) => ({
          ...flight(ramp)(side * (ramp.wide / 2 + 0.12), 0.42 - ramp.deep / 2),
          size: 0.44 + rng() * 0.1,
          turn: rng() * Math.PI * 2,
        })),
  );
};

/** Where the stones of a map's ramps lie: treads up each stair, and the kerbs beside it. */
export const stairsOf = (relief: Relief, seed: number) => {
  const rng = seeded(seed + 211);

  return {
    kerbs: relief.ramps.flatMap((ramp) => (ramp.stone ? kerbs(ramp, rng) : [])),
    treads: relief.ramps.flatMap((ramp) => (ramp.stone ? treads(ramp, rng) : [])),
  };
};

const paved = (relief: Relief, x: number, z: number) =>
  relief.ramps.some((ramp) => {
    if (!ramp.stone) {
      return false;
    }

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

/** The hills of a map: their tops with the lip that hangs over, the cliffs below, and loose stones. */
export const cutHills = (relief: Relief, seed: number) => {
  const rng = seeded(seed + 97);
  const lawn = new Sheet();
  const face = new Sheet();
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
      loft(lawn, loop, TURF.length, lip(tier), WHITE);
      cutFace(face, tier, loop, rng);
      slabs.push(...rubble(tier, loop, rng));
    }
  }

  for (const ramp of relief.ramps) {
    if (ramp.stone) {
      underlay(face, ramp);
    }
  }

  return { brows, face: face.done(), lawn: lawn.done(true), slabs };
};
