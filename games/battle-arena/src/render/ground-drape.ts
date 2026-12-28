import * as THREE from "three";
import type { Ways } from "./blade-way.ts";
import { surfaceHeight, terrainHeight } from "../data/terrain.ts";
import { GRID_HALF, TILE } from "../data/tiles.ts";

const RINGS = 12;
const SPOKES = 48;
const LIFT = 0.1;

const GRID: [number, number][] = [[0, 0]];
const GRID_INDEX: number[] = [];

for (let r = 1; r <= RINGS; r += 1) {
  for (let s = 0; s < SPOKES; s += 1) {
    const a = (s / SPOKES) * Math.PI * 2;
    const at = r / RINGS / (r === RINGS ? Math.cos(Math.PI / SPOKES) : 1);
    GRID.push([Math.cos(a) * at, Math.sin(a) * at]);
    const next = (s + 1) % SPOKES;
    const inner = r === 1 ? 0 : 1 + (r - 2) * SPOKES;
    const outer = 1 + (r - 1) * SPOKES;

    if (r === 1) {
      GRID_INDEX.push(0, outer + next, outer + s);
    } else {
      GRID_INDEX.push(inner + s, outer + next, outer + s, inner + s, inner + next, outer + next);
    }
  }
}

const GRID_UV = new THREE.Float32BufferAttribute(
  GRID.flatMap(([x, y]) => [x / 2 + 0.5, y / 2 + 0.5]),
  2,
);

/** A unit disc to `press` into the ground. Its uv runs 0 to 1 across the square
 *  round the disc. */
export const drapedDisc = () => {
  const at = new THREE.Float32BufferAttribute(new Float32Array(GRID.length * 3), 3);
  at.setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", at);
  geo.setAttribute("uv", GRID_UV);
  geo.setIndex(GRID_INDEX);

  return geo;
};

const ACROSS = 32;

const CORNERS = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
] as const;

const INSET = 0.02;
const LOW_STEP = 0.35;

const COAT_INDEX = Array.from({ length: ACROSS * ACROSS }, (_, k) => {
  const q = k * 4;

  return [q, q + 2, q + 1, q, q + 3, q + 2];
}).flat();

/** Paint to lay over the ground with `coat`. Its uv runs 0 to 1 across the square
 *  round the disc, and the shader draws the disc. */
export const groundCoat = () => {
  const corners = ACROSS * ACROSS * 4;
  const geo = new THREE.BufferGeometry();

  for (const [name, size] of [
    ["position", 3],
    ["uv", 2],
  ] as const) {
    const at = new THREE.Float32BufferAttribute(new Float32Array(corners * size), size);
    at.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, at);
  }

  geo.setIndex(COAT_INDEX);
  geo.setDrawRange(0, 0);

  return geo;
};

const cellFor = (radius: number) => {
  let cell = TILE / 4;

  while ((radius * 2) / cell + 1 > ACROSS) {
    cell *= 2;
  }

  return cell;
};

const onTileEdge = (v: number) =>
  Math.abs((v + GRID_HALF) / TILE - Math.round((v + GRID_HALF) / TILE)) < 1e-6;

const cornerHeight = (x: number, y: number, inX: number, inY: number) => {
  const own = surfaceHeight(x + inX, y + inY);
  const acrossX = onTileEdge(x);
  const acrossY = onTileEdge(y);

  if (!acrossX && !acrossY) {
    return own;
  }

  const near = [own];

  for (const [sx, sy] of [
    [-1, 1],
    [1, -1],
    [-1, -1],
  ] as const) {
    if ((sx < 0 && !acrossX) || (sy < 0 && !acrossY)) {
      continue;
    }

    const h = surfaceHeight(x + inX * sx, y + inY * sy);

    if (Math.abs(h - own) < LOW_STEP) {
      near.push(h);
    }
  }

  return Math.max(...near);
};

/** Lay a `groundCoat` mesh over the ground round sim (x, y). It is cut along the
 *  map's own tiles, so at a cliff or the side of a bridge it ends in a clean
 *  line and goes on again at the level below. */
export const coat = (mesh: THREE.Mesh, x: number, y: number, radius: number) => {
  mesh.position.set(x, 0, y);
  const at = mesh.geometry.getAttribute("position");
  const uv = mesh.geometry.getAttribute("uv");
  const cell = cellFor(radius);
  const inset = cell * INSET;
  const x0 = Math.floor((x - radius) / cell) * cell;
  const y0 = Math.floor((y - radius) / cell) * cell;
  let i = 0;

  for (let cy = y0; cy < y + radius; cy += cell) {
    for (let cx = x0; cx < x + radius; cx += cell) {
      const nearX = Math.min(Math.max(x, cx), cx + cell) - x;
      const nearY = Math.min(Math.max(y, cy), cy + cell) - y;

      if (nearX * nearX + nearY * nearY > radius * radius) {
        continue;
      }

      for (const [u, v] of CORNERS) {
        const px = cx + u * cell;
        const py = cy + v * cell;
        const h = cornerHeight(px, py, inset * (1 - 2 * u), inset * (1 - 2 * v));
        at.setXYZ(i, px - x, h + LIFT, py - y);
        uv.setXY(i, (px - x) / radius / 2 + 0.5, (py - y) / radius / 2 + 0.5);
        i += 1;
      }
    }
  }

  mesh.geometry.setDrawRange(0, (i / 4) * 6);
  at.needsUpdate = true;
  uv.needsUpdate = true;
};

const BED_LIFT = 0.07;

/** Press a `drapedDisc` mesh into the ground itself, under any water: `len` by
 *  `wid`, turned to sim angle `ang`, and no further than `ways` lets it go. */
export const press = (
  mesh: THREE.Mesh,
  at: {
    x: number;
    y: number;
    ang: number;
    len: number;
    wid: number;
    ways?: Ways;
  },
) => {
  mesh.position.set(at.x, 0, at.y);
  const points = mesh.geometry.getAttribute("position");
  const cos = Math.cos(at.ang);
  const sin = Math.sin(at.ang);

  for (const [i, [u, v]] of GRID.entries()) {
    const fx = u * at.len * cos - v * at.wid * sin;
    const fy = u * at.len * sin + v * at.wid * cos;
    const far = Math.hypot(fx, fy);
    const held = at.ways ? Math.min(1, at.ways(Math.atan2(fy, fx)) / Math.max(far, 1e-3)) : 1;
    const px = fx * held;
    const py = fy * held;
    points.setXYZ(i, px, terrainHeight(at.x + px, at.y + py) + BED_LIFT, py);
  }

  points.needsUpdate = true;
};
