import * as THREE from "three";
import {
  beside,
  BOSS_HEIGHT,
  BOSS_PLATFORM_RADIUS,
  CAMPS,
  DELIVERY_PADS,
  DRESSING,
  isGolemCamp,
  OBSTACLES,
  SPAWNS,
  TENTS,
} from "../../data/map.ts";
import { hash2 } from "../../data/hash.ts";
import { surfaceHeight, terrainHeight } from "../../data/terrain.ts";
import { HILL_H } from "../../data/tiles.ts";
import { slotColor } from "../palette.ts";
import { clay } from "./clay.ts";
import type { Planter } from "./planter.ts";
import { join, lump, paint, place, softBox } from "./shapes.ts";
import { fallGeometry, fallMaterial } from "./water.ts";

const TAU = Math.PI * 2;
const PALE = 0xf2_e6_cc;
const STONE_LOW = 0x7c_74_6c;
const STONE_TOP = 0xc6_bd_ab;

const tint = (hex: number, toward: number, k: number) =>
  new THREE.Color(hex).lerp(new THREE.Color(toward), k).getHex();

/** Striped round tent with a pennant, door toward +z. */
export const tent = (team: number) => {
  const parts: THREE.BufferGeometry[] = [];
  const stripes = 10;
  const dark = tint(team, 0x20_18_10, 0.25);

  for (let k = 0; k < stripes; k += 1) {
    const from = (k / stripes) * TAU;
    const arc = TAU / stripes;
    const col = k % 2 === 0 ? team : PALE;
    const low = k % 2 === 0 ? dark : 0xd0_c0_a0;
    parts.push(
      paint(
        place(new THREE.ConeGeometry(1.95, 1.7, 3, 3, true, from, arc), [0, 2.35, 0]),
        low,
        col,
      ),
      paint(
        place(new THREE.CylinderGeometry(1.62, 1.75, 1.55, 3, 1, true, from, arc), [0, 0.78, 0]),
        low,
        col,
      ),
      paint(
        place(
          new THREE.SphereGeometry(0.36, 8, 5),
          [Math.sin(from + arc / 2) * 1.74, 1.5, Math.cos(from + arc / 2) * 1.74],
          [0, from + arc / 2, 0],
          [1.45, 0.75, 0.45],
        ),
        low,
        col,
      ),
    );
  }

  parts.push(
    paint(
      place(
        new THREE.CircleGeometry(0.62, 14, 0, Math.PI),
        [0, 0.62, 1.76],
        [-0.08, 0, 0],
        [0.86, 1.2, 1],
      ),
      0x3a_24_18,
    ),
    paint(place(new THREE.PlaneGeometry(1.06, 0.68), [0, 0.32, 1.78], [-0.08, 0, 0]), 0x3a_24_18),
    paint(place(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 6), [0, 3.6, 0]), 0x8a_5a_34),
    paint(place(new THREE.SphereGeometry(0.11, 8, 6), [0, 4.28, 0]), 0xff_c8_3c),
  );

  const flag = new THREE.BufferGeometry();
  flag.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([0, 4.2, 0, 0, 3.6, 0, 1.15, 3.92, 0.12], 3),
  );
  flag.computeVertexNormals();
  parts.push(paint(flag, team));

  return join(parts);
};

const CLOTH_W = 1.16;
const CLOTH_H = 1.62;

const hung = (
  [wide, from, to, out]: readonly [number, number, number, number],
  low: number,
  top: number,
) => {
  const g = new THREE.PlaneGeometry(wide, from - to, 10, 12).translate(0, (from + to) / 2, 0);
  const at = g.getAttribute("position");

  for (let i = 0; i < at.count; i += 1) {
    const x = at.getX(i);
    const down = (from - at.getY(i)) / (from - to);
    const notch = 0.42 * down ** 3 * Math.max(0, 1 - Math.abs(x) / (wide * 0.5));
    at.setY(i, at.getY(i) + notch);
    at.setZ(i, out + (0.05 + 0.1 * down) * Math.sin(x * 6.5 + down * 2.2));
  }

  g.computeVertexNormals();

  return paint(g, low, top);
};

const warBanner = () => {
  const bar = 2.2;
  const bone = 0xf4_ea_d2;
  const socket = 0x3a_1a_1c;

  const parts = [
    paint(
      new THREE.CylinderGeometry(0.06, 0.08, 2.7, 8).translate(0, 1.35, -0.1),
      0x5a_36_20,
      0x9a_66_3a,
    ),
    paint(
      place(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 8), [0, bar, 0], [0, 0, Math.PI / 2]),
      0x8a_5a_34,
    ),
    paint(place(new THREE.ConeGeometry(0.13, 0.34, 8), [0, 2.84, -0.1]), 0xd8_8a_1c, 0xff_d2_4a),
    hung([CLOTH_W, bar, bar - CLOTH_H, 0.05], 0xe0_98_24, 0xff_cc_4c),
    hung([CLOTH_W - 0.16, bar, bar - CLOTH_H + 0.13, 0.075], 0x8a_18_24, 0xd8_3a_38),
    paint(
      place(new THREE.SphereGeometry(0.24, 14, 10), [0, 1.62, 0.14], [0, 0, 0], [1, 0.92, 0.36]),
      bone,
    ),
    paint(place(softBox(), [0, 1.4, 0.15], [0, 0, 0], [0.26, 0.16, 0.12]), bone),
  ];

  for (const side of [-1, 1]) {
    parts.push(
      paint(
        place(
          new THREE.SphereGeometry(0.075, 8, 6),
          [side * 0.095, 1.6, 0.21],
          [0, 0, 0],
          [1, 1.1, 0.5],
        ),
        socket,
      ),
      paint(place(new THREE.SphereGeometry(0.08, 8, 6), [side * 0.76, bar, 0]), 0xff_c8_3c),
      paint(
        place(
          new THREE.TorusGeometry(0.075, 0.03, 6, 12),
          [side * 0.42, bar, 0],
          [0, Math.PI / 2, 0],
        ),
        0xff_c8_3c,
      ),
    );
  }

  return join(parts);
};

const roundStone = (r: number, h: number, y: number, low: number, top: number) => {
  const bevel = Math.min(0.16, h * 0.4);

  const pts = [
    new THREE.Vector2(0, h),
    new THREE.Vector2(r - bevel * 1.4, h),
    new THREE.Vector2(r - bevel * 0.4, h - bevel * 0.35),
    new THREE.Vector2(r, h - bevel * 1.2),
    new THREE.Vector2(r + 0.05, 0),
  ];

  const g = new THREE.LatheGeometry(pts.toReversed(), 40);

  return paint(place(g, [0, y, 0]), low, top);
};

const dais = () => {
  const parts: THREE.BufferGeometry[] = [
    roundStone(BOSS_PLATFORM_RADIUS + 0.15, BOSS_HEIGHT * 0.42, 0, 0x74_6a_66, 0xb0_a4_94),
    roundStone(
      BOSS_PLATFORM_RADIUS - 0.35,
      BOSS_HEIGHT * 0.36,
      BOSS_HEIGHT * 0.4,
      0x80_76_70,
      0xc2_b6_a2,
    ),
    roundStone(
      BOSS_PLATFORM_RADIUS - 0.85,
      BOSS_HEIGHT * 0.26,
      BOSS_HEIGHT * 0.74,
      0x90_86_7c,
      0xd6_ca_b2,
    ),
  ];

  for (let k = 0; k < 24; k += 1) {
    const a = (k / 24) * TAU;
    const r = BOSS_PLATFORM_RADIUS - 0.62;
    const j = hash2(k, 3);
    parts.push(
      paint(
        place(
          softBox(2, 5),
          [Math.cos(a) * r, BOSS_HEIGHT * 0.78, Math.sin(a) * r],
          [0, -a, (j - 0.5) * 0.08],
          [0.42, 0.44 + j * 0.12, 1.08],
        ),
        0x9a_80_50,
        0xf0_cc_74,
      ),
    );
  }

  return join(parts);
};

const post = () =>
  join([
    paint(
      place(softBox(3, 5), [0, 0.95, 0], [0, 0.1, 0.02], [0.92, 2, 0.92]),
      STONE_LOW,
      STONE_TOP,
    ),
    paint(
      place(softBox(3, 4), [0, 0.18, 0], [0, 0.3, 0], [1.24, 0.5, 1.24]),
      0x6e_66_5e,
      0xa8_9e_8e,
    ),
    paint(
      place(softBox(3, 4), [0, 1.98, 0], [0, 0.1, 0], [1.2, 0.36, 1.2]),
      0x8a_80_74,
      0xd8_ce_ba,
    ),
    paint(
      place(lump(1, 0.12, 5), [0.05, 2.2, 0], [0, 0, 0], [0.62, 0.17, 0.6]),
      0x4a_8c_34,
      0xa4_d8_4c,
    ),
    paint(
      place(softBox(2, 6), [0, 1.25, 0.44], [0, 0.1, Math.PI / 4], [0.34, 0.34, 0.1]),
      0xe0_a8_44,
      0xff_dc_7a,
    ),
  ]);

const menhir = () =>
  join([
    paint(
      place(softBox(4, 3.6), [0, 1.2, 0], [0.05, 0.4, 0.07], [1.75, 2.9, 1.25]),
      STONE_LOW,
      STONE_TOP,
    ),
    paint(
      place(softBox(3, 3.6), [0.75, 0.36, 0.45], [0.2, 1.1, -0.2], [0.95, 0.9, 0.8]),
      0x72_6a_62,
      0xb8_ae_9c,
    ),
    paint(
      place(lump(1, 0.14, 9), [-0.12, 2.56, 0], [0, 0, 0.1], [0.72, 0.2, 0.52]),
      0x4a_8c_34,
      0xa4_d8_4c,
    ),
    paint(
      place(lump(1, 0.14, 2), [-0.6, 0.1, 0.3], [0, 0, 0], [0.75, 0.24, 0.6]),
      0x3f_82_32,
      0x8c_c8_44,
    ),
  ]);

const pad = () => {
  const parts = [
    roundStone(1.75, 0.16, 0, 0x8e_84_78, 0xd0_c6_b2),
    roundStone(1, 0.07, 0.14, 0x2c_9c_84, 0x5c_e0_b8),
  ];

  for (let k = 0; k < 4; k += 1) {
    const a = (k / 4) * TAU + Math.PI / 4;
    parts.push(
      paint(
        place(
          softBox(2, 5),
          [Math.cos(a) * 1.72, 0.2, Math.sin(a) * 1.72],
          [0, -a, 0],
          [0.5, 0.4, 0.62],
        ),
        0xb8_84_38,
        0xff_d4_70,
      ),
    );
  }

  return join(parts);
};

const spring = () => {
  const parts = [roundStone(5, 0.13, 0, 0x9c_8c_74, 0xd8_c8_a4)];

  for (let k = 0; k < 22; k += 1) {
    const a = (k / 22) * TAU;
    const j = hash2(k, 8);
    parts.push(
      paint(
        place(
          softBox(2, 4.4),
          [Math.cos(a) * 4.9, 0.1, Math.sin(a) * 4.9],
          [0, -a + (j - 0.5) * 0.2, 0],
          [0.55, 0.3 + j * 0.12, 1.24],
        ),
        0x86_7c_72,
        0xd2_c8_b6,
      ),
    );
  }

  return join(parts);
};

const FALLS = [
  { turn: 0, x: -33.4, y: 60.5 },
  { turn: Math.PI, x: 33.4, y: -60.5 },
] as const;

const FALL_WIDE = 7;
const FALL_HIGH = 6.4;

const plantFalls = (plants: Planter) => {
  for (const f of FALLS) {
    const away = Math.sign(f.y);

    for (let row = 0; row < 5; row += 1) {
      for (let k = -7; k <= 7; k += 1) {
        const j = hash2(k + row * 20, away + 3);
        const middle = Math.abs(k) < 3;
        const x = f.x + k * 1.65 + (j - 0.5) * 0.7;
        const back = middle ? 1.5 : 0.4 - Math.abs(k) * 0.12 + row * 0.3;
        const top = 5 - Math.abs(k) * 0.42;

        if (row > top) {
          continue;
        }

        plants.put("rock", x, -0.2 + row * 1.35, f.y + away * back, {
          lean: [(j - 0.5) * 0.2, (j - 0.5) * 0.2],
          stretch: [2 + j * 0.8, 1.7 + j * 0.4, 2.2],
          shade: 0.74 + j * 0.3,
          turn: (j - 0.5) * 0.6,
        });
      }
    }

    for (let k = 0; k < 9; k += 1) {
      const j = hash2(k, away + 9);
      plants.put("boulder", f.x + (k - 4) * 1.1, -0.45, f.y - away * (1 + j * 1.1), {
        size: 0.5 + j * 0.6,
        turn: j * 9,
      });
    }
  }
};

/** The golden crown that hangs over the throne: the mark of the whole map. */
export const crown = () => {
  const low = 0xe0_86_10;
  const top = 0xff_d8_4a;

  const parts: THREE.BufferGeometry[] = [
    paint(place(new THREE.CylinderGeometry(2, 1.8, 0.95, 28, 1, true), [0, 0.5, 0]), low, top),
    paint(place(new THREE.CylinderGeometry(1.78, 1.58, 0.95, 28, 1, true), [0, 0.5, 0]), low),
    paint(place(new THREE.TorusGeometry(1.82, 0.2, 8, 28), [0, 0.05, 0], [Math.PI / 2, 0, 0]), top),
    paint(place(new THREE.TorusGeometry(2, 0.15, 8, 28), [0, 0.98, 0], [Math.PI / 2, 0, 0]), top),
  ];

  for (let k = 0; k < 6; k += 1) {
    const a = (k / 6) * TAU;
    const x = Math.sin(a);
    const z = Math.cos(a);
    parts.push(
      paint(
        place(
          new THREE.ConeGeometry(0.72, 1.75, 4),
          [x * 1.98, 1.75, z * 1.98],
          [0, a, 0],
          [1.15, 1, 0.42],
        ),
        low,
        top,
      ),
      paint(place(new THREE.SphereGeometry(0.3, 12, 8), [x * 2, 2.72, z * 2]), 0xff_f2_b0),
      paint(
        place(new THREE.SphereGeometry(0.27, 10, 8), [x * 2, 0.5, z * 2], [0, a, 0], [1, 1.2, 0.6]),
        k % 2 === 0 ? 0xf0_36_4d : 0x3f_9f_ff,
      ),
    );
  }

  return join(parts);
};

export interface Landmarks {
  meshes: THREE.Mesh[];
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}

export const buildLandmarks = (plants: Planter, withObstacles: boolean) => {
  const meshes: THREE.Mesh[] = [];
  const geometries: THREE.BufferGeometry[] = [];

  const painted = clay(
    0xff_ff_ff,
    { depth: 0.28, fade: true, pits: 0.2, relief: "stroke", size: 2.4 },
    { roughness: 0.84, side: THREE.DoubleSide, vertexColors: true },
  );

  const stone = clay(
    0xff_ff_ff,
    { depth: 0.36, drift: 0.12, pits: 0.26, relief: "stroke", size: 2.2 },
    { roughness: 0.88, vertexColors: true },
  );

  const fall = fallMaterial();

  const stand = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    h: number,
    y: number,
    turn = 0,
    size = 1,
  ) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, h, y);
    mesh.rotation.y = turn;
    mesh.scale.setScalar(size);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    meshes.push(mesh);

    return mesh;
  };

  const own = (geo: THREE.BufferGeometry) => {
    geometries.push(geo);

    return geo;
  };

  stand(own(dais()), stone, 0, HILL_H, 0);

  const springGeo = own(spring());

  for (const s of SPAWNS) {
    const a = Math.atan2(s.y, s.x);
    const ground = terrainHeight(s.x, s.y) - 0.05;
    stand(springGeo, stone, s.x, ground, s.y, a);
    const inward = Math.atan2(-s.x, -s.y);
    const team = own(tent(slotColor(s.slot)));

    for (const t of TENTS) {
      if (t.slot === s.slot) {
        stand(team, painted, t.x, terrainHeight(t.x, t.y), t.y, inward - t.lean, t.size);
      }
    }
  }

  const standard = own(warBanner());

  for (const c of CAMPS) {
    if (!isGolemCamp(c)) {
      const at = beside(c, ...DRESSING.banner);
      stand(standard, painted, at.x, terrainHeight(at.x, at.y), at.y, Math.atan2(-c.x, -c.y));
    }
  }

  const padGeo = own(pad());

  for (const [i, d] of DELIVERY_PADS.entries()) {
    stand(padGeo, stone, d.x, surfaceHeight(d.x, d.y) - 0.04, d.y, i);
  }

  if (withObstacles) {
    const postGeo = own(post());
    const menhirGeo = own(menhir());

    for (const [i, o] of OBSTACLES.entries()) {
      if (o.model !== "post" && o.model !== "stone") {
        continue;
      }

      const isPost = o.model === "post";
      const size = o.radius / (isPost ? 0.6 : 1.05);

      const mesh = stand(
        isPost ? postGeo : menhirGeo,
        stone,
        o.x,
        terrainHeight(o.x, o.y),
        o.y,
        isPost ? 0 : i * 1.7,
        size,
      );

      mesh.scale.y = o.height / (isPost ? 2.4 : 2.6);
    }
  }

  const sheet = own(fallGeometry(FALL_WIDE, FALL_HIGH));

  for (const f of FALLS) {
    const mesh = stand(sheet, fall, f.x, -0.4, f.y - Math.sign(f.y) * 1.2, f.turn + Math.PI);
    mesh.castShadow = false;
  }

  plantFalls(plants);

  return { geometries, materials: [painted, stone, fall], meshes } satisfies Landmarks;
};
