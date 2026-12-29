import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { Pool } from "./fx-particle-pool.ts";
import type { SpawnOptions } from "./fx-particle-pool.ts";
import { createToonMaterial } from "./fx-toon.ts";

export type { ParticlePriority, SpawnOptions } from "./fx-particle-pool.ts";

export type ParticleKind = "bit" | "puff";

const BIT_CAP = 512;
const PUFF_CAP = 340;

const LOBES = 17;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

const lobes = Array.from({ length: LOBES }, (_, i) => {
  const y = 1 - ((i + 0.5) / LOBES) * 2;
  const flat = Math.sqrt(1 - y * y);
  const a = i * GOLDEN + Math.sin(i * 7.3) * 0.3;

  return {
    at: new THREE.Vector3(Math.cos(a) * flat, y, Math.sin(a) * flat),
    wide: 0.68 + 0.16 * Math.sin(i * 4.1 + 1),
  };
});

const chipGeometry = () => {
  const geo = new THREE.OctahedronGeometry(0.17, 0);
  geo.scale(1, 0.62, 1);
  geo.computeVertexNormals();

  return geo;
};

const puffGeometry = () => {
  const geo = mergeVertices(
    new THREE.IcosahedronGeometry(1, 7).deleteAttribute("normal").deleteAttribute("uv"),
  );

  const at = geo.getAttribute("position");
  const crease = new Float32Array(at.count);
  const v = new THREE.Vector3();

  for (let i = 0; i < at.count; i += 1) {
    v.fromBufferAttribute(at, i).normalize();
    let bulge = 0;
    let beside = 0;

    for (const { at: lobe, wide } of lobes) {
      const off = v.distanceTo(lobe) / wide;
      const reach = Math.sqrt(Math.max(0, 1 - off * off)) * (0.68 + wide * 0.42);
      beside = Math.max(beside, Math.min(bulge, reach));
      bulge = Math.max(bulge, reach);
    }

    crease[i] = Math.min(1, Math.max(0, (bulge - beside) / 0.42));
    v.multiplyScalar(0.34 * (0.7 + 0.42 * bulge));
    at.setXYZ(i, v.x, v.y, v.z);
  }

  geo.setAttribute("aCrease", new THREE.BufferAttribute(crease, 1));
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
      chipGeometry(),
      createToonMaterial({ clear: "body", cool: 0xc0_b0_f0, rim: 0.1, shade: 0.5, step: 0.35 }),
      BIT_CAP,
      96,
      false,
    );
    this.puff = new Pool(
      puffGeometry(),
      createToonMaterial({
        clear: "body",
        cool: 0xa4_b4_f0,
        lobed: true,
        rim: 0.14,
        shade: 0.46,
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

  /** Cloud balls in the air. */
  get clouds() {
    return this.puff.liveCount();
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
