import * as THREE from "three";

import { GRID_Z, WORLD_HALF_X, WORLD_HALF_Z, WORLD_H, WORLD_W } from "../shared/constants.ts";

const W = WORLD_W / 2;
const H = WORLD_H / 2;

export class ParkGround {
  private readonly data = new Uint8Array(W * H);
  readonly shade = new THREE.DataTexture(this.data, W, H, THREE.RedFormat);
  private readonly lawns = new Map<number, number>();

  constructor() {
    this.shade.magFilter = THREE.LinearFilter;
    this.shade.minFilter = THREE.LinearFilter;
    this.shade.needsUpdate = true;
  }

  reset() {
    this.data.fill(0);
    this.lawns.clear();
  }

  recordLawn(gx: number, gz: number, matrix: THREE.Matrix4) {
    this.lawns.set(gx * GRID_Z + gz, matrix.elements[13] + 0.1 * matrix.elements[5]);
  }

  lawnAt(gx: number, gz: number) {
    return this.lawns.get(gx * GRID_Z + gz);
  }

  stamp(x: number, z: number) {
    const u = (x + WORLD_HALF_X) / 2 - 0.5;
    const v = (z + WORLD_HALF_Z) / 2 - 0.5;
    const { data } = this;

    for (let row = Math.max(0, Math.ceil(v - 2)); row <= Math.min(H - 1, v + 2); row += 1) {
      for (let col = Math.max(0, Math.ceil(u - 2)); col <= Math.min(W - 1, u + 2); col += 1) {
        const falloff = Math.max(0, 1 - ((col - u) ** 2 + (row - v) ** 2) / 4);
        const index = row * W + col;
        data[index] = Math.max(data[index] ?? 0, 255 * falloff * falloff);
      }
    }
  }
}
