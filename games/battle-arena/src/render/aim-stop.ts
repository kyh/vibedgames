import * as THREE from "three";
import { surfaceHeight } from "../data/terrain.ts";
import { RANGED_BASIC_HIT_RADIUS } from "../sim/combat-geometry.ts";
import { exposed, firstCover } from "../sim/cover.ts";
import { isEnemy } from "../sim/combat.ts";
import { isUntargetable } from "../sim/stats.ts";
import type { Unit, World } from "../sim/types.ts";
import { join, paint } from "./forest/shapes.ts";

const EXTRA_REACH = 5;
const SHOT_HEIGHT = 1.35;
const EASE = 14;

const bar = (wide: number, long: number, z: number, color: number, turn: number) =>
  paint(new THREE.BoxGeometry(wide, long, 0.05).rotateZ(turn).translate(0, 0, z), color);

const crossGeometry = () =>
  join([
    bar(0.3, 1.02, 0, 0xff_ff_ff, Math.PI / 4),
    bar(0.3, 1.02, 0, 0xff_ff_ff, -Math.PI / 4),
    bar(0.16, 0.86, 0.05, 0xe8_3a_3a, Math.PI / 4),
    bar(0.16, 0.86, 0.05, 0xe8_3a_3a, -Math.PI / 4),
  ]);

const behindCover = (w: World, me: Unit, reach: number) => {
  for (const t of w.units.values()) {
    if (!t.alive || t.kind === "prop" || t.kind === "boss" || !isEnemy(me, t)) {
      continue;
    }

    const rx = t.x - me.x;
    const ry = t.y - me.y;
    const along = rx * me.aimX + ry * me.aimY;
    const across = Math.abs(rx * me.aimY - ry * me.aimX);
    const lined = along > 0 && along < reach && across < RANGED_BASIC_HIT_RADIUS + t.radius;

    if (lined && !isUntargetable(t) && !exposed(me.x, me.y, t)) {
      return true;
    }
  }

  return false;
};

/** A cross on the hedge, stone or cliff that will stop the local hero's shot at
 *  someone lined up behind it. */
export class AimStop {
  private readonly mesh = new THREE.Mesh(
    crossGeometry(),
    new THREE.MeshBasicMaterial({ depthTest: false, vertexColors: true }),
  );
  private shown = 0;

  constructor(scene: THREE.Scene) {
    this.mesh.renderOrder = 14;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  update(w: World, me: Unit | null, camera: THREE.Camera, dt: number) {
    const reach = me ? me.attackRange + EXTRA_REACH : 0;

    const wall =
      me?.alive === true && me.attackType === "ranged" && behindCover(w, me, reach)
        ? firstCover(me.x, me.y, me.x + me.aimX * reach, me.y + me.aimY * reach)
        : null;

    this.shown += ((wall ? 1 : 0) - this.shown) * Math.min(1, dt * EASE);
    this.mesh.visible = this.shown > 0.05;

    if (wall) {
      const height = Math.max(0, surfaceHeight(wall.x, wall.y)) + SHOT_HEIGHT;
      this.mesh.position.set(wall.x, height, wall.y);
    }

    this.mesh.quaternion.copy(camera.quaternion);
    this.mesh.scale.setScalar(this.shown * 0.72);
  }

  clear() {
    this.shown = 0;
    this.mesh.visible = false;
  }
}
