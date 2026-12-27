import { STEP, TILE } from "../config.ts";
import type { HeroKit } from "../data/heroes.ts";
import type { Grid } from "../sys/grid.ts";
import { footing } from "../sys/nav.ts";
import { specialReadiness } from "../data/special-readiness.ts";
import type { SpecialReadiness } from "../data/special-readiness.ts";

const MAX_RUN = 236;
const RUN_ACCEL = 2100;
const TURN_ACCEL = 4200;
const GROUND_DECEL = 3400;
const AIR_ACCEL = 1550;
const AIR_DECEL = 1050;

const JUMP_V = 252;
const GRAVITY = 1005;
const FALL_CAP = 372;
const JUMP_LIFT = 0.13;
const WALL_LIFT = 0.07;
const AIR_LIFT = 0.08;
const TAP_LIFT = 0.06;
const JUMP_CUT = 0.2;
const COYOTE = 0.1;
const CALLING = 0.3;
const JUMP_BUFFER = 0.11;

const WALL_SLIDE_MAX = 62;
const WALL_JUMP_VX = 168;
const WALL_LOCK = 0.16;

const DASH_SPEED = 500;
export const DASH_DUR = 0.15;
const DASH_CD = 0.45;

/** Seconds a dash cannot be hurt. */
export const DASH_IFRAMES = 0.18;

const DASH_BUFFER = 0.1;
const STOMP_BOUNCE = 269;

const LAND_MIN = 130;
const SOLE = 2;

const ATTACK_BUFFER = 0.12;
const ATTACK_END_CD = 0.08;
const ATTACK_MOVE_MULT = 0.78;
const PLANTED = 0.24;
const CARRY = 0.72;
const COMBO_GRACE = 0.32;
const COMBO_CANCEL_FRAC = 0.5;
const SPECIAL_BUFFER = 0.32;
const WALL_COYOTE = 0.08;

const HURT_IFRAMES = 0.9;
const HURT_STUN = 0.24;
const HURT_KB = 150;
const HURT_POP = 108;

const HW = 6;
const BODY_H = 21;
const EPS = 0.0001;
const CORNER = 2;
const HEAD_NUDGE = 5;
const LEDGE_SNAP = 6;

const PAD_V = 529;
const DIVE_HANG = 0.09;
const DIVE_SPEED = 620;
const DIVE_LOCK = 0.3;
const DIVE_MIN = 16;
const DIVE_SHALLOW = 46;
const DIVE_FULL = 150;
const DIVE_POP = 206;
const DIVE_REACH = 13;
const SPIKE_POP = 386;
const SPIKE_WIDE = 96;
const SPIKE_AIR = 0.75;
const SPIKE_STUN = 0.6;
const SPIKE_OVER = 0.33;
const SPIKE_IFRAMES = 1.3;
const KNEEL_STILL = 20;

export const HIT_BACK = 8;
export const HIT_UP = 34;
export const HIT_DOWN = 6;

export const PLAYER_HALF_W = HW;
export const PLAYER_BODY_H = BODY_H;

const approach = (cur: number, target: number, maxDelta: number) =>
  cur < target ? Math.min(cur + maxDelta, target) : Math.max(cur - maxDelta, target);

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

export interface BodyInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  dashPressed: boolean;
  attackPressed: boolean;
  specialPressed: boolean;
}

export interface BodyEvents {
  onJump?: () => void;
  onWallJump?: (side: number) => void;
  onAirJump?: () => void;
  onLand?: (impact: number) => void;
  onPad?: () => void;
  /** Let go of a ledge to fall through it. */
  onDrop?: () => void;
  onDive?: () => void;
  onSlam?: (power: number) => void;
  onDash?: () => void;
  onSwing?: (step: number) => void;
  onSpecial?: (kind: string) => void;
  /** The moment a special lands its blow, a beat after the press. */
  onRelease?: () => void;
  onHurt?: () => void;
  onSquash?: (sx: number, sy: number, ms: number) => void;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type AttackBox = Rect & { dmg: number; kb: number };

export type PlayerShot = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
};

export type BodyEdge =
  | { kind: "hurt"; dir: number }
  | { kind: "bounce" }
  | { kind: "down"; x: number; y: number }
  | { kind: "revive" }
  | { kind: "dead" }
  | { kind: "spawn"; x: number; y: number };

export class PlayerBody {
  x: number;
  y: number;
  prevX = 0;
  prevY = 0;
  /** Bumps on every jump that is not motion (room entry, respawn, restore): a viewer starts its trail afresh. */
  warps = 0;
  vx = 0;
  vy = 0;
  facing: 1 | -1 = 1;
  grounded = false;
  wallDir: -1 | 0 | 1 = 0;
  iframes = 0;
  dead = false;
  downed = false;

  attackStep = 0;
  swingId = 0;
  specialId = 0;
  specialActive = false;
  pendingShot: PlayerShot | null = null;
  pendingHeal = 0;
  /** A dive just landed, 0..1 by how far it fell: whoever holds authority deals the shockwave. */
  pendingSlam: number | null = null;
  /** Landed on spikes with nothing to save it: whoever holds authority takes the heart. */
  pendingPrick = false;
  private toss = 0;
  /** Seconds spent holding down on firm ground: how an offering at the shrine is taken. */
  kneel = 0;
  /** Falling blade first: down and attack in the air. */
  diving = false;
  /** Jumps to be had in the air, and how many are left of them. */
  airJumps = 1;
  private jumpsLeft = 1;
  /** Counts the jumps made in the air, for a viewer to show each one once. */
  leaps = 0;
  journal: BodyEdge[] | null = null;

  private attackTime = 0;
  private attackBuf = 0;
  private attackCd = 0;
  private comboQueued = false;
  private comboStage = 0;
  private comboGrace = 0;

  private specialBuf = 0;
  private specialCd = 0;
  private specialElapsed = 0;
  private specialDur = 0;
  private specialFired = false;

  private hurtStun = 0;
  private airDash = true;
  private jumping = false;
  private lift = 0;
  private risen = 0;
  private coyote = 0;
  private jumpBuf = 0;
  private dashBuf = 0;
  private dashTime = 0;
  private dashCd = 0;
  private wallLock = 0;
  private wallAgo = 0;
  private wallWas: -1 | 0 | 1 = 0;
  private dashDirX = 1;
  private dashDirY = 0;
  private landVy = 0;
  private diveT = 0;
  private diveY = 0;
  private slamLock = 0;
  private dropShut = false;

  private hLeft = false;
  private hRight = false;
  private hUp = false;
  private hDown = false;
  private jumpHeld = false;

  /** Exact authority state; excludes grid, kit and presentation callbacks. */
  checkpoint() {
    return {
      airDash: this.airDash,
      attackBuf: this.attackBuf,
      attackCd: this.attackCd,
      attackStep: this.attackStep,
      attackTime: this.attackTime,
      comboGrace: this.comboGrace,
      comboQueued: this.comboQueued,
      comboStage: this.comboStage,
      coyote: this.coyote,
      dashBuf: this.dashBuf,
      dashCd: this.dashCd,
      dashDirX: this.dashDirX,
      dashDirY: this.dashDirY,
      dashTime: this.dashTime,
      dead: this.dead,
      diveT: this.diveT,
      diveY: this.diveY,
      diving: this.diving,
      downed: this.downed,
      dropShut: this.dropShut,
      facing: this.facing,
      grounded: this.grounded,
      hDown: this.hDown,
      hLeft: this.hLeft,
      hRight: this.hRight,
      hUp: this.hUp,
      hurtStun: this.hurtStun,
      iframes: this.iframes,
      jumpBuf: this.jumpBuf,
      jumpHeld: this.jumpHeld,
      jumpsLeft: this.jumpsLeft,
      jumping: this.jumping,
      landVy: this.landVy,
      leaps: this.leaps,
      lift: this.lift,
      pendingHeal: this.pendingHeal,
      pendingPrick: this.pendingPrick,
      pendingShot: structuredClone(this.pendingShot),
      pendingSlam: this.pendingSlam,
      prevX: this.prevX,
      prevY: this.prevY,
      risen: this.risen,
      slamLock: this.slamLock,
      specialActive: this.specialActive,
      specialBuf: this.specialBuf,
      specialCd: this.specialCd,
      specialDur: this.specialDur,
      specialElapsed: this.specialElapsed,
      specialFired: this.specialFired,
      specialId: this.specialId,
      swingId: this.swingId,
      toss: this.toss,
      vx: this.vx,
      vy: this.vy,
      wallDir: this.wallDir,
      wallAgo: this.wallAgo,
      wallLock: this.wallLock,
      wallWas: this.wallWas,
      x: this.x,
      y: this.y,
    };
  }

  /** Restore without simulating, emitting effects or refreshing cooldowns. */
  restore(state: PlayerBodyCheckpoint) {
    this.warps += 1;
    this.x = state.x;
    this.y = state.y;
    this.prevX = state.prevX;
    this.prevY = state.prevY;
    this.vx = state.vx;
    this.vy = state.vy;
    this.facing = state.facing;
    this.grounded = state.grounded;
    this.wallDir = state.wallDir;
    this.iframes = state.iframes;
    this.dead = state.dead;
    this.downed = state.downed;
    this.attackStep = state.attackStep;
    this.swingId = state.swingId;
    this.specialId = state.specialId;
    this.specialActive = state.specialActive;
    this.pendingShot = structuredClone(state.pendingShot);
    this.pendingHeal = state.pendingHeal;
    this.pendingSlam = state.pendingSlam;
    this.pendingPrick = state.pendingPrick;
    this.toss = state.toss;
    this.diving = state.diving;
    this.diveT = state.diveT;
    this.diveY = state.diveY;
    this.slamLock = state.slamLock;
    this.dropShut = state.dropShut;
    this.attackTime = state.attackTime;
    this.attackBuf = state.attackBuf;
    this.attackCd = state.attackCd;
    this.comboQueued = state.comboQueued;
    this.comboStage = state.comboStage;
    this.comboGrace = state.comboGrace;
    this.specialBuf = state.specialBuf;
    this.specialCd = state.specialCd;
    this.specialElapsed = state.specialElapsed;
    this.specialDur = state.specialDur;
    this.specialFired = state.specialFired;
    this.hurtStun = state.hurtStun;
    this.airDash = state.airDash;
    this.jumping = state.jumping;
    this.jumpsLeft = state.jumpsLeft;
    this.leaps = state.leaps;
    this.lift = state.lift;
    this.risen = state.risen;
    this.coyote = state.coyote;
    this.jumpBuf = state.jumpBuf;
    this.dashBuf = state.dashBuf;
    this.dashTime = state.dashTime;
    this.dashCd = state.dashCd;
    this.wallLock = state.wallLock;
    this.wallAgo = state.wallAgo;
    this.wallWas = state.wallWas;
    this.dashDirX = state.dashDirX;
    this.dashDirY = state.dashDirY;
    this.landVy = state.landVy;
    this.hLeft = state.hLeft;
    this.hRight = state.hRight;
    this.hUp = state.hUp;
    this.hDown = state.hDown;
    this.jumpHeld = state.jumpHeld;
  }

  /** Drop queued/held input; active actions and their deadlines keep running. */
  clearInput() {
    this.hLeft = false;
    this.hRight = false;
    this.hUp = false;
    this.hDown = false;
    this.jumpHeld = false;
    this.comboQueued = false;
    this.jumpBuf = 0;
    this.dashBuf = 0;
    this.attackBuf = 0;
    this.specialBuf = 0;
  }

  private grid: Grid;
  private readonly kit: HeroKit;
  private ev: BodyEvents;

  constructor(grid: Grid, x: number, y: number, kit: HeroKit, ev: BodyEvents = {}) {
    this.grid = grid;
    this.kit = kit;
    this.ev = ev;
    this.x = x;
    this.y = y;
  }

  get dashing() {
    return this.dashTime > 0;
  }
  get dashReady() {
    return this.dashCd <= 0 && this.dashTime <= 0 && (this.grounded || this.airDash);
  }
  get hurting() {
    return this.hurtStun > 0;
  }
  get specialCdFrac() {
    const { cd } = this.kit.special;

    return cd > 0 ? clamp(this.specialCd / cd, 0, 1) : 0;
  }

  get specialCooldown() {
    return this.kit.special.cd;
  }

  get specialReadiness() {
    return specialReadiness({
      dashTime: this.dashTime,
      dead: this.dead,
      downed: this.downed,
      hurtStun: this.hurtStun,
      specialActive: this.specialActive,
      specialCd: this.specialCd,
      striking: this.striking,
    }) satisfies SpecialReadiness;
  }

  buffer(input: BodyInput) {
    this.hLeft = input.left;
    this.hRight = input.right;
    this.hUp = input.up;
    this.hDown = input.down;
    this.jumpHeld = input.jumpHeld;

    if (input.jumpPressed) {
      this.jumpBuf = JUMP_BUFFER;
    }

    if (input.dashPressed) {
      this.dashBuf = DASH_BUFFER;
    }

    if (input.attackPressed) {
      this.attackBuf = ATTACK_BUFFER;
    }

    if (input.specialPressed) {
      this.specialBuf = SPECIAL_BUFFER;
    }
  }

  bounce() {
    this.pogo();
    this.journal?.push({ kind: "bounce" });
  }

  private pogo() {
    if (this.diving) {
      this.crash();
    }

    this.vy = this.diving ? -DIVE_POP : -STOMP_BOUNCE;
    this.jumping = false;
    this.grounded = false;
    this.airDash = true;
    this.jumpsLeft = this.airJumps;
    this.diving = false;
  }

  enterRoom(grid: Grid, x: number, y: number) {
    this.warps += 1;
    this.grid = grid;
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.vx = 0;
    this.vy = 0;
    this.attackStep = 0;
    this.comboQueued = false;
    this.dashTime = 0;
    this.hurtStun = 0;
    this.iframes = 0;
    this.specialActive = false;
    this.downed = false;
    this.grounded = false;
    this.endDive();
  }

  applyHurt(dirX: number) {
    if (this.iframes > 0 || this.dead || this.downed) {
      return false;
    }

    const dir = Math.sign(dirX || this.facing);
    this.knockBack(dir);
    this.journal?.push({ dir, kind: "hurt" });
    this.ev.onHurt?.();

    return true;
  }

  private knockBack(dir: number) {
    this.iframes = HURT_IFRAMES;
    this.hurtStun = HURT_STUN;
    this.vx = dir * HURT_KB;
    this.vy = -HURT_POP;
    this.jumping = false;
    this.grounded = false;
    this.attackStep = 0;
    this.dashTime = 0;
    this.specialActive = false;
    this.endDive();
  }

  private endDive() {
    this.diving = false;
    this.slamLock = 0;
  }

  /** Walking into a wall it already touches. */
  get againstWall() {
    return (this.wallDir === 1 && this.hRight) || (this.wallDir === -1 && this.hLeft);
  }

  /** Sliding down a wall it holds on to. */
  get clinging() {
    return !this.grounded && this.vy > 0 && this.againstWall;
  }

  /** Kneeling in earnest, not a passing crouch. */
  get calling() {
    return this.kneel >= CALLING;
  }

  /** A hold already begun counts for nothing until the key has been let go. */
  forgetKneel() {
    this.kneel = -Infinity;
  }

  /** A duelist's fatal hit: the body stops where it fell until the round respawns it. */
  die() {
    this.dead = true;
    this.journal?.push({ kind: "dead" });
  }

  /** Back on its feet at a spawn point (versus round reset). */
  respawn(grid: Grid, x: number, y: number) {
    this.dead = false;
    this.enterRoom(grid, x, y);
    this.journal?.push({ kind: "spawn", x, y });
  }

  down() {
    this.crumple();
    this.clearSpikes();
    this.journal?.push({ kind: "down", x: this.x, y: this.y });
  }

  private clearSpikes() {
    let y = this.y - 2;

    while (y < this.grid.rows * TILE && !this.grid.solidInRect(this.x - 1, y, this.x + 1, y + 2)) {
      if (this.grid.spikesInRect(this.x - HW, y, this.x + HW, y + 4)) {
        const rim = footing(this.grid, { x: this.x, y: this.y }, HW, BODY_H);

        if (rim) {
          this.lieAt(rim.x, rim.y);
        }

        return;
      }

      y += 4;
    }
  }

  private lieAt(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.vy = 0;
    this.warps += 1;
  }

  private crumple() {
    this.downed = true;
    this.vx = 0;
    this.iframes = 0;
    this.hurtStun = 0;
    this.attackStep = 0;
    this.attackTime = 0;
    this.comboQueued = false;
    this.dashTime = 0;
    this.specialActive = false;
    this.jumping = false;
    this.pendingShot = null;
    this.pendingHeal = 0;
    this.pendingSlam = null;
    this.pendingPrick = false;
    this.endDive();
  }

  revive() {
    this.downed = false;
    this.iframes = HURT_IFRAMES;
    this.journal?.push({ kind: "revive" });
  }

  /** Re-apply an edge the host journaled. The host already decided it landed,
   * so the hurt skips the i-frame guard; nothing is journaled or emitted. */
  applyEdge(edge: BodyEdge) {
    switch (edge.kind) {
      case "hurt": {
        this.knockBack(Math.sign(edge.dir) || this.facing);
        break;
      }

      case "bounce": {
        this.pogo();
        break;
      }

      case "down": {
        this.crumple();

        if (Math.hypot(edge.x - this.x, edge.y - this.y) > 1) {
          this.lieAt(edge.x, edge.y);
        }

        break;
      }

      case "revive": {
        this.downed = false;
        this.iframes = HURT_IFRAMES;
        break;
      }

      case "dead": {
        this.dead = true;
        break;
      }

      case "spawn": {
        this.dead = false;
        this.enterRoom(this.grid, edge.x, edge.y);
        break;
      }

      default: {
        break;
      }
    }
  }

  /** A viewer's body never deals what it swings: the authority's copy does. */
  dropIntents() {
    this.pendingShot = null;
    this.pendingHeal = 0;
    this.pendingSlam = null;
    this.pendingPrick = false;
  }

  silently(run: () => void) {
    const { ev } = this;
    this.ev = {};
    run();
    this.ev = ev;
  }

  /** Move the sim by a reconciliation slice — prev too, so the render
   * interpolation doesn't smear the correction across a frame. */
  shift(dx: number, dy: number) {
    this.x += dx;
    this.y += dy;
    this.prevX += dx;
    this.prevY += dy;
    this.depenetrate();
  }

  private depenetrate() {
    if (!this.blocked(this.x, this.y)) {
      return;
    }

    const exits = [
      { x: Math.floor((this.x + HW) / TILE) * TILE - HW - EPS, y: this.y },
      { x: (Math.floor((this.x - HW) / TILE) + 1) * TILE + HW + EPS, y: this.y },
      { x: this.x, y: Math.floor((this.y - EPS) / TILE) * TILE },
      { x: this.x, y: (Math.floor((this.y - BODY_H) / TILE) + 1) * TILE + BODY_H + EPS },
    ]
      .filter((e) => !this.blocked(e.x, e.y))
      .toSorted(
        (a, b) =>
          Math.abs(a.x - this.x) +
          Math.abs(a.y - this.y) -
          Math.abs(b.x - this.x) -
          Math.abs(b.y - this.y),
      );

    const [exit] = exits;

    if (exit) {
      this.x = exit.x;
      this.y = exit.y;
    } else {
      this.surface();
    }
  }

  private surface() {
    let y = Math.min(Math.floor((this.y - EPS) / TILE), this.grid.rows) * TILE;

    while (y > 0 && this.blocked(this.x, y)) {
      y -= TILE;
    }

    this.x = clamp(this.x, TILE, (this.grid.cols - 1) * TILE);
    this.y = y;
    this.vy = 0;
  }

  attackBox() {
    if (this.diving) {
      return {
        bottom: this.y + 10,
        dmg: 1,
        kb: 90,
        left: this.x - DIVE_REACH,
        right: this.x + DIVE_REACH,
        top: this.y - BODY_H,
      };
    }

    if (this.attackStep === 0) {
      return null;
    }

    const s = this.kit.swings[this.attackStep - 1];

    if (!s || this.attackTime < s.a0 || this.attackTime > s.a1) {
      return null;
    }

    const left = this.facing > 0 ? this.x - HIT_BACK : this.x - s.reach;
    const right = this.facing > 0 ? this.x + s.reach : this.x + HIT_BACK;

    return {
      bottom: this.y + HIT_DOWN,
      dmg: s.dmg,
      kb: s.kb,
      left,
      right,
      top: this.y - HIT_UP,
    };
  }

  specialBox() {
    const sp = this.kit.special;

    if (!this.specialActive || sp.kind !== "aoe") {
      return null;
    }

    if (this.specialElapsed < sp.a0 || this.specialElapsed > sp.a1) {
      return null;
    }

    return {
      bottom: this.y + 4,
      dmg: sp.dmg,
      kb: sp.kb,
      left: this.x - sp.radius,
      right: this.x + sp.radius,
      top: this.y - BODY_H - sp.radius * 0.4,
    };
  }

  hurtBox() {
    return { bottom: this.y, left: this.x - HW, right: this.x + HW, top: this.y - BODY_H };
  }

  step(dt: number) {
    this.prevX = this.x;
    this.prevY = this.y;

    if (this.downed || this.dead) {
      this.stepDowned(dt);

      return;
    }

    this.dropShut &&= this.hDown;
    const busy = this.specialActive || this.diving || this.slamLock > 0;

    this.stepDiveTrigger();
    this.stepSpecialTrigger();
    this.stepAttack(dt, busy);
    this.stepSpecialProgress(dt);
    this.stepMovement(dt, this.attackStep > 0, busy);
    this.stepDash(this.specialActive || this.slamLock > 0);

    if (this.diving) {
      this.stepDive(dt);
    }

    const prevGrounded = this.grounded;
    this.moveX(this.vx * dt);
    this.moveY(this.vy * dt);
    this.updateContacts();

    this.touchDown(prevGrounded);
    this.stepTimers(dt);
  }

  private touchDown(prevGrounded: boolean) {
    if (this.grid.spikesInRect(this.x - HW + 2, this.y - 6, this.x + HW - 2, this.y)) {
      this.spiked();
    } else if (this.diving && this.grounded) {
      this.landDive();
    } else if (!prevGrounded && this.grounded && this.landVy > LAND_MIN) {
      this.ev.onSquash?.(1.3, 0.72, 150);
      this.ev.onLand?.(this.landVy);
    }

    if (prevGrounded && !this.grounded && this.dropping && this.vy >= 0 && this.dashTime <= 0) {
      this.ev.onDrop?.();
    }

    if (this.grounded && this.dashTime <= 0 && !this.hDown && this.grid.padUnder(this.x, this.y)) {
      this.spring();
    }
  }

  private lipOver(x: number) {
    let lift = 0;

    while (
      lift < SPIKE_WIDE * 2 &&
      this.grid.solidInRect(x - 1, this.y - lift - 4, x + 1, this.y - lift)
    ) {
      lift += TILE;
    }

    return lift;
  }

  private spiked() {
    const row = this.y - 4;
    let out = 0;

    for (let far = TILE / 2; out === 0 && far <= SPIKE_WIDE; far += TILE / 2) {
      for (const side of [this.facing, -this.facing]) {
        const at = this.x + side * far;

        if (out === 0 && !this.grid.spikesInRect(at - HW, row, at + HW, row + 4)) {
          out = side * far;
        }
      }
    }

    const lift = this.lipOver(this.x + out);
    const pop = Math.max(SPIKE_POP, Math.sqrt(2 * GRAVITY * (lift + 14)));
    this.toss = out === 0 ? 0 : (out + Math.sign(out) * HW) / SPIKE_AIR;
    this.vx = this.toss;
    this.hurtStun = lift === 0 ? SPIKE_STUN : pop / GRAVITY + SPIKE_OVER;

    if (this.iframes <= 0) {
      this.iframes = SPIKE_IFRAMES;
      this.attackStep = 0;
      this.pendingPrick = true;
      this.ev.onHurt?.();
    }

    this.dashTime = 0;
    this.endDive();
    this.vy = -pop;
    this.grounded = false;
    this.airDash = true;
    this.jumpsLeft = this.airJumps;
    this.jumping = false;
    this.ev.onSquash?.(0.8, 1.25, 200);
  }

  private spring() {
    this.vy = -PAD_V;
    this.jumpBuf = 0;
    this.grounded = false;
    this.airDash = true;
    this.jumpsLeft = this.airJumps;
    this.coyote = 0;
    this.jumping = false;
    this.ev.onSquash?.(0.8, 1.3, 220);
    this.ev.onPad?.();
  }

  private stepDiveTrigger() {
    if (
      this.diving ||
      this.grounded ||
      !this.hDown ||
      this.attackBuf <= 0 ||
      this.dashTime > 0 ||
      this.hurtStun > 0 ||
      this.specialActive ||
      this.coyote > 0
    ) {
      return;
    }

    this.diving = true;
    this.dropShut = true;
    this.diveT = 0;
    this.diveY = this.y;
    this.attackBuf = 0;
    this.attackStep = 0;
    this.comboQueued = false;
    this.swingId += 1;
    this.ev.onDive?.();
  }

  private stepDive(dt: number) {
    this.diveT += dt;
    this.jumping = false;

    if (this.diveT < DIVE_HANG) {
      this.vx *= 0.8;
      this.vy = -40;
      this.diveY = this.y;
    } else {
      this.vx = approach(this.vx, 0, 900 * dt);
      this.vy = DIVE_SPEED;
    }
  }

  private crash() {
    const fell = this.y - this.diveY;

    if (fell >= DIVE_MIN) {
      this.pendingSlam = clamp((fell - DIVE_SHALLOW) / (DIVE_FULL - DIVE_SHALLOW), 0, 1);
      this.ev.onSlam?.(this.pendingSlam);
    }
  }

  private landDive() {
    this.crash();
    this.diving = false;
    this.slamLock = DIVE_LOCK;
    this.vx = 0;
    this.ev.onSquash?.(1.45, 0.6, 200);
  }

  private stepDowned(dt: number) {
    this.jumpBuf = 0;
    this.dashBuf = 0;
    this.attackBuf = 0;
    this.specialBuf = 0;
    this.vx = approach(this.vx, 0, GROUND_DECEL * dt);

    if (!this.grounded) {
      this.vy = Math.min(this.vy + GRAVITY * dt, FALL_CAP);
    }

    this.moveX(this.vx * dt);
    this.moveY(this.vy * dt);
    this.updateContacts();
  }

  private stepSpecialTrigger() {
    if (
      this.specialBuf > 0 &&
      this.specialCd <= 0 &&
      !this.specialActive &&
      !this.striking &&
      this.dashTime <= 0 &&
      this.hurtStun <= 0 &&
      !this.diving
    ) {
      this.startSpecial();
      this.specialBuf = 0;
    }
  }

  /** A swing whose blade is still to come or still out: nothing cuts it short but a dash. */
  get striking() {
    const s = this.kit.swings[this.attackStep - 1];

    return s !== undefined && this.attackTime <= s.a1;
  }

  private get loose() {
    const s = this.kit.swings[this.attackStep - 1];

    return s !== undefined && this.attackTime >= Math.max(s.a1 + 0.05, s.dur * COMBO_CANCEL_FRAC);
  }

  private stepAttack(dt: number, busy: boolean) {
    if (
      !busy &&
      this.attackBuf > 0 &&
      this.attackCd <= 0 &&
      this.dashTime <= 0 &&
      this.hurtStun <= 0
    ) {
      if (this.attackStep === 0) {
        const chain =
          this.comboGrace > 0 && this.comboStage > 0 && this.comboStage < this.kit.swings.length;

        this.startSwing(chain ? this.comboStage + 1 : 1);
        this.attackBuf = 0;
      } else if (this.comboOpen()) {
        this.comboQueued = true;
        this.attackBuf = 0;
      }
    }

    if (this.attackStep > 0) {
      this.advanceSwing(dt);
    } else if (this.comboGrace > 0) {
      this.comboGrace -= dt;

      if (this.comboGrace <= 0) {
        this.comboStage = 0;
      }
    }
  }

  private advanceSwing(dt: number) {
    this.attackTime += dt;
    const cur = this.kit.swings[this.attackStep - 1];

    if (!cur) {
      return;
    }

    const walking = this.grounded && this.hLeft !== this.hRight;

    if (this.comboQueued && this.loose) {
      this.startSwing((this.attackStep % this.kit.swings.length) + 1);
      this.comboQueued = false;
    } else if (this.attackTime >= cur.dur || (walking && this.loose)) {
      this.attackStep = 0;
      this.attackTime = 0;
      this.attackCd = ATTACK_END_CD;
      this.comboQueued = false;
      this.comboGrace = COMBO_GRACE;
    }
  }

  private stepSpecialProgress(dt: number) {
    if (!this.specialActive) {
      return;
    }

    this.specialElapsed += dt;
    const sp = this.kit.special;

    if (sp.kind === "aoe" && !this.specialFired && this.specialElapsed >= sp.a0) {
      this.specialFired = true;
      this.ev.onRelease?.();
    }

    if (sp.kind === "projectile" && !this.specialFired && this.specialElapsed >= sp.fireAt) {
      this.pendingShot = {
        dmg: sp.dmg,
        vx: this.facing * sp.speed,
        vy: 0,
        x: this.x + this.facing * 10,
        y: this.y - 12,
      };
      this.specialFired = true;
      this.ev.onRelease?.();
    }

    if (this.specialElapsed >= this.specialDur) {
      this.specialActive = false;
    }
  }

  private stepMovement(dt: number, swinging: boolean, rooted: boolean) {
    if (this.dashTime > 0) {
      this.vx = this.dashDirX * DASH_SPEED;
      this.vy = this.dashDirY * DASH_SPEED;

      return;
    }

    this.applyRun(dt, swinging, rooted);

    if (this.jumpBuf > 0 && this.hurtStun <= 0 && !rooted) {
      this.tryJump();
    }

    this.jumping &&= this.vy < 0;

    if (this.jumping && !this.jumpHeld && this.risen >= TAP_LIFT) {
      this.vy *= JUMP_CUT;
      this.jumping = false;
    }

    if (this.jumping && this.risen < this.lift) {
      this.vy = -JUMP_V;
      this.risen += dt;
    } else if (!this.grounded) {
      this.applyGravity(dt);
    }
  }

  private leap(lift: number) {
    this.vy = -JUMP_V;
    this.lift = lift;
    this.risen = 0;
    this.jumping = true;
    this.jumpBuf = 0;
  }

  private get landing() {
    const under = this.y + this.vy * Math.max(0, this.jumpBuf - STEP);

    return (
      this.vy > 0 &&
      (this.grid.solidInRect(this.x - HW, this.y, this.x + HW, under) ||
        (!this.dropping && this.oneWayBetween(under)))
    );
  }

  private oneWayBetween(under: number) {
    for (let top = Math.ceil((this.y - EPS) / TILE) * TILE; top <= under; top += TILE) {
      if (this.oneWayUnderFeet(top)) {
        return true;
      }
    }

    return false;
  }

  private applyRun(dt: number, swinging: boolean, rooted: boolean) {
    const locked = this.wallLock > 0 || this.hurtStun > 0 || rooted;
    this.toss = this.grounded || this.hurtStun <= 0 ? 0 : this.toss;
    const dir = locked ? 0 : (this.hRight ? 1 : 0) - (this.hLeft ? 1 : 0);
    const drag = this.grounded ? PLANTED : ATTACK_MOVE_MULT;
    const speedMult = swinging ? drag : 1;

    if (dir !== 0) {
      if (!swinging) {
        this.facing = dir > 0 ? 1 : -1;
      }

      const turning = this.vx * dir < 0;
      const onFoot = turning ? TURN_ACCEL : RUN_ACCEL;
      this.vx = approach(
        this.vx,
        dir * MAX_RUN * speedMult,
        (this.grounded ? onFoot : AIR_ACCEL) * dt,
      );
    } else if (this.hurtStun > 0 && this.toss !== 0) {
      this.vx = this.toss;
    } else if (this.hurtStun <= 0) {
      this.vx = approach(this.vx, 0, (this.grounded ? GROUND_DECEL : AIR_DECEL) * dt);
    }
  }

  private tryJump() {
    if (this.grounded || this.coyote > 0) {
      this.leap(JUMP_LIFT);
      this.grounded = false;
      this.coyote = 0;
      this.ev.onSquash?.(0.9, 1.15, 130);
      this.ev.onJump?.();
    } else if (this.wallDir !== 0 || this.wallAgo > 0) {
      const side = this.wallDir === 0 ? this.wallWas : this.wallDir;
      this.leap(WALL_LIFT);
      this.jumpsLeft = this.airJumps;
      this.vx = -side * WALL_JUMP_VX;
      this.facing = side > 0 ? -1 : 1;
      this.wallAgo = 0;
      this.wallLock = WALL_LOCK;
      this.ev.onJump?.();
      this.ev.onWallJump?.(side);
    } else if (this.jumpsLeft > 0 && this.vy >= -JUMP_V && !this.landing) {
      this.jumpsLeft -= 1;
      this.leaps += 1;
      this.leap(AIR_LIFT);
      this.ev.onSquash?.(0.85, 1.2, 150);
      this.ev.onAirJump?.();
    }
  }

  private applyGravity(dt: number) {
    this.vy = Math.min(this.vy + GRAVITY * dt, FALL_CAP);
    const pressingWall = this.againstWall;

    if (pressingWall && this.vy > WALL_SLIDE_MAX && this.hurtStun <= 0) {
      this.vy = WALL_SLIDE_MAX;
    }
  }

  private stepDash(rooted: boolean) {
    if (
      this.dashBuf > 0 &&
      this.dashCd <= 0 &&
      this.dashTime <= 0 &&
      this.hurtStun <= 0 &&
      !rooted &&
      (this.grounded || this.airDash)
    ) {
      this.startDash();
    }

    if (this.dashTime > 0) {
      this.vx = this.dashDirX * DASH_SPEED;
      this.vy = this.dashDirY * DASH_SPEED;
    }
  }

  private stepTimers(dt: number) {
    const still = this.grounded && !this.downed && Math.abs(this.vx) < KNEEL_STILL;
    this.kneel = this.hDown && still ? this.kneel + dt : 0;

    if (this.grounded) {
      this.coyote = COYOTE;
      this.airDash = true;
      this.jumpsLeft = this.airJumps;
    } else {
      this.coyote = Math.max(0, this.coyote - dt);
    }

    if (this.wallDir !== 0 && !this.grounded && this.wallLock <= 0) {
      this.wallAgo = WALL_COYOTE;
      this.wallWas = this.wallDir;
    } else {
      this.wallAgo = this.grounded ? 0 : Math.max(0, this.wallAgo - dt);
    }

    const fade = this.slamLock > 0 && this.slamLock < JUMP_BUFFER ? 0 : dt;
    this.jumpBuf = Math.max(0, this.jumpBuf - fade);
    this.dashBuf = Math.max(0, this.dashBuf - fade);
    this.specialBuf = Math.max(0, this.specialBuf - dt);
    this.specialCd = Math.max(0, this.specialCd - dt);
    this.wallLock = Math.max(0, this.wallLock - dt);
    this.iframes = Math.max(0, this.iframes - dt);
    this.hurtStun = Math.max(0, this.hurtStun - dt);
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.slamLock = Math.max(0, this.slamLock - dt);

    if (this.dashTime > 0) {
      this.dashTime -= dt;

      if (this.dashTime <= 0) {
        this.dashCd = DASH_CD;
        this.vx = clamp(this.vx, -MAX_RUN, MAX_RUN);

        if (this.dashDirY !== 0) {
          this.vy = 0;
        }
      }
    } else {
      this.dashCd = Math.max(0, this.dashCd - dt);
    }
  }

  private startSpecial() {
    const sp = this.kit.special;
    this.specialCd = sp.cd;
    this.specialActive = true;
    this.specialElapsed = 0;
    this.specialFired = false;
    this.specialId += 1;
    this.attackStep = 0;

    switch (sp.kind) {
      case "aoe": {
        this.specialDur = sp.dur;
        break;
      }

      case "projectile": {
        this.specialDur = sp.dur;
        break;
      }

      case "heal": {
        this.specialDur = sp.dur;
        this.pendingHeal = sp.amount;
        break;
      }

      case "blink": {
        this.specialDur = 0.24;
        this.doBlink(sp.dist, sp.iframes);
        break;
      }

      default: {
        break;
      }
    }

    this.ev.onSpecial?.(sp.kind);
  }

  private doBlink(dist: number, iframes: number) {
    const dir = this.facing;
    let nx = this.x;

    for (let d = 4; d <= dist; d += 4) {
      const tryx = this.x + dir * d;

      if (this.blocked(tryx, this.y)) {
        break;
      }

      nx = tryx;
    }

    this.x = nx;
    this.iframes = Math.max(this.iframes, iframes);
    this.vx = 0;
  }

  private comboOpen() {
    if (this.attackStep === 0) {
      return false;
    }

    const s = this.kit.swings[this.attackStep - 1];

    return s !== undefined && this.attackTime >= s.combo && this.attackTime <= s.dur;
  }

  private startSwing(n: number) {
    this.attackStep = n;
    this.attackTime = 0;
    this.swingId += 1;
    this.comboStage = n;

    if (this.hLeft !== this.hRight && this.wallLock <= 0) {
      this.facing = this.hRight ? 1 : -1;
    }

    const s = this.kit.swings[n - 1];

    if (s && this.grounded) {
      const carried = Math.max(0, this.vx * this.facing) * CARRY;
      this.vx = this.facing * Math.max(s.lunge, carried);
    }

    this.ev.onSwing?.(n);
  }

  private startDash() {
    this.dashBuf = 0;
    const plunging = this.diving;
    this.diving = false;
    this.attackStep = 0;
    this.comboQueued = false;
    this.comboGrace = 0;
    let dx = (this.hRight ? 1 : 0) - (this.hLeft ? 1 : 0);
    const dy = plunging ? 0 : (this.hDown ? 1 : 0) - (this.hUp ? 1 : 0);

    if (dx === 0 && dy === 0) {
      dx = this.facing;
    }

    const len = Math.hypot(dx, dy) || 1;
    this.dashDirX = dx / len;
    this.dashDirY = dy / len;
    this.dashTime = DASH_DUR;
    this.iframes = Math.max(this.iframes, DASH_IFRAMES);

    if (!this.grounded) {
      this.airDash = false;
    }

    if (dx !== 0) {
      this.facing = dx > 0 ? 1 : -1;
    }

    this.ev.onDash?.();
  }

  private blocked(x: number, y: number) {
    return this.grid.solidInRect(x - HW, y - BODY_H, x + HW, y);
  }

  private cornerX(y: number, reach = CORNER) {
    const right = (Math.floor((this.x - HW) / TILE) + 1) * TILE + HW + EPS;

    if (right - this.x <= reach && !this.blocked(right, y)) {
      return right;
    }

    const left = Math.floor((this.x + HW) / TILE) * TILE - HW - EPS;

    if (this.x - left <= reach && !this.blocked(left, y)) {
      return left;
    }

    return null;
  }

  private cornerY(x: number) {
    const up = Math.floor((this.y - EPS) / TILE) * TILE;

    if (this.y - up <= LEDGE_SNAP && !this.blocked(x, up)) {
      return up;
    }

    const down = (Math.floor((this.y - BODY_H) / TILE) + 1) * TILE + BODY_H + EPS;

    if (down - this.y <= CORNER && !this.blocked(x, down)) {
      return down;
    }

    return null;
  }

  private moveX(dx: number) {
    const nx = this.x + dx;

    if (!this.blocked(nx, this.y)) {
      this.x = nx;

      return;
    }

    const ny = this.cornerY(nx);

    if (ny !== null) {
      this.x = nx;
      this.y = ny;

      return;
    }

    if (dx > 0) {
      this.x = Math.floor((nx + HW) / TILE) * TILE - HW - EPS;
    } else if (dx < 0) {
      this.x = (Math.floor((nx - HW) / TILE) + 1) * TILE + HW + EPS;
    }

    this.vx = 0;
  }

  private moveY(dy: number) {
    this.landVy = 0;
    const prevFeet = this.y;
    const ny = this.y + dy;

    if (this.blocked(this.x, ny)) {
      const nx = this.cornerX(ny, dy < 0 ? HEAD_NUDGE : CORNER);

      if (nx === null) {
        this.y =
          dy > 0
            ? Math.floor((ny - EPS) / TILE) * TILE
            : (Math.floor((ny - BODY_H) / TILE) + 1) * TILE + BODY_H + EPS;
        this.landVy = Math.max(this.vy, 0);
        this.vy = 0;

        return;
      }

      this.x = nx;
    }

    this.y = ny;

    if (dy > 0 && !this.dropping) {
      const top = Math.floor((ny - EPS) / TILE) * TILE;

      if (prevFeet <= top + EPS && this.oneWayUnderFeet(top)) {
        this.y = top;
        this.landVy = this.vy;
        this.vy = 0;
      }
    }
  }

  private get dropping() {
    return this.hDown && !this.dropShut;
  }

  private oneWayUnderFeet(top: number) {
    const row = Math.floor(top / TILE);

    return (
      this.grid.isOneWayCell(Math.floor((this.x - HW + CORNER) / TILE), row) ||
      this.grid.isOneWayCell(Math.floor((this.x + HW - CORNER) / TILE), row)
    );
  }

  private groundBelow() {
    const probe = this.y + SOLE;

    if (this.grid.solidInRect(this.x - HW, this.y, this.x + HW, probe)) {
      return (
        this.grid.solidInRect(this.x - HW + CORNER, this.y, this.x + HW - CORNER, probe) ||
        this.cornerX(probe) === null
      );
    }

    const top = Math.floor((probe - EPS) / TILE) * TILE;

    return !this.dropping && this.vy >= 0 && this.y <= top + EPS && this.oneWayUnderFeet(top);
  }

  private updateContacts() {
    this.grounded = this.groundBelow();

    if (this.grounded && this.vy >= 0) {
      this.landVy = Math.max(this.landVy, this.vy);
      this.vy = 0;
      this.y = Math.max(this.y, Math.floor((this.y + SOLE - EPS) / TILE) * TILE);
    }

    const t = this.y - BODY_H + 3;
    const b = this.y - 3;

    if (this.grid.solidInRect(this.x + HW, t, this.x + HW + 2, b)) {
      this.wallDir = 1;
    } else if (this.grid.solidInRect(this.x - HW - 2, t, this.x - HW, b)) {
      this.wallDir = -1;
    } else {
      this.wallDir = 0;
    }

    if (this.wallDir !== 0 && this.grid.isRim(this.x + this.wallDir * (HW + 1))) {
      this.wallDir = 0;
    }
  }
}

export const rectsOverlap = (a: Rect, b: Rect) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

export const onEnemyHead = (
  x: number,
  y: number,
  ex: number,
  ey: number,
  size: { h: number; hw: number },
) => {
  const top = ey - size.h;

  return y <= top + 8 && y >= top - 12 && Math.abs(x - ex) < size.hw + 6;
};

export const onBossHead = (x: number, y: number, bx: number, top: number) =>
  y <= top + 10 && y >= top - 16 && Math.abs(x - bx) < 22;

export type PlayerBodyCheckpoint = ReturnType<PlayerBody["checkpoint"]>;
