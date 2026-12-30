import { BufferGeometry, Color, Float32BufferAttribute, Mesh } from "three";
import type { ShaderMaterial } from "three";
import { HALF_X, HALF_Z } from "./map.ts";
import type { Box } from "./map.ts";

export const PAPER = 0xf6_f3_e7;
export const SHADE = 0xe9_e7_dc;
export const WHITE = 0xff_fd_f2;
export const NAVY = 0x22_3b_a7;
export const RED = 0xe8_44_35;
export const GRAPHITE = 0x48_49_62;
export const DISTANT = 0x81_89_aa;

export type Point = [number, number, number];

export const PLAIN = 0;
export const DIAMONDS = 1;
export const BANNER = 2;
export const TAPE = 3;
export const ARROWS = 4;
export const WINDOWS = 5;
const FOLD = -1;
const FLOOR = 6;
export const LOGO = 7;
export const NAMEPLATE = 8;

export class Sheets {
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

  build(material: ShaderMaterial) {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute("paper", new Float32BufferAttribute(this.papers, 3));
    geometry.setAttribute("ink", new Float32BufferAttribute(this.inks, 3));
    geometry.setAttribute("sheet", new Float32BufferAttribute(this.surfaces, 3));
    geometry.setIndex(this.indices);
    geometry.setAttribute("motion", new Float32BufferAttribute(this.movements, 1));

    return new Mesh(geometry, material);
  }
}
