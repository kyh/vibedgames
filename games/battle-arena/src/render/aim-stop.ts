import * as THREE from "three";
import { surfaceHeight } from "../data/terrain.ts";
import { RANGED_BASIC_HIT_RADIUS } from "../sim/combat-geometry.ts";
import { exposed, firstCover } from "../sim/cover.ts";
import { isEnemy } from "../sim/combat.ts";
import { isUntargetable } from "../sim/stats.ts";
import type { Unit, World } from "../sim/types.ts";
import { join, paint } from "./forest/shapes.ts";

const EXTRA_REACH = 7.5;
const SHOT_HEIGHT = 1.35;
const EASE = 14;
const CLEAR_OF_HERO = 3.2;

const bar = (wide: number, long: number, z: number, color: number, turn: number) =>
  paint(new THREE.BoxGeometry(wide, long, 0.05).rotateZ(turn).translate(0, 0, z), color);

const crossGeometry = () =>
  join([
    bar(0.3, 1.02, 0, 0xff_ff_ff, Math.PI / 4),
    bar(0.3, 1.02, 0, 0xff_ff_ff, -Math.PI / 4),
    bar(0.16, 0.86, 0.05, 0xe8_3a_3a, Math.PI / 4),
    bar(0.16, 0.86, 0.05, 0xe8_3a_3a, -Math.PI / 4),
  ]);

const wallAhead = (w: World, me: Unit, reach: number) => {
  const wall = firstCover(me.x, me.y, me.x + me.aimX * reach, me.y + me.aimY * reach);

  if (!wall) {
    return null;
  }

  let wasted = false;

  for (const t of w.units.values()) {
    if (!t.alive || t.kind === "prop" || t.kind === "boss" || !isEnemy(me, t)) {
      continue;
    }

    const rx = t.x - me.x;
    const ry = t.y - me.y;
    const along = rx * me.aimX + ry * me.aimY;
    const across = Math.abs(rx * me.aimY - ry * me.aimX);
    const width = RANGED_BASIC_HIT_RADIUS + t.radius;

    if (along <= 0 || along >= reach || across >= width || isUntargetable(t)) {
      continue;
    }

    const flown = Math.min(along, wall.far);
    const x = me.x + me.aimX * flown;
    const y = me.y + me.aimY * flown;

    if (Math.hypot(t.x - x, t.y - y) <= width && exposed(x, y, t)) {
      return null;
    }

    wasted = true;
  }

  return wasted ? wall : null;
};

/** Tells the local hero that a hedge, stone or cliff will stop the shot at whoever
 *  is lined up behind it: the crosshair turns red, and a cross marks the spot when
 *  it is far enough ahead to sit clear of the hero. */
export class AimStop {
  private readonly mesh = new THREE.Mesh(
    crossGeometry(),
    new THREE.MeshBasicMaterial({ depthTest: false, vertexColors: true }),
  );
  blocked = false;
  private shown = 0;

  constructor(scene: THREE.Scene) {
    this.mesh.renderOrder = 14;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  update(w: World, me: Unit | null, camera: THREE.Camera, dt: number) {
    const reach = me ? me.attackRange + EXTRA_REACH : 0;

    const wall = me?.alive === true && me.attackType === "ranged" ? wallAhead(w, me, reach) : null;

    this.blocked = wall !== null;
    const marked = wall !== null && wall.far > CLEAR_OF_HERO;
    this.shown += ((marked ? 1 : 0) - this.shown) * Math.min(1, dt * EASE);
    this.mesh.visible = this.shown > 0.05;

    if (wall && marked) {
      const height = Math.max(0, surfaceHeight(wall.x, wall.y)) + SHOT_HEIGHT;
      this.mesh.position.set(wall.x, height, wall.y);
    }

    this.mesh.quaternion.copy(camera.quaternion);
    this.mesh.scale.setScalar(this.shown * 0.72);
  }

  clear() {
    this.blocked = false;
    this.shown = 0;
    this.mesh.visible = false;
  }
}
