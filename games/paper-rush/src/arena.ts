import {
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  HemisphereLight,
  Mesh,
} from "three";
import type { Scene } from "three";
import { boxes, HALF_X, HALF_Z } from "./map.ts";
import type { Box } from "./map.ts";
import type { Match } from "./sim.ts";
import { fibers } from "./court-art.ts";
import { surface, sky } from "./court-material.ts";

const PAPER = 0xf6_f3_e7;
const SHADE = 0xe9_e7_dc;
const WHITE = 0xff_fd_f2;
const NAVY = 0x22_3b_a7;
const RED = 0xe8_44_35;
const GRAPHITE = 0x48_49_62;
const DISTANT = 0x81_89_aa;

type Point = [number, number, number];

const PLAIN = 0;
const DIAMONDS = 1;
const BANNER = 2;
const TAPE = 3;
const ARROWS = 4;
const WINDOWS = 5;
const FOLD = -1;
const FLOOR = 6;
const LOGO = 7;
const NAMEPLATE = 8;

class Sheets {
  private readonly positions: number[] = [];
  private readonly surfaces: number[] = [];
  private readonly papers: number[] = [];
  private readonly inks: number[] = [];
  private readonly uvs: number[] = [];
  private readonly indices: number[] = [];

  motion = 0;
  private readonly movements: number[] = [];

  floor() {
    this.face(
      [
        [-HALF_X, 0, HALF_Z],
        [HALF_X, 0, HALF_Z],
        [-HALF_X, 0, -HALF_Z],
        [HALF_X, 0, -HALF_Z],
      ],
      HALF_X * 2,
      HALF_Z * 2,
      GRAPHITE,
      PAPER,
      FLOOR,
    );
  }

  private face(
    points: Point[],
    width: number,
    height: number,
    ink: number,
    paper: number,
    kind: number,
  ) {
    const base = this.positions.length / 3;
    const line = new Color(ink);
    const fill = new Color(paper);

    for (const point of points) {
      this.positions.push(...point);
      this.movements.push(this.motion);
      this.inks.push(line.r, line.g, line.b);
      this.papers.push(fill.r, fill.g, fill.b);
      this.surfaces.push(width, height, kind);
    }

    this.uvs.push(0, 0, 1, 0, 0, 1);
    this.indices.push(base, base + 1, base + 2);

    if (points.length === 4) {
      this.uvs.push(1, 1);
      this.indices.push(base + 1, base + 3, base + 2);
    }
  }

  fold(a: Point, b: Point, c: Point, ink: number, paper: number) {
    this.face([a, b, c], 1, 1, ink, paper, FOLD);
  }

  wall(
    x: number,
    z: number,
    dx: number,
    dz: number,
    h: number,
    ink: number,
    paper: number,
    kind = PLAIN,
    y = 0,
  ) {
    this.face(
      [
        [x, y, z],
        [x + dx, y, z + dz],
        [x, y + h, z],
        [x + dx, y + h, z + dz],
      ],
      Math.hypot(dx, dz),
      h,
      ink,
      paper,
      kind,
    );
  }

  awning(x: number, z: number, w: number, d: number, y: number, ink: number) {
    this.face(
      [
        [x, y, z],
        [x + w, y, z],
        [x, y, z + d],
        [x + w, y, z + d],
      ],
      w,
      Math.abs(d),
      ink,
      SHADE,
      DIAMONDS,
    );

    for (const offset of [0, 1]) {
      this.wall(x, z + d * offset, w, 0, 0.18, ink, WHITE, PLAIN, y);
      this.wall(x + w * offset, z, 0, d, 0.18, ink, WHITE, PLAIN, y);
    }
  }

  block(box: Box, ink: number, front: number, side: number, hatch: number, trim: number) {
    const { minX: x, maxX: r, minZ: z, maxZ: b, height: h } = box;
    const w = r - x;
    const d = b - z;
    const faceText = trim === TAPE || trim === LOGO;
    const start = x < 0 ? x : r;
    const dx = x < 0 ? w : -w;
    this.wall(faceText ? x : start, b, faceText ? w : dx, 0, h, ink, front, trim);
    this.wall(faceText ? r : start, z, faceText ? -w : dx, 0, h, ink, front, trim);
    this.wall(x, z, 0, d, h, ink, side, hatch);
    this.wall(r, b, 0, -d, h, ink, side, hatch);
    this.face(
      [
        [x, h, b],
        [r, h, b],
        [x, h, z],
        [r, h, z],
      ],
      w,
      d,
      ink,
      WHITE,
      PLAIN,
    );
  }

  addTo(scene: Scene, material: ReturnType<typeof surface>) {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute("paper", new Float32BufferAttribute(this.papers, 3));
    geometry.setAttribute("ink", new Float32BufferAttribute(this.inks, 3));
    geometry.setAttribute("sheet", new Float32BufferAttribute(this.surfaces, 3));
    geometry.setIndex(this.indices);
    geometry.setAttribute("motion", new Float32BufferAttribute(this.movements, 1));
    scene.add(new Mesh(geometry, material));
  }
}

const rooftops = (pages: Sheets, box: Box, ink: number) => {
  const { minX, maxX, minZ, maxZ, height } = box;
  const z = (minZ + maxZ) / 2;
  const width = maxX - minX;
  const mid = (minX + maxX) * 0.5;

  for (const facing of [-1, 1]) {
    const ledge = facing > 0 ? maxZ : minZ;

    for (const y of [0.49, 0.71]) {
      pages.wall(minX, ledge, width, 0, 0.037, ink, ink, PLAIN, height + y);
    }

    for (let i = 0; i <= Math.ceil(width); i += 1) {
      pages.wall(
        minX + (i * width) / Math.ceil(width),
        ledge - facing * 0.008,
        0.035,
        0,
        0.73,
        ink,
        ink,
        PLAIN,
        height,
      );
    }
  }

  if (width > 4) {
    pages.block(
      {
        height: height + 1.1,
        maxX: mid + 1.48,
        maxZ: z + 0.85,
        minX: mid - 1.48,
        minZ: z - 0.85,
      },
      ink,
      PAPER,
      SHADE,
      PLAIN,
      PLAIN,
    );

    for (const facing of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        pages.wall(
          mid - 1.2,
          z + 0.88 * facing,
          2.4,
          0,
          0.075,
          ink,
          ink,
          PLAIN,
          height + 0.405 + 0.165 * i,
        );
      }
    }
  }
};

const courts = (pages: Sheets) => {
  for (const box of boxes) {
    const { minX, maxX, minZ, maxZ, height } = box;
    const z = (minZ + maxZ) / 2;
    const team = z > 0 ? NAVY : RED;
    const ink = z === 0 ? GRAPHITE : team;
    const low = height < 2;
    const width = maxX - minX;
    const center = width < 4 && z !== 0 ? LOGO : PLAIN;
    const markings = width > 4 && width < 6 ? ARROWS : center;
    pages.block(box, ink, PAPER, SHADE, low ? PLAIN : DIAMONDS, low ? TAPE : markings);

    if (low) {
      continue;
    }

    rooftops(pages, box, ink);

    if (width > 6) {
      const x = (minX + maxX) / 2;
      pages.awning(
        x > 0 ? 5.4 : -HALF_X,
        minZ - 0.5,
        HALF_X - 5.4,
        maxZ - minZ + 1,
        height + 0.018,
        ink,
      );

      for (const side of [-1, 1]) {
        const front = side > 0 ? maxZ : minZ;
        pages.wall(
          x - 1.15 * side,
          front + side * 0.012,
          2.3 * side,
          0,
          height,
          ink,
          WHITE,
          BANNER,
        );
      }
    } else {
      if (width > 4) {
        pages.awning(minX - 0.65, minZ - 0.65, width + 1.3, maxZ - minZ + 1.3, height + 0.018, ink);
      }

      for (const front of [minZ - 0.012, maxZ + 0.012]) {
        pages.wall(minX, front, width, 0, 0.23, ink, ink, PLAIN, height - 0.23);
        pages.wall(minX, front, width, 0, 0.09, ink, ink, PLAIN, 0.24);
      }
    }
  }
};

const bases = (pages: Sheets) => {
  for (const s of [-1, 1]) {
    const ink = s > 0 ? NAVY : RED;
    const z = HALF_Z * s;
    pages.wall(7 * s, z, -14 * s, 0, 7, ink, PAPER, DIAMONDS);
    pages.wall(1.7 * s, z - s * 0.012, -3.4 * s, 0, 3.7, ink, WHITE, BANNER, 3.3);
    pages.awning(-7.5, z, 15, -1.2 * s, 7, ink);

    for (const x of [-6.3, 6.3]) {
      pages.wall(x - 0.22, z - 0.022 * s, 0.44, 0, 6.85, ink, ink, PLAIN, 0.1);
      pages.wall(x + 0.38, z - 0.022 * s, 0.048, 0, 6.85, ink, ink, PLAIN, 0.1);
    }

    for (const offset of [3.7, -3.7]) {
      for (let i = 0; i < 4; i += 1) {
        const y = 3.8 + i * 0.63;
        pages.wall(
          offset + 1.4 * s,
          z - s * 0.03,
          -2.8 * s,
          0,
          0.1 + i * 0.067,
          ink,
          ink,
          PLAIN,
          y,
        );
      }
    }

    for (const side of [-1, 1]) {
      pages.wall(HALF_X * side, z, -12 * side, 0, 3.2, ink, PAPER, ARROWS);
      const x = HALF_X * side;
      pages.wall(x, 0, 0, 11 * s, 2.2, ink, SHADE);
      pages.wall(
        x - side * 0.024,
        -side * 2.15 + s * 6.3,
        0,
        side * 4.3,
        1.55,
        ink,
        WHITE,
        NAMEPLATE,
        0.31,
      );
      pages.wall(x - side * 0.015, 0, 0, 11 * s, 0.14, ink, ink, PLAIN, 2.06);

      for (let i = 0; i < 3; i += 1) {
        pages.wall(x - side * 0.016, s * (21.6 + i * 0.3), 0, 0.16 * s, 2.95, ink, ink, PLAIN);
      }

      for (const y of [3.37, 3.81]) {
        pages.wall(x, 21 * s, 0, 8 * s, 0.036, ink, ink, PLAIN, y);
      }

      for (let i = 0; i < 9; i += 1) {
        pages.wall(x - side * 0.015, (21 + i) * s, 0, 0.05 * s, 0.66, ink, ink, PLAIN, 3.2);
      }

      pages.wall(x, 11 * s, 0, 10 * s, 4.1, ink, PAPER, DIAMONDS);
      pages.wall(x, 21 * s, 0, 8 * s, 3.2, ink, SHADE);
    }
  }
};

const crane = (pages: Sheets, side: number) => {
  pages.motion = 1;
  const ink = side > 0 ? NAVY : RED;
  const light = side > 0 ? 0x90_ad_f9 : 0xff_a1_72;
  const dark = side > 0 ? 0x40_61_ce : 0xf3_50_35;

  const at = (x: number, y: number, z: number) =>
    [-x * side * 1.71, y * 1.71 + 15.2, side * (32 - z)] satisfies Point;

  const keel = at(0, -1.7, 1.45);
  const breast = at(-1.6, 0.15, 1.16);
  const back = at(0.5, 0.48, 0.25);
  const head = at(-3.25, 2.38, 1.5);
  const cheek = at(-3.56, 1.98, 1.56);
  const tail = at(5.4, 1.13, -0.45);
  const farWing = at(-1.2, 4.15, -4.8);
  const nearWing = at(5.65, 4.95, 1.17);
  const wingEdge = at(2.73, 0.34, 1.52);
  pages.fold(breast, back, farWing, ink, light);
  pages.fold(breast, at(-1.85, 1.3, -1), farWing, ink, WHITE);
  pages.fold(keel, back, breast, ink, dark);
  pages.fold(keel, head, breast, ink, WHITE);
  pages.fold(keel, head, cheek, ink, light);
  pages.fold(head, cheek, at(-5.05, 1.37, 1.82), ink, ink);
  pages.fold(keel, back, tail, ink, WHITE);
  pages.fold(keel, back, nearWing, ink, light);
  pages.fold(keel, wingEdge, nearWing, ink, WHITE);
};

const clouds = (pages: Sheets, side: number) => {
  pages.motion = 2;

  const cloud = (x: number, y: number, z: number, scale: number, across: boolean) => {
    const at = (t: number, h: number) =>
      [
        side * (x + (across ? t * scale : 0)),
        y + h * scale,
        side * (z + (across ? 0 : t * scale)),
      ] satisfies Point;

    const tint = 0xff_f9_ec;
    const crease = 0xce_d7_eb;
    const peak = at(1, 3.75);
    const left = at(-19, 0);
    const right = at(16, 0);
    const center = at(-2, -0.13);
    const joint = at(-6, 2.01);
    const crown = at(5, 1.6);
    pages.fold(left, at(-10, 2.85), joint, tint, tint);
    pages.fold(left, joint, center, crease, 0xe7_ea_f3);
    pages.fold(joint, peak, center, tint, WHITE);
    pages.fold(peak, crown, center, tint, tint);
    pages.fold(crown, at(9, 2.23), right, tint, WHITE);
    pages.fold(crown, right, center, crease, 0xe4_e9_f3);
    pages.fold(left, center, at(4, -1.13), crease, crease);
    pages.fold(center, at(4, -1.13), right, crease, 0xd9_e0_ef);
    pages.fold(at(-18, -1.1), at(-5, -1), at(-11, -1.25), crease, crease);
  };

  cloud(-44, 29, 57, 1.75, true);
  cloud(28, 23, 60, 1.25, true);
  cloud(48, 25, -19, 1.6, false);
  cloud(52, 18, 22, 0.9, false);
  pages.motion = 3;

  const dart = (x: number, y: number, z: number, scale: number) => {
    const at = (u: number, v: number, w: number) =>
      [side * (x + u * scale), y + v * scale, side * (z + w * scale)] satisfies Point;

    const nose = at(-2, 0.1, -0.5);
    const crease = at(0.75, 0, 0.1);
    pages.fold(nose, crease, at(2, 1.5, 0.7), GRAPHITE, WHITE);
    pages.fold(nose, crease, at(1.52, -0.38, -0.82), GRAPHITE, SHADE);
    pages.fold(nose, crease, at(1.04, -1.1, 0.18), GRAPHITE, DISTANT);
  };

  dart(21, 24, 36, 1.24);
  dart(28, 20, 37, 0.89);
  dart(27, 27, 44, 0.82);
};

const spire = (pages: Sheets, x: number, z: number, h: number, w: number) => {
  const steel = 0x67_75_9a;
  const frost = 0xce_da_ed;
  pages.block(
    { height: h, maxX: x + w, maxZ: z + w, minX: x - w, minZ: z - w },
    steel,
    0xe3_e8_f1,
    0xb7_c6_de,
    WINDOWS,
    PLAIN,
  );
  const peak: Point = [x, h + w * 3.1, z];

  for (const s of [-1, 1]) {
    const a: Point = [x - s * w, h, z + s * w];
    const b: Point = [x + s * w, h, z + s * w];
    const c: Point = [x + s * w, h, z - s * w];
    const ridge: Point = [x, h + w, z + s * w * 0.99];
    pages.fold(a, b, ridge, steel, frost);
    pages.fold(a, ridge, peak, steel, WHITE);
    pages.fold(b, ridge, peak, steel, 0xa9_bc_e1);
    pages.fold(b, c, peak, steel, 0x97_a8_cd);
    const front = z + s * (w + 0.05);
    const left = x - s * w * 0.83;

    for (let i = 0; i < 5; i += 1) {
      pages.wall(left + s * i * w * 0.4, front, s * w * 0.08, 0, h, steel, 0x93_a9_cc);
    }

    for (let i = 0; i < 3; i += 1) {
      pages.wall(
        x - s * w * 1.04,
        front + s * 0.04,
        2.08 * s * w,
        0,
        0.29,
        steel,
        WHITE,
        PLAIN,
        h - 1.53 - i * 0.71,
      );
    }
  }

  pages.wall(x, z, 0.1, 0, 5, steel, steel, PLAIN, h + w * 3);
};

const petals = (pages: Sheets) => {
  for (let i = 0; i < 48; i += 1) {
    pages.motion = i + 4;
    const x = 16 * Math.cos(i * 18.31);
    const y = 3.6 + ((i * 5.4) % 7);
    const z = 26 * Math.sin(i * 12.91);
    const color = i % 2 === 0 ? 0xa1_b2_dd : 0xff_bd_94;
    pages.fold(
      [x, y, z],
      [x + 0.07, y + 0.055, z + 0.07],
      [x + 0.16, y - 0.02, z + 0.1],
      color,
      color,
    );
  }
};

const skyline = (pages: Sheets) => {
  for (const s of [-1, 1]) {
    clouds(pages, s);
    crane(pages, s);
    pages.motion = 0;
    spire(pages, s * 24, s * 56, 21, 2.9);
    spire(pages, -s * 34, s * 59, 18, 2.3);
    spire(pages, s * 49, -s * 7, 22, 2.7);

    for (let i = -5; i <= 5; i += 1) {
      const h = 8 + (((i + 5) * 11) % 15);
      const d = 32 + (((i + 5) * 5) % 11);
      const x = i * 7;

      const wall = (u: number, v: number, w: number, depth: number, height: number) => {
        pages.block(
          { height, maxX: u + w, maxZ: v + depth, minX: u - w, minZ: v - depth },
          DISTANT,
          0xef_ea_df,
          0xc7_cf_e4,
          w > 2 && i % 3 !== 0 ? WINDOWS : PLAIN,
          w > 2 && i % 2 !== 0 ? WINDOWS : PLAIN,
        );
      };

      wall(d * s, x, 4, 3, h);
      wall(x, (d + 12) * s, 3, 4, i === 0 ? 6.2 : h * 0.8);
      const far = 68 + (i % 4) * 4;
      const farHeight = 14 + (((i + 6) * 17) % 24);
      wall(far * s, x * 1.6, 5, 4.3, farHeight);
      wall(x * 1.6, (far + 7) * s, 4.3, 5, (Math.abs(i) < 2 ? 0.36 : 1.07) * farHeight);

      if (i % 2 === 0) {
        wall(d * s, x, 2, 1.75, h + 1.7);
        wall(d * s, x, 0.05, 0.05, h + 5.7);
        pages.wall(d * s, x - 1, 0, 2, 0.04, DISTANT, DISTANT, PLAIN, h + 4.8);
        pages.wall(d * s, x - 0.6, 0, 1.2, 0.04, DISTANT, DISTANT, PLAIN, h + 4.2);
      }
    }
  }
};

export const buildArena = (scene: Scene) => {
  scene.background = new Color(WHITE);
  const sun = new DirectionalLight(0xff_fc_f2, 1.6);
  sun.position.set(-7.6, 10, 5.6);
  const grain = fibers();
  scene.add(new HemisphereLight(0xff_fc_f5, 0xe2_dc_ca, 2), sun, sky(grain));
  const pages = new Sheets();
  pages.floor();
  courts(pages);
  bases(pages);
  skyline(pages);
  petals(pages);
  const seconds = { value: 0 };
  pages.addTo(scene, surface(grain, seconds));

  return (_match: Match, dt: number, reducedMotion: boolean) => {
    if (!reducedMotion) {
      seconds.value += dt;
    }
  };
};
