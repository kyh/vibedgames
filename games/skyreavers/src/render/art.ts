/* oxlint-disable no-bitwise -- unpacks 0xRRGGBB into 8-bit channels */
import * as THREE from "three";

import { UP } from "../core/math.ts";
import { celMaterial, ink } from "./materials.ts";
import type { InkMaterial } from "./materials.ts";

export type P3 = readonly [number, number, number] | THREE.Vector3;

const vec = (p: P3) =>
  p instanceof THREE.Vector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2]);

const cache = new Map<string, THREE.BufferGeometry>();

const solid = (name: string, make: () => THREE.BufferGeometry) => {
  const hit = cache.get(name);

  if (hit) {
    return hit;
  }

  const g = make();
  const flat = g.index ? g.toNonIndexed() : g;
  cache.set(name, flat);

  return flat;
};

const toQuat = (rot?: THREE.Quaternion | readonly [number, number, number]) => {
  if (rot instanceof THREE.Quaternion) {
    return rot;
  }

  return new THREE.Quaternion().setFromEuler(
    new THREE.Euler(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0),
  );
};

export type HullSection = readonly [z: number, w: number, top: number, bottom: number, x?: number];

/**
 * Batches many painted primitives into one geometry: one fill draw and one ink
 * draw per part. Every vertex carries its paint, a shading kind and the
 * direction its ink outline pushes out along.
 */
export class Art {
  pos: number[] = [];
  norm: number[] = [];
  rim: number[] = [];
  paint: number[] = [];
  kind: number[] = [];

  vertex(p: THREE.Vector3, n: THREE.Vector3, e: THREE.Vector3, c: number, k: number) {
    this.pos.push(p.x, p.y, p.z);
    this.norm.push(n.x, n.y, n.z);
    this.rim.push(e.x, e.y, e.z);
    this.paint.push(c >> 16, (c >> 8) & 255, c & 255);
    this.kind.push(k);
  }

  face(points: readonly P3[], color: number, k = 0, center: THREE.Vector3 | null = null) {
    const ps = points.map(vec);
    const [a, b, c] = ps;

    if (!a || !b || !c) {
      return;
    }

    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();

    if (center && n.dot(a.clone().sub(center)) < 0) {
      n.negate();
      ps.reverse();
    }

    const [first] = ps;

    if (!first) {
      return;
    }

    for (let i = 2; i < ps.length; i += 1) {
      const prev = ps[i - 1];
      const cur = ps[i];

      if (!prev || !cur) {
        continue;
      }

      for (const p of [first, prev, cur]) {
        this.vertex(
          p,
          n,
          center ? p.clone().sub(center).normalize() : new THREE.Vector3(),
          color,
          k,
        );
      }
    }
  }

  solid(
    geo: THREE.BufferGeometry,
    pos: P3,
    size: P3,
    color: number,
    k: number,
    rot?: THREE.Quaternion | readonly [number, number, number],
    round = false,
  ) {
    const p = vec(pos);
    const scale = vec(size);
    const q = toQuat(rot);
    const position = geo.getAttribute("position");
    const normal = geo.getAttribute("normal");
    const pt = new THREE.Vector3();
    const nPt = new THREE.Vector3();
    const edge = new THREE.Vector3();

    for (let i = 0; i < position.count; i += 1) {
      pt.fromBufferAttribute(position, i);
      edge.copy(pt).normalize().applyQuaternion(q);
      nPt.fromBufferAttribute(normal, i).divide(scale).normalize().applyQuaternion(q);
      pt.multiply(scale).applyQuaternion(q).add(p);
      this.vertex(pt, nPt, round ? nPt : edge, color, k);
    }
  }

  box(pos: P3, size: P3, color: number, k = 0, rot?: readonly [number, number, number]) {
    this.solid(
      solid("box", () => new THREE.BoxGeometry()),
      pos,
      size,
      color,
      k,
      rot,
    );
  }

  orb(pos: P3, size: P3, color: number, k = 0, rot?: readonly [number, number, number], res = 10) {
    this.solid(
      solid(`o${res}`, () => new THREE.SphereGeometry(1, res, Math.max(5, Math.round(res * 0.64)))),
      pos,
      size,
      color,
      k,
      rot,
      true,
    );
  }

  rod(a: P3, b: P3, r: number, color: number, k = 0, n = 8, r2 = r) {
    const from = vec(a);
    const to = vec(b);
    const dir = to.clone().sub(from);
    const length = dir.length();

    if (length < 0.0001) {
      return;
    }

    const ratio = Math.round((100 * r2) / r) / 100;
    const geo = solid(`c${n}:${ratio}`, () => new THREE.CylinderGeometry(ratio, 1, 1, n, 1, false));
    this.solid(
      geo,
      dir.clone().multiplyScalar(0.5).add(from),
      [r, length, r],
      color,
      k,
      new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()),
    );
  }

  ring(
    p: P3,
    r: number,
    w: number,
    color: number,
    k = 0,
    rot?: readonly [number, number, number],
    n = 32,
  ) {
    const ratio = Math.max(0.002, Math.round((w / r) * 1000) / 1000);
    this.solid(
      solid(`r${ratio}:${n}`, () => new THREE.TorusGeometry(1, ratio, 6, n)),
      p,
      [r, r, r],
      color,
      k,
      rot,
      true,
    );
  }

  prism(polygon: readonly P3[], thick: number, color: number, k = 0) {
    const ps = polygon.map(vec);
    const bottom = ps.map((p) => p.clone().add(new THREE.Vector3(0, -thick, 0)));

    const center = new THREE.Vector3();

    for (const p of ps) {
      center.add(p);
    }

    center.multiplyScalar(1 / ps.length).add(new THREE.Vector3(0, -thick / 2, 0));

    this.face(ps, color, k, center);
    this.face(bottom, color, k, center);

    for (const [i, p] of ps.entries()) {
      const j = (i + 1) % ps.length;
      const pj = ps[j];
      const bj = bottom[j];
      const bi = bottom[i];

      if (pj && bj && bi) {
        this.face([p, pj, bj, bi], color, k, center);
      }
    }
  }

  hull(sections: readonly HullSection[], color: number | readonly number[], k = 0) {
    const rows = sections.map(([z, w, t, b, x = 0]) => {
      const bevel = (t - b) * 0.32;

      return (
        [
          [-0.58 * w, t],
          [0.58 * w, t],
          [w, t - bevel],
          [0.9 * w, b + bevel * 0.55],
          [0.55 * w, b],
          [-0.55 * w, b],
          [-0.9 * w, b + bevel * 0.55],
          [-w, t - bevel],
        ] as const
      ).map(([u, y]) => new THREE.Vector3(u + x, y, z));
    });

    const center = new THREE.Vector3();

    for (const row of rows) {
      for (const p of row) {
        center.add(p);
      }
    }

    center.multiplyScalar(1 / (rows.length * 8));
    const paints = [color].flat();
    const paintAt = (i: number) => paints[i] ?? paints[0] ?? 0;
    const [head] = rows;
    const tail = rows.at(-1);

    if (head && tail) {
      this.face(head, paintAt(0), k, center);
      this.face(tail, paintAt(0), k, center);
    }

    for (let j = 1; j < rows.length; j += 1) {
      const a = rows[j - 1];
      const b = rows[j];

      if (!a || !b) {
        continue;
      }

      for (let i = 0; i < 8; i += 1) {
        const next = (i + 1) % 8;
        const a0 = a[i];
        const a1 = a[next];
        const b0 = b[i];
        const b1 = b[next];

        if (a0 && a1 && b0 && b1) {
          this.face([a0, a1, b1, b0], paintAt(i), k, center);
        }
      }
    }
  }

  get empty() {
    return this.pos.length === 0;
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.norm, 3));
    g.setAttribute("paint", new THREE.Uint8BufferAttribute(this.paint, 3, true));
    g.setAttribute("rim", new THREE.Float32BufferAttribute(this.rim, 3));
    g.setAttribute("kind", new THREE.Uint8BufferAttribute(this.kind, 1));
    g.computeBoundingSphere();

    return g;
  }

  make(parent: THREE.Object3D | null, line: InkMaterial | null = ink.line) {
    const g = this.geometry();
    const group = new THREE.Group();

    if (line) {
      group.add(new THREE.Mesh(g, line));
    }

    group.add(new THREE.Mesh(g, celMaterial));
    parent?.add(group);

    return group;
  }
}

export const addGroup = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);

  return g;
};
