import * as THREE from "three";

import { IS_TOUCH } from "../input.ts";
import { seeded } from "../shared/random.ts";
import { PAINT as P } from "./palette.ts";
import { HUE_TONES, season } from "./seasons.ts";
import { ball, crag, drum, part, smoothed, weld } from "./shapes.ts";

const LEAF_MARK = 2;
const SPARSE = IS_TOUCH ? 0.52 : 1;

/** Crowns paint themselves: flat masses with a brushed edge, each tree a touch its own. */
export const LEAVES = {
  helpers: `uniform vec3 uHues[${HUE_TONES}];`,
  name: "leaves",
  paint: `
    if (vColor.r > 1.5) {
      float own1 = fract(sin(dot(floor(vFoot * 3.0), vec2(12.9, 78.2))) * 43758.5);
      float k = vColor.r - ${LEAF_MARK}.0 + (own1 - 0.5) * 0.09;
      vec2 brush = vOwn.xz * 0.12 + vOwn.y * vec2(0.09, 0.16);
      k += (texture2D(uGrain, brush).g - 0.5) * 0.12 * step(vColor.g, 0.5);
      int h = int(vColor.b + 0.5) * 3;
      float w = max(0.004, fwidth(k));
      diffuseColor.rgb = mix(uHues[h], uHues[h + 1], smoothstep(0.34 - w, 0.34 + w, k));
      diffuseColor.rgb = mix(diffuseColor.rgb, uHues[h + 2], smoothstep(0.69 - w, 0.69 + w, k));
      diffuseColor.rgb *= 0.95 + own1 * 0.1;
    }`,
  uniforms: { uHues: season.uHues },
};

interface Lump {
  x: number;
  y: number;
  z: number;
  r: number;
  /** Cut from fewer faces. */
  plain?: boolean;
}

const TUFTS = 26;

const tufts = Array.from({ length: TUFTS }, (_, i) => {
  const y = 1 - ((i + 0.5) / TUFTS) * 2;
  const r = Math.sqrt(1 - y * y);
  const a = i * 2.39996;

  return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
});

class Canopy {
  private readonly spot: number[] = [];
  private readonly normal: number[] = [];
  private readonly color: number[] = [];
  private readonly hue: number;

  constructor(hue: number) {
    this.hue = hue;
  }

  push(p: THREE.Vector3, n: THREE.Vector3, k: number, whole = 0) {
    this.spot.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.color.push(LEAF_MARK + Math.min(0.98, Math.max(0.01, k)), whole, this.hue);
  }

  leaf(at: THREE.Vector3, out: THREE.Vector3, down: THREE.Vector3, long: number, k: number) {
    const side = new THREE.Vector3().crossVectors(out, down);

    const point = (along: number, wide: number, lift: number) =>
      at
        .clone()
        .addScaledVector(down, along * long)
        .addScaledVector(side, wide * long)
        .addScaledVector(out, lift * long);

    const rim = [
      point(-0.45, 0, 0.02),
      point(-0.18, 0.4, 0.16),
      point(0.3, 0.38, 0.36),
      point(0.62, 0, 0.5),
      point(0.3, -0.38, 0.36),
      point(-0.18, -0.4, 0.16),
    ];

    for (let i = 1; i < 5; i += 1) {
      for (const j of [0, i + 1, i]) {
        this.push(rim[j] ?? at, out, k, 1);
      }
    }
  }

  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.spot, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.color, 3));

    return g;
  }
}

/** A leafy mass over the lumps given: soft clouds under a coat of loose leaves. */
export const crown = (lumps: Lump[], hue: number, leaves: number, size: number, seed: number) => {
  const rng = seeded(seed);
  const canopy = new Canopy(hue);
  const low = Math.min(...lumps.map((l) => l.y - l.r));
  const high = Math.max(...lumps.map((l) => l.y + l.r));

  const toneAt = (y: number, up: number, l: Lump) =>
    ((y - low) / (high - low)) * 0.34 + (up * 0.5 + 0.5) * 0.42 + ((y - l.y) / l.r + 1) * 0.12;

  const buried = (p: THREE.Vector3, l: Lump, deep: number) =>
    lumps.some((o) => o !== l && Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z) < o.r * deep);

  const d = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  for (const l of lumps) {
    const mass = smoothed(new THREE.IcosahedronGeometry(1, IS_TOUCH || l.plain === true ? 2 : 3));
    const at = mass.getAttribute("position");

    for (let i = 0; i < at.count; i += 1) {
      d.set(at.getX(i), at.getY(i), at.getZ(i)).normalize();
      const near = Math.min(...tufts.map((t) => d.distanceTo(t)));
      const r = l.r * (0.9 + 0.1 * Math.sqrt(Math.max(0, 1 - (near / 0.46) ** 2)));
      at.setXYZ(i, l.x + d.x * r, l.y + d.y * r * 0.92, l.z + d.z * r);
    }

    mass.computeVertexNormals();
    const flat = mass.toNonIndexed();
    const spots = flat.getAttribute("position");
    const normals = flat.getAttribute("normal");
    const corner = [0, 1, 2].map(() => new THREE.Vector3());
    const out = [0, 1, 2].map(() => new THREE.Vector3());

    for (let i = 0; i < spots.count; i += 3) {
      for (const [j, c] of corner.entries()) {
        c.fromBufferAttribute(spots, i + j);
        out[j]?.fromBufferAttribute(normals, i + j);
      }

      if (corner.every((c) => buried(c, l, 0.88)) || out.every((n) => n.y < -0.55)) {
        continue;
      }

      for (const [j, c] of corner.entries()) {
        const n = out[j] ?? up;
        d.set(c.x - l.x, (c.y - l.y) / 0.92, c.z - l.z).normalize();
        canopy.push(
          c,
          mid.copy(n).lerp(d, 0.55).normalize(),
          toneAt(c.y, d.y * 0.7 + n.y * 0.3, l),
        );
      }
    }
  }

  const total = lumps.reduce((sum, l) => sum + l.r * l.r, 0);
  const down = new THREE.Vector3();
  const side = new THREE.Vector3();

  for (const l of lumps) {
    const count = Math.round((leaves * SPARSE * l.r * l.r) / total);

    for (let i = 0; i < count; i += 1) {
      const y = 1 - ((i + 0.5) / count) * 1.6;
      const a = i * 2.39996 + rng() * 0.6;
      const flat = Math.sqrt(1 - y * y);
      d.set(Math.cos(a) * flat, y, Math.sin(a) * flat);
      mid.set(l.x + d.x * l.r * 0.97, l.y + d.y * l.r * 0.9, l.z + d.z * l.r * 0.97);

      if (buried(mid, l, 0.94)) {
        continue;
      }

      down.set(0, -1, 0).addScaledVector(d, d.y).normalize();
      side.crossVectors(d, down);
      down.addScaledVector(side, (rng() - 0.5) * 0.9).normalize();
      canopy.leaf(
        mid,
        d,
        down,
        size * SPARSE ** -0.4 * (0.8 + rng() * 0.5),
        toneAt(mid.y, d.y, l) + (rng() - 0.5) * 0.05,
      );
    }
  }

  return canopy.done();
};

/** Leaves in three set colours, for what is planted rather than grown wild. */
export const leafy = (g: THREE.BufferGeometry, tones: readonly [string, string, string]) => {
  const color = g.getAttribute("color");
  const [deep, own, light] = tones.map((tone) => new THREE.Color(tone));

  for (let i = 0; i < color.count; i += 3) {
    const k = (color.getX(i) + color.getX(i + 1) + color.getX(i + 2)) / 3 - LEAF_MARK;
    const tone = [deep, own, light][(k > 0.4 ? 1 : 0) + (k > 0.72 ? 1 : 0)];

    if (tone) {
      for (const j of [i, i + 1, i + 2]) {
        color.setXYZ(j, tone.r, tone.g, tone.b);
      }
    }
  }

  return g;
};

/** A clipped hedge two tiles square. */
export const hedgerow = (high: number, wear: number, seed: number) =>
  crown(
    [-0.5, 0.5].flatMap((x) =>
      [-0.5, 0.5].flatMap((z) => {
        const thin = wear * 0.06 * (x > 0 ? 1.3 : 0.6);

        return [
          { r: 0.56 - thin, x, y: 0.5, z },
          { r: 0.54 - thin, x: x * 0.96, y: high - 0.4, z: z * 0.96 },
        ];
      }),
    ),
    0,
    300 + high * 60 - wear * 70,
    0.17,
    seed,
  );

/** How many corners of a tree come before its loose leaves. */
export const solidOf = (g: THREE.BufferGeometry) => {
  const color = g.getAttribute("color");

  for (let i = 0; i < color.count; i += 1) {
    if (color.getX(i) >= LEAF_MARK && color.getY(i) === 1) {
      return i;
    }
  }

  return color.count;
};

const TIERS = [
  { foot: 0.62, r: 0.98, top: 1.75 },
  { foot: 1.3, r: 0.8, top: 2.4 },
  { foot: 1.98, r: 0.58, top: 3.12 },
];

const POINTS = 9;

const SPRAYS = [0.3, 0.5, 0.7, 0.9, 1.04];

const spire = (hue: number) => {
  const canopy = new Canopy(hue);
  const around = POINTS * 4;
  const rng = seeded(53);

  for (const [t, { foot, r, top }] of TIERS.entries()) {
    const at = (i: number, k: number) => {
      const a = ((i % around) / around) * Math.PI * 2 + t * 0.4;
      const point = Math.abs(Math.cos((i / 4) * Math.PI)) ** 0.7;
      const wide = r * k ** 0.8 * (1 + (point - 0.5) * 0.24 * k * k);
      const y = top - (top - foot) * k - point * 0.16 * k ** 4;

      return {
        n: new THREE.Vector3(Math.cos(a), 0.62, Math.sin(a)).normalize(),
        p: new THREE.Vector3(Math.cos(a) * wide, y, Math.sin(a) * wide),
        tone: 0.92 - k * 0.72 + t * 0.07,
      };
    };

    const steps = [0.02, 0.35, 0.7, 1];

    for (let i = 0; i < around; i += 1) {
      for (const [j, from] of steps.slice(0, -1).entries()) {
        const to = steps[j + 1] ?? 1;

        for (const v of [
          at(i, from),
          at(i + 1, to),
          at(i, to),
          at(i, from),
          at(i + 1, from),
          at(i + 1, to),
        ]) {
          canopy.push(v.p, v.n, v.tone);
        }
      }
    }

    for (const [row, k] of SPRAYS.entries()) {
      const count = Math.round(5 + r * k * 15);

      for (let i = 0; i < count; i += 1) {
        const v = at(((i + (row % 2) * 0.5 + rng() * 0.4) / count) * around, k * 0.94);
        const down = new THREE.Vector3(v.n.x * 0.62, -0.8, v.n.z * 0.62).normalize();
        canopy.leaf(v.p, v.n, down, 0.25 + rng() * 0.12, v.tone + 0.1 + (rng() - 0.5) * 0.16);
      }
    }
  }

  return canopy.done();
};

const CROWNS: Lump[][] = [
  [
    { r: 0.86, x: 0, y: 1.78, z: 0 },
    { r: 0.6, x: -0.66, y: 1.4, z: 0.2 },
    { r: 0.62, x: 0.64, y: 1.46, z: 0.14 },
    { r: 0.56, x: 0.14, y: 2.44, z: -0.05 },
    { r: 0.52, x: 0.02, y: 1.28, z: 0.66 },
  ],
  [
    { r: 0.78, x: 0.05, y: 1.72, z: 0 },
    { r: 0.6, x: -0.56, y: 2.12, z: 0.05 },
    { r: 0.54, x: 0.58, y: 2.32, z: 0 },
    { r: 0.62, x: 0.58, y: 1.36, z: 0.3 },
    { r: 0.54, x: -0.6, y: 1.32, z: 0.4 },
    { r: 0.44, x: 0.02, y: 2.78, z: 0 },
  ],
  [
    { r: 0.72, x: -0.5, y: 1.42, z: 0 },
    { r: 0.76, x: 0.46, y: 1.6, z: -0.06 },
    { r: 0.52, x: -0.1, y: 2.12, z: 0 },
    { r: 0.5, x: -0.02, y: 1.16, z: 0.62 },
    { r: 0.42, x: -1.04, y: 1.08, z: 0.14 },
    { r: 0.42, x: 1.06, y: 1.2, z: 0.16 },
  ],
  [
    { r: 0.66, x: 0, y: 1.34, z: 0 },
    { r: 0.62, x: 0.14, y: 2, z: -0.04 },
    { r: 0.44, x: -0.44, y: 1.72, z: 0.24 },
    { r: 0.42, x: 0.42, y: 1.36, z: 0.44 },
    { r: 0.48, x: -0.06, y: 2.66, z: 0 },
    { r: 0.28, x: 0.06, y: 3.2, z: 0 },
  ],
];

const trunk = () => [
  part(drum(0.17, 0.3, 1.5, 8), P.barkDark, { at: [0, 0.72, 0], wobble: 0.07 }),
  part(drum(0.07, 0.12, 0.7, 6), P.bark, { at: [0.26, 1.05, 0.12], turn: [0.3, 0, -0.8] }),
  part(ball(0.2, 8), P.bark, { at: [0.24, 0.06, 0.14], scale: [1.4, 0.6, 0.8] }),
  part(ball(0.2, 8), P.barkDark, { at: [-0.25, 0.05, 0.08], scale: [1.4, 0.55, 0.8] }),
  skirt(0.36, 14),
];

/** A tree in one of four builds: a cloud on a stick, a stack, a wide shade tree, a tall one. */
export const tree = (build: number, hue: number) =>
  weld([...trunk(), crown(CROWNS[build] ?? CROWNS[0] ?? [], hue, 620, 0.2, 11 + build * 7)]);

/** A fir: three skirts of needles, each over the next. */
export const fir = (hue: number) => weld([...trunk(), spire(hue)]);

const BUSHES: Lump[][] = [
  [
    { plain: true, r: 0.52, x: 0, y: 0.44, z: 0 },
    { plain: true, r: 0.4, x: -0.44, y: 0.3, z: 0.14 },
    { plain: true, r: 0.42, x: 0.42, y: 0.32, z: 0.1 },
  ],
  [
    { plain: true, r: 0.46, x: -0.2, y: 0.5, z: -0.04 },
    { plain: true, r: 0.46, x: 0.3, y: 0.38, z: 0.02 },
    { plain: true, r: 0.36, x: -0.1, y: 0.26, z: 0.4 },
  ],
];

const BUSH_TONES = ["#14564f", "#23805a", "#4fab62"] as const;
const BERRIES = 9;

/** A berry bush a tile wide, low and round with no trunk, the same in every season: the one thing to hide in. */
export const bush = (build: number) => {
  const lumps = BUSHES[build] ?? [];

  const berries = lumps.flatMap(({ r, x, y, z }, n) =>
    Array.from({ length: BERRIES }, (_, i) => {
      const a = i * 2.39996 + n * 1.7 + build;
      const up = 0.16 + (i / BERRIES) * 0.78;
      const out = Math.sqrt(1 - up * up) * r * 1.06;

      return part(ball(0.075 + (i % 3) * 0.014, 6), i % 4 ? "#f0476a" : "#ff8b7a", {
        at: [x + Math.cos(a) * out, y + up * r * 1.02, z + Math.sin(a) * out],
        wash: 0.2,
      });
    }),
  );

  return weld([
    leafy(crown(lumps, 0, 170, 0.2, 31 + build * 9), BUSH_TONES),
    ...berries,
    skirt(0.62, 18),
  ]);
};

const blades = (
  spots: { x: number; z: number; h: number; lean: number }[],
  root: string,
  light: string,
) => {
  const spot: number[] = [];
  const color: number[] = [];
  const foot = new THREE.Color(root);
  const tip = new THREE.Color(light);
  const belly = foot.clone().lerp(tip, 0.55);

  for (const { h, lean, x, z } of spots) {
    const w = 0.028 + h * 0.055;
    const mx = x + lean * 0.4;
    const top = [x + lean * 1.15, h, z + 0.03];
    const near = [x - w * 0.6, 0, z, x + w * 0.6, 0, z];
    const mid = [mx - w, h * 0.5, z + 0.01, mx + w, h * 0.5, z + 0.01];
    spot.push(
      ...near,
      ...mid.slice(3),
      ...near.slice(0, 3),
      ...mid.slice(3),
      ...mid.slice(0, 3),
      ...mid,
      ...top,
    );

    for (const c of [foot, foot, belly, foot, belly, belly, belly, belly, tip]) {
      color.push(c.r, c.g, c.b);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(spot, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  const up = Array.from({ length: spot.length }, (_, i) => (i % 3 === 1 ? 1 : 0));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3));

  return g;
};

/** A tuft of grass, standing in the light of the lawn it grows from. */
export const tuft = (seed: number) => {
  const rng = seeded(seed);

  return blades(
    Array.from({ length: 8 }, () => {
      const x = (rng() - 0.5) * 0.66;

      return {
        h: 0.16 + rng() * 0.2,
        lean: x * 0.4 + (rng() - 0.5) * 0.1,
        x,
        z: (rng() - 0.5) * 0.3,
      };
    }),
    "#ffffff",
    "#ffffff",
  );
};

/** Grass lapping the foot of something round, or square when `corner` nears 1. */
export const skirt = (r: number, count: number, corner = 0, tall = 0.24) => {
  const rng = seeded(count + Math.round(r * 100));

  return blades(
    Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + rng() * 0.3;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const out = r * (1 - corner + corner / Math.max(Math.abs(c), Math.abs(s))) + rng() * 0.08;

      return { h: tall * (0.6 + rng() * 0.7), lean: c * 0.08, x: c * out, z: s * out };
    }),
    "#79c043",
    "#b2de55",
  );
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

/** Moss hanging over the shoulder of a stone, its edge broken into small leaves. */
export const moss = (r: number, x: number, y: number, z: number) => {
  const rng = seeded(Math.round((r + x + y + z) * 100) + 900);

  const fringe = Array.from({ length: 22 }, (_, i) => {
    const a = i * 2.39996;
    const out = r * (i < 14 ? 1.02 : 0.58) * (0.9 + rng() * 0.2);

    return part(new THREE.CircleGeometry(r * (0.24 + rng() * 0.12), 5), i % 3 ? P.moss : P.crown, {
      at: [
        x + Math.cos(a) * out * 1.08,
        y + (i < 14 ? 0.02 : 0.34) * r,
        z + Math.sin(a) * out * 0.94,
      ],
      scale: [0.8, 1.35, 1],
      turn: [-Math.PI / 2 + Math.sin(a) * 0.7, Math.cos(a) * 0.7, rng() * 0.8 - a - Math.PI / 2],
      wash: 0.3,
    });
  });

  return [
    part(ball(r, 10), P.moss, { at: [x, y, z], scale: [1.08, 0.36, 0.94], wobble: 0.05 }),
    ...fringe,
  ];
};

/** A pile of broad stones with moss on top. */
export const rock = () =>
  weld([
    part(crag(0.92, 1, 0), P.stone, { at: [-0.18, 0.44, -0.04], scale: [1.1, 0.95, 0.98] }),
    part(crag(0.6, 2.3, 0), P.stoneLight, { at: [0.58, 0.24, 0.4], turn: [0.2, 1, 0] }),
    part(crag(0.36, 3.7, 0), P.stoneDark, { at: [-0.74, 0.12, 0.6] }),
    ...moss(0.46, -0.24, 1.12, -0.06),
    skirt(1, 46),
  ]);

export const pebble = () =>
  weld([
    part(crag(0.26, 1.2, 0), P.stoneLight, { at: [0, 0.07, 0], scale: [1.3, 0.6, 1] }),
    part(crag(0.15, 2.2, 0), P.stone, { at: [0.36, 0.04, 0.12], scale: [1.2, 0.6, 1] }),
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
