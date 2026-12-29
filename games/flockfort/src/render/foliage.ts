import * as THREE from "three";

import { seeded } from "../shared/random.ts";
import { PAINT as P } from "./palette.ts";
import { ball, crag, drum, part, weld } from "./shapes.ts";

export interface Hue {
  top: string;
  mid: string;
  low: string;
}

export const GREEN: Hue = { low: P.skirt, mid: P.leaf, top: P.crown };
export const BLOSSOM: Hue = { low: "#a8468c", mid: "#f08cae", top: "#ffd3d6" };
export const AMBER: Hue = { low: "#b0563a", mid: "#f0a03c", top: "#ffd963" };
export const MINT: Hue = { low: "#1d6f74", mid: "#3fa677", top: "#9bdc78" };

interface Lump {
  x: number;
  y: number;
  z: number;
  r: number;
}

const DAB = 6;

const clump = (lumps: Lump[], hue: Hue, dabs: number, size: number, seed: number) => {
  const rng = seeded(seed);
  const spot: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  const low = Math.min(...lumps.map((l) => l.y - l.r));
  const high = Math.max(...lumps.map((l) => l.y + l.r));
  const tones = [hue.low, hue.mid, hue.top].map((c) => new THREE.Color(c));
  const mix = new THREE.Color();

  const toneAt = (y: number, stray: number) => {
    const k = Math.min(1, Math.max(0, (y - low) / (high - low) + stray)) * 2;
    const from = tones[Math.min(1, Math.floor(k))] ?? mix;
    const to = tones[Math.min(2, Math.floor(k) + 1)] ?? mix;

    return mix.copy(from).lerp(to, k - Math.floor(k));
  };

  const push = (p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color) => {
    spot.push(p.x, p.y, p.z);
    normal.push(n.x, n.y, n.z);
    color.push(c.r, c.g, c.b);
  };

  const p = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (const l of lumps) {
    const core = ball(l.r * 0.93, 12).toNonIndexed();
    const at = core.getAttribute("position");
    const out = core.getAttribute("normal");

    for (let i = 0; i < at.count; i += 1) {
      p.set(at.getX(i) + l.x, at.getY(i) * 0.9 + l.y, at.getZ(i) + l.z);
      n.set(out.getX(i), out.getY(i), out.getZ(i));
      push(p, n, toneAt(p.y, -0.13));
    }
  }

  const total = lumps.reduce((sum, l) => sum + l.r * l.r, 0);
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const lean = new THREE.Vector3();

  for (const l of lumps) {
    const count = Math.round((dabs * l.r * l.r) / total);

    for (let i = 0; i < count; i += 1) {
      const y = 1 - ((i + 0.5) / count) * 1.72;
      const a = i * 2.39996 + rng() * 0.5;
      const flat = Math.sqrt(Math.max(0, 1 - y * y));
      n.set(Math.cos(a) * flat, y, Math.sin(a) * flat);
      mid.set(l.x + n.x * l.r, l.y + n.y * l.r * 0.9, l.z + n.z * l.r);

      if (
        lumps.some((o) => o !== l && Math.hypot(mid.x - o.x, mid.y - o.y, mid.z - o.z) < o.r * 0.84)
      ) {
        continue;
      }

      const r = size * (0.7 + rng() * 0.65);
      lean.set(n.x + (rng() - 0.5) * 1.1, n.y + 0.25 + (rng() - 0.5) * 0.9, n.z + 0.4).normalize();
      u.set(lean.y, -lean.x, 0.01).normalize();
      v.crossVectors(lean, u);
      const tone = toneAt(mid.y, (rng() - 0.45) * 0.3).clone();

      for (let k = 0; k < DAB; k += 1) {
        for (const step of [-1, k, k + 1]) {
          const turn = (step / DAB) * Math.PI * 2;
          p.copy(mid);

          if (step >= 0) {
            p.addScaledVector(u, Math.cos(turn) * r).addScaledVector(v, Math.sin(turn) * r);
          }

          push(p, n, tone);
        }
      }
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(spot, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));

  return g;
};

const CROWNS: Lump[][] = [
  [
    { r: 0.86, x: 0, y: 1.72, z: 0 },
    { r: 0.62, x: -0.62, y: 1.45, z: 0.22 },
    { r: 0.64, x: 0.6, y: 1.5, z: 0.12 },
    { r: 0.6, x: 0.12, y: 2.42, z: -0.05 },
    { r: 0.55, x: 0.05, y: 1.42, z: 0.62 },
  ],
  [
    { r: 0.8, x: 0.05, y: 1.75, z: 0 },
    { r: 0.62, x: -0.5, y: 2.12, z: 0.05 },
    { r: 0.55, x: 0.55, y: 2.3, z: 0 },
    { r: 0.66, x: 0.5, y: 1.42, z: 0.32 },
    { r: 0.58, x: -0.55, y: 1.4, z: 0.4 },
    { r: 0.46, x: 0.05, y: 2.72, z: 0 },
  ],
];

const trunk = () => [
  part(drum(0.17, 0.3, 1.5, 8), P.barkDark, { at: [0, 0.72, 0], wobble: 0.07 }),
  part(drum(0.07, 0.12, 0.7, 6), P.bark, { at: [0.26, 1.05, 0.12], turn: [0.3, 0, -0.8] }),
  part(ball(0.2, 8), P.bark, { at: [0.24, 0.06, 0.14], scale: [1.4, 0.6, 0.8] }),
  part(ball(0.2, 8), P.barkDark, { at: [-0.25, 0.05, 0.08], scale: [1.4, 0.55, 0.8] }),
];

/** A tree in one of two builds. Its crown is wider than it is tall, like a cloud on a stick. */
export const tree = (build: number, hue: Hue) =>
  weld([...trunk(), clump(CROWNS[build] ?? CROWNS[0] ?? [], hue, 520, 0.135, 11 + build * 7)]);

export const bush = (hue: Hue) =>
  weld([
    clump(
      [
        { r: 0.56, x: 0, y: 0.42, z: 0 },
        { r: 0.42, x: -0.52, y: 0.3, z: 0.12 },
        { r: 0.44, x: 0.5, y: 0.32, z: 0.06 },
      ],
      hue,
      260,
      0.11,
      31,
    ),
  ]);

const blade = (
  x: number,
  z: number,
  h: number,
  lean: number,
  tone: THREE.Color,
  root: THREE.Color,
) => {
  const w = 0.05 + h * 0.06;
  const spot = [x - w, 0, z, x + w, 0, z, x + lean, h, z + 0.02];

  return { color: [...root.toArray(), ...root.toArray(), ...tone.toArray()], spot };
};

/** A tuft of grass blades, standing in the light of the lawn it grows from. */
export const tuft = (light: string, root: string, seed: number) => {
  const rng = seeded(seed);
  const spot: number[] = [];
  const color: number[] = [];
  const tip = new THREE.Color(light);
  const foot = new THREE.Color(root);

  for (let i = 0; i < 9; i += 1) {
    const x = (rng() - 0.5) * 0.9;

    const b = blade(
      x,
      (rng() - 0.5) * 0.4,
      0.2 + rng() * 0.26,
      x * 0.35 + (rng() - 0.5) * 0.12,
      tip,
      foot,
    );

    spot.push(...b.spot);
    color.push(...b.color);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(spot, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  const up = Array.from({ length: spot.length }, (_, i) => (i % 3 === 1 ? 1 : 0));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3));

  return g;
};

/** A few open flowers, petals flat to the sky. */
export const flowers = (petal: string, heart: string, seed: number) => {
  const rng = seeded(seed);
  const parts = [];

  for (let i = 0; i < 4; i += 1) {
    const x = (rng() - 0.5) * 1.1;
    const z = (rng() - 0.5) * 0.9;
    const h = 0.16 + rng() * 0.16;
    const size = 0.75 + rng() * 0.5;

    for (let k = 0; k < 5; k += 1) {
      const a = (k / 5) * Math.PI * 2 + i;
      parts.push(
        part(new THREE.CircleGeometry(0.085 * size, 7), petal, {
          at: [x + Math.cos(a) * 0.1 * size, h, z + Math.sin(a) * 0.1 * size],
          turn: [-Math.PI / 2 + 0.3, 0, 0],
          wash: 0,
        }),
      );
    }

    parts.push(
      part(new THREE.CircleGeometry(0.055 * size, 7), heart, {
        at: [x, h + 0.02, z + 0.01],
        turn: [-Math.PI / 2 + 0.3, 0, 0],
        wash: 0,
      }),
      part(drum(0.018, 0.025, h, 4), P.stem, { at: [x, h / 2, z - 0.02] }),
    );
  }

  return weld(parts);
};

const cap = (r: number, at: readonly [number, number, number], turn: number) =>
  part(crag(r, turn), P.moss, { at, scale: [1, 0.42, 1], turn: [0, turn, 0] });

/** A pile of broad stones with moss on top. */
export const rock = () =>
  weld([
    part(crag(0.86, 1), P.stone, { at: [-0.18, 0.42, -0.04], scale: [1.06, 0.92, 0.95] }),
    part(crag(0.56, 2.3), P.stoneLight, { at: [0.56, 0.26, 0.42], turn: [0.2, 1, 0] }),
    part(crag(0.34, 3.7), P.stoneDark, { at: [-0.7, 0.14, 0.62] }),
    cap(0.6, [-0.2, 1.03, -0.12], 0.4),
  ]);

export const pebble = () =>
  weld([
    part(crag(0.26, 1.2), P.stoneLight, { at: [0, 0.07, 0], scale: [1.3, 0.6, 1] }),
    part(crag(0.15, 2.2), P.stone, { at: [0.36, 0.04, 0.12], scale: [1.2, 0.6, 1] }),
  ]);

/** A felled tree's stump. */
export const stump = () =>
  weld([
    part(drum(0.3, 0.42, 0.4, 9), P.bark, { at: [0, 0.2, 0], wobble: 0.05 }),
    part(drum(0.28, 0.28, 0.05, 9), P.woodLight, { at: [0, 0.42, 0] }),
    part(drum(0.17, 0.17, 0.05, 9), P.wood, { at: [0, 0.43, 0] }),
    part(drum(0.1, 0.1, 0.05, 9), P.woodLight, { at: [0, 0.44, 0] }),
  ]);

/** Toadstools for the shade under trees. */
export const toadstools = () =>
  weld(
    [
      [0, 0, 1],
      [0.4, 0.2, 0.68],
      [-0.3, 0.3, 0.52],
    ].flatMap(([x = 0, z = 0, s = 1]) => [
      part(drum(0.08 * s, 0.13 * s, 0.4 * s, 8), P.cream, { at: [x, 0.2 * s, z] }),
      part(new THREE.SphereGeometry(0.32 * s, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.52), P.clay, {
        at: [x, 0.34 * s, z],
        scale: [1, 0.85, 1],
      }),
      part(ball(0.07 * s, 7), P.cream, { at: [x + 0.1 * s, 0.58 * s, z + 0.1 * s] }),
      part(ball(0.06 * s, 7), P.cream, { at: [x - 0.14 * s, 0.55 * s, z + 0.1 * s] }),
    ]),
  );
