import * as THREE from "three";
import {
  bedHeight,
  FIELD_N,
  FIELD_STEP,
  LAWN,
  rampDir,
  readField,
  riverField,
  smoothField,
  smoothstep,
  terrainHeight,
  TILES,
} from "../../data/terrain.ts";
import {
  GRID_HALF,
  GRID_N,
  HILL_H,
  isBlocked,
  isHill,
  isRamp,
  TILE,
  tileCenter,
  tileIndex,
} from "../../data/tiles.ts";
import type { FloorType } from "../../data/tiles.ts";
import { hash2 } from "../../data/hash.ts";
import { clay } from "./clay.ts";
import { fillPatch, walkRim } from "./contour.ts";
import type { Patch } from "./contour.ts";
import type { Planter } from "./planter.ts";

const DIRT = new THREE.Color(0xc4_8c_56);
const SAND = new THREE.Color(0xec_cf_92);
const MUD = new THREE.Color(0x6d_7a_62);
const GRASS = new THREE.Color(0x66_b0_3a);
const GRASS_SHADE = new THREE.Color(0x34_7e_3c);
const GRASS_SUN = new THREE.Color(0x94_c8_46);
const PAVE = new THREE.Color(0xc4_a8_82);

const MAT_LEVEL = 0.56;
const HILL_LEVEL = 0.5;
const OVERHANG_LEVEL = 0.42;

const C = new THREE.Color();

const isBare = (t: FloorType) => t === "path" || t === "river" || t === "bridge" || isRamp(t);

const allRound = (field: Float32Array, row: number, test: (v: number) => boolean) =>
  test(field[row] ?? 0) &&
  test(field[row + 1] ?? 0) &&
  test(field[row + FIELD_N] ?? 0) &&
  test(field[row + FIELD_N + 1] ?? 0);

const patchGeometries = (
  patch: Patch,
  heightOf: (x: number, y: number) => number,
  colorOf: (x: number, y: number, out: THREE.Color) => void,
) => {
  const n = patch.points.length / 2;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const e = FIELD_STEP / 2;

  for (let i = 0; i < n; i += 1) {
    const x = patch.points[i * 2] ?? 0;
    const y = patch.points[i * 2 + 1] ?? 0;
    const h = heightOf(x, y);
    const sx = heightOf(x + e, y) - heightOf(x - e, y);
    const sy = heightOf(x, y + e) - heightOf(x, y - e);
    const len = Math.hypot(sx, e * 2, sy);
    pos.set([x, h, y], i * 3);
    nor.set([-sx / len, (e * 2) / len, -sy / len], i * 3);
    colorOf(x, y, C);
    C.toArray(col, i * 3);
  }

  const position = new THREE.BufferAttribute(pos, 3);
  const normal = new THREE.BufferAttribute(nor, 3);
  const color = new THREE.BufferAttribute(col, 3);

  return patch.chunks
    .filter((c) => c.length > 0)
    .map((index) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", position);
      g.setAttribute("normal", normal);
      g.setAttribute("color", color);
      g.setIndex(index);
      const box = new THREE.Box3();

      for (const i of index) {
        box.expandByPoint(new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]));
      }

      g.boundingBox = box;
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());

      return g;
    });
};

interface SkirtRow {
  out: number;
  down: number;
  shade: number;
}

const skirt = (
  patch: Patch,
  topOf: (x: number, y: number) => number,
  rows: readonly SkirtRow[],
  colorOf: (x: number, y: number, out: THREE.Color) => void,
) => {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const index: number[] = [];

  for (const rim of patch.rims) {
    const base = pos.length / 3;

    for (const p of rim) {
      const top = topOf(p.x, p.y);
      colorOf(p.x, p.y, C);

      for (const [r, row] of rows.entries()) {
        pos.push(p.x + p.nx * row.out, top - row.down, p.y + p.ny * row.out);
        const up = 1 - r / (rows.length - 1);
        const len = Math.hypot(1 - up * 0.8, up);
        const side = (1 - up * 0.8) / len;
        nor.push(p.nx * side, up / len, p.ny * side);
        col.push(C.r * row.shade, C.g * row.shade, C.b * row.shade);
      }
    }

    for (let k = 0; k < rim.length; k += 1) {
      const next = (k + 1) % rim.length;
      const a = rim[k];
      const b = rim[next];

      if (!a || !b || Math.hypot(a.x - b.x, a.y - b.y) > FIELD_STEP * 2) {
        continue;
      }

      for (let r = 0; r < rows.length - 1; r += 1) {
        const i0 = base + k * rows.length + r;
        const i1 = base + next * rows.length + r;
        index.push(i0, i1, i0 + 1, i1, i1 + 1, i0 + 1);
      }
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);

  return g;
};

const LIP: readonly SkirtRow[] = [
  { down: 0, out: 0, shade: 1 },
  { down: 0.02, out: 0.07, shade: 0.95 },
  { down: 0.08, out: 0.11, shade: 0.75 },
  { down: 0.17, out: 0.05, shade: 0.5 },
];

const CLIFF: readonly SkirtRow[] = [
  { down: 0, out: 0, shade: 1 },
  { down: 0.03, out: 0.02, shade: 0.8 },
  { down: HILL_H * 0.5, out: 0, shade: 0.55 },
  { down: HILL_H + 0.1, out: 0.05, shade: 0.4 },
];

const plantRamps = (plants: Planter) => {
  for (let cy = 0; cy < GRID_N; cy += 1) {
    for (let cx = 0; cx < GRID_N; cx += 1) {
      const t = TILES[tileIndex(cx, cy)] ?? "trees";
      const dir = rampDir(t);

      if (!dir) {
        continue;
      }

      const x = tileCenter(cx);
      const y = tileCenter(cy);
      const facing = Math.atan2(dir.x, dir.y);

      for (const along of [-0.62, 0.05, 0.72]) {
        const px = x + dir.x * along;
        const py = y + dir.y * along;
        const h = terrainHeight(px, py);
        plants.put("log", px, h - 0.06, py, {
          stretch: [TILE * 1.02, 0.3, 0.3],
          shade: 0.9 + hash2(cx * 5 + along * 10, cy) * 0.2,
          turn: facing + (hash2(cx, cy + along * 10) - 0.5) * 0.05,
        });
      }

      for (const side of [-1, 1]) {
        const sx = -dir.y * side;
        const sy = dir.x * side;

        if (TILES[tileIndex(cx + sx, cy + sy)] === t) {
          continue;
        }

        for (const along of [-0.5, 0.5]) {
          const px = x + dir.x * along;
          const py = y + dir.y * along;
          const h = terrainHeight(px, py);
          const k = hash2(cx * 3 + along * 4, cy * 5 + side);
          plants.put("clod", px + sx * 0.96, h / 2 - 0.05, py + sy * 0.96, {
            stretch: [1.12, h + 0.34 + k * 0.12, 0.5],
            shade: 0.82 + k * 0.25,
            turn: Math.atan2(sx, sy),
          });
        }
      }
    }
  }
};

const plantCliffs = (patch: Patch, plants: Planter) => {
  for (const rim of patch.rims) {
    walkRim(rim, 0.92, (p, n) => {
      const foot = terrainHeight(p.x + p.nx * 0.5, p.y + p.ny * 0.5);
      const drop = HILL_H - foot;

      if (drop < 0.35) {
        return;
      }

      const rows = Math.max(1, Math.round(drop / 0.72));
      const each = (drop + 0.12) / rows;

      for (let r = 0; r < rows; r += 1) {
        const k = hash2(n * 7 + r, Math.round(p.x * 10) + r * 3);
        const slide = (r % 2 === 0 ? 0.23 : -0.23) + (k - 0.5) * 0.2;
        plants.put(
          "clod",
          p.x - p.ny * slide + p.nx * (0.02 + r * 0.05 + k * 0.05),
          HILL_H - 0.14 - each * (r + 0.5),
          p.y + p.nx * slide + p.ny * (0.02 + r * 0.05 + k * 0.05),
          {
            stretch: [0.98 + k * 0.3, each * 1.12, 0.62],
            shade: 1.12 - (r / Math.max(1, rows)) * 0.4 + (k - 0.5) * 0.22,
            turn: Math.atan2(p.nx, p.ny) + (k - 0.5) * 0.16,
          },
        );
      }
    });
  }
};

const isPaved = (t: FloorType) => t === "hillpath";

const plantPaving = (plants: Planter) => {
  for (let cy = 0; cy < GRID_N * 2; cy += 1) {
    for (let cx = 0; cx < GRID_N * 2; cx += 1) {
      const t = TILES[tileIndex(Math.floor(cx / 2), Math.floor(cy / 2))] ?? "trees";

      if (!isPaved(t)) {
        continue;
      }

      const k = hash2(cx, cy);

      if (k < 0.16) {
        continue;
      }

      plants.put(
        "slab",
        (cx + 0.5) * (TILE / 2) - GRID_HALF + (k - 0.5) * 0.12,
        HILL_H + 0.015 + hash2(cy, cx) * 0.03,
        (cy + 0.5) * (TILE / 2) - GRID_HALF + (hash2(cx, cy + 9) - 0.5) * 0.12,
        {
          stretch: [0.84 + k * 0.12, 0.16, 0.84 + hash2(cx + 5, cy) * 0.12],
          shade: 0.86 + hash2(cx + 2, cy + 7) * 0.24,
          turn: (k - 0.5) * 0.16,
        },
      );
    }
  }
};

export interface Ground {
  geometries: { geo: THREE.BufferGeometry; kind: "earth" | "grass" }[];
}

export const groundMaterials = () => ({
  earth: clay(
    0xff_ff_ff,
    { depth: 0.3, drift: 0.22, pits: 0.24, relief: "stroke", size: 5 },
    { roughness: 0.95, vertexColors: true },
  ),
  grass: clay(
    0xff_ff_ff,
    { depth: 0.42, drift: 0.42, pits: 0.3, relief: "stroke", size: 3.4 },
    { roughness: 0.86, vertexColors: true },
  ),
});

const colorHill = (_x: number, _y: number, out: THREE.Color) => {
  out.copy(GRASS).lerp(GRASS_SUN, 0.5);
};

const colorPave = (_x: number, _y: number, out: THREE.Color) => {
  out.copy(PAVE).multiplyScalar(0.62);
};

const colorCliff = (_x: number, _y: number, out: THREE.Color) => {
  out.setHex(0x6a_42_28);
};

const matTop = (x: number, y: number) => bedHeight(x, y) + LAWN;

const crownTop = () => HILL_H + LAWN / 2;

const hillTop = () => HILL_H;

/** Build the land from TILES and hand its loose pieces to the planter. */
export const buildGround: (plants: Planter) => Ground = (plants) => {
  const hill = smoothField(isHill);
  const lowGrass = smoothField((t) => !isBare(t), 1);
  const shade = smoothField((t) => isBlocked(t) || isHill(t), 3);
  const trodden = smoothField(isPaved, 2);

  const colorEarth = (x: number, y: number, out: THREE.Color) => {
    const wet = readField(riverField, x, y);
    out.copy(DIRT).lerp(SAND, smoothstep(0.02, 0.4, wet));
    out.lerp(MUD, smoothstep(0.5, 0.95, wet) * 0.85);
    out.multiplyScalar(1 - 0.28 * smoothstep(0.15, 0.7, readField(shade, x, y)));
  };

  const colorGrass = (x: number, y: number, out: THREE.Color) => {
    const dark = smoothstep(0.08, 0.85, readField(shade, x, y));
    const warm = Math.sin(x * 0.11 + 1.3) * Math.sin(y * 0.13 + 0.4) * 0.5 + 0.5;
    out.copy(GRASS).lerp(GRASS_SUN, warm * 0.55 * (1 - dark));
    out.lerp(GRASS_SHADE, dark * 0.75);
  };

  const buried = (row: number) => allRound(hill, row, (v) => v > 0.97);

  const earth = fillPatch(
    new Float32Array(FIELD_N * FIELD_N).fill(1),
    0.5,
    (row) => buried(row) || allRound(lowGrass, row, (v) => v > 0.97),
  );

  const mat = fillPatch(lowGrass, MAT_LEVEL, buried);
  const top = fillPatch(hill, HILL_LEVEL);
  const crown = new Float32Array(hill.length);

  for (let i = 0; i < crown.length; i += 1) {
    const open = 1 - (trodden[i] ?? 0);
    crown[i] = Math.min((hill[i] ?? 0) + (HILL_LEVEL - OVERHANG_LEVEL), open);
  }

  const crownPatch = fillPatch(crown, HILL_LEVEL);
  const geometries: Ground["geometries"] = [];

  const add = (kind: "earth" | "grass", list: THREE.BufferGeometry[]) => {
    geometries.push(...list.map((geo) => ({ geo, kind })));
  };

  add("earth", patchGeometries(earth, bedHeight, colorEarth));
  add("grass", patchGeometries(mat, matTop, colorGrass));
  add("grass", [skirt(mat, matTop, LIP, colorGrass)]);
  add("earth", patchGeometries(top, hillTop, colorPave));
  add("earth", [skirt(top, hillTop, CLIFF, colorCliff)]);
  add("grass", patchGeometries(crownPatch, crownTop, colorHill));
  add("grass", [skirt(crownPatch, crownTop, LIP, colorHill)]);
  add("earth", [rampSlopes()]);

  for (const [patch, topOf] of [
    [mat, matTop],
    [crownPatch, crownTop],
  ] as const) {
    for (const rim of patch.rims) {
      walkRim(rim, 0.3, (p, n) => {
        const inland = Math.max(Math.abs(p.x), Math.abs(p.y)) < GRID_HALF - 4;

        if (!inland || readField(hill, p.x + p.nx, p.y + p.ny) > 0.6) {
          return;
        }

        const k = hash2(n, Math.round(p.x * 7));
        plants.put("fringe", p.x, topOf(p.x, p.y) - 0.01, p.y, {
          stretch: [0.8 + k * 0.6, 1, 0.9 + k * 0.3],
          shade: 0.85 + hash2(n + 3, Math.round(p.y * 7)) * 0.3,
          turn: Math.atan2(-p.ny, p.nx) + (k - 0.5) * 0.9,
        });
      });
    }
  }

  plantCliffs(top, plants);
  plantRamps(plants);
  plantPaving(plants);

  return { geometries };
};

const rampSlopes = () => {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  C.copy(DIRT);

  for (let cy = 0; cy < GRID_N; cy += 1) {
    for (let cx = 0; cx < GRID_N; cx += 1) {
      const dir = rampDir(TILES[tileIndex(cx, cy)] ?? "trees");

      if (!dir) {
        continue;
      }

      const x = tileCenter(cx);
      const y = tileCenter(cy);
      const inset = TILE / 2 - 1e-3;

      const at = (sx: number, sy: number) => {
        const px = x + sx * inset;
        const py = y + sy * inset;

        return [px + sx * 1e-3, terrainHeight(px, py) + 0.012, py + sy * 1e-3];
      };

      const [a, b, c, d] = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];

      const rise =
        terrainHeight(x + dir.x * inset, y + dir.y * inset) -
        terrainHeight(x - dir.x * inset, y - dir.y * inset);

      const len = Math.hypot(rise, TILE);

      for (const p of [a, c, b, a, d, c]) {
        pos.push(...p);
        nor.push((-dir.x * rise) / len, TILE / len, (-dir.y * rise) / len);
        col.push(C.r, C.g, C.b);
      }
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));

  return g;
};
