import * as THREE from "three";

import { PI, TAU } from "../../core/math.ts";
import { Art, addGroup } from "../art.ts";
import { glow, ink } from "../materials.ts";
import { C, checks, insignia, propeller, spike, tail } from "../parts.ts";

const BANDIT_PAINT = [0x14_77_94, 0x4b_46_5a, 0xd8_29_1e, 0x67_29_75];
const BANDIT_ACCENT = [0x61_ff_df, 0xff_b3_11, 0xff_68_2b, 0xff_6c_b5];

const banditSide = (b: Art, s: number, role: number) => {
  const heavy = role === 1;
  const ram = role === 2;
  const ace = role === 3;
  const paint = BANDIT_PAINT[role] ?? 0x14_77_94;
  const accent = BANDIT_ACCENT[role] ?? 0x61_ff_df;
  const span = [7.45, 10.6, 5.3, 8.45][role] ?? 7.45;
  const pt = (x: number, z: number, y = 0.225) => [s * x, y, z] as const;
  const front = [0.43, -1.66, -2.83, 3.05][role] ?? 0.43;
  b.prism(
    [
      pt(0.77, -1.94),
      pt(2.57, -1.86),
      pt(span - 0.24, front, 0.93),
      pt(span, front + 0.81, 1.05),
      pt(span - 0.54, front + (heavy ? 3.61 : 1.6), 0.97),
      pt(0.75, 1.73),
    ],
    heavy ? 0.62 : 0.33,
    paint,
  );
  b.prism(
    [
      pt(span - 1.27, front - 0.49, 0.87),
      pt(span, front + 0.38, 1.08),
      pt(span - 0.51, front + (heavy ? 3.71 : 1.68), 1.03),
      pt(span - 1.51, front + 1.34, 0.9),
    ],
    0.46,
    accent,
  );

  if (ram) {
    spike(b, pt(4.65, -1.34, 0.89), pt(4.81, -5.11, 1.75), 0.42);
  }

  const ex = [3.12, 4.2, 2.18, 3.12][role] ?? 3.12;
  const at = (z: number, y = 0.305) => pt(ex, z, y);
  const r = [0.665, 1.16, 0.79, 0.665][role] ?? 0.665;
  b.rod(at(-2.06), at(2.29), r, C.ink, 0, 10);
  b.rod(at(-1.33), at(1.2), r * 1.036, heavy ? C.brass : C.iron, 0, 10);

  for (const z of [-1.93, 1.56]) {
    b.rod(at(z), at(z + 0.29), r * 1.03, accent, 0, 10);
  }

  b.rod(at(-2.03), at(-3.62), 0.21, C.steel);
  b.rod(at(2.32), at(2.69), r * 0.79, accent, 4);
  b.rod(at(2.64), at(4.31), r * 0.62, accent, 4, 7, 0.028);
  b.rod(at(2.63), at(3.19), r * 0.44, C.ivory, 4, 7, 0.067);

  if (heavy) {
    for (let j = 0; j < 3; j += 1) {
      const x = 6.34 + j * 0.87;
      b.rod(pt(x, -1.84, -0.56), pt(x, 1.66, -0.56), 0.39, C.ink);
      b.rod(pt(x, -1.87, -0.56), pt(x, -2.53, -0.56), 0.4, C.coral, 0, 7, 0.04);
    }

    b.box(pt(1.42, 0, -0.79), [1.06, 1.13, 4.15], C.iron);
    checks(b, 1.94 * s, -0.74, -0.59, 2.53, 0.86, 6, 2, "side");
  }

  if (ace || heavy) {
    b.prism(
      [pt(0.21, 2.11), pt(4.17, 4.21, 0.92), pt(4.18, 5.21, 1.19), pt(0.27, 4.22)],
      0.29,
      accent,
    );
    tail(b, 3.63 * s, 0.86, 4.14, 1.18, paint);
  } else {
    tail(b, s * 0.53, 0.41, 3.72, 1.06, paint);
  }

  if (ace) {
    b.prism(
      [pt(0.54, -2.89, 0.07), pt(3.74, -2.45, -0.22), pt(3.02, -1.78), pt(0.62, -1.42)],
      0.17,
      accent,
    );
    spike(b, pt(span - 0.33, 3.93, 1.06), pt(span + 1.29, 4.09, 3.96), 0.46, C.ivory);
  }
};

const bomberTurret = (root: THREE.Group) => {
  const gun = new Art();
  gun.orb([0, 0, 0], [1.43, 1.21, 1.33], C.ink, 0, undefined, 8);

  for (const s of [-1, 1]) {
    gun.rod([0.58 * s, 0, -0.31], [0.58 * s, 0.36, -3.7], 0.35, C.steel);
    gun.rod([0.58 * s, 0.32, -3.31], [0.58 * s, 0.42, -3.83], 0.41, C.brass);
  }

  const turret = gun.make(root, ink.fine);
  turret.name = "turret";
  turret.position.set(0, 1.4, 1.83);
};

export const banditModel = (role: number) => {
  const root = new THREE.Group();
  const b = new Art();
  const heavy = role === 1;
  const ram = role === 2;
  const paint = BANDIT_PAINT[role] ?? 0x14_77_94;
  const accent = BANDIT_ACCENT[role] ?? 0x61_ff_df;
  b.hull(
    [
      [-3.92, 0.7, 0.54, -0.66],
      [-1.52, heavy ? 1.73 : 1.18, 1.2, -1.05],
      [1.46, heavy ? 1.61 : 1.09, 1.03, -0.78],
      [4.48, 0.49, 0.54, -0.16],
    ],
    [paint, paint, C.iron, C.steel, C.graphite, C.iron, paint, paint],
  );
  b.orb([0, 1.05, -0.36], [0.92, 0.85, 1.65], C.glass, 3, undefined, 9);
  b.box([0, 1.1, -1.77], [1.22, 0.14, 0.4], accent, 4);
  b.rod([0, 0, -3.11], [0, 0, -4.23], 0.94, C.ink, 0, 10, 0.725);
  b.rod([0, 0, -3.48], [0, 0, -3.82], 0.93, accent);

  if (ram) {
    spike(b, [0, 0, -4.1], [0, 0.4, -8.4], 0.96);

    for (const s of [-1, 1]) {
      spike(b, [s * 0.8, -0.41, -2.1], [s * 1.38, 0.28, -5.71], 0.52);
    }
  } else {
    insignia(b, [0, 0, -4.29], 1.43, -1);
  }

  for (const s of [-1, 1]) {
    banditSide(b, s, role);
  }

  if (heavy) {
    bomberTurret(root);
  }

  checks(b, 0, 0.82, 2.31, 1.67, 0.79, 5, 2, "top");
  b.make(root, ink.line);

  return root;
};

export const mineModel = () => {
  const b = new Art();
  b.orb([0, 1.6, 0], [3.5, 4.2, 3.5], C.coral, 0, undefined, 12);

  for (const [y, r] of [
    [-0.5, 3.18],
    [1.6, 3.62],
    [3.7, 3.18],
  ] as const) {
    b.ring([0, y, 0], r, 0.34, C.ivory, 1, [PI / 2, 0, 0], 14);
  }

  b.orb([0, 5.9, 0], [0.9, 0.5, 0.9], C.brass, 1);
  b.rod([0, -2.4, 0], [0, -4.4, 0], 0.22, C.ink);

  for (let j = 0; j < 4; j += 1) {
    const a = (j * TAU) / 4;
    b.rod([0, -2.5, 0], [2.2 * Math.cos(a), -0.6, 2.2 * Math.sin(a)], 0.12, C.ink);
  }

  b.rod([0, -4.3, 0], [0, -6.6, 0], 1.45, C.iron, 0, 10);
  b.rod([0, -4.6, 0], [0, -4.9, 0], 1.6, C.lemon, 1, 10);
  b.orb([0, -5.4, 1.45], [0.45, 0.45, 0.45], 0xff_26_13, 4);
  const root = new THREE.Group();
  b.make(root, ink.line);

  return root;
};

export const batteryModel = () => {
  const root = new THREE.Group();
  const b = new Art();
  b.rod([0, -32, 0], [0, -5, 0], 7.7, C.iron, 0, 10, 12.3);

  for (let i = 0; i < 5; i += 1) {
    b.rod([0, -29 + i * 4.08, 0], [0, -27 + i * 4.08, 0], 9.3 + 0.67 * i, i % 2 ? C.brass : C.ink);
  }

  const head = addGroup(root);
  const h = new Art();
  h.box([0, 0, 0], [21.6, 15.3, 14.1], C.blood);
  h.box([0, 4.8, 0], [22.35, 4.64, 15], C.iron);

  for (const s of [-1, 1]) {
    h.rod([s * 7.65, 2.8, 2], [s * 7.65, 5.8, 21], 2.57, C.iron);
    h.rod([s * 7.65, 5.17, 16], [s * 7.65, 6.26, 24.7], 2.94, C.brass);
    h.rod([s * 7.65, 6.27, 24.8], [s * 7.65, 6.31, 25.04], 2.02, C.ink, 1);

    for (let j = -2; j <= 2; j += 1) {
      h.rod([j * 4.36, 7.1, s * 4.2], [j * 4.36, 9.6, s * 4.2], 0.95, C.brass, 1, 8);
    }

    h.box([0, -3.99, s * 7.2], [19, 2.2, 0.6], C.lemon, 1);
  }

  h.rod([0, 0, 6.35], [0, 0, 8.76], 6.12, C.ink, 0, 12);
  h.ring([0, 0, 8.83], 4.8, 0.66, C.coral, 4);
  h.box([0, -1.6, 0], [21.9, 1.5, 14.4], C.lemon, 4);
  h.rod([-6.5, 7.1, -4.5], [-6.5, 14.2, -4.5], 0.7, C.iron);
  h.orb([-6.5, 15, -4.5], [1.6, 1.6, 1.6], C.lemon, 4);
  insignia(h, [0, 0.32, 9], 8.6);
  h.make(head, ink.line);
  glow(head, 0xff_3c_14, 16, 0.55).position.set(0, 1, 9.5);
  glow(head, 0xff_d1_5a, 12, 0.7).position.set(-6.5, 15, -4.5);
  b.make(root, ink.line);
  head.name = "head";

  return root;
};

const HULL_TOP = 0x2d_3b_55;

export interface Flagship {
  root: THREE.Group;
  fins: THREE.Group;
  props: THREE.Group[];
  pods: THREE.Group[];
  wrecks: THREE.Group[];
  core: THREE.Group;
}

const CHAR = 0x52_2c_16;
const SOOT = 0x40_22_0c;

const wreckedPod = (
  root: THREE.Group,
  x: number,
  y: number,
  z: number,
  s: number,
  seed: number,
) => {
  const shell = addGroup(root, x, y, z);
  const w = new Art();
  w.rod([0, 0, -9.2], [0, 0, 5.5], 10.6, CHAR, 0, 12);
  w.rod([0, 0, -10.2], [0, 0, -7], 11.3, SOOT, 0, 12);

  for (let k = 0; k < 9; k += 1) {
    const a = (k / 9) * Math.PI * 2 + seed;
    const len = 2.4 + 3.2 * Math.abs(Math.sin(seed * 7 + k * 2.3));
    w.box(
      [Math.cos(a) * 9.4, Math.sin(a) * 9.4, 5.5 + len * 0.45],
      [3.6, 0.7, len],
      k % 3 ? CHAR : C.rust,
      0,
      [0.75 * Math.sin(k * 1.7 + seed) + 0.35, 0, a],
    );
  }

  w.rod([0, 0, 4.6], [0, 0, 5.6], 9.4, 0x12_0c_14, 0, 12);

  for (let k = 0; k < 4; k += 1) {
    const a = seed * 3 + k * 1.9;
    w.orb([Math.cos(a) * 5, Math.sin(a) * 5, 5.7], [1.1, 1.1, 0.6], 0xff_7a_22, 4, undefined, 6);
  }

  for (let k = 0; k < 7; k += 1) {
    const a = seed * 5 + k * 0.9;
    const along = -7 + ((k * 3.7 + seed * 11) % 11);
    w.box(
      [Math.cos(a) * 10.7, Math.sin(a) * 10.7, along],
      [0.9, 0.9, 3.5 + (k % 3) * 1.6],
      0xff_6a_1a,
      4,
      [0, 0, a],
    );
  }

  w.box([0, 9, 4.2 * s], [2.2, 3.2, 1.2], C.rust, 0, [0.6, 0.2, 0.4]);
  w.box([4, -7, -2], [6, 1, 9], CHAR, 0, [0.4, 0.9, 0.2]);
  w.make(shell, ink.line);
  glow(shell, 0xff_4a_14, 12, 0.6).position.z = 6 * s;
  shell.visible = false;

  return shell;
};

const flagshipSide = (b: Art, s: number) => {
  b.ring([6, 2, s * 30.2], 13, 2.2, C.lemon, 0, [0, 0, 0], 24);
  b.orb([6, 2, s * 30.1], [11.5, 11.5, 0.8], 0x2e_6f_8e, 0, undefined, 18);
  b.box([6, 2, s * 31], [20, 3.2, 0.6], C.ivory, 0, [0, 0, 0.5]);
  b.box([6, 2, s * 31], [20, 3.2, 0.6], C.ivory, 0, [0, 0, -1.1]);
  b.orb([6, 2, s * 31.3], [2.6, 2.6, 0.6], C.coral, 0, undefined, 10);

  for (let j = -5; j <= 5; j += 1) {
    const x = -40 + j * 3.4;
    const z = s * (Math.sqrt(1 - (x / 88) ** 2) * 30 + 0.3);
    b.box([x, -12, z], [2.2, 2.2, 0.4], j % 2 ? C.lemon : C.ink, j % 2 ? 4 : 1);
  }

  b.box([-30, 10, s * 27.5], [90, 3.4, 1], C.coral, 0, [0, s * 0.2, 0]);
};

const finEdge = (y: number) => [53 + (29 * y) / 39, 84 + (16 * y) / 39] as const;

const tailFin = (b: Art, s: number) => {
  const center = new THREE.Vector3(76, s * 20, 0);

  for (const side of [-1, 1]) {
    const z = side * 0.7;
    const at = (x: number, y: number, dz = 0) => [x, s * y, z + side * dz] as const;
    b.face([at(53, 0), at(82, 39), at(100, 39), at(84, 0)], HULL_TOP, 1, center);
    const [lo0, hi0] = finEdge(30);
    const [lo1, hi1] = finEdge(39);
    b.face(
      [at(lo0, 30, 0.08), at(lo1, 39, 0.08), at(hi1, 39, 0.08), at(hi0, 30, 0.08)],
      C.coral,
      1,
      center,
    );
    const [lo2, hi2] = finEdge(26);
    b.face(
      [at(lo2, 26, 0.08), at(lo0, 28, 0.08), at(hi0, 28, 0.08), at(hi2, 26, 0.08)],
      C.lemon,
      4,
      center,
    );

    b.face(
      [
        at(84 - 7, 0, 0.05),
        at(84 - 7 + (16 * 26) / 39, 26, 0.05),
        at(hi2, 26, 0.05),
        at(84, 0, 0.05),
      ],
      C.iron,
      1,
      center,
    );

    for (const t of [0.28, 0.52]) {
      b.rod(at(53 + 31 * t, 1, 0.12), at(53 + 31 * t + (29 * 25) / 39, 25, 0.12), 0.3, C.ink, 0, 4);
    }

    for (const y of [7, 19, 34]) {
      const [lo, hi] = finEdge(y);
      b.rod(at(lo + 1, y, 0.12), at(hi - 1, y, 0.12), 0.22, C.ink, 0, 4);

      for (let x = lo + 2.5; x < hi - 1.5; x += 3.6) {
        b.orb(at(x, y + 1.1, 0.12), [0.34, 0.34, 0.2], C.brass, 0, undefined, 5);
      }
    }
  }

  b.rod([77, 0, 0], [93, s * 39, 0], 1.02, C.ink, 0, 6);

  for (const [r, w, c] of [
    [6, 1.7, C.ivory],
    [4.4, 1.85, C.coral],
    [2.3, 2, C.ink],
  ] as const) {
    b.orb([69, s * 13, 0], [r, r, w], c, 0, undefined, 16);
  }

  b.rod([53, 0, 0], [82, s * 39, 0], 0.95, C.brass, 0, 6);
  b.rod([84, 0, 0], [100, s * 39, 0], 0.75, C.iron, 0, 6);
  b.box([91, s * 39, 0], [19, 1.5, 1.9], C.ink);
};

export const flagshipModel = (parent: THREE.Object3D, inArena: boolean) => {
  const root = addGroup(parent);
  const b = new Art();
  const finArt = new Art();
  const props: THREE.Group[] = [];
  const pods: THREE.Group[] = [];
  const wrecks: THREE.Group[] = [];
  const mountY = inArena ? -43 : -20;
  b.orb([0, 0, 0], [88, 31, 30], HULL_TOP, 0, undefined, 22);
  b.orb([0.47, -2.51, 0], [87.7, 30.5, 29.8], C.iron, 0, undefined, 22);

  for (let i = -3; i <= 3; i += 1) {
    const x = i * 20;
    const r = Math.sqrt(1 - (x / 88) ** 2) * 30.3;
    b.ring([x, -0.69, 0], r, 1.86, i % 2 ? C.ink : C.brass, 0, [0, PI / 2, 0], 22);
    b.ring([x + 3.54, -0.69, 0], r - 0.36, 0.72, C.iron, 0, [0, PI / 2, 0], 22);

    if (i !== 0 && i % 2 === 0) {
      b.rod([x, r - 2, 0], [x, r + 9, 0], 0.5, C.ink, 0, 4);
      b.orb([x, r + 9.5, 0], [1.4, 1.4, 1.4], C.lemon, 4, undefined, 6);
    }
  }

  b.box([0, -29, 0], [99.2, 11.45, 21.2], C.iron);
  b.box([0, -26, 0], [104.3, 8.38, 24.3], HULL_TOP);
  b.box([0, 29.5, 0], [70, 2.2, 7], C.iron);

  for (const s of [-1, 1]) {
    for (let j = -6; j <= 6; j += 1) {
      b.box([j * 7.25, -26, s * 12.23], [5.14, 2.83, 0.85], j % 3 ? C.lemon : C.coral, 4);
    }

    flagshipSide(b, s);

    for (const k of [-1, 1]) {
      b.rod([k * 32, -2, s * 16], [k * 39, mountY, s * 39], 3.12, C.ink);
      b.rod([k * 39, -9, s * 14], [k * 39, mountY, s * 39], 2.75, C.brass);

      if (inArena) {
        b.rod([k * 57, -9, s * 16], [k * 39, mountY, s * 39], 1.93, C.iron);
        b.rod([k * 24, -28, s * 6], [k * 39, mountY, s * 39], 1.82, C.panel);
      }

      const housing = addGroup(root, k * 39, mountY, s * 39);
      const engine = new Art();
      engine.rod([0, 0, -9.6], [0, 0, 9.6], 11.2, C.steel, 0, 20);

      for (const side of [-1, 1]) {
        engine.rod([0, 0, 7 * side], [0, 0, 10 * side], 11.6, C.brass, 0, 20);
        engine.rod([0, 0, 10.13 * side], [0, 0, 10.43 * side], 9.64, C.ink, 1, 20);
        engine.ring([0, 0, 10.46 * side], 7.08, 1.39, C.coral, 4, undefined, 24);
        engine.rod([0, 0, 10.5 * side], [0, 0, 10.73 * side], 4.5, C.lemon, 4, 20);
      }

      engine.make(housing, ink.line);
      const rotor = propeller(housing, 0, 0, 11 * s, 13.45, s === 1, 4);
      glow(housing, 0xff_71_32, 21).position.z = 11.97 * s;
      pods.push(housing);
      wrecks.push(wreckedPod(root, k * 39, mountY, s * 39, s, k * 1.3 + s * 0.7));
      props.push(rotor);
    }

    tailFin(finArt, s);
    b.rod([80, 0, 0], [94, 0, 0], 3.6, C.steel);
  }

  b.orb([-80, -1, 0], [12, 20, 20], C.iron, 0, undefined, 14);
  b.rod([-86, -5, 0], [-110, -7, 0], 5.2, C.steel, 0, 10, 0.6);
  b.ring([-84, -1, 0], 17, 1.6, C.brass, 0, [0, PI / 2, 0], 20);
  b.orb([-90, 7, 0], [2.6, 3.4, 3.4], C.lemon, 4, undefined, 10);

  for (let i = 0; i < 4; i += 1) {
    const a = (PI * i) / 2 + 0.224;
    b.rod([92, 0, 0], [94, 26 * Math.sin(a), 26 * Math.cos(a)], 2.25, C.lemon, 0, 7, 1.2);
  }

  for (const x of [-19, -6, 6, 19]) {
    b.rod([x, -29, 0], [x * 0.36, inArena ? -51 : -42, 0], 1.75, C.steel);
  }

  b.make(root, ink.line);
  const core = addGroup(root, 0, inArena ? -52 : -42.7, 0);
  const c = new Art();
  c.orb([0, 0, 0], [13.56, 13.56, 13.56], 0xff_48_0c, 4, undefined, 12);

  for (let j = -1; j <= 1; j += 1) {
    c.ring([0, j * 6, 0], j ? 12.05 : 14.49, 1.38, C.ink, 0, [PI / 2, 0, 0], 15);
  }

  c.ring([0, 0, 0], 13.6, 1.76, C.lemon, 4);
  c.make(core, ink.line);
  glow(core, 0xff_86_2a, 52, 0.92);

  const fins = finArt.make(root, ink.line);

  return { core, fins, pods, props, root, wrecks } satisfies Flagship;
};
