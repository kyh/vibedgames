import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export interface Place {
  at?: readonly [number, number, number];
  turn?: readonly [number, number, number];
  scale?: readonly [number, number, number];
}

/** One painted part of a toy: a geometry, its colour and where it sits. */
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
  const c = new THREE.Color(color);
  const { count } = g.getAttribute("position");
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i += 1) {
    colors.set([c.r, c.g, c.b], i * 3);
  }

  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  g.deleteAttribute("uv");

  return g;
};

export const weld = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts);

export const block = (w: number, h: number, d: number, r = 0.1) =>
  new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));

export const ball = (r: number) => new THREE.SphereGeometry(r, 14, 10);

export const drum = (top: number, bottom: number, h: number, sides = 14) =>
  new THREE.CylinderGeometry(top, bottom, h, sides);

export const cone = (r: number, h: number, sides = 14) => new THREE.ConeGeometry(r, h, sides);
export const ring = (r: number, tube: number) => new THREE.TorusGeometry(r, tube, 8, 18);

export const painted = (roughness = 0.82) =>
  new THREE.MeshStandardMaterial({ metalness: 0, roughness, vertexColors: true });
