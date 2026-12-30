import * as THREE from "three";
import type { Car } from "./sim.ts";

const trackCount = 150;

export class TireMarks {
  readonly mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      color: "#062538",
      depthWrite: false,
      opacity: 0.42,
      transparent: true,
    }),
    trackCount,
  );
  private readonly unit = new THREE.Object3D();
  private readonly slots = Array.from({ length: trackCount }, () => ({
    a: 0,
    age: 0,
    l: 0,
    x: 0,
    z: 0,
  }));
  private next = 0;
  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }
  add(c: Car, length: number) {
    const x = Math.cos(c.angle);
    const z = Math.sin(c.angle);

    for (const side of [-7.6, 7.6]) {
      const mark = this.slots[this.next];

      if (mark) {
        mark.x = c.x - x * 10 - z * side;
        mark.z = c.y - z * 10 + x * side;
        mark.a = c.angle;
        mark.l = length;
        mark.age = 1.45;
      }

      this.next = (this.next + 1) % trackCount;
    }
  }
  clear() {
    for (const m of this.slots) {
      m.age = 0;
    }

    this.mesh.count = 0;
  }
  update(dt: number) {
    const { mesh, unit } = this;
    mesh.count = 0;

    for (const mark of this.slots) {
      if (mark.age <= 0) {
        continue;
      }

      mark.age = Math.max(0, mark.age - dt);
      unit.position.set(mark.x, 0.08, mark.z);
      unit.rotation.set(-Math.PI / 2, -mark.a, 0, "YXZ");
      unit.scale.set(mark.l, Math.min(1.75, mark.age * 3), 1);
      unit.updateMatrix();
      mesh.setMatrixAt(mesh.count, unit.matrix);
      mesh.count += 1;
    }

    mesh.instanceMatrix.needsUpdate = mesh.count > 0;
  }
}
