import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

export interface Place {
  at?: readonly [number, number, number];
  turn?: readonly [number, number, number];
  scale?: readonly [number, number, number];
  /** How far the painted colour lightens to the top and deepens to the foot. */
  wash?: number;
  /** How crooked the hand that cut it was, in tiles. */
  wobble?: number;
}

const DEEP = new THREE.Color("#7d5a86");
const LIGHT = new THREE.Color("#fff6d0");

const wave = (x: number, y: number, z: number) =>
  Math.sin(x * 3.1 + z * 1.7) * 0.5 + Math.sin(y * 4.3 + x * 2.3 + z * 2.9) * 0.5;

const bend = (g: THREE.BufferGeometry, amount: number) => {
  const spot = g.getAttribute("position");

  for (let i = 0; i < spot.count; i += 1) {
    const x = spot.getX(i);
    const y = spot.getY(i);
    const z = spot.getZ(i);
    spot.setXYZ(
      i,
      x + wave(y, z, x + 2) * amount,
      y + wave(z, x, y + 5) * amount * 0.7,
      z + wave(x, y, z + 9) * amount,
    );
  }
};

const tinted = (g: THREE.BufferGeometry, color: string, wash: number) => {
  const c = new THREE.Color(color);
  const deep = c.clone().multiply(DEEP).lerp(c, 0.35);
  const light = c.clone().lerp(LIGHT, 0.3);
  const mix = new THREE.Color();
  const spot = g.getAttribute("position");
  const normal = g.getAttribute("normal");
  g.computeBoundingBox();
  const low = g.boundingBox?.min.y ?? 0;
  const high = Math.max(0.01, (g.boundingBox?.max.y ?? 1) - low);
  const colors = new Float32Array(spot.count * 3);

  for (let i = 0; i < spot.count; i += 1) {
    const up = (spot.getY(i) - low) / high;
    const face = Math.max(0, normal.getY(i));
    mix.copy(c);
    mix.lerp(deep, Math.max(0, 0.55 - up) * wash);
    mix.lerp(light, face * face * up * 0.75 * wash);
    colors.set([mix.r, mix.g, mix.b], i * 3);
  }

  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
};

/** One painted part: a geometry, its colour and where it sits. */
export const part = (geometry: THREE.BufferGeometry, color: string, place: Place = {}) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const [x, y, z] = place.at ?? [0, 0, 0];
  const [rx, ry, rz] = place.turn ?? [0, 0, 0];
  const [sx, sy, sz] = place.scale ?? [1, 1, 1];
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz),
    ),
  );

  if (place.wobble !== undefined) {
    bend(g, place.wobble);
  }

  tinted(g, color, place.wash ?? 1);
  g.deleteAttribute("uv");

  return g;
};

export const weld = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts);

/** Join corners that touch and round the light across them. */
export const smoothed = (g: THREE.BufferGeometry) => {
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  const joined = mergeVertices(g, 0.0005);
  joined.computeVertexNormals();

  return joined;
};

export const block = (w: number, h: number, d: number, r = 0.1) =>
  new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));

/** A block for small boards: one cut to each edge. */
export const slab = (w: number, h: number, d: number, r = 0.04) =>
  new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1));

export const ball = (r: number, sides = 14) =>
  new THREE.SphereGeometry(r, sides, Math.round(sides * 0.7));

export const drum = (top: number, bottom: number, h: number, sides = 12) =>
  new THREE.CylinderGeometry(top, bottom, h, sides);

export const cone = (r: number, h: number, sides = 14) => new THREE.ConeGeometry(r, h, sides);
export const ring = (r: number, tube: number) => new THREE.TorusGeometry(r, tube, 8, 20);

/** A stone with flat facets; `detail` 0 cuts it in a few broad planes. */
export const crag = (r: number, seed: number, detail = 1) => {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const spot = g.getAttribute("position");

  for (let i = 0; i < spot.count; i += 1) {
    const x = spot.getX(i);
    const y = spot.getY(i);
    const z = spot.getZ(i);
    const k = 1 + wave(x / r + seed, y / r + seed * 1.7, z / r - seed) * 0.17;
    spot.setXYZ(i, x * k, y * k, z * k);
  }

  g.computeVertexNormals();

  return g;
};

/** A cut stone: a crooked block, each corner struck off to a flat facet of its own size. */
export const hewn = (w: number, h: number, d: number, seed: number) => {
  const roll = (n: number) => Math.abs(Math.sin(seed * 12.9 + n * 78.2) * 437.5) % 1;
  const spots: THREE.Vector3[] = [];

  for (let i = 0; i < 8; i += 1) {
    const x = i % 2 ? 1 : -1;
    const y = i % 4 > 1 ? 1 : -1;
    const z = i > 3 ? 1 : -1;
    const lean = y > 0 ? 0.88 + roll(i) * 0.1 : 1;
    const off = 0.16 + roll(i + 9) * 0.3;

    for (const [ax, ay, az] of [
      [off, 0, 0.05],
      [0.05, off * 1.2, 0],
      [0, 0.05, off],
    ] as const) {
      spots.push(
        new THREE.Vector3(
          x * (w / 2) * lean * (1 - ax),
          y * (h / 2) * (1 - ay) * (0.94 + roll(i + 21) * 0.1),
          z * (d / 2) * lean * (1 - az),
        ),
      );
    }
  }

  return new ConvexGeometry(spots);
};
