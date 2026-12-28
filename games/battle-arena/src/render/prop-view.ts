import * as THREE from "three";
import type { PropSpec } from "../data/props.ts";
import { terrainHeight } from "../data/terrain.ts";
import type { Unit } from "../sim/types.ts";
import type { Fx } from "./fx.ts";
import { cloneMats } from "./instance-mats.ts";
import type { ModelLibrary } from "./models.ts";

const CRATE_TALL = 1.7;

export class PropView {
  readonly group = new THREE.Group();
  private readonly mats: THREE.MeshStandardMaterial[];
  private readonly baseScale: number;
  private readonly tall: number;
  private wasAlive = true;
  private squash = 0;
  private lastHitShown = -1;

  constructor(scene: THREE.Scene, lib: ModelLibrary, u: Unit, spec: PropSpec | undefined) {
    const inst = lib.instance(spec?.model ?? u.champId);
    this.group.add(inst);
    this.mats = cloneMats(inst);
    this.baseScale = spec?.scale ?? 1;
    this.group.position.set(u.x, terrainHeight(u.x, u.y), u.y);
    this.group.rotation.y = spec?.rot ?? 0;
    this.tall = u.champId === "crate_large" ? CRATE_TALL : 1;
    this.group.scale.set(this.baseScale, this.baseScale * this.tall, this.baseScale);
    scene.add(this.group);
  }

  update(u: Unit, now: number, dt: number, fx: Fx | null) {
    if (!this.wasAlive && u.alive) {
      fx?.dust(u.x, u.y, 4);
    }

    this.wasAlive = u.alive;
    this.group.visible = u.alive;

    if (!u.alive) {
      return;
    }

    if (u.lastHitAt !== this.lastHitShown) {
      this.lastHitShown = u.lastHitAt;

      if (now - u.lastHitAt < 150) {
        this.squash = 1;
      }
    }

    this.squash *= Math.max(0, 1 - 8 * dt);
    const bs = this.baseScale;
    this.group.scale.set(
      bs * (1 + 0.1 * this.squash),
      bs * this.tall * (1 - 0.16 * this.squash),
      bs * (1 + 0.1 * this.squash),
    );
    const flash = u.lastHitAt > 0 ? Math.max(0, 1 - (now - u.lastHitAt) / 110) : 0;

    for (const m of this.mats) {
      m.emissive.setRGB(flash, flash * 0.85, flash * 0.6);
    }
  }

  dispose(scene: THREE.Scene) {
    scene.remove(this.group);

    for (const m of this.mats) {
      m.dispose();
    }
  }
}
