import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { Pool } from "./fx-particle-pool.ts";
import type { SpawnOptions } from "./fx-particle-pool.ts";
import { createToonMaterial } from "./fx-toon.ts";

export type { ParticlePriority, SpawnOptions } from "./fx-particle-pool.ts";

export type ParticleKind = "bit" | "puff";

const BIT_CAP = 512;
const PUFF_CAP = 340;

const LOBES = [
  [0.1, 0.75, 0.25],
  [0.85, 0.15, 0.3],
  [-0.7, 0.35, 0.55],
  [-0.4, -0.2, -0.85],
  [0.45, 0.25, -0.75],
  [0.2, -0.35, 0.9],
  [-0.9, -0.1, -0.15],
  [0.4, -0.85, -0.1],
].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize());

const puffGeometry = () => {
  const geo = mergeVertices(
    new THREE.IcosahedronGeometry(1, 5).deleteAttribute("normal").deleteAttribute("uv"),
  );

  const at = geo.getAttribute("position");
  const v = new THREE.Vector3();

  for (let i = 0; i < at.count; i += 1) {
    v.fromBufferAttribute(at, i).normalize();
    const near = Math.max(...LOBES.map((l) => l.dot(v)));
    const swell = Math.exp(-(((1 - near) / 0.2) ** 1.6));
    v.multiplyScalar(0.34 * (0.88 + 0.22 * swell));
    at.setXYZ(i, v.x, v.y, v.z);
  }

  geo.computeVertexNormals();

  return geo;
};

/**
 * Effect matter in two solid pools: `bit` is a small bright pellet for sparks
 * and magic, `puff` a lit cloud ball for dust, smoke and fire. Both are opaque.
 */
export class ParticlePools {
  private readonly bit: Pool;
  private readonly puff: Pool;
  private readonly scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.bit = new Pool(
      new THREE.IcosahedronGeometry(0.16, 1),
      createToonMaterial({ rim: 0.12, shade: 0.72, step: 0.4 }),
      BIT_CAP,
      96,
      false,
    );
    this.puff = new Pool(
      puffGeometry(),
      createToonMaterial({
        clear: "body",
        cool: 0xb0_c4_f2,
        rim: 0.22,
        shade: 0.5,
        soft: true,
        step: 0,
      }),
      PUFF_CAP,
      40,
      true,
    );
    this.puff.mesh.castShadow = true;
    scene.add(this.puff.mesh);
    scene.add(this.bit.mesh);
  }

  /** Spawn one particle. Copies `o` immediately — callers may reuse a scratch. */
  spawn(kind: ParticleKind, o: SpawnOptions) {
    this[kind].spawn(o);
  }

  /** Step both pools. Zero allocations. 2 draw calls total regardless of load. */
  update(dt: number, real = dt) {
    this.bit.update(dt, real);
    this.puff.update(dt, real);
  }

  /** On-demand primitive telemetry; never scans pools during the render loop. */
  counts() {
    return { bit: this.bit.counts(), puff: this.puff.counts() };
  }

  clear() {
    this.bit.clear();
    this.puff.clear();
  }

  dispose() {
    this.bit.dispose(this.scene);
    this.puff.dispose(this.scene);
  }
}
