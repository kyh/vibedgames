import { isMesh } from "../shared/three-guards.ts";
import * as THREE from "three";

import { WORLD_HALF_X, WORLD_HALF_Z } from "../shared/constants.ts";
import { GROUND_VERTEX_REACH } from "./terrain.ts";

const step = 16;
const nx = Math.ceil((2 * WORLD_HALF_X) / step);
const nz = Math.ceil((2 * WORLD_HALF_Z) / step);
const col = (x: number) => Math.floor((x + WORLD_HALF_X) / step);
const row = (z: number) => Math.floor((z + WORLD_HALF_Z) / step);

export class RidgeCull {
  private readonly floor = new Float32Array(nx * nz).fill(Infinity);

  constructor(ground: THREE.Group) {
    const p = new THREE.Vector3();
    ground.updateMatrixWorld(true);
    ground.traverse((mesh) => {
      if (!isMesh(mesh)) {
        return;
      }

      const pos = mesh.geometry.getAttribute("position");

      for (let i = 0; i < pos.count; i += 1) {
        p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        const x1 = Math.min(nx - 1, col(p.x + GROUND_VERTEX_REACH));
        const z1 = Math.min(nz - 1, row(p.z + GROUND_VERTEX_REACH));

        for (let z = Math.max(0, row(p.z - GROUND_VERTEX_REACH)); z <= z1; z += 1) {
          for (let x = Math.max(0, col(p.x - GROUND_VERTEX_REACH)); x <= x1; x += 1) {
            const idx = z * nx + x;
            this.floor[idx] = Math.min(this.floor[idx] ?? Infinity, p.y);
          }
        }
      }
    });
  }

  blocks(eye: THREE.Vector3, box: THREE.Box3, t: number) {
    const top = eye.y + (box.max.y - eye.y) * t + 2;
    const x0 = col(eye.x + (box.min.x - eye.x) * t);
    const x1 = col(eye.x + (box.max.x - eye.x) * t);
    const z0 = row(eye.z + (box.min.z - eye.z) * t);
    const z1 = row(eye.z + (box.max.z - eye.z) * t);

    if (x0 < 0 || z0 < 0 || x1 >= nx || z1 >= nz) {
      return false;
    }

    for (let z = z0; z <= z1; z += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const h = this.floor[z * nx + x];

        if (h === undefined || h <= top || !Number.isFinite(h)) {
          return false;
        }
      }
    }

    return true;
  }
}
