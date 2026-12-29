import * as THREE from "three";

export const BANK_SIZE = 96;

/** One InstancedMesh plus its free list. */
export class Bank {
  readonly mesh: THREE.InstancedMesh;
  readonly free: number[] = [];
  live = 0;
  /** Slots ever handed out since the bank last emptied — the upload/draw prefix. */
  highWater = 0;

  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, mat: THREE.Material) {
    this.mesh = new THREE.InstancedMesh(geo, mat, BANK_SIZE);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    scene.add(this.mesh);

    const parked = new THREE.Object3D();
    parked.position.set(0, -100, 0);
    parked.scale.setScalar(0.0001);
    parked.updateMatrix();
    const white = new THREE.Color(0xff_ff_ff);

    for (let i = BANK_SIZE - 1; i >= 0; i -= 1) {
      this.free.push(i);
      this.mesh.setMatrixAt(i, parked.matrix);
      this.mesh.setColorAt(i, white);
    }
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.removeFromParent();
    this.mesh.dispose();
  }
}
