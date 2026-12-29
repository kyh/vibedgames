import * as THREE from "three";

import { painted } from "./paint.ts";
import type { Finish } from "./paint.ts";

/** Someone who must stay in sight. */
export interface Body {
  x: number;
  z: number;
  wide: number;
}

const SHEER = 0.42;

/** Whether something `wide` and `tall` at a spot stands between the eye and a body. */
export const hides = (
  at: { x: number; z: number; wide: number; tall: number },
  eye: THREE.Vector3,
  bodies: Body[],
) => {
  const away = Math.hypot(at.x - eye.x, at.z - eye.z);
  const ux = (at.x - eye.x) / away;
  const uz = (at.z - eye.z) / away;

  return bodies.some((b) => {
    const dx = b.x - at.x;
    const dz = b.z - at.z;
    const past = dx * ux + dz * uz;

    return (
      past > -at.wide &&
      past < at.wide + at.tall * 0.8 &&
      Math.abs(dx * uz - dz * ux) < b.wide + at.wide
    );
  });
};

/** Things that stand before someone, drawn whole but see-through, never as scraps. */
export class Veils {
  readonly group = new THREE.Group();
  private readonly sheets = new Map<
    string,
    { fade: THREE.InstancedBufferAttribute; over: THREE.InstancedMesh; under: THREE.InstancedMesh }
  >();
  private readonly room: number;

  constructor(cuts: Map<string, THREE.BufferGeometry>, look: Finish, room: number) {
    this.room = room;
    const solid = painted({ ...look, sheer: true });
    const sheer = painted({ ...look, sheer: true });
    solid.transparent = true;
    solid.colorWrite = false;
    sheer.transparent = true;

    for (const paint of [solid, sheer]) {
      paint.stencilWrite = true;
      paint.stencilRef = 1;
      paint.stencilFuncMask = 1;
      paint.stencilFunc = THREE.NotEqualStencilFunc;
    }

    for (const [key, cut] of cuts) {
      const fade = new THREE.InstancedBufferAttribute(new Float32Array(room), 1);
      const geometry = new THREE.BufferGeometry();

      for (const [name, attribute] of Object.entries(cut.attributes)) {
        geometry.setAttribute(name, attribute);
      }

      geometry.setAttribute("aSheer", fade);
      const under = new THREE.InstancedMesh(geometry, solid, room);
      const over = new THREE.InstancedMesh(geometry, sheer, room);
      under.renderOrder = 6;
      over.renderOrder = 7;
      over.castShadow = true;
      over.instanceMatrix = under.instanceMatrix;

      for (const mesh of [under, over]) {
        mesh.count = 0;
        mesh.visible = false;
        mesh.frustumCulled = false;
        this.group.add(mesh);
      }

      this.sheets.set(key, { fade, over, under });
    }
  }

  begin() {
    for (const { over, under } of this.sheets.values()) {
      over.count = 0;
      under.count = 0;
    }
  }

  /**
   * Draw one here instead of solid, sheer at `fade` 1 and gone past it, never over the cast.
   * False when there is no room, so draw it solid after all.
   */
  add(key: string, at: THREE.Matrix4, fade: number) {
    const sheet = this.sheets.get(key);

    if (!sheet || sheet.under.count >= this.room) {
      return false;
    }

    const n = sheet.under.count;
    sheet.under.setMatrixAt(n, at);
    sheet.fade.setX(n, Math.max(0, 1 - fade * (1 - SHEER)));
    sheet.under.count = n + 1;
    sheet.over.count = n + 1;

    return true;
  }

  end() {
    for (const { fade, over, under } of this.sheets.values()) {
      over.visible = over.count > 0;
      under.visible = over.visible;
      under.instanceMatrix.needsUpdate = true;
      fade.needsUpdate = true;
    }
  }
}
