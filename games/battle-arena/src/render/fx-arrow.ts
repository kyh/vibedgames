import * as THREE from "three";
import { join, paint } from "./forest/shapes.ts";
import { createToonMaterial } from "./fx-toon.ts";

const lay = (geo: THREE.BufferGeometry, z: number) => geo.rotateX(Math.PI / 2).translate(0, 0, z);

const VANE = new THREE.Shape([
  new THREE.Vector2(0, 0),
  new THREE.Vector2(0.42, 0),
  new THREE.Vector2(0.52, 0.13),
  new THREE.Vector2(0.17, 0.13),
]);

const vane = (turn: number) =>
  new THREE.ExtrudeGeometry(VANE, { bevelEnabled: false, depth: 0.022 })
    .translate(0, 0.03, -0.011)
    .rotateY(Math.PI / 2)
    .translate(0, 0, -0.92)
    .rotateZ(turn);

/** A chunky toy arrow lying along +z, its point at the origin. */
export const arrowGeometry = () =>
  join([
    paint(lay(new THREE.ConeGeometry(0.11, 0.34, 6), -0.17), 0xff_f4_d8),
    paint(lay(new THREE.CylinderGeometry(0.04, 0.04, 1.14, 6), -0.86), 0xc8_90_4c),
    ...[0, 1, 2].map((k) => paint(vane((k * Math.PI * 2) / 3), k === 0 ? 0xff_f4_dc : 0xff_8a_2c)),
  ]);

export const arrowMaterial = () => {
  const mat = createToonMaterial({ clear: true, rim: 0.25, shade: 0.62, step: 0.7 });
  mat.vertexColors = true;

  return mat;
};

/** Seconds an arrow of a volley takes to come down. */
export const ARROW_FALL = 0.24;

const CAP = 110;
const DROP = 11;
const STAY = 1.7;
const RAIN_STAY = 0.75;
const LOOSE_SPEED = 26;
const LOOSE_LIFE = 0.42;
const SHRINK = 0.3;
const QUIVER = 0.42;
const DEEP = 0.42;

interface Stuck {
  age: number;
  stay: number;
  climbing?: boolean;
  drop: number;
  turn: number;
  tilt: number;
  x: number;
  y: number;
  z: number;
}

/** Arrows left standing in the hedge, bark or earth that stopped them, and the
 *  ones a volley drops out of the sky. */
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

  /** An arrow out of the sky onto (x, z). It lands `ARROW_FALL` seconds later. */
  rain(x: number, ground: number, z: number) {
    this.add({
      age: -ARROW_FALL,
      stay: RAIN_STAY + Math.random() * 0.25,
      drop: DROP,
      tilt: 1 + Math.random() * 0.22,
      turn: -0.5 + Math.random() * 0.4,
      x,
      y: ground - 0.42,
      z,
    });
  }

  /** An arrow shot straight up out of sight. */
  loose(x: number, y: number, z: number) {
    this.add({
      age: STAY - LOOSE_LIFE,
      climbing: true,
      stay: STAY,
      drop: 0,
      tilt: -Math.PI / 2 + (Math.random() - 0.5) * 0.34,
      turn: Math.random() * Math.PI * 2,
      x,
      y,
      z,
    });
  }

  private add(arrow: Stuck) {
    if (this.arrows.length >= CAP) {
      this.arrows.shift();
    }

    this.arrows.push(arrow);
  }

  stick(x: number, height: number, z: number, dx: number, dz: number) {
    this.add({
      age: 0,
      drop: 0,
      stay: STAY,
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

    for (let i = this.arrows.length - 1; i >= 0; i -= 1) {
      const arrow = this.arrows[i];

      if (arrow && arrow.age > arrow.stay) {
        this.arrows.splice(i, 1);
      }
    }

    for (const [i, a] of this.arrows.entries()) {
      const hum = a.age < 0 || a.climbing === true ? 0 : Math.max(0, 1 - a.age / QUIVER);
      const climb = a.climbing === true ? (a.age - STAY + LOOSE_LIFE) * LOOSE_SPEED : 0;
      const up = a.drop * Math.max(0, -a.age / ARROW_FALL) + climb;
      const back = climb > 0 ? 0 : up / Math.tan(a.tilt);
      this.pose.position.set(
        a.x - Math.sin(a.turn) * back,
        a.y + up,
        a.z - Math.cos(a.turn) * back,
      );
      this.pose.rotation.set(a.tilt + Math.sin(a.age * 70) * 0.16 * hum * hum, a.turn, 0);
      this.pose.scale.setScalar(Math.max(0.001, Math.min(1, (a.stay - a.age) / SHRINK)));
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
