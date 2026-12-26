import type Phaser from "phaser";
import { BlendModes, TintModes } from "phaser";

import { sfx } from "../audio/sfx.ts";
import { mix } from "../data/biomes.ts";
import type { Blow, Warning } from "../audio/sfx.ts";
import { interp } from "../config.ts";
import { showActorPose } from "../data/actor-animation.ts";
import { enemyPose } from "../data/actor-presentation.ts";
import type { EnemyAction } from "../data/actor-presentation.ts";
import { LIT_FUSE } from "../data/enemies.ts";
import type { Behavior, EnemyKind } from "../data/enemies.ts";
import type { EnemyPose } from "../net/snapshot.ts";
import { ensureFoe, foeOrigin } from "../render/foes.ts";
import { ensureLantern, ensureShield, LANTERN_ORIGIN_Y } from "../render/lantern.ts";
import { afterImage, aimDot, ensureGlow, sparkle, tell } from "../sys/fx.ts";
import type { Grid } from "../sys/grid.ts";
import { EnemyBody, PLUNGE_RISE } from "./enemy-body.ts";
import type { EnemyState } from "./enemy-body.ts";
import { Rim } from "./rim.ts";

const TELL = 0xff_4d_6d;
const PLAIN = 0xff_ff_ff;
const DAZED = 0xff_d1_5c;
const RUN_MS = 460;
const SHIELD_X = 13;
const SHIELD_UP = 17;
const STRUCK = 9.5;
const WINDING = 9.2;
const AIM_STEP = 13;

const STRIKING: ReadonlySet<EnemyState> = new Set([
  "attack",
  "brace",
  "charge",
  "plunge",
  "raise",
  "windup",
]);

const VOICES = {
  archer: "bow",
  bomber: "fuse",
  charger: "spear",
  flyer: "flame",
  melee: "blade",
  rival: "shade",
  storm: "storm",
} satisfies Record<Behavior, Warning>;

const BLOWS = {
  archer: null,
  bomber: null,
  charger: "rush",
  flyer: "swoop",
  melee: "swing",
  rival: "swing",
  storm: null,
} satisfies Record<Behavior, Blow | null>;

let layer = 0;

const nextDepth = () => {
  layer = (layer + 1) % 90;

  return 8 + layer * 0.01;
};

export class Enemy {
  private readonly depth: number;
  readonly body: EnemyBody;
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly rim: Rim;
  private readonly glow: Phaser.GameObjects.Image | null;
  private readonly shield: Phaser.GameObjects.Image | null;
  baseTint = PLAIN;

  private get coat() {
    return mix(this.baseTint, PLAIN, 0.62);
  }
  private readonly mark: Phaser.GameObjects.Graphics | null;
  private landing = 0;
  private lastEcho = 0;
  private flashing = false;
  private posed = false;
  private was: EnemyState = "spawn";

  constructor(scene: Phaser.Scene, grid: Grid, kind: EnemyKind, x: number, y: number) {
    this.body = new EnemyBody(kind, grid, x, y);
    ensureLantern(scene);
    ensureShield(scene);
    ensureGlow(scene);
    ensureFoe(scene, kind.name);
    this.depth = nextDepth();
    this.sprite = scene.add
      .sprite(x, y, kind.name)
      .setOrigin(0.5, foeOrigin(kind.name) ?? LANTERN_ORIGIN_Y)
      .setDepth(this.depth);
    this.rim = new Rim(this.sprite);
    this.glow =
      kind.behavior === "flyer"
        ? scene.add
            .image(x, y, "fx-glow")
            .setBlendMode(BlendModes.ADD)
            .setTint(kind.rim)
            .setDepth(7)
        : null;
    this.mark = kind.behavior === "rival" ? scene.add.graphics().setDepth(9) : null;
    this.shield =
      kind.guard === undefined
        ? null
        : scene.add.image(x, y, "foe-shield").setDepth(this.depth + 0.004);
  }

  private get explosive() {
    return this.body.kind.behavior === "bomber";
  }

  private play(moving: boolean) {
    if (this.posed) {
      this.sprite.anims.resume();
      this.posed = false;
    }

    const key = `${this.body.kind.name}:${moving ? "run" : "idle"}`;

    if (this.sprite.anims.currentAnim?.key === key) {
      return;
    }

    this.sprite.play(key, true);
    const authored = this.sprite.anims.currentAnim?.duration ?? 0;
    this.sprite.anims.timeScale = moving && authored > 0 ? authored / RUN_MS : 1;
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

  private markLanding(state: EnemyState, elapsed: number, x: number, y: number) {
    const { mark } = this;

    if (!mark) {
      return;
    }

    mark.clear();

    if (state !== "plunge") {
      this.landing = 0;

      return;
    }

    if (this.landing === 0) {
      this.landing = y + PLUNGE_RISE;
    }

    const at = Math.round(x);
    const wide = Math.round((this.body.kind.blastR ?? 46) * (1 - 0.45 * Math.min(1, elapsed * 3)));
    const lit = Math.floor(elapsed * 14) % 2 === 0;
    mark.fillStyle(TELL, lit ? 0.9 : 0.55);
    mark
      .fillRect(at - wide, this.landing - 2, 8, 2)
      .fillRect(at + wide - 8, this.landing - 2, 8, 2);
    mark.fillRect(at - 6, this.landing - 1, 12, 1);

    for (let i = 0; i < 4; i += 1) {
      const up = this.landing - 12 - i * 11 + ((elapsed * 60) % 11);
      mark
        .fillRect(at - 3, up, 2, 2)
        .fillRect(at + 1, up, 2, 2)
        .fillRect(at - 1, up + 2, 2, 2);
    }
  }

  private warn(state: EnemyState, x: number, y: number) {
    const blow = BLOWS[this.body.kind.behavior];
    const view = this.sprite.scene.cameras.main.worldView;
    const seen = view.contains(x, y);
    const below = state === "raise" && x > view.left && x < view.right;

    if (blow && seen && this.was !== state) {
      if (state === "attack") {
        sfx.blow(blow);
      } else if (state === "charge" || state === "plunge") {
        sfx.blow(blow === "swoop" ? "swoop" : "rush");
      }
    }

    if ((state === "windup" || state === "brace" || state === "raise") && this.was !== state) {
      tell(this.sprite.scene, x, y - (this.body.kind.tall ?? this.body.kind.h) - 8, TELL);

      if (seen || below) {
        const voice = this.body.kind.guard === undefined ? VOICES[this.body.kind.behavior] : "iron";
        sfx.warn(voice, (x - view.centerX) / (view.width / 2));
      }
    }

    this.was = state;
  }

  private light(state: EnemyState, elapsed: number) {
    if (this.explosive && state === "dead" && elapsed < LIT_FUSE) {
      this.rim.update(Math.floor(elapsed * 18) % 2 === 0 ? PLAIN : this.body.kind.rim, 1);
    } else if (state === "dead" || state === "spawn") {
      this.rim.update(this.body.kind.rim, 0);
    } else if (state === "stagger") {
      this.rim.update(DAZED, Math.floor(elapsed * 10) % 2 === 0 ? 1 : 0.4);
    } else if (STRIKING.has(state)) {
      this.rim.update(TELL, 1);
    } else {
      const elite = this.baseTint !== PLAIN;
      this.rim.update(elite ? this.baseTint : this.body.kind.rim, elite ? 0.95 : 0.8);
    }
  }

  private dress(state: EnemyState, elapsed: number) {
    const { sprite, glow } = this;
    const { scene, x, y, visible } = sprite;
    const now = scene.time.now / 1000;

    if (glow) {
      const hot = state === "windup" || state === "charge";
      const dim = state === "dead" ? Math.max(0, 1 - elapsed * 4) : 1;
      glow
        .setPosition(x, y - 11)
        .setScale((hot ? 2 : 1.35) + Math.sin(now * 9 + x) * 0.08)
        .setAlpha((hot ? 1 : 0.62) * dim * sprite.alpha)
        .setVisible(visible);
      const lean = state === "charge" ? 0.5 : Math.sin(now * 2.6 + x * 0.02) * 0.12;
      sprite.setRotation(sprite.flipX ? -lean : lean);
    }

    this.holdShield(state, elapsed, now);

    if (state === "stagger" && visible && Math.random() < 0.2) {
      sparkle(
        scene,
        x + (Math.random() - 0.5) * 16,
        y - (this.body.kind.tall ?? this.body.kind.h) - 8,
        DAZED,
        1,
      );
    }

    if (this.body.kind.behavior === "rival") {
      this.haunt(state, now);
    }
  }

  private holdShield(state: EnemyState, elapsed: number, now: number) {
    const { shield, sprite } = this;

    if (!shield) {
      return;
    }

    const { visible, x, y } = sprite;
    const up = state !== "stagger" && state !== "dead" && state !== "attack";
    const drawn = state === "recover" ? 7 : SHIELD_X;
    const side = sprite.flipX ? -1 : 1;
    const lift = state === "windup" ? 2 : 0;
    shield
      .setPosition(x + side * drawn, y - SHIELD_UP - lift + Math.round(Math.sin(now * 6) * 0.6))
      .setFlipX(sprite.flipX)
      .setAlpha(state === "spawn" ? Math.min(1, elapsed * 3) : sprite.alpha)
      .setVisible(visible && up);
  }

  private haunt(state: EnemyState, now: number) {
    const quick = state === "charge" || state === "plunge";

    if (this.sprite.visible && now - this.lastEcho > (quick ? 0.035 : 0.16) && state !== "dead") {
      this.lastEcho = now;
      afterImage(this.sprite.scene, this.sprite, this.body.kind.rim);
    }
  }

  private showAim(state: EnemyState, elapsed: number, to: { x: number; y: number }) {
    if (this.body.kind.behavior !== "flyer" || state !== "windup" || !this.sprite.visible) {
      return;
    }

    const { x, y, scene } = this.sprite;
    const dx = to.x - x;
    const dy = to.y - 12 - (y - 10);
    const far = Math.hypot(dx, dy);
    const k = Math.min(1, elapsed / (this.body.kind.windup ?? 0.5));
    const n = Math.floor((far * k) / AIM_STEP);

    if (Math.floor(elapsed * 60) % 3 === 0) {
      for (let i = 1; i <= n; i += 1) {
        const at = (i * AIM_STEP) / Math.max(1, far);
        aimDot(scene, x + dx * at, y - 10 + dy * at, TELL);
      }
    }
  }

  render(alpha = 1) {
    const b = this.body;
    this.warn(b.state, b.x, b.y);
    this.markLanding(b.state, b.stateT, b.x, b.y);

    if (!this.applyAction(this.action())) {
      this.play(Math.abs(b.vx) > 10);
    }

    this.sprite.setFlipX(b.facing < 0);
    this.sprite.setPosition(
      Math.round(interp(b.prevX, b.x, alpha)),
      Math.round(interp(b.prevY, b.y, alpha)),
    );
    this.dress(b.state, b.stateT);
    this.light(b.state, b.stateT);

    if (b.aim) {
      this.showAim(b.state, b.stateT, { x: b.aim.x, y: b.aim.y + 4 });
    }

    const flash = b.hitFlash > 0;
    this.lift(flash);

    if (flash && !this.flashing) {
      this.sprite.setTint(0xff_ff_ff).setTintMode(TintModes.FILL);
      this.flashing = true;
    } else if (!flash && this.flashing) {
      this.sprite.setTint(this.coat).setTintMode(TintModes.MULTIPLY);
      this.flashing = false;
    }
  }

  private lift(struck: boolean) {
    const calm = STRIKING.has(this.was) ? WINDING + this.depth * 0.01 : this.depth;
    this.sprite.setDepth(struck ? STRUCK : calm);
    this.shield?.setDepth((struck ? STRUCK : calm) + 0.004);
  }

  /** A guest has no aim on the wire: the swoop goes for whoever it is facing. */
  aimAt(p: EnemyPose, to: { x: number; y: number }) {
    this.showAim(p.state, p.elapsed, to);
  }

  /** Elite affix recolour (a guest learns it from the cast). */
  setBaseTint(tint: number) {
    if (tint === this.baseTint) {
      return;
    }

    this.baseTint = tint;

    if (!this.flashing) {
      this.sprite.setTint(this.coat).setTintMode(TintModes.MULTIPLY);
    }
  }

  applyPose(p: EnemyPose) {
    this.warn(p.state, p.x, p.y);
    this.markLanding(p.state, p.elapsed, p.x, p.y);

    if (!this.applyAction({ elapsed: p.elapsed, state: p.state })) {
      this.play(p.moving);
    }

    this.sprite.setFlipX(p.flip);
    this.sprite.setPosition(Math.round(p.x), Math.round(p.y));
    this.dress(p.state, p.elapsed);
    this.light(p.state, p.elapsed);

    this.lift(p.flash);

    if (p.flash && !this.flashing) {
      this.sprite.setTint(0xff_ff_ff).setTintMode(TintModes.FILL);
      this.flashing = true;
    } else if (!p.flash && this.flashing) {
      this.sprite.setTint(this.coat).setTintMode(TintModes.MULTIPLY);
      this.flashing = false;
    }
  }

  destroy() {
    this.glow?.destroy();
    this.shield?.destroy();
    this.mark?.destroy();
    this.rim.destroy();
    this.sprite.destroy();
  }
}
