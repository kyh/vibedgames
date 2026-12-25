import { TILE } from "../config.ts";
import { LIT_FUSE } from "../data/enemies.ts";
import type { EnemyKind } from "../data/enemies.ts";
import type { Grid } from "../sys/grid.ts";
import { Navigator } from "../sys/nav.ts";
import type { NavPoint } from "../sys/nav.ts";

const GRAVITY = 1400;
const FALL_CAP = 430;
const EPS = 0.0001;
const SAME_LEVEL = 26;
const SHOT_LEVEL = 92;
const ARROW_GRAV = 150;
const LEAP_CLEAR = 24;
const LEAP_STEER = 135;
const LEAP_SPARE = 1.15;
const LEAP_MAX = 104;
const LEAP_TRY = 6;
const DROP_TIME = 0.16;
const TAKEOFF_SLACK = 6;

export type EnemyState =
  | "spawn"
  | "chase"
  | "windup"
  | "attack"
  | "charge"
  | "recover"
  | "hurt"
  | "dead";

export type Projectile = {
  x: number;
  y: number;
  vx: number;
  vy: number;
};

export type Blast = {
  x: number;
  y: number;
  r: number;
  dmg: number;
};

const approach = (c: number, t: number, d: number) =>
  c < t ? Math.min(c + d, t) : Math.max(c - d, t);

const CHEST = 14;

export const reachesAcross = (grid: Grid, from: NavPoint, x: number) =>
  !grid.solidInRect(
    Math.min(from.x, x),
    from.y - CHEST - 1,
    Math.max(from.x, x) + 1,
    from.y - CHEST + 1,
  );

const TOSS_X = 190;
const TOSS_Y = 210;
const BURNT = LIT_FUSE + 0.2;

const airtime = (drop: number) => Math.sqrt((2 * Math.max(0, drop)) / GRAVITY);

export class EnemyBody {
  x: number;
  y: number;
  prevX = 0;
  prevY = 0;
  vx = 0;
  vy = 0;
  facing: 1 | -1 = -1;
  grounded = false;
  hp: number;
  state: EnemyState = "spawn";
  stateT = 0;
  dead = false;
  /** Mid-hop to another surface, and where it means to come down. */
  leap: NavPoint | null = null;
  hitFlash = 0;
  iframes = 0;
  speedMult = 1;
  dmgTakenMult = 1;
  dmgOutMult = 1;

  private attackCd = 0;
  private chargeDir: 1 | -1 = 1;
  private hitWall = false;
  private exploded = false;
  private dropT = 0;
  private readonly nav = new Navigator();
  pendingProjectile: Projectile | null = null;
  pendingBlast: Blast | null = null;

  /** Exact authority state; excludes grid, kit and presentation callbacks. */
  checkpoint() {
    return {
      attackCd: this.attackCd,
      chargeDir: this.chargeDir,
      dead: this.dead,
      dmgOutMult: this.dmgOutMult,
      dmgTakenMult: this.dmgTakenMult,
      dropT: this.dropT,
      exploded: this.exploded,
      facing: this.facing,
      grounded: this.grounded,
      hitFlash: this.hitFlash,
      hitWall: this.hitWall,
      hp: this.hp,
      iframes: this.iframes,
      leap: structuredClone(this.leap),
      pendingBlast: structuredClone(this.pendingBlast),
      pendingProjectile: structuredClone(this.pendingProjectile),
      prevX: this.prevX,
      prevY: this.prevY,
      speedMult: this.speedMult,
      state: this.state,
      stateT: this.stateT,
      vx: this.vx,
      vy: this.vy,
      x: this.x,
      y: this.y,
    };
  }

  /** Restore without simulating, emitting effects or refreshing cooldowns. */
  restore(state: EnemyBodyCheckpoint) {
    this.x = state.x;
    this.y = state.y;
    this.prevX = state.prevX;
    this.prevY = state.prevY;
    this.vx = state.vx;
    this.vy = state.vy;
    this.facing = state.facing;
    this.grounded = state.grounded;
    this.hp = state.hp;
    this.state = state.state;
    this.stateT = state.stateT;
    this.dead = state.dead;
    this.hitFlash = state.hitFlash;
    this.iframes = state.iframes;
    this.speedMult = state.speedMult;
    this.dmgTakenMult = state.dmgTakenMult;
    this.dmgOutMult = state.dmgOutMult;
    this.attackCd = state.attackCd;
    this.chargeDir = state.chargeDir;
    this.hitWall = state.hitWall;
    this.exploded = state.exploded;
    this.dropT = state.dropT;
    this.leap = structuredClone(state.leap);
    this.pendingProjectile = structuredClone(state.pendingProjectile);
    this.pendingBlast = structuredClone(state.pendingBlast);
  }

  readonly kind: EnemyKind;
  private readonly grid: Grid;

  constructor(kind: EnemyKind, grid: Grid, x: number, y: number) {
    this.kind = kind;
    this.grid = grid;
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.hp = kind.hp;
  }

  hurtBox() {
    return {
      bottom: this.y,
      left: this.x - this.kind.hw,
      right: this.x + this.kind.hw,
      top: this.y - this.kind.h,
    };
  }

  contactDamage() {
    if (this.dead) {
      return 0;
    }

    const base =
      this.state === "charge" && this.kind.attackDmg !== undefined && this.kind.attackDmg !== 0
        ? this.kind.attackDmg
        : this.kind.contactDmg;

    return base === 0 ? 0 : Math.round(base * this.dmgOutMult);
  }

  attackBox() {
    if (
      this.state !== "attack" ||
      this.kind.attackRange === undefined ||
      this.kind.attackRange === 0
    ) {
      return null;
    }

    if (this.stateT > (this.kind.active ?? 0.12)) {
      return null;
    }

    const reach = this.kind.attackRange;
    const front = this.facing > 0 ? this.x : this.x - reach;

    return {
      bottom: this.y,
      dmg: Math.round((this.kind.attackDmg ?? 1) * this.dmgOutMult),
      kb: this.kind.attackKb ?? 120,
      left: front,
      right: front + reach,
      top: this.y - this.kind.h,
    };
  }

  takeHit(dmg: number, kb: number, dir: number) {
    if (this.iframes > 0 || this.dead) {
      return false;
    }

    this.hp -= dmg * this.dmgTakenMult;
    this.vx = Math.sign(dir || -this.facing) * kb;
    this.vy = -70;
    this.grounded = false;
    this.leap = null;
    this.hitFlash = 0.09;
    this.iframes = 0.08;

    if (this.hp <= 0) {
      this.die();
    } else {
      this.setState("hurt");
    }

    return true;
  }

  /** Dawn or a spike bed: gone at once, and a bomber gone quietly. */
  perish() {
    if (this.dead) {
      return;
    }

    this.exploded = true;
    this.hp = 0;
    this.die();
    this.stateT = this.kind.behavior === "bomber" ? BURNT : 0;
  }

  /** Shoulder apart from a neighbour, never into a wall. */
  nudge(dx: number) {
    const { hw } = this.kind;

    if (
      this.grounded &&
      this.groundAt(this.x + dx + Math.sign(dx) * hw) &&
      !this.grid.solidInRect(this.x + dx - hw, this.y - this.kind.h, this.x + dx + hw, this.y - 2)
    ) {
      this.x += dx;
    }
  }

  /** Cut down with its fuse still burning: a thrown bomb, and no longer the dark's. */
  get lit() {
    return this.dead && this.kind.behavior === "bomber" && !this.exploded;
  }

  private die() {
    this.dead = true;
    this.setState("dead");

    if (this.lit) {
      this.vx = Math.sign(this.vx || -this.facing) * TOSS_X;
      this.vy = -TOSS_Y;
      this.grounded = false;
    } else {
      this.vx *= 0.3;
    }
  }

  private blowUp() {
    this.explode(this.kind.blastDmg ?? 1);
    this.die();
    this.stateT = LIT_FUSE;
  }

  private explode(dmg: number) {
    this.exploded = true;
    this.pendingBlast = {
      dmg,
      r: this.kind.blastR ?? 32,
      x: this.x,
      y: this.y - this.kind.h / 2,
    };
  }

  get attacking() {
    return this.state === "windup" || this.state === "attack" || this.state === "charge";
  }

  private setState(s: EnemyState) {
    this.state = s;
    this.stateT = 0;
  }

  /** `mayStrike`: a turn to attack is free and the target can see it coming. */
  step(dt: number, tx: number, ty: number, mayStrike = true) {
    this.prevX = this.x;
    this.prevY = this.y;
    this.stateT += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.iframes = Math.max(0, this.iframes - dt);
    this.attackCd = Math.max(mayStrike ? 0 : 0.05, this.attackCd - dt);
    this.dropT = Math.max(0, this.dropT - dt);

    if (this.dead) {
      this.vx = approach(this.vx, 0, (this.lit && !this.grounded ? 40 : 300) * dt);
      this.applyPhysics(dt);

      if (this.lit && this.stateT >= LIT_FUSE) {
        this.explode(0);
      }

      return;
    }

    if (this.state === "spawn") {
      if (this.stateT >= 0.4) {
        this.setState("chase");
      }

      this.applyPhysics(dt);

      return;
    }

    if (this.state === "hurt") {
      this.vx = approach(this.vx, 0, 500 * dt);

      if (this.stateT >= 0.2) {
        this.setState("chase");
      }

      this.applyPhysics(dt);

      return;
    }

    if (this.leap) {
      this.stepLeap(this.leap);
      this.applyPhysics(dt);

      return;
    }

    switch (this.kind.behavior) {
      case "melee": {
        this.melee(dt, tx, ty);
        break;
      }

      case "charger": {
        this.charger(dt, tx, ty);
        break;
      }

      case "archer": {
        this.archer(dt, tx, ty);
        break;
      }

      case "bomber": {
        this.bomber(dt, tx, ty);
        break;
      }

      default: {
        break;
      }
    }

    this.applyPhysics(dt);
  }

  private faceToward(dx: number) {
    if (Math.abs(dx) > 2) {
      this.facing = dx > 0 ? 1 : -1;
    }
  }

  private pursue(dt: number, tx: number, ty: number) {
    const go = this.nav.step(this.grid, this, { x: tx, y: ty });

    const settling = Math.abs(go.dx) > 2 && Math.abs(go.dx) <= TAKEOFF_SLACK;

    if (go.jump && go.land && this.grounded && !settling) {
      this.startLeap(go.land);

      return;
    }

    if (go.drop && this.grounded && !settling) {
      this.dropT = DROP_TIME;
      this.grounded = false;
      this.vx = 0;

      return;
    }

    if (go.dx !== 0) {
      this.faceToward(go.dx);
      this.vx = approach(this.vx, Math.sign(go.dx) * this.kind.speed * this.speedMult, 700 * dt);
    }
  }

  private startLeap(land: NavPoint) {
    const climb = this.y - land.y;
    const need = (Math.abs(land.x - this.x) / LEAP_STEER) * LEAP_SPARE;
    let rise = Math.max(0, climb) + LEAP_CLEAR;

    while (rise < LEAP_MAX && airtime(rise) + airtime(rise - climb) < need) {
      rise += LEAP_TRY;
    }

    this.leap = { x: land.x, y: land.y };
    this.vy = -Math.sqrt(2 * GRAVITY * rise);
    this.grounded = false;
    this.stepLeap(this.leap);
  }

  private stepLeap(leap: NavPoint) {
    if (this.grounded) {
      this.leap = null;
      this.vx = 0;

      return;
    }

    const dx = leap.x - this.x;
    const clear = this.y <= leap.y + 1;
    this.faceToward(dx);

    if (!clear && this.roofed(leap, this.x + Math.sign(dx) * 3)) {
      this.vx = this.roofed(leap, this.x) ? -Math.sign(dx) * LEAP_STEER : 0;

      return;
    }

    this.vx = Math.sign(dx) * Math.min(Math.abs(dx) * 9, clear ? LEAP_STEER : LEAP_STEER * 0.8);
  }

  private roofed(leap: NavPoint, x: number) {
    const hw = this.kind.hw - 2;

    return this.grid.solidInRect(x - hw, leap.y + 1, x + hw, this.y - 2);
  }

  private reaches(x: number) {
    return reachesAcross(this.grid, this, x);
  }

  private groundAt(x: number) {
    return (
      this.grid.solidInRect(x - 1, this.y + 1, x + 1, this.y + 3) ||
      this.grid.oneWayInRect(x - 1, this.y + 1, x + 1, this.y + 3)
    );
  }

  private walk(dir: number, speed: number, dt: number) {
    if (
      this.kind.stopAtLedge &&
      this.grounded &&
      !this.groundAt(this.x + dir * (this.kind.hw + 3))
    ) {
      this.vx = approach(this.vx, 0, 600 * dt);

      return;
    }

    this.vx = approach(this.vx, dir * speed * this.speedMult, 700 * dt);
  }

  private meleeChase(dt: number, tx: number, ty: number) {
    const dx = tx - this.x;
    this.faceToward(dx);

    if (
      Math.abs(dx) > (this.kind.attackRange ?? 22) - 4 ||
      Math.abs(ty - this.y) >= SAME_LEVEL ||
      !this.reaches(tx)
    ) {
      this.pursue(dt, tx, ty);
    } else if (this.attackCd <= 0) {
      this.setState("windup");
    } else {
      this.vx = approach(this.vx, 0, 600 * dt);
    }
  }

  private melee(dt: number, tx: number, ty: number) {
    const dx = tx - this.x;
    const k = this.kind;

    switch (this.state) {
      case "attack": {
        if (this.stateT < (k.active ?? 0.12)) {
          this.vx = this.facing * 45;
        } else {
          this.setState("recover");
        }

        break;
      }

      case "recover": {
        this.vx = approach(this.vx, 0, 500 * dt);

        if (this.stateT >= (k.recover ?? 0.3)) {
          this.attackCd = k.cooldown ?? 0.7;
          this.setState("chase");
        }

        break;
      }

      case "windup": {
        this.faceToward(dx);
        this.vx = approach(this.vx, 0, 600 * dt);

        if (this.stateT >= (k.windup ?? 0.3)) {
          this.setState("attack");
        }

        break;
      }

      case "charge":
      case "chase":
      case "dead":
      case "hurt":
      case "spawn": {
        this.meleeChase(dt, tx, ty);
        break;
      }

      default: {
        const unhandled: never = this.state;
        throw new Error("unhandled case", { cause: unhandled });
      }
    }
  }

  private charger(dt: number, tx: number, ty: number) {
    const k = this.kind;

    switch (this.state) {
      case "windup": {
        this.vx = approach(this.vx, 0, 700 * dt);

        if (this.stateT >= (k.windup ?? 0.42)) {
          this.chargeDir = this.facing;
          this.setState("charge");
        }

        break;
      }

      case "charge": {
        this.vx = this.chargeDir * (k.chargeSpeed ?? 235) * this.speedMult;

        if (this.stateT >= (k.chargeTime ?? 0.45) || this.hitWall) {
          this.setState("recover");
        }

        break;
      }

      case "recover": {
        this.vx = approach(this.vx, 0, 500 * dt);

        if (this.stateT >= (k.recover ?? 0.5)) {
          this.attackCd = k.cooldown ?? 1.1;
          this.setState("chase");
        }

        break;
      }

      case "attack":
      case "chase":
      case "dead":
      case "hurt":
      case "spawn": {
        this.chargerChase(dt, tx, ty);
        break;
      }

      default: {
        const unhandled: never = this.state;
        throw new Error("unhandled case", { cause: unhandled });
      }
    }
  }

  private chargerChase(dt: number, tx: number, ty: number) {
    const dx = tx - this.x;
    const k = this.kind;
    this.faceToward(dx);

    if (
      Math.abs(dx) <= (k.attackRange ?? 78) &&
      Math.abs(ty - this.y) < SAME_LEVEL &&
      this.reaches(tx) &&
      this.attackCd <= 0
    ) {
      this.setState("windup");
    } else {
      this.pursue(dt, tx, ty);
    }
  }

  private archerKite(dt: number, tx: number, ty: number) {
    const dx = tx - this.x;
    const k = this.kind;
    const level = Math.abs(ty - this.y) < SHOT_LEVEL;
    const dist = Math.abs(dx);
    this.faceToward(dx);

    if (dist < 58 && level) {
      this.walk(-Math.sign(dx), k.speed, dt);
    } else if (dist <= (k.shootRange ?? 155) && level && this.attackCd <= 0) {
      this.setState("windup");
    } else if (dist > (k.shootRange ?? 155) || !level) {
      this.pursue(dt, tx, ty);
    } else {
      this.vx = approach(this.vx, 0, 500 * dt);
    }
  }

  private archer(dt: number, tx: number, ty: number) {
    const dx = tx - this.x;
    const k = this.kind;

    switch (this.state) {
      case "windup": {
        this.vx = approach(this.vx, 0, 600 * dt);

        if (this.stateT >= (k.windup ?? 0.46)) {
          const dirx = Math.sign(dx) || this.facing;
          const speed = k.projSpeed ?? 175;
          const flight = Math.max(0.2, Math.abs(dx) / speed);
          const aim = (ty - this.y) / flight - (ARROW_GRAV * flight) / 2;
          this.pendingProjectile = {
            vx: dirx * speed,
            vy: Math.min(Math.max(aim, -210), 170),
            x: this.x + dirx * 6,
            y: this.y - 14,
          };
          this.attackCd = k.cooldown ?? 1.3;
          this.setState("recover");
        }

        break;
      }

      case "recover": {
        this.vx = approach(this.vx, 0, 500 * dt);

        if (this.stateT >= 0.25) {
          this.setState("chase");
        }

        break;
      }

      case "attack":
      case "charge":
      case "chase":
      case "dead":
      case "hurt":
      case "spawn": {
        this.archerKite(dt, tx, ty);
        break;
      }

      default: {
        const unhandled: never = this.state;
        throw new Error("unhandled case", { cause: unhandled });
      }
    }
  }

  private bomber(dt: number, tx: number, ty: number) {
    const dx = tx - this.x;
    const dist = Math.abs(dx);
    const k = this.kind;

    if (this.state === "windup") {
      this.vx = approach(this.vx, Math.sign(dx) * k.speed * 0.4, 500 * dt);

      if (this.stateT >= (k.fuse ?? 0.55)) {
        this.blowUp();
      }

      return;
    }

    this.faceToward(dx);

    const near = dist <= (k.blastR ?? 34) * 1.1 && Math.abs(ty - this.y) < SAME_LEVEL + 10;

    if (near && this.attackCd <= 0) {
      this.setState("windup");
    } else {
      this.pursue(dt, tx, ty);
    }
  }

  private applyPhysics(dt: number) {
    if (!this.grounded) {
      this.vy = Math.min(this.vy + GRAVITY * dt, FALL_CAP);
    }

    this.moveX(this.vx * dt);
    this.moveY(this.vy * dt);
    this.updateGround();
  }

  private moveX(dx: number) {
    this.x += dx;
    const { hw } = this.kind;
    const t = this.y - this.kind.h + 2;
    const b = this.y - 2;
    this.hitWall = false;

    if (this.grid.solidInRect(this.x - hw, t, this.x + hw, b)) {
      if (dx > 0) {
        this.x = Math.floor((this.x + hw) / TILE) * TILE - hw - EPS;
      } else if (dx < 0) {
        this.x = (Math.floor((this.x - hw) / TILE) + 1) * TILE + hw + EPS;
      }

      this.vx = 0;
      this.hitWall = true;
    }
  }

  private moveY(dy: number) {
    const { hw } = this.kind;
    const l = this.x - hw + 2;
    const r = this.x + hw - 2;
    this.y += dy;

    if (dy > 0) {
      if (
        this.grid.solidInRect(l, this.y - 3, r, this.y) ||
        (this.dropT <= 0 && this.oneWayCrossed(l, r, dy))
      ) {
        this.y = Math.floor((this.y - EPS) / TILE) * TILE;
        this.vy = 0;
      }
    } else if (dy < 0) {
      const headTop = this.y - this.kind.h;

      if (this.grid.solidInRect(l, headTop, r, headTop + 3)) {
        this.y = (Math.floor(headTop / TILE) + 1) * TILE + this.kind.h + EPS;
        this.vy = 0;
      }
    }
  }

  private oneWayCrossed(l: number, r: number, dy: number) {
    const top = Math.floor((this.y - EPS) / TILE) * TILE;

    return this.y - dy <= top + 1 && this.grid.oneWayInRect(l, top, r, top + 1);
  }

  private updateGround() {
    const l = this.x - this.kind.hw + 2;
    const r = this.x + this.kind.hw - 2;
    this.grounded =
      this.grid.solidInRect(l, this.y, r, this.y + 2) ||
      (this.dropT <= 0 &&
        this.vy >= 0 &&
        this.y % TILE < 1 &&
        this.grid.oneWayInRect(l, this.y, r, this.y + 1));

    if (this.grounded && this.vy > 0) {
      this.vy = 0;
    }
  }
}

export type EnemyBodyCheckpoint = ReturnType<EnemyBody["checkpoint"]>;
