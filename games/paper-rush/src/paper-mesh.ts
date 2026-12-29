import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";

export type Point = [number, number, number];

type CrossSection = [
  centerX: number,
  centerY: number,
  z: number,
  width: number,
  height: number,
  bevel: number,
];

export const stock = {
  blue: 0x24_44_c7,
  ink: 0x10_19_45,
  lemon: 0xff_dd_65,
  night: 0x24_29_52,
  orange: 0xff_8b_28,
  paper: 0xff_fd_f0,
  red: 0xec_43_35,
  shade: 0xd9_de_eb,
  steel: 0x70_7a_aa,
};

export const heavyArmor = (hero: number) => hero === 1 || hero === 4 || hero === 8;

export const accent = (hero: number) =>
  [
    stock.orange,
    stock.orange,
    stock.orange,
    0xab_68_ff,
    0xff_72_21,
    0x2b_e3_fc,
    0xff_76_b9,
    0xff_e2_22,
    0x17_d6_b9,
    0xff_ba_26,
  ][hero] ?? stock.orange;

const surface = new MeshBasicMaterial({
  polygonOffset: true,
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 1,
  side: DoubleSide,
  vertexColors: true,
});

const navy = new LineBasicMaterial({ color: 0x15_1f_68 });

const crimson = new LineBasicMaterial({ color: 0xb5_21_29 });

const ring = ([x, y, z, width, height, bevel]: CrossSection, upright: boolean) => {
  const u = width / 2;
  const v = height / 2;
  const b = Math.min(bevel, u * 0.95, v * 0.95);

  const corners: [number, number][] = [
    [-u + b, -v],
    [u - b, -v],
    [u, -v + b],
    [u, v - b],
    [u - b, v],
    [-u + b, v],
    [-u, v - b],
    [-u, -v + b],
  ];

  return corners.map<Point>(([a, c]) => (upright ? [x + a, y, z - c] : [x + a, y + c, z]));
};

const geometry = (vertices: number[]) => {
  const result = new BufferGeometry();
  result.setAttribute("position", new Float32BufferAttribute(vertices, 3));

  return result;
};

/** Batches millimeter-scale paper folds with baked shading for one moving joint. */
export class PaperMesh {
  private readonly fills: number[] = [];
  private readonly colors: number[] = [];
  private readonly ink: number[] = [];

  line(...points: Point[]) {
    let prev: Point | undefined;

    for (const point of points) {
      if (prev) {
        this.ink.push(...prev, ...point);
      }

      prev = point;
    }
  }

  face(tone: number, points: Point[], outline = true) {
    const [a, b, c] = points;

    if (!(a && b && c)) {
      return;
    }

    const normal = new Vector3()
      .fromArray(b)
      .sub(new Vector3().fromArray(a))
      .cross(new Vector3().fromArray(c).sub(new Vector3().fromArray(a)))
      .normalize();

    const light = Math.min(1, 0.84 + normal.y * 0.23 - normal.x * 0.1 + normal.z * 0.085);
    const color = new Color(tone).multiplyScalar(light);

    for (let index = 2; index < points.length; index += 1) {
      const p = points[index - 1];
      const q = points[index];

      if (p && q) {
        this.fills.push(...a, ...p, ...q);

        for (let i = 0; i < 3; i += 1) {
          this.colors.push(color.r, color.g, color.b);
        }
      }
    }

    if (outline) {
      this.line(...points, a);
    }
  }

  private shell(tone: number, far: Point[], near: Point[], outline: boolean) {
    this.face(tone, far.toReversed(), outline);
    this.face(tone, near, outline);

    for (const [i, a] of far.entries()) {
      const j = (i + 1) % far.length;
      const b = far[j];
      const c = near[j];
      const d = near[i];

      if (b && c && d) {
        this.face(tone, [a, b, c, d], false);

        if (outline) {
          this.line(a, d);
        }
      }
    }
  }

  sleeve(tone: number, far: CrossSection, near: CrossSection) {
    const forward = new Vector3(near[0] - far[0], near[1] - far[1], near[2] - far[2]).normalize();
    const right = new Vector3(forward.z, 0, -forward.x).normalize();
    const up = forward.clone().cross(right);

    const axisRing = ([x, y, z, w, h, b]: CrossSection) =>
      ring([0, 0, 0, w, h, b], false).map<Point>(([u, v]) => [
        x + u * right.x + v * up.x,
        y + u * right.y + v * up.y,
        z + u * right.z + v * up.z,
      ]);

    this.shell(tone, axisRing(far), axisRing(near), true);
  }

  barrel(tone: number, far: CrossSection, near: CrossSection, outline = true) {
    this.shell(tone, ring(far, false), ring(near, false), outline);
  }

  upright(tone: number, low: CrossSection, high: CrossSection, outline = true) {
    this.shell(tone, ring(low, true), ring(high, true), outline);
  }

  block(
    tone: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    bevel = 3,
    outline = true,
  ) {
    this.barrel(tone, [x, y, z - d / 2, w, h, bevel], [x, y, z + d / 2, w, h, bevel], outline);
  }

  build(team?: number) {
    const group = new Group();
    const skin = geometry(this.fills);
    skin.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    group.add(new Mesh(skin, surface));

    if (this.ink.length > 0) {
      group.add(new LineSegments(geometry(this.ink), team === stock.red ? crimson : navy));
    }

    return group;
  }
}
