import type Phaser from "phaser";
import { TintModes } from "phaser";

import { sfx } from "../audio/sfx.ts";
import type { BossWarning } from "../audio/sfx.ts";
import { HERO_ORIGIN_Y, interp } from "../config.ts";
import { mix } from "../data/biomes.ts";
import { showActorPose } from "../data/actor-animation.ts";
import { BossActing } from "../data/actor-presentation.ts";
import type { BossAction } from "../data/actor-presentation.ts";
import type { BossPose } from "../net/snapshot.ts";
import { afterImage, debris, dust } from "../sys/fx.ts";
import type { Grid } from "../sys/grid.ts";
import type { NavPoint } from "../sys/nav.ts";
import { BossBody, CHARGE_AT, ERUPT, HUNT_END, JUMP_AT, PUNCH_AT, SINK } from "./boss-body.ts";
import type { BossState } from "./boss-body.ts";

const TELL = 0xff_4d_6d;
const DEPTH = 9;
const SCALE = 2;
const FLARE = mix(0xff_ff_ff, 0xff_b0_60, 0.42);
const BLINK = 50;
const BLINK_GAP = 280;
const EARTH = 0x0a_0c_11;
const BONE = 0xff_ff_ff;
const ALARM_LOW = 14;
const ALARM_HIGH = 34;

const HEAP = [
  [21, 3],
  [16, 7],
  [10, 10],
  [6, 12],
] as const;

const GHOST_EVERY = 3 / 60;

const WARNED: ReadonlyMap<BossState, BossWarning> = new Map([
  ["burrow", "boss-deep"],
  ["cast", "boss-high"],
  ["charge", "boss"],
  ["jump", "boss-high"],
  ["phase", "boss"],
  ["punch", "boss"],
  ["wave", "boss-deep"],
]);

const BLOW_AT: ReadonlyMap<BossState, number> = new Map([
  ["punch", PUNCH_AT],
  ["charge", CHARGE_AT],
  ["jump", JUMP_AT],
  ["burrow", ERUPT],
]);

export class Boss {
  readonly body: BossBody;
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly mark: Phaser.GameObjects.Graphics;
  private swung = false;
  private trailT = 0;
  private lastT = 0;
  private was: BossState = "intro";
  private readonly acting: BossActing;
  private blinkedAt = -Infinity;
  private posed = false;

  constructor(scene: Phaser.Scene, grid: Grid, x: number, y: number, biome: number, might: number) {
    this.body = new BossBody(grid, x, y, biome, might);
    const { sheet } = this.kind;
    this.acting = new BossActing(sheet);
    this.sprite = scene.add
      .sprite(x, y, sheet)
      .setOrigin(0.5, HERO_ORIGIN_Y)
      .setScale(SCALE)
      .setDepth(DEPTH);
    this.sprite.play(`${sheet}:idle`);
    this.mark = scene.add.graphics().setDepth(DEPTH + 1);
  }

  get kind() {
    return this.body.kind;
  }

  private blinks(hit: boolean, telegraph: boolean) {
    const { now } = this.sprite.scene.time;

    if (hit && now - this.blinkedAt > (telegraph ? BLINK_GAP * 2 : BLINK_GAP)) {
      this.blinkedAt = now;
    }

    return now - this.blinkedAt < BLINK;
  }

  private applyTint(hit: boolean, telegraph: boolean) {
    const flash = this.blinks(hit, telegraph);
    this.sprite
      .setTint(telegraph && !flash ? FLARE : 0xff_ff_ff)
      .setTintMode(flash ? TintModes.FILL : TintModes.MULTIPLY)
      .setDepth(flash ? DEPTH + 0.6 : DEPTH);
  }

  action() {
    return { elapsed: this.body.stateT, state: this.body.state };
  }

  private act(action: BossAction, moving: boolean) {
    const pose = this.acting.pose(action);
    const { sheet } = this.kind;

    if (pose) {
      showActorPose(this.sprite, sheet, pose);
      this.posed = true;

      return;
    }

    if (this.posed) {
      this.sprite.anims.resume();
      this.posed = false;
    }

    const key = `${sheet}:${moving ? "run" : "idle"}`;

    if (this.sprite.anims.currentAnim?.key !== key) {
      this.sprite.play(key, true);
    }
  }

  private announce({ elapsed, state }: BossAction) {
    const cue = state === this.was ? undefined : WARNED.get(state);

    if (cue) {
      sfx.warn(cue);
    }

    const at = BLOW_AT.get(state);

    if (state !== this.was) {
      this.swung = false;
    }

    if (at !== undefined && elapsed >= at && !this.swung) {
      this.swung = true;
      sfx.blow("heave");
    }

    this.was = state;
  }

  private corners(at: number, y: number, wide: number, heave: number, alarm: number) {
    const { mark } = this;
    mark.fillStyle(TELL, heave === 0 ? 1 : 0.6);
    mark.fillRect(at - wide, y - 3, 12, 3).fillRect(at + wide - 12, y - 3, 12, 3);
    mark.fillRect(at - wide, y - 12, 2, 12).fillRect(at + wide - 2, y - 12, 2, 12);
    const top = y - alarm - heave * 2;
    mark.fillRect(at - 2, top, 4, 6).fillRect(at - 2, top + 8, 4, 2);
  }

  private dig({ elapsed, state }: BossAction, x: number, y: number, land: NavPoint | null) {
    const { mark, sprite } = this;
    const under = state === "burrow" && elapsed >= SINK && elapsed < ERUPT;
    mark.clear();
    sprite.setVisible(!under);

    if (!under) {
      if (state === "slam" && land) {
        const beat = Math.floor(elapsed * 18) % 2;
        this.corners(Math.round(land.x), Math.round(land.y), this.kind.slamR, beat, ALARM_LOW);
      }

      return;
    }

    const at = Math.round(x);
    const heave = Math.floor(elapsed * 18) % 2;
    this.heap(at, y, heave);

    if (elapsed < HUNT_END) {
      dust(sprite.scene, x + (Math.random() - 0.5) * 24, y);

      if (Math.random() < 0.4) {
        debris(sprite.scene, x, y - 6, EARTH, 2);
      }

      return;
    }

    const k = (elapsed - HUNT_END) / (ERUPT - HUNT_END);
    const wide = Math.round(this.kind.slamR * (1.5 - 0.5 * k));
    this.corners(at, y, wide, heave, ALARM_HIGH);
  }

  private heap(at: number, y: number, heave: number) {
    this.mark.fillStyle(EARTH, 1);

    for (const [half, up] of HEAP) {
      this.mark.fillRect(at - half, y - up - heave, half * 2, up + heave);
    }

    const top = y - 12 - heave;
    this.mark
      .fillStyle(this.kind.tint, 1)
      .fillRect(at - 20, y - 5 - heave, 8, 2)
      .fillRect(at + 12, y - 5 - heave, 8, 2)
      .fillStyle(BONE, 1);

    for (const side of [-1, 1]) {
      this.mark
        .fillRect(at + side * 12 - 2, top - 8, 4, 8)
        .fillRect(at + side * 9 - 2, top - 2, 4, 4)
        .fillRect(at + side * 4 - 1, top + 4, 2, 4);
    }
  }

  private trail(action: BossAction, quick: boolean) {
    const dt = Math.max(0, action.elapsed - this.lastT);
    this.lastT = action.elapsed;

    if (!quick) {
      this.trailT = 0;

      return;
    }

    this.trailT += dt;

    if (this.trailT >= GHOST_EVERY) {
      this.trailT = 0;
      afterImage(this.sprite.scene, this.sprite, this.kind.tint);
    }
  }

  render(alpha = 1) {
    const b = this.body;
    const action = this.action();
    this.announce(action);
    this.act(action, Math.abs(b.vx) > 12);
    const x = Math.round(interp(b.prevX, b.x, alpha));
    const y = Math.round(interp(b.prevY, b.y, alpha));
    this.sprite.setFlipX(b.facing < 0).setPosition(x, y);
    this.dig(action, x, y, b.slamAt);
    this.applyTint(b.hitFlash > 0, b.telegraphing);
    this.trail(action, b.state === "slam" || (b.state === "charge" && Math.abs(b.vx) > 120));
  }

  applyPose(p: BossPose) {
    this.body.x = p.x;
    this.body.y = p.y;
    const action = { elapsed: p.elapsed, state: p.state };
    this.announce(action);
    this.act(action, p.moving);
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    this.sprite.setFlipX(p.flip).setPosition(x, y);
    this.dig(action, x, y, p.land);
    this.applyTint(p.flash, p.telegraph);
    this.trail(action, p.state === "slam");
  }

  destroy() {
    this.mark.destroy();
    this.sprite.destroy();
  }
}
