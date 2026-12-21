import type * as THREE from "three";

import { TAU } from "../../core/math.ts";
import { Art, addGroup } from "../art.ts";
import { glow, ink } from "../materials.ts";
import { C, checks, grin, propeller, rivet, spike, tail } from "../parts.ts";
import { HANGAR } from "../../sim/planes.ts";

export interface PlaneModel {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  scarf: THREE.Group;
  rotors: THREE.Group[];
  exhausts: THREE.Group[];
  muzzles: THREE.Group[];
  pods: THREE.Group[];
  drums: THREE.Group[];
  id: number;
  wing: number;
}

const pilot = (parent: THREE.Object3D, id: number, paint: number) => {
  const root = addGroup(parent);
  const b = new Art();
  const head = new Art();
  const green = [0x65_b8_2c, 0x7d_a7_36, 0x89_c4_3e][id % 3] ?? 0x65_b8_2c;
  const lime = 0x96_d4_48;
  const shade = 0x31_6b_28;
  b.orb([0, 1.93, 0.23], [0.97, 0.73, 0.63], 0x48_2a_27, 0, undefined, 8);
  b.box([0, 2.04, -0.34], [1.16, 0.64, 0.28], C.iron);

  for (const s of [-1, 1]) {
    b.orb([s * 0.88, 2.14, 0.17], [0.46, 0.48, 0.46], green);
    b.orb([s * 0.9, 2.39, 0.17], [0.58, 0.45, 0.59], C.iron, 0, undefined, 8);
    b.orb([s * 0.92, 2.45, 0.15], [0.56, 0.46, 0.55], paint, 0, undefined, 8);

    for (let j = -1; j <= 1; j += 1) {
      const x = s * (0.94 + j * 0.26);
      spike(
        b,
        [x, 2.67, 0.17],
        [x + s * (0.14 + 0.09 * j), 3.06 + 0.17 * Number(j === 0), 0.11],
        0.117,
        j === 1 ? C.panel : C.bone,
      );
      rivet(b, x, 2.47, -0.34 + Math.abs(j) * 0.057, 0.066);
    }

    b.rod([s * 1.09, 2.14, -0.07], [s * 0.77, 1.87, -0.75], 0.31, green, 0, 8, 0.25);
    b.rod([s * 0.9, 1.92, -0.57], [s * 0.77, 1.88, -0.83], 0.28, C.iron);
    b.orb([s * 0.63, 1.94, -0.9], [0.29, 0.24, 0.23], lime, 0, undefined, 8);
    b.box([s * 0.62, 1.84, 0.79], [0.16, 0.94, 0.15], 0x7a_42_26, 0, [0, 0, s * 0.12]);
  }

  b.ring([0, 1.92, -0.85], 0.63, 0.074, C.ink, 1, [-0.45, 0, 0], 16);
  b.make(root);
  head.orb([0, 0.11, 0], [0.66, 0.73, 0.62], green, 0, undefined, 11);
  head.box([0, -0.17, -0.33], [1.09, 0.5, 0.62], shade);
  head.hull(
    [
      [-0.86, 0.4, -0.07, -0.42],
      [-0.68, 0.6, -0.03, -0.48],
      [-0.29, 0.64, -0.04, -0.41],
    ],
    green,
  );
  head.box([0, -0.03, -0.76], [0.92, 0.15, 0.14], C.ink, 1);

  for (const s of [-1, 1]) {
    const tip = [s * 1.02, 0.4, 0.17] as const;
    head.face([[s * 0.52, 0.28, -0.23], tip, [s * 0.6, -0.07, -0.09]], green, 1);
    head.face([[s * 0.52, 0.29, 0.17], tip, [s * 0.61, -0.06, 0.06]], shade, 1);
    head.rod([s * 0.53, 0.24, -0.12], tip, 0.067, green, 0, 6, 0.006);
    head.orb([s * 0.32, 0.28, -0.49], [0.26, 0.16, 0.14], 0x28_41_2a, 0, [0, 0, s * 0.26], 8);
    head.orb([s * 0.3, 0.26, -0.59], [0.14, 0.08, 0.057], 0xff_c8_2c, 1, [0, 0, s * 0.24], 8);
    head.orb([s * 0.27, 0.25, -0.64], [0.046, 0.057, 0.026], C.ink, 1, undefined, 7);
    head.box([s * 0.32, 0.4, -0.56], [0.52, 0.13, 0.19], shade, 0, [0.044, s * 0.23, s * 0.29]);
    head.rod([s * 0.43, -0.19, -0.74], [s * 0.53, 0.02, -0.89], 0.137, C.bone, 0, 7, 0.092);
    head.rod([s * 0.53, 0.02, -0.89], [s * 0.51, 0.21, -0.87], 0.092, C.bone, 0, 7, 0.007);
    head.box([s * 0.63, 0.29, 0.08], [0.094, 0.26, 0.62], C.iron, 0, [-0.16, 0, 0]);
    head.rod([s * 0.56, 0.34, 0.11], [s * 0.7, 0.34, 0.11], 0.194, C.steel);
    head.rod([s * 0.7, 0.34, 0.11], [s * 0.73, 0.34, 0.11], 0.119, C.brass);
  }

  head.orb([0, 0.14, -0.64], [0.25, 0.15, 0.19], lime, 0, undefined, 8);
  head.orb([0, 0.61, 0.02], [0.73, 0.45, 0.67], C.iron, 0, undefined, 10);
  head.rod([0, 0.45, 0], [0, 0.59, 0], 0.73, C.ink, 1, 12, 0.716);
  head.box([0, 0.98, 0], [0.23, 0.17, 0.71], paint, 0, [0.08, 0, 0]);
  head.box([0, 0.7, 0.64], [0.23, 0.35, 0.088], paint);

  for (const s of [-1, 1]) {
    head.rod([s * 0.27, 0.72, -0.47], [s * 0.27, 0.72, -0.72], 0.245, C.ink, 0, 10);
    head.rod([s * 0.27, 0.72, -0.72], [s * 0.27, 0.72, -0.78], 0.184, C.brass, 0, 10);
    head.rod([s * 0.27, 0.72, -0.78], [s * 0.27, 0.72, -0.8], 0.14, 0x52_dc_dd, 1, 10);
    head.orb([s * 0.27 - 0.05, 0.78, -0.81], [0.046, 0.031, 0.018], C.snow, 1, undefined, 6);
  }

  if (id === 2) {
    for (const s of [-1, 1]) {
      spike(head, [s * 0.41, 0.79, 0.03], [s * 1.17, 1.47, 0.17], 0.2);
    }

    checks(head, 0, 0.64, 0.72, 0.65, 0.24, 6, 2);
  } else if (id === 1) {
    for (let j = -2; j <= 2; j += 1) {
      spike(head, [0, 0.93, j * 0.21], [0, 1.47, j * 0.26], 0.14, paint);
    }
  } else {
    spike(head, [0, 1.01, 0], [0, 1.44, 0.057], 0.155, C.panel);
  }

  const skull = head.make(root);
  skull.position.set(0, 2.85, -0.04);

  return skull;
};

const flash = (parent: THREE.Object3D, x: number, y: number, z: number) => {
  const b = new Art();

  for (let j = 0; j < 9; j += 1) {
    const a = (j * TAU) / 9;
    const k = j % 2 ? 0.69 : 1.1;
    b.rod(
      [0, 0, -0.45],
      [Math.cos(a) * k, Math.sin(a) * k, -0.94],
      0.248,
      j % 2 ? 0xff_55_14 : C.lemon,
      4,
      5,
      0.01,
    );
  }

  b.rod([0, 0, 0], [0, 0, -2.56], 0.448, 0xff_64_12, 4, 7, 0.01);
  b.orb([0, 0, -0.357], [0.47, 0.47, 0.59], C.ivory, 4, undefined, 7);
  const node = b.make(parent, null);
  node.position.set(x, y, z);
  node.visible = false;
  glow(node, 0xff_91_21, 4.6, 0.92);

  return node;
};

const gatling = (parent: THREE.Object3D, x: number, y: number, s: number) => {
  const drum = addGroup(parent, x, y, -1.6);
  const b = new Art();

  for (let i = 0; i < 6; i += 1) {
    const a = (i * TAU) / 6;
    b.rod(
      [Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0],
      [Math.cos(a) * 0.19, Math.sin(a) * 0.19, -2.5],
      0.07,
      C.iron,
      0,
      6,
    );
  }

  b.ring([0, 0, -0.3], 0.27, 0.07, C.brass, 0, undefined, 12);
  b.ring([0, 0, -1.4], 0.27, 0.06, C.steel, 0, undefined, 12);
  b.ring([0, 0, -2.45], 0.29, 0.08, C.lemon, 0, undefined, 12);
  b.make(drum, ink.fine).rotation.z = s * 0.2;

  return drum;
};

const pod = (parent: THREE.Object3D, kind: number, x: number, color: number) => {
  const g = addGroup(parent, x, -0.65, 0.4);
  const b = new Art();

  if (kind === 0) {
    for (let i = 0; i < 3; i += 1) {
      const ox = (i - 1) * 0.3;
      b.rod([ox, 0, 1], [ox, 0, -1.4], 0.13, C.ivory, 0, 7);
      b.rod([ox, 0, -1.4], [ox, 0, -1.9], 0.13, C.coral, 0, 7, 0.01);
    }

    b.box([0, 0.2, -0.2], [1.05, 0.12, 1.6], C.iron);
  } else if (kind === 1) {
    b.rod([0, 0, 1.2], [0, 0, -1.2], 0.36, C.steel, 0, 10);

    for (let i = 0; i < 4; i += 1) {
      b.ring([0, 0, -1 + i * 0.5], 0.4, 0.07, color, 4, undefined, 14);
    }

    b.orb([0, 0, -1.5], [0.32, 0.32, 0.4], 0x9a_f6_ff, 4, undefined, 8);
  } else if (kind === 2) {
    b.orb([0, 0, 0.4], [0.5, 0.5, 0.9], C.blood, 0, undefined, 9);
    checks(b, 0, 0.35, 0.4, 0.6, 0.3, 4, 1, "top");
    b.rod([0, 0, -0.3], [0, 0, -1.7], 0.18, C.iron, 0, 8, 0.24);
    b.rod([0, 0, -1.7], [0, 0, -1.85], 0.25, 0xff_7a_2a, 4, 8);
  } else {
    b.rod([0, 0, 1], [0, 0, -1.2], 0.2, C.iron, 0, 8);
    b.rod([0, 0, -1.2], [0, 0, -1.9], 0.1, C.steel, 0, 6, 0.02);

    for (const s of [-1, 1]) {
      b.rod([0, 0, -1.5], [s * 0.5, 0.1, -1.05], 0.08, color, 0, 6);
    }

    b.ring([0, 0, 0.2], 0.33, 0.1, C.lemon, 0, undefined, 12);
  }

  b.make(g, ink.fine);
  g.visible = false;

  return g;
};

const POD_COLORS = [0xff_b8_22, 0x53_dd_ff, 0xff_58_21, 0x62_ff_a7];

interface Rig {
  b: Art;
  body: THREE.Group;
  id: number;
  c: number;
  t: number;
  wing: number;
  rotors: THREE.Group[];
  exhausts: THREE.Group[];
  muzzles: THREE.Group[];
  drums: THREE.Group[];
}

const planeWing = (rig: Rig, s: number) => {
  const { b, id, c, t, wing } = rig;
  const sweep = id === 1;

  const at = (x: number, z: number, y = 0.003) =>
    [s * x, y + Math.max(0, x - 3) * 0.055, z] as const;

  const front = sweep ? 1.87 : -0.51;
  const back = sweep ? 3.12 : 1.08;
  b.prism(
    [
      at(0.61, -1.29),
      at(2.1, -1.56),
      at(wing - 0.17, front),
      at(wing, (front + back) * 0.5),
      at(wing - 0.38, back),
      at(0.62, 1.36),
    ],
    0.26,
    c,
  );
  b.prism(
    [
      at(wing - 1, front - (sweep ? 0.69 : 0.2), 0.016),
      at(wing - 0.17, front, 0.016),
      at(wing, (front + back) * 0.5, 0.016),
      at(wing - 0.38, back, 0.016),
      at(wing - 1, back - (sweep ? 0.24 : -0.026), 0.016),
    ],
    0.285,
    t,
  );
  b.rod(at(1.9, -1.54, -0.12), at(wing - 0.21, front, -0.11), 0.13, C.steel);
  b.rod(at(wing - 0.18, front, 0.042), at(wing - 0.31, back, 0.047), 0.13, C.ink);
  b.orb(
    at(wing - 0.08, (front + back) * 0.5, 0.13),
    [0.12, 0.12, 0.16],
    s > 0 ? C.ice : 0xff_37_13,
    4,
    undefined,
    6,
  );

  if (sweep) {
    for (let j = 0; j < 3; j += 1) {
      const x = 3.62 + j * 0.66;
      b.face(
        [
          at(x, 0.95 * (x - 3.73), 0.032),
          at(x + 0.32, 0.95 * (x - 3.41), 0.032),
          at(x + 0.28, 1.84 + 0.435 * (x - 3), 0.046),
          at(x - 0.12, 1.66 + 0.435 * (x - 3), 0.046),
        ],
        C.ink,
        1,
      );
    }

    tail(b, s * 4.76, 0.12, 1.93, 0.68, c);
  } else {
    for (let j = 0; j < 3; j += 1) {
      for (let k = 0; k < 6; k += 1) {
        const x = 4.01 + j * 0.348;
        const z = -0.95 + 0.348 * k;
        b.face(
          [
            at(x, z, 0.042),
            at(x + 0.35, z, 0.042),
            at(x + 0.35, z + 0.35, 0.042),
            at(x, z + 0.35, 0.042),
          ],
          (j + k) % 2 ? C.ivory : C.ink,
          1,
        );
      }
    }
  }

  for (let j = 0; j < 6; j += 1) {
    b.orb(
      at(2.8 + 0.4 * j, 0.875 + (sweep ? 0.44 * j : 0), 0.069),
      [0.055, 0.051, 0.055],
      C.panel,
      0,
      undefined,
      5,
    );
  }
};

const planeGuns = (rig: Rig, s: number) => {
  const { b, body, id, c, t, rotors, muzzles, drums } = rig;
  const twin = id === 2;
  const sweep = id === 1;
  const x = s * ([2.36, 1.75, 2.68][id] ?? 2.36);

  if (twin) {
    b.hull(
      [
        [-2.47, 0.58, 0.63, -0.67, x],
        [0.52, 0.61, 0.61, -0.61, x],
        [4.04, 0.26, 0.29, -0.19, x],
      ],
      [c, c, C.steel, C.steel, C.ink, C.ink, c, c],
    );
    b.rod([x, 0, -2.27], [x, 0, -2.98], 0.81, C.ink, 0, 12, 0.73);
    b.rod([x, 0, -2.67], [x, 0, -2.93], 0.8, t, 0, 12);
    rotors.push(propeller(body, x, 0, -3.12, 1.78, false, 4));
    tail(b, x, 0.18, 3.68, 0.93, c);
  }

  const gx = twin ? x + s * 0.99 : x;
  const gy = twin ? 0.4 : 0.33;
  b.box([gx, gy, -0.63], [0.62, 0.58, 1.83], C.steel);
  b.box([gx, gy + 0.22, -0.62], [0.57, 0.25, 1.17], t);

  if (sweep) {
    drums.push(gatling(body, gx, gy, s));
  } else {
    const rr = twin ? 0.3 : 0.2;
    b.rod([gx, gy, -1.51], [gx, gy, -3.35], rr, C.iron);

    for (let j = 0; j < 4; j += 1) {
      b.rod(
        [gx, gy, -1.62 - j * 0.286],
        [gx, gy, -1.73 - j * 0.286],
        rr * 1.3,
        j === 1 ? C.brass : C.panel,
      );
    }

    b.rod([gx, gy, -3], [gx, gy, -3.52], rr * 1.37, C.steel);
    b.rod([gx, gy, -3.51], [gx, gy, -3.57], rr * 1.15, C.ink, 1);
    b.rod([gx, gy, -3.57], [gx, gy, -3.6], rr * 0.51, 0xff_69_12, 4);
  }

  muzzles.push(flash(body, gx, gy, sweep ? -4.24 : -3.6));
};

const planeTrim = (rig: Rig, s: number) => {
  const { b, body, id, c, t, exhausts } = rig;
  const twin = id === 2;
  const p = (z: number, y: number, xx = 0) => [s * (1.05 + (z + 2.01) * 0.009 + xx), y, z] as const;

  b.face(
    [p(-2.78, 0.26), p(-2.14, 0.15), p(-1.06, 0.24), p(-1.44, -0.32), p(-2.69, -0.47)],
    C.ink,
    1,
  );

  for (let j = 0; j < 5; j += 1) {
    const z = -2.69 + j * 0.29;
    b.face(
      [p(z, 0.17, 0.017), p(z + 0.27, 0.175, 0.017), p(z + 0.14, -0.09 - (j % 2) * 0.12, 0.017)],
      C.bone,
      1,
    );
    b.face(
      [
        p(z, -0.39 + j * 0.028, 0.018),
        p(z + 0.15, -0.12 + j * 0.026, 0.018),
        p(z + 0.25, -0.36 + j * 0.028, 0.018),
      ],
      C.bone,
      1,
    );
  }

  b.orb(p(-2.12, 0.44, 0.038), [0.052, 0.131, 0.229], C.lemon, 1, [-0.24, 0, 0], 7);

  for (let j = 0; j < 3; j += 1) {
    const z = 0.23 + 0.38 * j;
    const top = [s * 1.36, 1.29, z + 0.34] as const;
    b.rod([s * 0.89, 0.43, z], top, 0.165, C.iron);
    b.rod(top, [s * 1.38, 1.39, z + 0.39], 0.182, C.panel);
  }

  const tx = s * (twin ? 1.56 : 1.3);
  b.rod([tx, 0.13, 0.26], [tx, 0.13, 1.95], 0.46, C.steel, 0, 10, 0.55);
  b.rod([tx, 0.13, 1.47], [tx, 0.13, 1.74], 0.57, t, 0, 10);
  b.rod([tx, 0.13, 1.95], [tx, 0.13, 2.17], 0.57, C.ink, 0, 10, 0.49);
  b.rod([tx, 0.13, 2.18], [tx, 0.13, 2.2], 0.39, 0xff_71_14, 4);
  b.ring([tx, 0.13, 2.21], 0.28, 0.07, C.lemon, 4, undefined, 12);
  const plume = new Art();
  plume.rod([0, 0, 0], [0, 0, 2.75], 0.343, 0xff_62_11, 4, 7, 0.009);
  plume.rod([0, 0, 0], [0, 0, 1.66], 0.372, C.lemon, 4, 7, 0.036);
  plume.rod([0, 0, 0], [0, 0, 1.09], 0.304, C.ivory, 4, 7, 0.075);
  const fire = plume.make(body, null);
  fire.position.set(tx, 0.13, 2.2);
  glow(fire, 0xff_6a_12, 3.7, 0.79);
  exhausts.push(fire);
  spike(b, [s * 0.83, -0.51, -3.16], [s * 1.31, 0.18, -4.03], 0.204);

  if (twin) {
    spike(b, [s * 1.18, -0.13, -1.77], [s * 1.57, 0.5, -3.41], 0.286);
  }

  b.box([s * 0.61, 1.09, 0.93], [0.2, 0.46, 0.6], c, 0, [-0.07, 0, -s * 0.35]);
  b.rod([s * 0.39, 0.46, 3.22], [s * 1.76, 0.35, 4.04], 0.043, C.ink);
};

export const buildPlane = (id: number, parent: THREE.Object3D) => {
  const kit = HANGAR[id] ?? HANGAR[0];

  if (!kit) {
    throw new Error("no hangar");
  }

  const c = kit.paint;
  const t = kit.trim;
  const twin = id === 2;
  const sweep = id === 1;
  const wing = [6.4, 5.9, 6.7][id] ?? 6.4;
  const root = addGroup(parent);
  const body = addGroup(root);
  const b = new Art();
  const rotors: THREE.Group[] = [];
  const exhausts: THREE.Group[] = [];
  const muzzles: THREE.Group[] = [];
  const drums: THREE.Group[] = [];
  const size = twin ? 1.13 : 1;
  b.hull(
    [
      [-3.3, 0.8, 0.64, -0.74],
      [-2.7, 1, 0.88, -0.88],
      [-0.7, 1.04, 0.95, -0.96],
      [0.86, 0.93, 0.83, -0.84],
      [3.16, 0.48, 0.57, -0.33],
      [4.34, 0.25, 0.42, -0.08],
    ],
    [c, c, c, C.iron, C.iron, C.iron, c, c],
  );
  b.hull(
    [
      [-1.11, 0.72, 1.04, 0.72],
      [0.23, 1.04, 1.08, 0.78],
      [1.4, 0.76, 0.93, 0.44],
      [2.01, 0.56, 0.77, 0.42],
    ],
    C.ink,
  );
  b.box([0, 1.09, 1.13], [1.26, 0.53, 0.25], C.steel, 0, [-0.17, 0, 0]);
  b.box([0, 0.15, 4.44], [0.47, 0.48, 0.2], C.ink);
  b.rod([0, 0.14, 4.46], [0, 0.14, 4.63], 0.164, t, 1);

  if (!twin) {
    tail(b, 0, 0.25, 3.94, sweep ? 0.89 : 1.01, c);
  }

  b.prism(
    [
      [-2.64, 0.31, 4],
      [-0.34, 0.31, 2.88],
      [0.34, 0.31, 2.88],
      [2.64, 0.31, 4],
      [2.5, 0.31, 4.43],
      [-2.5, 0.31, 4.43],
    ],
    0.18,
    c,
  );
  checks(b, 0, 0.33, 3.86, 3.5, 0.61, 12, 2, "top");

  const rig: Rig = { b, body, c, drums, exhausts, id, muzzles, rotors, t, wing };

  for (const s of [-1, 1]) {
    planeWing(rig, s);
    planeGuns(rig, s);
    planeTrim(rig, s);
  }

  b.rod([0, 0, -2.81], [0, 0, -3.57], size, C.iron, 0, 14, 0.93 * size);
  b.rod([0, 0, -2.84], [0, 0, -3.12], 1.006 * size, t, 0, 14);
  b.rod([0, 0, -3.54], [0, 0, -3.66], size * 0.91, c, 0, 14);
  b.rod([0, 0, -3.66], [0, 0, -3.72], 0.755 * size, C.ink, 0, 14);

  for (let i = 0; i < 12; i += 1) {
    const a = (i * TAU) / 12;
    b.rod(
      [Math.sin(a) * 0.545, Math.cos(a) * 0.545, -3.7],
      [Math.sin(a) * 0.545, Math.cos(a) * 0.545, -3.75],
      0.127,
      C.steel,
      0,
      6,
    );
  }

  if (twin) {
    grin(b, [0, 0.067, -3.82], 1.67, -1);
  } else {
    rotors.push(propeller(body, 0, 0, -3.93, sweep ? 2 : 2.01, false, sweep ? 4 : 3));
  }

  grin(b, [0, 1.14, 1.34], 0.63);
  b.make(body, ink.airframe);
  const cradle = addGroup(body, 0, -0.55, 0.26);
  cradle.scale.setScalar(0.875);
  const head = pilot(cradle, id, c);
  const scarfArt = new Art();
  scarfArt.box([0, 0, 0], [1.06, 0.22, 0.71], t);

  for (const k of [0, 1]) {
    scarfArt.face(
      [
        [-0.36, 0, 0.18],
        [-0.35, 0.16, 0.53],
        [-1.1 - k * 0.33, 0.32, 2.68 - k * 0.31],
        [-0.89, 0.17, 1.98],
      ],
      t,
      1,
    );
  }

  const scarf = scarfArt.make(body, null);
  scarf.position.set(0, 1.47, 0.42);

  const pods = [0, 1, 2, 3].map((k) => {
    const pair = addGroup(body);

    for (const s of [-1, 1]) {
      pod(pair, k, s * (sweep ? 2.9 : 3.3), POD_COLORS[k] ?? 0xff_ff_ff).visible = true;
    }

    pair.visible = false;

    return pair;
  });

  return {
    body,
    drums,
    exhausts,
    head,
    id,
    muzzles,
    pods,
    root,
    rotors,
    scarf,
    wing,
  } satisfies PlaneModel;
};

export const posePlane = (
  plane: PlaneModel,
  t: number,
  boost: boolean,
  shotAge: number,
  shot: number,
  special: number,
) => {
  for (const [i, o] of plane.rotors.entries()) {
    o.rotation.z = (i ? -1 : 1) * t * 22.1;
  }

  for (const [i, o] of plane.exhausts.entries()) {
    o.scale.z = (0.83 + 0.18 * Math.sin(t * 38 + i * 2)) * (boost ? 1.05 : 0.42);
  }

  for (const [j, drum] of plane.drums.entries()) {
    drum.rotation.z = (j ? 1 : -1) * (t * 1.3 + (shotAge < 0.3 ? t * 26 : 0));
  }

  plane.scarf.rotation.x = Math.sin(t * 12) * 0.12;
  plane.scarf.rotation.y = 0.11 * Math.cos(t * 9);

  for (const [i, m] of plane.muzzles.entries()) {
    m.visible = shotAge < 0.06 && (plane.id === 2 || i === shot % 2);

    if (m.visible) {
      m.scale.setScalar((plane.id === 2 ? 1.27 : 0.95) * (1.16 - (0.67 * shotAge) / 0.06));
      m.rotation.z = 42 * t;
    }
  }

  for (const [i, p] of plane.pods.entries()) {
    p.visible = i === special;
  }
};
