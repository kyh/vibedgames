import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import {
  COLORS,
  FLOOR_Y,
  GRID_COLS,
  GRID_ROWS,
  WALL_HEIGHT,
  WALL_TINT_WOBBLE,
} from "../shared/constants.ts";
import { addRim } from "./plush.ts";

const CHUNK = 8;

const WALL_WIDTH = 1.06;
const WALL_ROUNDING = 0.3;

const WALL_SINK = 0.28;
const PUFFED_NORMALS = 0.9;

interface Placement {
  matrix: THREE.Matrix4;
  color: THREE.Color;
}

const CUSHIONS: readonly (readonly [
  x: number,
  z: number,
  size: number,
  turn: number,
  pale: boolean,
])[] = [
  [-4, 3, 1.5, 0.4, true],
  [-5.4, 4.3, 1, 1.1, false],
  [-3.6, 4.8, 0.7, 0.2, false],
  [-4, 15, 1.6, 0.9, false],
  [-2.8, 16.3, 0.9, 0.3, true],
  [-5.2, 16.6, 0.8, 1.3, true],
  [7, -3.3, 1.5, 0.2, false],
  [8.5, -4.2, 1.1, 0.8, true],
  [5.5, -4.4, 0.8, 1.2, true],
  [21, -3.6, 1.6, 1, true],
  [22.6, -3, 0.8, 0.1, false],
  [19.5, -4.6, 1, 0.5, false],
  [GRID_COLS + 2.6, 5, 1.5, 0.7, false],
  [GRID_COLS + 4, 6.3, 1.1, 0.1, true],
  [GRID_COLS + 2.2, 6.6, 0.7, 1.2, true],
  [GRID_COLS + 3, 18, 1.6, 0.3, true],
  [GRID_COLS + 2.3, 19.6, 0.9, 1, false],
  [8, GRID_ROWS + 2.8, 1.6, 0.6, true],
  [9.6, GRID_ROWS + 3.4, 1, 0.1, false],
  [6.6, GRID_ROWS + 2.3, 0.7, 1.1, false],
  [22, GRID_ROWS + 2.6, 1.5, 0.3, false],
  [23.5, GRID_ROWS + 3.6, 1, 0.9, true],
];

const pillow = (geo: THREE.BufferGeometry, mat: THREE.Material, items: readonly Placement[]) => {
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);

  for (const [i, { color, matrix }] of items.entries()) {
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color);
  }

  mesh.receiveShadow = true;

  return mesh;
};

const pillowGeometry = () => {
  const geo = new RoundedBoxGeometry(WALL_WIDTH, 1, WALL_WIDTH, 3, WALL_ROUNDING);
  const at = geo.getAttribute("position");
  const normal = geo.getAttribute("normal");
  const n = new THREE.Vector3();
  const p = new THREE.Vector3();

  for (let i = 0; i < normal.count; i += 1) {
    p.fromBufferAttribute(at, i);
    n.fromBufferAttribute(normal, i).addScaledVector(p, PUFFED_NORMALS).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }

  return geo.translate(0, 0.5, 0);
};

/**
 * The maze as joined gummy pillows, split into chunks so the part behind the camera is culled.
 * Each is wider than its cell and sunk in the floor, so neighbours pinch together and no underside shows;
 * the normals lean outwards, so flat faces shade like a stuffed cushion.
 * Shadows come from plain boxes, twelve triangles a cell, kept inside the pillow so it never shades itself.
 */
export const buildGummyWalls = (
  cells: readonly { col: number; row: number }[],
  wobble: (col: number, row: number) => number,
) => {
  const group = new THREE.Group();
  const geo = pillowGeometry();
  const mat = addRim(new THREE.MeshStandardMaterial({ roughness: 0.4 }), 0.25, 2);
  const chunks = new Map<string, Placement[]>();

  const casters = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.84, WALL_HEIGHT - 0.14, 0.84),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    cells.length,
  );

  for (const [i, { col, row }] of cells.entries()) {
    const h = wobble(col, row);
    const key = `${Math.floor(col / CHUNK)},${Math.floor(row / CHUNK)}`;
    const items = chunks.get(key) ?? [];

    items.push({
      color: new THREE.Color(COLORS.wall).offsetHSL(0, 0, (h - 0.5) * 2 * WALL_TINT_WOBBLE),
      matrix: new THREE.Matrix4()
        .makeScale(1, WALL_HEIGHT * (0.96 + h * 0.08) + WALL_SINK, 1)
        .setPosition(col, FLOOR_Y - WALL_SINK, row),
    });

    chunks.set(key, items);
    casters.setMatrixAt(
      i,
      new THREE.Matrix4().makeTranslation(col, FLOOR_Y + WALL_HEIGHT / 2 - 0.07, row),
    );
  }

  for (const items of chunks.values()) {
    group.add(pillow(geo, mat, items));
  }

  const cushions = pillow(
    geo,
    mat,
    CUSHIONS.map(([x, z, size, turn, pale]) => ({
      color: new THREE.Color(pale ? COLORS.cushion : COLORS.wall),
      matrix: new THREE.Matrix4()
        .makeRotationY(turn)
        .scale(new THREE.Vector3(size, size * 0.55, size))
        .setPosition(x, FLOOR_Y, z),
    })),
  );

  cushions.castShadow = true;
  casters.castShadow = true;
  group.add(cushions, casters);

  return group;
};
