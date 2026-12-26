import type Phaser from "phaser";
import { TintModes } from "phaser";
import { mix } from "../data/biomes.ts";

import { COLORS, HERO_ORIGIN_Y, interp } from "../config.ts";
import { kitClipKey } from "../data/clip-timing.ts";
import type { HeroName } from "../data/animations.ts";
import type { HeroDef } from "../data/heroes.ts";
import type { PlayerPose } from "../net/snapshot.ts";
import { afterImage, diveTrail, landPuff, lastLight, ribbon, smoke } from "../sys/fx.ts";
import type { Grid } from "../sys/grid.ts";
import type { InputState } from "../sys/input.ts";
import { REDUCED_MOTION } from "../sys/screen.ts";
import { DASH_DUR, DASH_IFRAMES, PlayerBody } from "./player-body.ts";
import { Rim } from "./rim.ts";

const RUN_MS = 520;
const RIM_PALE = 0.74;
const DOWNED_TINT = 0x7a_84_94;
const HURT_TINT = 0xff_b0_b0;
const FALLEN_DEPTH = 58;

const HEFT = {
  axion: 1,
  mooni: 1.18,
  reaper: 0.74,
  riven: 1.4,
  salamander: 0.88,
} satisfies Record<HeroName, number>;

export const clipGameMs = (hero: HeroDef, clip: string) => {
  const { kit } = hero;
  const sw = kit.swings.find((s) => s.clip === clip);

  if (sw) {
    return sw.dur * 1000;
  }

  if (clip === kit.special.clip) {
    const sp = kit.special;

    return ("dur" in sp ? sp.dur : 0.3) * 1000;
  }

  if (clip === kit.dashClip) {
    return DASH_DUR * 1000;
  }

  return clip === "run" ? RUN_MS : null;
};

const flickers = (iframes: number, dead: boolean, now: number) =>
  !dead && iframes > DASH_IFRAMES && Math.floor(now / 50) % 2 === 0;

interface ClipState {
  dead: boolean;
  downed: boolean;
  specialActive: boolean;
  specialId: number;
  attackStep: number;
  swingId: number;
  hurting: boolean;
  dashing: boolean;
  diving: boolean;
  grounded: boolean;
  vx: number;
  vy: number;
}

export interface PlayerHooks {
  onJump?: () => void;
  onWallJump?: (side: number) => void;
  onAirJump?: () => void;
  onLand?: (impact: number) => void;
  onPad?: () => void;
  onDrop?: () => void;
  onDive?: () => void;
  onSlam?: (power: number) => void;
  onDash?: () => void;
  onSwing?: (step: number) => void;
  onSpecial?: (kind: string) => void;
  onRelease?: () => void;
  onHurt?: () => void;
}

const TWIN_TINT = 0xff_c4_96;
const ARROW_UP = 34;
const ARROW_ROWS = [5, 3, 1] as const;

const ownArrow = (scene: Phaser.Scene) => {
  const g = scene.add.graphics().setDepth(11).setVisible(false);

  for (const [y, w] of ARROW_ROWS.entries()) {
    g.fillStyle(0x05_07_0b, 0.9).fillRect(-(w + 1) / 2 - 1, y - 1, w + 2, 3);
  }

  for (const [y, w] of ARROW_ROWS.entries()) {
    g.fillStyle(0xf4_f7_fb, 1).fillRect(-(w + 1) / 2, y, w, 1);
  }

  return g;
};

/** Alone in the night, or one of two: this screen's own hero, or the other's. */
export type Standing = "alone" | "own" | "partner";

export class Player {
  readonly body: PlayerBody;
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly rim: Rim;
  private readonly arrow: Phaser.GameObjects.Graphics;
  private standing: Standing = "alone";
  private twin = false;
  private readonly baseScale = 1;
  readonly name: HeroName;
  /** Where the body was last drawn, before pixel snapping (world px). */
  readonly drawn = { x: 0, y: 0 };
  private lastSwing = -1;
  private lastSpecial = -1;
  private lastRunDust = 0;
  private lastEcho = -Infinity;
  private swingClip: string | null = null;
  private readonly scene: Phaser.Scene;
  private readonly hero: HeroDef;
  private readonly hooks: PlayerHooks;

  constructor(
    scene: Phaser.Scene,
    grid: Grid,
    x: number,
    y: number,
    hero: HeroDef,
    hooks: PlayerHooks = {},
  ) {
    this.scene = scene;
    this.hero = hero;
    this.hooks = hooks;
    this.name = hero.name;
    this.sprite = scene.add.sprite(x, y, this.name);
    this.sprite.setOrigin(0.5, HERO_ORIGIN_Y).setScale(this.baseScale).setDepth(10);
    this.sprite.play(`${this.name}:idle`);
    this.rim = new Rim(this.sprite, true);
    this.arrow = ownArrow(scene);

    this.body = new PlayerBody(grid, x, y, hero.kit, {
      onAirJump: hooks.onAirJump,
      onDash: hooks.onDash,
      onDive: hooks.onDive,
      onDrop: hooks.onDrop,
      onHurt: hooks.onHurt,
      onJump: hooks.onJump,
      onLand: hooks.onLand,
      onPad: hooks.onPad,
      onRelease: hooks.onRelease,
      onSlam: hooks.onSlam,
      onSpecial: hooks.onSpecial,
      onSquash: (sx, sy, ms) => {
        this.squash(sx, sy, ms);
      },
      onSwing: hooks.onSwing,
      onWallJump: hooks.onWallJump,
    });
  }

  get x() {
    return this.body.x;
  }
  get y() {
    return this.body.y;
  }
  get color() {
    return this.hero.color;
  }
  get title() {
    return this.hero.title;
  }
  get special() {
    return this.hero.kit.special.kind;
  }

  /** How far a swing's blade carries, for the light it leaves. */
  reach(step: number) {
    return this.hero.kit.swings[step - 1]?.reach ?? 30;
  }

  /** Whether this step is the last of the hero's string. */
  finishes(step: number) {
    return step === this.hero.kit.swings.length;
  }

  enterRoom(grid: Grid, x: number, y: number) {
    this.lastEcho = -Infinity;
    this.body.enterRoom(grid, x, y);
    this.place(x, y);
  }

  /** A duel round reset: alive again at the spawn point. */
  respawn(grid: Grid, x: number, y: number) {
    this.lastEcho = -Infinity;
    this.body.respawn(grid, x, y);
    this.place(x, y);
  }

  /** The hit juice, for a hit that landed outside this body's own step (a
   * guest learning of the host's hit, whose replay runs silently). */
  cueHurt() {
    this.hooks.onHurt?.();
  }

  buffer(input: InputState) {
    this.body.buffer(input);
  }

  step(dt: number) {
    this.body.step(dt);
  }

  private squash(sx: number, sy: number, ms: number) {
    this.scene.tweens.killTweensOf(this.sprite);
    this.sprite.setScale(this.baseScale * sx, this.baseScale * sy);
    this.scene.tweens.add({
      duration: ms,
      ease: "Back.easeOut",
      scaleX: this.baseScale,
      scaleY: this.baseScale,
      targets: this.sprite,
    });

    if (sy < 1) {
      landPuff(this.scene, this.sprite.x, this.body.y);
    }
  }

  private playClip(clip: string, loop: boolean) {
    this.sprite.play(this.clipKey(clip), loop);
    const ms = clipGameMs(this.hero, clip);
    const authored = this.sprite.anims.currentAnim?.duration ?? 0;
    this.sprite.anims.timeScale = ms !== null && ms > 0 && authored > 0 ? authored / ms : 1;
  }

  private clipKey(clip: string) {
    return kitClipKey(this.scene, this.hero.name, clip);
  }

  private selectClip(s: ClipState) {
    if (s.dead || s.downed) {
      if (this.sprite.anims.currentAnim?.key !== `${this.name}:death`) {
        this.playClip("death", false);
      }

      this.swingClip = null;

      return;
    }

    if (s.specialActive || s.attackStep > 0) {
      this.selectActionClip(s);

      return;
    }

    this.lastSwing = -1;
    this.lastSpecial = -1;

    if (this.swingRecovering(s)) {
      return;
    }

    this.swingClip = null;
    this.playClip(this.locomotionClip(s), true);

    if (s.diving) {
      this.holdBlade();
    }
  }

  private holdBlade() {
    const { anims } = this.sprite;
    const frame = anims.currentAnim?.frames[Math.floor((anims.currentAnim.frames.length - 1) / 2)];

    if (frame && anims.currentFrame !== frame) {
      anims.setCurrentFrame(frame);
    }
  }

  private selectActionClip(s: ClipState) {
    const { kit } = this.hero;

    if (s.specialActive) {
      if (s.specialId !== this.lastSpecial) {
        this.playClip(kit.special.clip, false);
        this.lastSpecial = s.specialId;
      }

      this.swingClip = null;

      return;
    }

    const clip = kit.swings[s.attackStep - 1]?.clip ?? "idle";

    if (s.swingId !== this.lastSwing) {
      this.playClip(clip, false);
      this.lastSwing = s.swingId;
      this.swingClip = clip;
    }
  }

  private swingRecovering(s: ClipState) {
    return (
      this.swingClip !== null &&
      this.sprite.anims.isPlaying &&
      this.sprite.anims.currentAnim?.key === this.clipKey(this.swingClip) &&
      !s.hurting &&
      !s.dashing &&
      s.grounded &&
      Math.abs(s.vx) < 20 &&
      s.vy > -20
    );
  }

  private locomotionClip(s: ClipState) {
    if (s.hurting) {
      return "hurt";
    }

    if (s.dashing) {
      return this.hero.kit.dashClip;
    }

    if (s.diving) {
      return this.hero.kit.swings.at(-1)?.clip ?? "fall";
    }

    if (s.grounded) {
      return Math.abs(s.vx) > 12 ? "run" : "idle";
    }

    return s.vy < -10 ? "jump" : "fall";
  }

  render(alpha = 1, dx = 0, dy = 0) {
    const b = this.body;
    this.renderAt(interp(b.prevX, b.x, alpha) + dx, interp(b.prevY, b.y, alpha) + dy);
  }

  /** Draw the body's current state at (x, y): a body drawn from its own timeline. */
  renderAt(x: number, y: number) {
    const b = this.body;
    this.selectClip(b);
    this.sprite.setFlipX(b.facing < 0);
    this.trail(x, y, b.dashing, b.diving);
    this.place(x, y);

    this.dress(b);
    this.runTrail(b);
  }

  private trail(x: number, y: number, dashing: boolean, diving: boolean) {
    if (dashing || diving) {
      ribbon(this.scene, this.drawn.x, this.drawn.y - 11, x, y - 11, this.hero.color);
    }

    if (diving) {
      diveTrail(this.scene, x, y, this.hero.color);
      this.sprite.setRotation(this.sprite.flipX ? -0.5 : 0.5);
    } else {
      this.sprite.setRotation(0);
    }

    this.echo(dashing || diving);
  }

  private echo(on: boolean) {
    if (!on) {
      this.lastEcho = -Infinity;

      return;
    }

    const { now } = this.scene.time;

    if (now - this.lastEcho < 40) {
      return;
    }

    this.lastEcho = now;
    afterImage(this.scene, this.sprite, this.hero.color);
  }

  private runTrail(b: PlayerBody) {
    if (!b.grounded || b.dashing || b.hurting || Math.abs(b.vx) < 70) {
      return;
    }

    const { now } = this.scene.time;

    if (now - this.lastRunDust < 80) {
      return;
    }

    this.lastRunDust = now;
    smoke(
      this.scene,
      this.sprite.x - b.facing * 5,
      b.y - 1,
      -b.facing * (10 + Math.random() * 10),
      -6 - Math.random() * 5,
      8,
    );
  }

  destroy() {
    this.scene.tweens.killTweensOf(this.sprite);
    this.rim.destroy();
    this.arrow.destroy();
    this.sprite.destroy();
  }

  applyPose(p: PlayerPose) {
    const b = this.body;
    b.x = p.x;
    b.y = p.y;
    b.vx = p.vx;
    b.vy = p.vy;
    b.facing = p.facing;
    b.grounded = p.grounded;
    b.dead = p.dead;
    b.downed = p.downed;
    b.diving = p.diving;
    b.iframes = p.iframes;
    this.selectClip(p);
    this.sprite.setFlipX(p.facing < 0);
    this.trail(p.x, p.y, p.dashing, p.diving);
    this.place(p.x, p.y);

    this.dress(p);
  }

  private dress({ dead, downed, iframes }: { dead: boolean; downed: boolean; iframes: number }) {
    const pale =
      this.standing === "partner" ? COLORS.partner : mix(this.hero.color, 0xff_ff_ff, RIM_PALE);

    const cloth = this.twin ? TWIN_TINT : 0xff_ff_ff;

    if (flickers(iframes, dead, this.scene.time.now)) {
      this.sprite.setTint(REDUCED_MOTION.matches ? HURT_TINT : pale);
      this.sprite.setTintMode(REDUCED_MOTION.matches ? TintModes.MULTIPLY : TintModes.FILL);
    } else {
      this.sprite.setTint(downed ? DOWNED_TINT : cloth).setTintMode(TintModes.MULTIPLY);
    }

    this.rim.update(pale, downed ? 0 : 1);
    this.arrow
      .setVisible(this.standing === "own" && !dead && !downed && this.sprite.visible)
      .setPosition(this.sprite.x, Math.round(this.drawn.y) - ARROW_UP);
  }

  /** Whose hero this is, once two are about; `twin`: both are the same one. */
  stand(standing: Standing, twin: boolean) {
    this.standing = standing;
    this.twin = twin && standing === "partner";
  }

  /** How heavy the swing of a step sounds: 1 is a plain cut, less is deeper. */
  heft(step: number) {
    const last = step === this.hero.kit.swings.length;

    return HEFT[this.name] * (last ? 0.74 : 1 - (step - 1) * 0.05);
  }

  /** The last blow: this body alone stands clear of the dark, then comes apart into light. */
  fall() {
    this.sprite.setDepth(FALLEN_DEPTH);
    lastLight(this.scene, this.drawn.x, this.drawn.y, this.hero.color);
    this.scene.tweens.add({
      alpha: 0,
      delay: 620,
      duration: 520,
      ease: "Quad.easeIn",
      targets: this.sprite,
    });
  }

  private place(x: number, y: number) {
    this.drawn.x = x;
    this.drawn.y = y;
    this.sprite.setPosition(Math.round(x), Math.round(y));
  }
}
