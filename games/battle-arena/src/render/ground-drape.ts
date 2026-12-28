import * as THREE from "three";
import { surfaceHeight, terrainHeight } from "../data/terrain.ts";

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

/** A unit disc fine enough to be laid over steps, banks and bridges with `drape`.
 *  Its uv runs 0 to 1 across the square round the disc. */
export const drapedDisc = () => {
  const at = new THREE.Float32BufferAttribute(new Float32Array(GRID.length * 3), 3);
  at.setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", at);
  geo.setAttribute("uv", GRID_UV);
  geo.setIndex(GRID_INDEX);

  return geo;
};

/** Lay a `drapedDisc` mesh over the ground round sim (x, y). */
export const drape = (mesh: THREE.Mesh, x: number, y: number, radius: number) => {
  mesh.position.set(x, 0, y);
  const at = mesh.geometry.getAttribute("position");

  for (const [i, [px, py]] of GRID.entries()) {
    at.setXYZ(i, px * radius, surfaceHeight(x + px * radius, y + py * radius) + LIFT, py * radius);
  }

  at.needsUpdate = true;
};

const BED_LIFT = 0.07;

/** Press a `drapedDisc` mesh into the ground itself, under any water: `len` by
 *  `wid`, turned to sim angle `ang`. */
export const press = (
  mesh: THREE.Mesh,
  at: { x: number; y: number; ang: number; len: number; wid: number },
) => {
  mesh.position.set(at.x, 0, at.y);
  const points = mesh.geometry.getAttribute("position");
  const cos = Math.cos(at.ang);
  const sin = Math.sin(at.ang);

  for (const [i, [u, v]] of GRID.entries()) {
    const px = u * at.len * cos - v * at.wid * sin;
    const py = u * at.len * sin + v * at.wid * cos;
    points.setXYZ(i, px, terrainHeight(at.x + px, at.y + py) + BED_LIFT, py);
  }

  points.needsUpdate = true;
};
