import * as THREE from "three";
import { Pool } from "./fx-particle-pool.ts";
import type { SpawnOptions } from "./fx-particle-pool.ts";
import { createToonMaterial } from "./fx-toon.ts";

export type { ParticlePriority, SpawnOptions } from "./fx-particle-pool.ts";

export type ParticleKind = "bit" | "puff";

const BIT_CAP = 512;
const PUFF_CAP = 200;

const puffGeometry = () => {
  const geo = new THREE.IcosahedronGeometry(0.34, 2);
  const at = geo.getAttribute("position");

  for (let i = 0; i < at.count; i += 1) {
    const x = at.getX(i);
    const y = at.getY(i);
    const z = at.getZ(i);
    const k = 1 + 0.035 * Math.sin(x * 21 + 1) * Math.cos(y * 19) + 0.02 * Math.sin(z * 23);
    at.setXYZ(i, x * k, y * k, z * k);
  }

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
      createToonMaterial({ rim: 0.18, shade: 0.52, step: 0.35 }),
      PUFF_CAP,
      40,
      true,
    );
    scene.add(this.puff.mesh);
    scene.add(this.bit.mesh);
  }

  /** Spawn one particle. Copies `o` immediately — callers may reuse a scratch. */
  spawn(kind: ParticleKind, o: SpawnOptions) {
    this[kind].spawn(o);
  }

  /** Step both pools. Zero allocations. 2 draw calls total regardless of load. */
  update(dt: number) {
    this.bit.update(dt);
    this.puff.update(dt);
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
