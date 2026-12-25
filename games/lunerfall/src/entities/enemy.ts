import type Phaser from "phaser";
import { TintModes } from "phaser";

import { ENEMY_ORIGIN_Y, ENEMY_SCALE, interp } from "../config.ts";
import { showActorPose } from "../data/actor-animation.ts";
import { enemyPose } from "../data/actor-presentation.ts";
import type { EnemyAction } from "../data/actor-presentation.ts";
import { LIT_FUSE } from "../data/enemies.ts";
import type { EnemyKind } from "../data/enemies.ts";
import type { EnemyPose } from "../net/snapshot.ts";
import { tell } from "../sys/fx.ts";
import type { Grid } from "../sys/grid.ts";
import { EnemyBody } from "./enemy-body.ts";
import type { EnemyState } from "./enemy-body.ts";
import { Rim } from "./rim.ts";

const TELL = 0xff_4d_6d;
const EDGE = 0xe0_46_7c;
const HIDE = 0xf0_a4_bc;
const PLAIN = 0xff_ff_ff;
const POWDER = 0xff_b8_5a;
const SPARK = 0xff_9a_2e;

export class Enemy {
  readonly body: EnemyBody;
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly rim: Rim;
  baseTint = 0xff_ff_ff;
  private flashing = false;
  private posed = false;
  private was: EnemyState = "spawn";

  constructor(scene: Phaser.Scene, grid: Grid, kind: EnemyKind, x: number, y: number) {
    this.body = new EnemyBody(kind, grid, x, y);
    this.sprite = scene.add.sprite(x, y, kind.name);
    this.sprite.setOrigin(0.5, ENEMY_ORIGIN_Y).setScale(ENEMY_SCALE).setDepth(8);
    this.sprite.setTint(this.skin);
    this.sprite.play(`${kind.name}:spawn`);
    this.rim = new Rim(this.sprite);
  }

  private get skin() {
    if (this.baseTint !== PLAIN) {
      return this.baseTint;
    }

    return this.explosive ? POWDER : HIDE;
  }

  private get explosive() {
    return this.body.kind.behavior === "bomber";
  }

  private get edge() {
    return this.explosive ? SPARK : EDGE;
  }

  private clip(state: EnemyState, moving: boolean) {
    const n = this.body.kind.name;

    if (state === "dead") {
      if (n === "bomber") {
        return "explode";
      }

      return n === "warrior" ? "dead" : "death";
    }

    if (state === "hurt") {
      return "hit";
    }

    if (state === "spawn") {
      return "spawn";
    }

    const loco = moving ? "run" : "idle";

    switch (this.body.kind.behavior) {
      case "melee": {
        return state === "windup" || state === "attack" ? "strike" : loco;
      }

      case "charger": {
        return state === "charge" ? "charge" : loco;
      }

      case "archer": {
        return state === "windup" ? "shoot" : loco;
      }

      case "bomber": {
        return state === "windup" ? "electrocute" : loco;
      }

      default: {
        return loco;
      }
    }
  }

  private clipMs(suffix: string) {
    const k = this.body.kind;

    switch (suffix) {
      case "run": {
        return 460;
      }

      case "strike": {
        return ((k.windup ?? 0.3) + (k.active ?? 0.12)) * 1000;
      }

      case "charge": {
        return (k.chargeTime ?? 0.45) * 1000;
      }

      case "shoot":
      case "electrocute": {
        return (k.windup ?? 0.45) * 1000;
      }

      case "hit": {
        return 200;
      }

      case "spawn": {
        return 400;
      }

      default: {
        return null;
      }
    }
  }

  private playSuffix(key: string, suffix: string) {
    if (this.posed) {
      this.sprite.anims.resume();
      this.posed = false;
    }

    if (this.sprite.anims.currentAnim?.key === key) {
      return;
    }

    this.sprite.play(key, true);
    const ms = this.clipMs(suffix);
    const authored = this.sprite.anims.currentAnim?.duration ?? 0;
    this.sprite.anims.timeScale = ms !== null && ms > 0 && authored > 0 ? authored / ms : 1;
  }

  action() {
    return { elapsed: this.body.stateT, state: this.body.state };
  }

  private applyAction(action: EnemyAction) {
    const pose = enemyPose(this.body.kind, action);

    if (!pose) {
      return false;
    }

    showActorPose(this.sprite, this.body.kind.name, pose);
    this.posed = true;

    return true;
  }

  private warn(state: EnemyState, x: number, y: number) {
    if (state === "windup" && this.was !== "windup") {
      tell(this.sprite.scene, x, y - this.body.kind.h - 4, TELL);
    }

    this.was = state;
  }

  private light(state: EnemyState, elapsed: number) {
    if (this.explosive && state === "dead" && elapsed < LIT_FUSE) {
      this.rim.update(Math.floor(elapsed * 18) % 2 === 0 ? PLAIN : SPARK, 1);
    } else if (state === "dead" || state === "spawn") {
      this.rim.update(EDGE, 0);
    } else if (state === "windup" || state === "attack" || state === "charge") {
      this.rim.update(TELL, 1);
    } else {
      const elite = this.baseTint !== 0xff_ff_ff;
      this.rim.update(elite ? this.baseTint : this.edge, elite ? 0.95 : 0.8);
    }
  }

  render(alpha = 1) {
    const b = this.body;
    this.warn(b.state, b.x, b.y);

    if (!this.applyAction(this.action())) {
      const suffix = this.clip(b.state, Math.abs(b.vx) > 10);
      this.playSuffix(`${b.kind.name}:${suffix}`, suffix);
    }

    this.sprite.setFlipX(b.facing < 0);
    this.sprite.setPosition(
      Math.round(interp(b.prevX, b.x, alpha)),
      Math.round(interp(b.prevY, b.y, alpha)),
    );
    this.light(b.state, b.stateT);
    const flash = b.hitFlash > 0;

    if (flash && !this.flashing) {
      this.sprite.setTint(0xff_ff_ff).setTintMode(TintModes.FILL);
      this.flashing = true;
    } else if (!flash && this.flashing) {
      this.sprite.setTint(this.skin).setTintMode(TintModes.MULTIPLY);
      this.flashing = false;
    }
  }

  /** Elite affix recolour (a guest learns it from the cast). */
  setBaseTint(tint: number) {
    if (tint === this.baseTint) {
      return;
    }

    this.baseTint = tint;

    if (!this.flashing) {
      this.sprite.setTint(this.skin).setTintMode(TintModes.MULTIPLY);
    }
  }

  applyPose(p: EnemyPose) {
    this.warn(p.state, p.x, p.y);

    if (!this.applyAction({ elapsed: p.elapsed, state: p.state })) {
      const suffix = this.clip(p.state, p.moving);
      this.playSuffix(`${this.body.kind.name}:${suffix}`, suffix);
    }

    this.sprite.setFlipX(p.flip);
    this.sprite.setPosition(Math.round(p.x), Math.round(p.y));
    this.light(p.state, p.elapsed);

    if (p.flash && !this.flashing) {
      this.sprite.setTint(0xff_ff_ff).setTintMode(TintModes.FILL);
      this.flashing = true;
    } else if (!p.flash && this.flashing) {
      this.sprite.setTint(this.skin).setTintMode(TintModes.MULTIPLY);
      this.flashing = false;
    }
  }

  destroy() {
    this.rim.destroy();
    this.sprite.destroy();
  }
}
