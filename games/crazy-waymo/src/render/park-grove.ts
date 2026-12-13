import * as THREE from "three";

const TAU = 2 * Math.PI;

/** Reserved U columns for foliage in the park kit. V encodes two height bands for groveProxy. */
export const BOTANICAL_U = {
  blossom: 0.02,
  cypress: 0.04,
  eucalyptus: 0.06,
  fern: 0.08,
  oak: 0.1,
  pine: 0.12,
  sage: 0.14,
} as const;

export const FOLIAGE_V = 0.2;

type Species = keyof typeof BOTANICAL_U;

class Grove {
  readonly points: number[] = [];
  readonly uvs: number[] = [];
  readonly triangles: number[] = [];

  vertex(x: number, y: number, z: number, species: Species, height: number) {
    const i = this.points.length / 3;
    this.points.push(x, y, z);
    this.uvs.push(BOTANICAL_U[species], height * FOLIAGE_V);

    return i;
  }

  crown(
    species: Species,
    x: number,
    y: number,
    z: number,
    radius: number,
    height: number,
    angle: number,
    sides = 8,
  ) {
    const pine = species === "pine";
    const bottom = this.vertex(x, y - height, z, species, 0);
    const top = this.vertex(x + 0.09 * radius, y + height, z, species, 1);
    const first = bottom + 2;
    const levels = pine ? [-0.63, 0.48] : [-0.655, 0, 0.655];

    for (const [row, level] of levels.entries()) {
      for (let i = 0; i < sides; i += 1) {
        const a = angle + (TAU * (i + (pine ? 0 : row * 0.5))) / sides;
        const flank = 0.983 + 0.037 * Math.cos(a * 3 + angle) + 0.029 * Math.sin(a * 2);
        const scallop = i % 2 ? 0.81 + 0.09 * Math.cos(a * 3) : 1;

        const extent =
          radius * (pine ? scallop * (row ? 0.49 : 1) : flank * Math.sqrt(1 - level * level));

        const sway = (pine ? 0.16 : 0.046) * Math.sin(2 * a + angle);
        const yLevel = level + sway + (pine && i % 2 ? 0.26 : 0);
        this.vertex(
          x + extent * Math.cos(a),
          y + height * yLevel,
          z + extent * Math.sin(a) * (pine ? 1 : 0.9),
          species,
          (level + 1) * 0.5,
        );
      }
    }

    const last = first + (levels.length - 1) * sides;

    for (let i = 0; i < sides; i += 1) {
      const j = (i + 1) % sides;
      this.triangles.push(bottom, first + i, first + j, last + i, top, last + j);

      for (let ring = first; ring < last; ring += sides) {
        const a = ring + i;
        const b = ring + j;
        this.triangles.push(a, a + sides, b, a + sides, b + sides, b);
      }
    }
  }

  bloom(x: number, y: number, z: number, yaw: number) {
    const heart = this.vertex(x, y, z, "blossom", 0);

    for (let i = 0; i < 10; i += 1) {
      const angle = yaw + (TAU * i) / 10;
      const r = i % 2 ? 0.032 : 0.062;
      const lift = 0.015 - 0.49 * r * Math.cos(angle - yaw);
      this.vertex(x + Math.cos(angle) * r, y + lift, z + Math.sin(angle) * r, "blossom", 1);
      this.triangles.push(heart, heart + 1 + ((i + 1) % 10), heart + 1 + i);
    }
  }

  fern(x: number, z: number, yaw: number, peak: number) {
    for (let i = 0; i < 8; i += 1) {
      const a = yaw + i * 2.4;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const r = 0.218 - i * 0.018;
      const y = i === 7 ? peak : 0.165 + i * 0.021 + Math.cos(i * 4) * 0.04;
      const root = this.vertex(x, 0.1, z, "fern", 0);

      const edge = this.vertex(
        x + dx * r * 0.52 - dz * 0.051,
        y * 0.62 + 0.076,
        z + dz * r * 0.52 + dx * 0.051,
        "fern",
        0.44,
      );

      const tip = this.vertex(x + dx * r, y, z + dz * r, "fern", 1);
      const mid = this.vertex(x + dx * r * 0.48, y * 0.64 + 0.095, z + dz * r * 0.48, "fern", 0.67);
      this.triangles.push(root, edge, mid, mid, edge, tip, root, mid, tip, root, tip, edge);
    }
  }

  shrubs(peak: number) {
    this.fern(-0.73, -0.15, 1.9, 0.35);
    this.fern(0.77, 0.07, 0.7, peak);
    this.fern(0.13, 0.48, 2.1, 0.31);

    for (const [x, z, angle, lift, flowers] of [
      [-0.68, 0.65, 0.3, 0, 3],
      [-0.06, -0.68, 2, 0.031, 0],
      [0.12, -0.14, 1.5, 0, 2],
    ] as const) {
      this.crown("sage", x, 0.176 + lift, z, 0.234 + lift, 0.17, angle, 7);

      for (let i = 0; i < flowers; i += 1) {
        const a = angle + i * 1.17;
        this.bloom(x + Math.cos(a) * 0.129, 0.309 + lift, z + Math.sin(a) * 0.113, a);
      }
    }
  }

  trees(peak: number) {
    for (let i = 0; i < 4; i += 1) {
      const r = 0.388 - i * 0.058;
      this.crown(
        "pine",
        -0.516 + i * 0.026,
        0.635 + i * 0.15,
        -0.531,
        r,
        peak - 1.085,
        i * 0.71,
        10,
      );
    }

    for (let i = 0; i < 5; i += 1) {
      const a = (i * TAU) / 5;
      const x = Math.cos(a);
      const z = Math.sin(a);
      this.crown(
        "cypress",
        0.526 + x * 0.228,
        0.72 + 0.16 * x + 0.045 * z,
        -0.431 + z * 0.24,
        0.232,
        0.14,
        a,
        6,
      );
      this.crown(
        "oak",
        0.47 + x * 0.233,
        0.735 + 0.084 * x + 0.063 * z,
        0.48 + z * 0.245,
        0.255,
        0.24,
        a,
        7,
      );
      this.crown(
        "eucalyptus",
        -0.401 + x * 0.186,
        0.642 + i * 0.055,
        0.412 + z * 0.198,
        0.202,
        0.228,
        a,
        6,
      );
    }

    this.crown("cypress", 0.564, 0.928, -0.457, 0.365, 0.144, 1.3, 8);
    this.crown("oak", 0.49, 0.946, 0.48, 0.342, 0.264, 2.1, 10);
    this.crown("eucalyptus", -0.452, 1.023, 0.375, 0.224, 0.225, 2.7);
  }
}

/** Retains the original tile and wood, including all trunk clearance UVs and baked pivots. */
export const sculptGrove = (geometry: THREE.BufferGeometry, family: string) => {
  if (family !== "grove" && family !== "hedge") {
    return;
  }

  const { index } = geometry;

  if (!index) {
    return;
  }

  const p = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  const normals = geometry.getAttribute("normal");
  const grove = new Grove();
  const remap = new Map<number, number>();

  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);

    if (
      uv.getX(a) < 0.7 &&
      Math.max(p.getY(a), p.getY(index.getX(i + 1)), p.getY(index.getX(i + 2))) > 0.101
    ) {
      continue;
    }

    for (let j = i; j < i + 3; j += 1) {
      const v = index.getX(j);
      let id = remap.get(v);

      if (id === undefined) {
        id = remap.size;
        remap.set(v, id);
        grove.points.push(p.getX(v), p.getY(v), p.getZ(v));
        grove.uvs.push(uv.getX(v), uv.getY(v));
      }

      grove.triangles.push(id);
    }
  }

  geometry.computeBoundingBox();
  const peak = geometry.boundingBox?.max.y;

  if (peak === undefined || peak <= 0) {
    return;
  }

  grove.shrubs(family === "hedge" ? peak : 0.46);

  if (family === "grove") {
    grove.trees(peak);
  }

  geometry.setAttribute("position", new THREE.Float32BufferAttribute(grove.points, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(grove.uvs, 2));
  geometry.deleteAttribute("normal");
  geometry.setIndex(grove.triangles);
  geometry.computeVertexNormals();
  const fresh = geometry.getAttribute("normal");

  for (const [src, dest] of remap) {
    fresh.setXYZ(dest, normals.getX(src), normals.getY(src), normals.getZ(src));
  }

  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
};
