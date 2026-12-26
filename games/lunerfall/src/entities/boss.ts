import type Phaser from "phaser";
import { BlendModes, TintModes } from "phaser";

import { sfx } from "../audio/sfx.ts";
import type { BossWarning } from "../audio/sfx.ts";
import { interp } from "../config.ts";
import { midriff } from "../data/bosses.ts";
import { showActorPose } from "../data/actor-animation.ts";
import { BossActing } from "../data/actor-presentation.ts";
import type { BossAction } from "../data/actor-presentation.ts";
import type { BossPose } from "../net/snapshot.ts";
import { afterImage, debris, dust, ensureGlow, smoulder } from "../sys/fx.ts";
import type { Grid } from "../sys/grid.ts";
import type { NavPoint } from "../sys/nav.ts";
import { BossBody, CHARGE_AT, ERUPT, HUNT_END, JUMP_AT, PUNCH_AT, SINK } from "./boss-body.ts";
import type { BossState } from "./boss-body.ts";

const TELL = 0xff_4d_6d;
const DEPTH = 9;
const FEET = 170 / 200;
const BLINK = 50;
const BLINK_GAP = 280;
const EARTH = 0x0a_0c_11;
const ALARM_LOW = 14;
const ALARM_HIGH = 34;

const GHOST_EVERY = 3 / 60;
const GLOW_PX = 48;
const MOTE_GAP = 70;
const DARK: ReadonlySet<BossState> = new Set(["dead", "intro"]);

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
  private readonly light: Phaser.GameObjects.Image;
  private motedAt = 0;
  private blinkedAt = -Infinity;
  private posed = false;

  constructor(scene: Phaser.Scene, grid: Grid, x: number, y: number, biome: number, might: number) {
    this.body = new BossBody(grid, x, y, biome, might);
    const { sheet } = this.kind;
    this.acting = new BossActing(sheet);
    this.sprite = scene.add.sprite(x, y, sheet).setOrigin(0.5, FEET).setDepth(DEPTH);
    this.sprite.play(`${sheet}:idle`);
    ensureGlow(scene);
    this.light = scene.add
      .image(x, y, "fx-glow")
      .setBlendMode(BlendModes.ADD)
      .setTint(this.kind.tint)
      .setDepth(7)
      .setVisible(false);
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

  private burn({ elapsed, state }: BossAction, x: number, y: number) {
    const { half, tall, tint } = this.kind;
    const under = state === "burrow" && elapsed >= SINK && elapsed < ERUPT;
    const lit = !under && !DARK.has(state);
    const { scene } = this.sprite;
    this.light
      .setVisible(lit)
      .setPosition(x, y - midriff(this.kind))
      .setScale((tall * 1.5 + 50) / GLOW_PX)
      .setAlpha(0.62 + Math.sin(scene.time.now / 190) * 0.08);

    if (!lit || scene.time.now - this.motedAt < MOTE_GAP) {
      return;
    }

    this.motedAt = scene.time.now;
    smoulder(scene, x + (Math.random() - 0.5) * half * 2, y - Math.random() * tall, tint);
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

    if (!under) {
      if (state === "slam" && land) {
        const beat = Math.floor(elapsed * 18) % 2;
        this.corners(Math.round(land.x), Math.round(land.y), this.kind.slamR, beat, ALARM_LOW);
      }

      return;
    }

    const at = Math.round(x);
    const heave = Math.floor(elapsed * 18) % 2;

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
    this.burn(action, x, y);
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
    this.burn(action, x, y);
    this.dig(action, x, y, p.land);
    this.applyTint(p.flash, p.telegraph);
    this.trail(action, p.state === "slam");
  }

  destroy() {
    this.light.destroy();
    this.mark.destroy();
    this.sprite.destroy();
  }
}
