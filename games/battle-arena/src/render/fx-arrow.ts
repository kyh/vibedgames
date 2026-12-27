import * as THREE from "three";
import { join, paint } from "./forest/shapes.ts";
import { createToonMaterial } from "./fx-toon.ts";

const lay = (geo: THREE.BufferGeometry, z: number) => geo.rotateX(Math.PI / 2).translate(0, 0, z);

const vane = (turn: number) =>
  new THREE.BoxGeometry(0.03, 0.2, 0.36).translate(0, 0.13, -1.2).rotateZ(turn);

/** A chunky toy arrow lying along +z, its point at the origin. */
export const arrowGeometry = () =>
  join([
    paint(lay(new THREE.ConeGeometry(0.15, 0.36, 6), -0.18), 0xff_f4_d8),
    paint(lay(new THREE.CylinderGeometry(0.055, 0.055, 1.05, 6), -0.85), 0xb0_7a_3e),
    ...[0, 1, 2].map((k) => paint(vane((k * Math.PI * 2) / 3), 0xf0_5a_3c)),
  ]);

export const arrowMaterial = () => {
  const mat = createToonMaterial({ rim: 0.25, shade: 0.62, step: 0.7 });
  mat.vertexColors = true;

  return mat;
};

const CAP = 24;
const STAY = 2.6;
const SHRINK = 0.3;
const QUIVER = 0.42;
const DEEP = 0.42;

interface Stuck {
  age: number;
  turn: number;
  tilt: number;
  x: number;
  y: number;
  z: number;
}

/** Arrows left standing in the hedge, bark or earth that stopped them. */
export class StuckArrows {
  private readonly mesh: THREE.InstancedMesh;
  private readonly arrows: Stuck[] = [];
  private readonly pose = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.InstancedMesh(arrowGeometry(), arrowMaterial(), CAP);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.pose.rotation.order = "YXZ";
    scene.add(this.mesh);
  }

  stick(x: number, height: number, z: number, dx: number, dz: number) {
    if (this.arrows.length >= CAP) {
      this.arrows.shift();
    }

    this.arrows.push({
      age: 0,
      tilt: (Math.random() - 0.35) * 0.3,
      turn: Math.atan2(dx, dz) + (Math.random() - 0.5) * 0.24,
      x: x + dx * DEEP,
      y: height + (Math.random() - 0.5) * 0.3,
      z: z + dz * DEEP,
    });
  }

  update(dt: number) {
    if (this.arrows.length === 0) {
      return;
    }

    for (const a of this.arrows) {
      a.age += dt;
    }

    while ((this.arrows[0]?.age ?? 0) > STAY) {
      this.arrows.shift();
    }

    for (const [i, a] of this.arrows.entries()) {
      const hum = Math.max(0, 1 - a.age / QUIVER);
      this.pose.position.set(a.x, a.y, a.z);
      this.pose.rotation.set(a.tilt + Math.sin(a.age * 70) * 0.16 * hum * hum, a.turn, 0);
      this.pose.scale.setScalar(Math.max(0.001, Math.min(1, (STAY - a.age) / SHRINK)));
      this.pose.updateMatrix();
      this.mesh.setMatrixAt(i, this.pose.matrix);
    }

    this.mesh.count = this.arrows.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.arrows.length = 0;
    this.mesh.count = 0;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();

    if (this.mesh.material instanceof THREE.Material) {
      this.mesh.material.dispose();
    }

    this.mesh.dispose();
  }
}
