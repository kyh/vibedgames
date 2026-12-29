import { TILE } from "../config.ts";
import { LIT_FUSE, STAGGER } from "../data/enemies.ts";
import type { EnemyKind } from "../data/enemies.ts";
import type { Grid } from "../sys/grid.ts";
import { footing, Navigator } from "../sys/nav.ts";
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
  | "dead"
  | "stagger"
  | "brace"
  | "plunge"
  | "raise";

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

const HOVER_X = 72;
const HOVER_Y = 76;
const PERCH = 2.6;
const BRINK = 18;
const THROWN_X = 205;
const THROWN_Y = 125;
const HOVER_NEAR = 30;
const HOVER_GAIN = 2.6;
const SWOOP_LOW = 34;
const SWOOP_LIFT = 330;
const SINK = 26;
const AIM_LOCK = 0.14;
const TURN = 0.38;
const HEFT = 0.4;
const STORM_LEVEL = 150;
const STORM_GAP = 46;
const STORM_NEAR = 74;
const CUT_AGAIN = 0.32;
const BRACE = 0.5;
export const PLUNGE_HANG = 0.26;
export const PLUNGE_RISE = 92;
const PLUNGE_SPEED = 640;
const PLUNGE_X = 210;
const PLUNGE_Y = 130;
const RIVAL_REST = 0.35;
const RAISE_UP = 0.28;
const RAISE_LEAST = 0.7;
const RAISE_MOST = 1.55;
const RAISE_REST = 0.9;
const RAISE_X = 42;
const RAISE_Y = 120;
const POINT = 24;
const POINT_W = 9;

/** Whether a foe `t` seconds into a state holds its point up. */
export const pointUp = (state: EnemyState, t: number) => state === "raise" && t >= RAISE_UP;

/** Nothing solid on the straight line between two points. */
export const clearLine = (grid: Grid, a: NavPoint, b: NavPoint) => {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6));

  for (let i = 0; i <= n; i += 1) {
    const x = a.x + ((b.x - a.x) * i) / n;
    const y = a.y + ((b.y - a.y) * i) / n;

    if (grid.solidInRect(x - 2, y - 2, x + 2, y + 2)) {
      return false;
    }
  }

  return true;
};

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
  /** What it came in with. */
  fullHp: number;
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
  private strain = 0;
  private turnT = 0;
  private links = 0;
  private overT = 0;
  private raiseCd = 0;
  /** Where a swoop or a plunge is headed, once it has been decided. */
  aim: NavPoint | null = null;
  private readonly nav = new Navigator();
  pendingProjectile: Projectile | null = null;
  pendingBlast: Blast | null = null;
  /** Spots a storm has marked: whoever holds authority calls the bolts down. */
  pendingBolts: NavPoint[] = [];

  /** Exact authority state; excludes grid, kit and presentation callbacks. */
  checkpoint() {
    return {
      aim: structuredClone(this.aim),
      attackCd: this.attackCd,
      chargeDir: this.chargeDir,
      dead: this.dead,
      dmgOutMult: this.dmgOutMult,
      dmgTakenMult: this.dmgTakenMult,
      dropT: this.dropT,
      exploded: this.exploded,
      facing: this.facing,
      fullHp: this.fullHp,
      grounded: this.grounded,
      hitFlash: this.hitFlash,
      hitWall: this.hitWall,
      hp: this.hp,
      iframes: this.iframes,
      leap: structuredClone(this.leap),
      links: this.links,
      overT: this.overT,
      pendingBlast: structuredClone(this.pendingBlast),
      pendingBolts: structuredClone(this.pendingBolts),
      pendingProjectile: structuredClone(this.pendingProjectile),
      prevX: this.prevX,
      prevY: this.prevY,
      raiseCd: this.raiseCd,
      speedMult: this.speedMult,
      state: this.state,
      stateT: this.stateT,
      strain: this.strain,
      turnT: this.turnT,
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
    this.fullHp = state.fullHp;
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
    this.strain = state.strain;
    this.turnT = state.turnT;
    this.links = state.links;
    this.overT = state.overT;
    this.raiseCd = state.raiseCd;
    this.aim = structuredClone(state.aim);
    this.pendingBolts = structuredClone(state.pendingBolts);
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
    this.fullHp = kind.hp;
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

    return this.blow(base);
  }

  /** What a blow of this one's costs, once its affix is counted. */
  blow(base = 1) {
    return Math.round(base * this.dmgOutMult);
  }

  attackBox() {
    if (this.raised) {
      const top = this.y - this.kind.h;

      return {
        bottom: top + 4,
        dmg: this.blow(this.kind.attackDmg),
        kb: this.kind.attackKb ?? 120,
        left: this.x - POINT_W,
        right: this.x + POINT_W,
        top: top - POINT,
      };
    }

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
      dmg: this.blow(this.kind.attackDmg),
      kb: this.kind.attackKb ?? 120,
      left: front,
      right: front + reach,
      top: this.y - this.kind.h,
    };
  }

  /** Its point stands straight up: whatever comes down on it is run through. */
  get raised() {
    return pointUp(this.state, this.stateT);
  }

  /** Nothing solid between its head and someone overhead. */
  sees(at: NavPoint) {
    return clearLine(this.grid, { x: this.x, y: this.y - CHEST }, { x: at.x, y: at.y - 6 });
  }

  get flies() {
    return this.kind.behavior === "flyer";
  }

  /** Its shield is up and between it and a blow travelling this way. */
  guards(dir: number) {
    return (
      this.kind.guard !== undefined &&
      !this.dead &&
      this.facing === -Math.sign(dir) &&
      this.state !== "attack" &&
      this.state !== "recover" &&
      this.state !== "stagger"
    );
  }

  /** A blow on the shield. Enough of them and the guard gives; true when this one did it. */
  block(weight: number, dir: number) {
    if (this.iframes > 0) {
      return false;
    }

    this.iframes = 0.08;
    this.vx = Math.sign(dir) * 60;
    this.strain += weight;

    if (this.strain < (this.kind.guard ?? 0)) {
      return false;
    }

    this.stagger();

    return true;
  }

  /** Thrown open: no guard, no blows, nothing to do but be hit. */
  stagger() {
    this.strain = 0;
    this.leap = null;
    this.aim = null;
    this.setState("stagger");
  }

  takeHit(dmg: number, kb: number, dir: number) {
    if (this.iframes > 0 || this.dead) {
      return false;
    }

    const heavy = this.kind.guard !== undefined || this.kind.poise !== undefined;
    this.hp -= dmg * this.dmgTakenMult;
    this.hitFlash = 0.09;
    this.iframes = 0.08;

    if (this.hp > 0 && this.kind.poise !== undefined) {
      this.lean(dmg, this.kind.poise, dir);

      return true;
    }

    this.vx = Math.sign(dir || -this.facing) * kb * (heavy ? HEFT : 1);
    this.vy = -70;
    this.grounded = false;
    this.leap = null;
    this.aim = null;

    if (this.hp <= 0) {
      this.die();
    } else if (this.state !== "stagger") {
      this.setState("hurt");
    }

    return true;
  }

  private lean(dmg: number, poise: number, dir: number) {
    if (this.state === "stagger") {
      this.vx = Math.sign(dir) * 40;

      return;
    }

    this.strain += dmg;

    if (this.strain >= poise && this.state !== "plunge") {
      this.stagger();
    }
  }

  /** Step out of the dark somewhere else, as it was. */
  reappear(at: NavPoint) {
    this.x = at.x;
    this.y = at.y;
    this.prevX = at.x;
    this.prevY = at.y;
    this.vx = 0;
    this.vy = 0;
    this.leap = null;
    this.aim = null;
    this.setState("spawn");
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
    this.vx = this.lit
      ? Math.sign(this.vx || -this.facing) * TOSS_X
      : Math.sign(this.vx) * THROWN_X;
    this.vy = -(this.lit ? TOSS_Y : THROWN_Y);
    this.grounded = false;
  }

  private blowUp() {
    this.explode(this.blow(this.kind.blastDmg));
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
    return (
      this.state === "windup" ||
      this.state === "attack" ||
      this.state === "charge" ||
      this.state === "brace" ||
      this.state === "plunge"
    );
  }

  private setState(s: EnemyState) {
    this.state = s;
    this.stateT = 0;
  }

  /** Someone hangs overhead. Given `notice` seconds of it, a foe that knows how turns its point up. */
  watchAbove(dt: number, at: NavPoint, airborne: boolean, notice: number) {
    this.raiseCd = Math.max(0, this.raiseCd - dt);

    if (this.kind.raises !== true || this.dead || !this.grounded) {
      return;
    }

    const up = this.y - at.y;
    const under = Math.abs(at.x - this.x) < RAISE_X && up > this.kind.h && up < RAISE_Y;
    const over = airborne && under && this.sees(at);
    this.overT = over ? this.overT + dt : 0;

    if (this.state === "raise") {
      if (this.stateT > RAISE_MOST || (this.stateT > RAISE_LEAST && !over)) {
        this.raiseCd = RAISE_REST;
        this.setState("chase");
      }
    } else if (this.state === "chase" && this.raiseCd <= 0 && over && this.overT >= notice) {
      this.leap = null;
      this.setState("raise");
    }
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

      if (this.flies) {
        this.vy = Math.min(this.vy + (GRAVITY / 2) * dt, FALL_CAP);
        this.x = this.grid.inside(this.x + this.vx * dt, this.kind.hw);
        this.y += this.vy * dt;
      } else {
        this.applyPhysics(dt);
      }

      if (this.lit && this.stateT >= LIT_FUSE) {
        this.explode(0);
      }

      return;
    }

    this.stepTurn(dt, tx - this.x);

    if (this.stepHelpless(dt)) {
      this.settle(dt);

      return;
    }

    if (this.leap) {
      this.stepLeap(this.leap);
      this.applyPhysics(dt);

      return;
    }

    if (this.state === "raise") {
      this.vx = approach(this.vx, 0, 900 * dt);
    } else {
      this.act(dt, tx, ty);
    }

    this.settle(dt);
  }

  private stepTurn(dt: number, dx: number) {
    this.turnT = Math.sign(dx) === -this.facing && Math.abs(dx) > 2 ? this.turnT + dt : 0;
  }

  private stepHelpless(dt: number) {
    const [lasts, brake] =
      new Map<EnemyState, readonly [number, number]>([
        ["spawn", [0.4, 0]],
        ["hurt", [0.2, 500]],
        ["stagger", [STAGGER, 700]],
      ]).get(this.state) ?? [];

    if (lasts === undefined || brake === undefined) {
      return false;
    }

    this.vx = approach(this.vx, 0, brake * dt);

    if (this.flies) {
      this.vy = approach(this.vy, 0, brake * dt);
    }

    if (this.stateT >= lasts) {
      this.setState("chase");
    }

    return true;
  }

  private settle(dt: number) {
    if (this.flies) {
      this.x = this.grid.inside(this.x + this.vx * dt, this.kind.hw);
      this.y += this.vy * dt;
    } else if (this.state !== "plunge") {
      this.applyPhysics(dt);
    }
  }

  private act(dt: number, tx: number, ty: number) {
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

      case "flyer": {
        this.flyer(dt, tx, ty);
        break;
      }

      case "storm": {
        this.storm(dt, tx, ty);
        break;
      }

      case "rival": {
        this.rival(dt, tx, ty);
        break;
      }

      default: {
        const unhandled: never = this.kind.behavior;
        throw new Error("unhandled case", { cause: unhandled });
      }
    }
  }

  private faceToward(dx: number) {
    const slow = this.kind.guard !== undefined && this.turnT < TURN;

    if (Math.abs(dx) > 2 && !(slow && Math.sign(dx) !== this.facing)) {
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

      case "brace":
      case "charge":
      case "chase":
      case "dead":
      case "hurt":
      case "plunge":
      case "raise":
      case "spawn":
      case "stagger": {
        this.meleeChase(dt, tx, ty);
        break;
      }

      default: {
        const unhandled: never = this.state;
        throw new Error("unhandled case", { cause: unhandled });
      }
    }
  }

  private rest(dt: number, brake: number, recover: number, cooldown: number) {
    this.vx = approach(this.vx, 0, brake * dt);

    if (this.stateT >= (this.kind.recover ?? recover)) {
      this.attackCd = this.kind.cooldown ?? cooldown;
      this.setState("chase");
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
        this.rest(dt, 500, 0.5, 1.1);
        break;
      }

      case "attack":
      case "brace":
      case "chase":
      case "dead":
      case "hurt":
      case "plunge":
      case "raise":
      case "spawn":
      case "stagger": {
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
      case "brace":
      case "charge":
      case "chase":
      case "dead":
      case "hurt":
      case "plunge":
      case "raise":
      case "spawn":
      case "stagger": {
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

  private flyer(dt: number, tx: number, ty: number) {
    const k = this.kind;

    if (this.state === "windup") {
      this.windSwoop(dt, tx, ty, k.windup ?? 0.55);
    } else if (this.state === "charge") {
      this.vy = approach(this.vy, -40, SWOOP_LIFT * dt);
      const wall = this.grid.solidInRect(this.x - 6, this.y - 16, this.x + 6, this.y - 4);

      if (this.stateT >= (k.chargeTime ?? 0.6) || wall || this.grounding()) {
        this.aim = null;
        this.setState("recover");
      }
    } else if (this.state === "recover") {
      this.vx = approach(this.vx, 0, 520 * dt);
      this.vy = approach(this.vy, SINK, 700 * dt);

      if (this.grounding()) {
        this.vy = 0;
      }

      if (this.stateT >= (k.recover ?? 1)) {
        this.attackCd = k.cooldown ?? 1.6;
        this.setState("chase");
      }
    } else {
      this.hover(dt, tx, ty);
    }
  }

  private grounding() {
    return this.vy > 0 && this.grid.solidInRect(this.x - 4, this.y - 2, this.x + 4, this.y + 4);
  }

  private hover(dt: number, tx: number, ty: number) {
    const k = this.kind;

    if (this.stateT < 0.05) {
      const left = this.x < tx;
      const chest = { x: tx, y: ty - CHEST };

      const seen = (s: number) =>
        clearLine(this.grid, { x: tx + s * HOVER_X, y: ty - HOVER_Y - 10 }, chest);

      const cross = left ? !seen(-1) && seen(1) : !seen(1) && seen(-1);
      this.chargeDir = left === cross ? 1 : -1;
    }

    const perch = Math.floor(this.stateT / PERCH);
    const side = perch % 2 === 0 ? this.chargeDir : -this.chargeDir;
    const above = perch % 4 < 2 ? HOVER_Y : HOVER_Y - 28;
    const sway = Math.sin(this.stateT * 2.3) * 14;
    const wantX = this.grid.inside(tx + side * HOVER_X + sway, k.hw + TILE);
    const wantY = ty - above + Math.cos(this.stateT * 3.1) * 7;
    const most = k.speed * this.speedMult * (Math.abs(wantX - this.x) > 200 ? 2.4 : 1);
    const cap = (v: number) => Math.min(Math.max(v, -most), most);
    this.vx = approach(this.vx, cap((wantX - this.x) * HOVER_GAIN), 260 * dt);
    this.vy = approach(this.vy, cap((wantY - this.y) * HOVER_GAIN), 260 * dt);
    this.faceToward(tx - this.x);
    const dx = Math.abs(tx - this.x);

    if (
      this.attackCd <= 0 &&
      dx > HOVER_NEAR &&
      dx < (k.attackRange ?? 128) &&
      ty - this.y > SWOOP_LOW &&
      clearLine(this.grid, { x: this.x, y: this.y - 10 }, { x: tx, y: ty - CHEST })
    ) {
      this.setState("windup");
    }
  }

  private windSwoop(dt: number, tx: number, ty: number, lasts: number) {
    if (this.stateT < lasts - AIM_LOCK || !this.aim) {
      this.faceToward(tx - this.x);
      this.aim = { x: tx, y: ty - 4 };
    }

    this.vx = approach(this.vx, -this.facing * 26, 300 * dt);
    this.vy = approach(this.vy, -18, 300 * dt);

    if (this.stateT >= lasts) {
      const dx = this.aim.x - this.x;
      const dy = this.aim.y - this.y;
      const far = Math.max(1, Math.hypot(dx, dy));
      const speed = (this.kind.chargeSpeed ?? 270) * Math.min(1.2, this.speedMult);
      this.vx = (dx / far) * speed;
      this.vy = (dy / far) * speed + 30;
      this.setState("charge");
    }
  }

  private storm(dt: number, tx: number, ty: number) {
    const k = this.kind;
    const dx = tx - this.x;

    if (this.state === "windup") {
      this.vx = approach(this.vx, 0, 600 * dt);
      this.faceToward(dx);

      if (this.stateT >= (k.windup ?? 0.95)) {
        this.pendingBolts = [0, -STORM_GAP, STORM_GAP].map((off) => ({ x: tx + off, y: ty }));
        this.attackCd = k.cooldown ?? 3;
        this.setState("recover");
      }
    } else if (this.state === "recover") {
      this.vx = approach(this.vx, 0, 500 * dt);

      if (this.stateT >= (k.recover ?? 0.5)) {
        this.setState("chase");
      }
    } else {
      this.stormChase(dt, tx, ty);
    }
  }

  private stormChase(dt: number, tx: number, ty: number) {
    const k = this.kind;
    const dx = tx - this.x;
    const far = Math.abs(dx);
    const level = Math.abs(ty - this.y) < STORM_LEVEL;
    this.faceToward(dx);

    if (level && far < (k.shootRange ?? 215) && this.attackCd <= 0) {
      this.setState("windup");
    } else if (level && far < STORM_NEAR) {
      this.walk(-Math.sign(dx), k.speed * 1.3, dt);
      this.facing = dx > 0 ? -1 : 1;
    } else if (!level || far > (k.shootRange ?? 215) * 0.8) {
      this.pursue(dt, tx, ty);
    } else {
      this.vx = approach(this.vx, 0, 500 * dt);
    }
  }

  private rival(dt: number, tx: number, ty: number) {
    switch (this.state) {
      case "windup": {
        this.rivalAim(dt, tx);
        break;
      }

      case "charge": {
        this.rivalCut(ty);
        break;
      }

      case "brace": {
        this.vx = approach(this.vx, 0, 900 * dt);

        if (this.stateT >= BRACE) {
          this.vanish(tx, ty);
        }

        break;
      }

      case "plunge": {
        this.plunge(dt);
        break;
      }

      case "recover": {
        this.rest(dt, 900, 0.7, 0.7);
        break;
      }

      case "attack":
      case "chase":
      case "dead":
      case "hurt":
      case "raise":
      case "spawn":
      case "stagger": {
        this.rivalChase(dt, tx, ty);
        break;
      }

      default: {
        const unhandled: never = this.state;
        throw new Error("unhandled case", { cause: unhandled });
      }
    }
  }

  private rivalAim(dt: number, tx: number) {
    this.vx = approach(this.vx, 0, 900 * dt);

    if (this.stateT < 0.1) {
      this.faceToward(tx - this.x);
    }

    if (this.stateT >= (this.links > 0 ? CUT_AGAIN : (this.kind.windup ?? 0.5))) {
      this.chargeDir = this.facing;
      this.links += 1;
      this.setState("charge");
    }
  }

  private rivalCut(ty: number) {
    this.vx = this.chargeDir * (this.kind.chargeSpeed ?? 420);

    const brink = this.grounded && !this.groundAt(this.x + this.chargeDir * BRINK);

    if (this.stateT >= (this.kind.chargeTime ?? 0.3) || this.hitWall || brink) {
      this.vx = brink ? 0 : this.vx;
      const cuts = this.hp < this.fullHp / 2 ? 3 : 2;
      this.setState(this.links < cuts && Math.abs(ty - this.y) < 40 ? "windup" : "recover");
    }
  }

  private vanish(tx: number, ty: number) {
    const { h, hw } = this.kind;
    const land = footing(this.grid, { x: tx, y: ty }, hw, h) ?? { x: this.x, y: this.y };
    this.aim = land;
    this.x = land.x;
    this.y = land.y - PLUNGE_RISE;
    this.prevX = this.x;
    this.prevY = this.y;
    this.vx = 0;
    this.vy = 0;
    this.setState("plunge");
  }

  private plunge(dt: number) {
    const { aim } = this;

    if (!aim || this.stateT < PLUNGE_HANG) {
      return;
    }

    this.y += PLUNGE_SPEED * dt;

    if (this.y >= aim.y) {
      this.y = aim.y;
      this.x = aim.x;
      this.aim = null;
      this.pendingBlast = {
        dmg: this.blow(this.kind.blastDmg),
        r: this.kind.blastR ?? 46,
        x: this.x,
        y: this.y - 8,
      };
      this.setState("recover");
    }
  }

  private rivalChase(dt: number, tx: number, ty: number) {
    const k = this.kind;
    const dx = tx - this.x;
    const dy = ty - this.y;
    this.links = 0;
    this.faceToward(dx);

    if (this.attackCd > 0 || this.stateT < RIVAL_REST) {
      this.pursue(dt, tx, ty);
    } else if (Math.abs(dy) < SAME_LEVEL && Math.abs(dx) < (k.attackRange ?? 150)) {
      this.setState(this.reaches(tx) ? "windup" : "brace");
    } else if (this.grounded && Math.abs(dx) < PLUNGE_X && Math.abs(dy) < PLUNGE_Y) {
      this.setState("brace");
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
