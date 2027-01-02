import * as THREE from "three";

import { COLORS, FLOOR_Y } from "../shared/constants.ts";

const CAPACITY = 24;

/** White disc fading to clear: tint it for a blob shadow or a pool of light. */
export const softDiscTexture = (core: number) => {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(core, "rgba(255,255,255,0.75)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  return new THREE.CanvasTexture(canvas);
};

/** One draw call of soft blobs under everything that hovers; the only grounding touch devices get. */
export class ContactShadows {
  private readonly mesh: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private used = 0;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

    const mat = new THREE.MeshBasicMaterial({
      color: COLORS.contact,
      depthWrite: false,
      map: softDiscTexture(0.45),
      opacity: 0.6,
      transparent: true,
    });

    this.mesh = new THREE.InstancedMesh(geo, mat, CAPACITY);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
  }

  begin() {
    this.used = 0;
  }

  put(x: number, z: number, radius: number) {
    if (this.used >= CAPACITY) {
      return;
    }

    this.matrix.makeScale(radius, 1, radius).setPosition(x, FLOOR_Y + 0.016, z);
    this.mesh.setMatrixAt(this.used, this.matrix);
    this.used += 1;
  }

  end() {
    this.mesh.count = this.used;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
