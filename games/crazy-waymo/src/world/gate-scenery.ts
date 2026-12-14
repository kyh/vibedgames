import * as THREE from "three";
import { WORLD_HALF_Z } from "../shared/constants.ts";
import { Rng } from "../shared/rng.ts";
import type { GoldenGatePlan } from "./golden-gate.ts";
import type { Terrain } from "./terrain.ts";

const SIZE = 256;
const DECK_WIDTH = 9.28;
const DECK_REPEAT = 16;
const HEADLAND_WIDTH = 210;

const RIDGE_STANDS = [
  [-97, -63],
  [-89, -42],
  [-78, -36],
  [-60, -51],
  [-48, -70],
  [-38, -55],
  [-53, -25],
  [-73, -74],
] as const;

const noRoadOffset = () => 0;

const roadPaint = () => {
  const rng = new Rng(419);
  const rgba = new Uint8Array(SIZE * SIZE * 4);

  for (let row = 0; row < SIZE; row += 1) {
    const seam = Math.abs(row - SIZE / 2);
    const stud = row % 64 < 3;

    for (let col = 0; col < SIZE; col += 1) {
      const i = (row * SIZE + col) * 4;
      const x = Math.abs(((col + 0.5) / SIZE - 0.5) * DECK_WIDTH);
      const rut = Math.abs(Math.abs(x - 2) - 0.76);
      const wear = 1 - THREE.MathUtils.smoothstep(rut, 0.07, 0.46);
      let asphalt = 89 - wear * 11 - Math.max(0, x - 3.5) * 27 + rng.range(-10, 10);

      if (seam <= 2) {
        asphalt = seam === 2 ? 126 : 54;
      }

      rgba[i] = asphalt - 8;
      rgba[i + 1] = asphalt;
      rgba[i + 2] = asphalt + 10;
      rgba[i + 3] = 255;

      if (seam <= 2) {
        continue;
      }

      if (Math.abs(x - 0.145) < 0.071) {
        rgba[i] = 250;
        rgba[i + 1] = 182 + rng.int(20);
        rgba[i + 2] = 41;
      }

      if (Math.abs(x - 3.89) < 0.087 || (stud && (x < 0.06 || Math.abs(x - 4.1) < 0.055))) {
        rgba[i] = 241;
        rgba[i + 1] = 236;
        rgba[i + 2] = 210;
      }
    }
  }

  const map = new THREE.DataTexture(rgba, SIZE, SIZE);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;

  return map;
};

const roadSurface = (gate: GoldenGatePlan) => {
  const start = gate.northEndZ + 8;
  const span = gate.rampTopZ - start;
  const map = roadPaint();
  map.repeat.y = span / DECK_REPEAT;

  const material = new THREE.MeshStandardMaterial({
    map,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    roughness: 0.87,
  });

  material.addEventListener("dispose", () => {
    map.dispose();
  });

  const road = new THREE.Mesh(new THREE.PlaneGeometry(DECK_WIDTH, span), material);
  road.name = "gate-asphalt";
  road.rotation.x = -Math.PI / 2;
  road.position.set(gate.ax, gate.deckY - 0.009, start + span / 2);
  road.receiveShadow = true;

  return road;
};

const shoreAt = (terrain: Terrain, x: number) => {
  let low = -WORLD_HALF_Z - 70;
  let high = -WORLD_HALF_Z + 72;

  for (let i = 0; i < 9; i += 1) {
    const z = (low + high) / 2;

    if (terrain.landAt(x, z) > 0.42) {
      low = z;
    } else {
      high = z;
    }
  }

  return low;
};

const headland = (gate: GoldenGatePlan, terrain: Terrain) => {
  const rng = new Rng(271);

  const grove = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ roughness: 1 }),
    1536,
  );

  grove.name = "coastal-cypress-and-riprap";
  const pose = new THREE.Object3D();
  const color = new THREE.Color();
  let count = 0;

  const place = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    hex: number,
    lean = 0,
  ) => {
    pose.position.set(x, y, z);
    pose.scale.set(w, h, d);
    pose.rotation.set(0, rng.range(-0.45, 0.45), lean);
    pose.updateMatrix();
    grove.setMatrixAt(count, pose.matrix);
    grove.setColorAt(count, color.setHex(hex).multiplyScalar(rng.range(0.84, 1.16)));
    count += 1;
  };

  const height = (x: number, z: number) => terrain.renderedHeightAt(x, z, noRoadOffset);

  for (let dx = -HEADLAND_WIDTH; dx < HEADLAND_WIDTH; dx += 3.5) {
    if (Math.abs(dx) < 14) {
      continue;
    }

    const x = gate.ax + dx;
    const z = shoreAt(terrain, x);
    const top = Math.max(terrain.heightAt(x, z), height(x, z)) + rng.range(1.2, 3.1);
    const rock = rng.pick([0x8e_79_5f, 0x76_67_57, 0x9e_8d_74, 0x78_6f_61]);
    place(
      x,
      top * 0.35,
      z + 1,
      rng.range(4, 7),
      top * 0.78 + 0.6,
      4.6,
      rock,
      rng.range(-0.18, 0.18),
    );
    place(x, 0.3, z + rng.range(3, 7), rng.range(2.6, 5.3), rng.range(1.2, 3.2), 3.2, 0x64_59_4d);
    place(
      x,
      top * 0.96,
      z,
      rng.range(2.5, 4.9),
      rng.range(0.7, 1.9),
      2.8,
      rng.pick([0x78_91_31, 0x41_6a_32, 0x62_79_32]),
    );
  }

  const scatterCount = 46;

  for (let i = 0; i < scatterCount + RIDGE_STANDS.length; i += 1) {
    const ridge = RIDGE_STANDS[i - scatterCount];
    const cx = gate.ax + (ridge ? ridge[0] : rng.range(-HEADLAND_WIDTH, HEADLAND_WIDTH));

    const cz = ridge
      ? -WORLD_HALF_Z + ridge[1]
      : rng.range(-WORLD_HALF_Z - 90, shoreAt(terrain, cx) - 8);

    for (let j = 0; j < 5; j += 1) {
      const x = cx + rng.range(-12, 12);
      const z = cz + rng.range(-6, 6);
      const y = height(x, z);

      if (y < 3 || (Math.abs(x - gate.ax) < 25 && z > -WORLD_HALF_Z - 18)) {
        continue;
      }

      const h = rng.range(4.5, 10);
      const w = h * rng.range(0.31, 0.55);
      const crown = rng.pick([0x17_46_2f, 0x2d_5e_37, 0x35_6c_35, 0x24_55_48]);
      place(x + 0.3, y + h * 0.32, z, 0.45, h * 0.6, 0.45, 0x59_3d_2b, -0.13);
      place(x + 1, y + h * 0.73, z, w, h * 0.29, w * 0.72, crown, -0.1);
      place(x + 1 + w * 0.4, y + h * 0.91, z, w * 0.77, h * 0.21, w * 0.6, 0x47_79_30, 0.09);
      place(x, y, z, w * 1.4, h * 0.29, w, 0x36_5e_2c);
    }
  }

  for (let i = 0; i < 32; i += 1) {
    const t = i / 31;
    const x = gate.ax - 110 + t * 74 + rng.range(-4, 4);
    const z = -WORLD_HALF_Z - 74 + 45 * t + 9 * Math.sin(9 * t) + rng.range(-4, 4);
    const y = height(x, z);
    const w = rng.range(3, 7);
    place(x, y, z, w, w * 1.65, w, rng.pick([0x80_66_4d, 0xa7_89_5f, 0x72_61_4f]), -0.32);
    place(x, y + 1.25 * w, z, w, w * 0.45, w, rng.pick([0x6d_8e_27, 0x42_6a_34]));
  }

  grove.count = count;
  grove.computeBoundingSphere();

  return grove;
};

/** Runtime dressing for both baked and generated bridge spans. */
export const buildGateScenery = (gate: GoldenGatePlan, terrain: Terrain) => {
  const group = new THREE.Group();
  group.name = "gate-scenery";
  group.add(headland(gate, terrain));

  if (gate.rampTopZ > gate.northEndZ + 8) {
    group.add(roadSurface(gate));
  }

  return group;
};
