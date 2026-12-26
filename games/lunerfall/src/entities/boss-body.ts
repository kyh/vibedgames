import { TILE } from "../config.ts";
import type { EnemyName } from "../data/animations.ts";
import { bossKind, midriff } from "../data/bosses.ts";
import type { BossKind, BossMove } from "../data/bosses.ts";
import type { Grid } from "../sys/grid.ts";
import { footing } from "../sys/nav.ts";
import type { NavPoint } from "../sys/nav.ts";
import { rand } from "../sys/rng.ts";

const GRAVITY = 1400;
const FALL_CAP = 460;
const EPS = 0.0001;
const SOAK = 0.16;
const CROWD = 0.7;
const SOAK_BITE = 0.25;
const SOAK_DRAIN = 0.05;
const HW = 18;
const H = 42;
const CHARGE_SPEED = 300;
const LEAP_CAP = 380;
const LEAP_RISE = 74;
const LEVEL = 30;
export const CAST_AT = 0.55;
export const CAST_DUR = 1.05;
export const SINK = 0.4;
export const HUNT_END = 1.25;
export const ERUPT = 1.75;
const BURROW_DUR = 2.35;
const HUNT_PACE = 210;
const MARK_WARN = 0.85;
const LOST_SIGHT = 230;
export const INTRO = 1.6;
const FIRST_BEAT = 0.5;
export const PUNCH_AT = 0.4;
export const CHARGE_AT = 0.4;
export const CHARGE_END = 0.82;
export const CHARGE_DUR = 0.98;
const THRUST = 0.1;
const THRUST_TALL = 32;
const FIST_TALL = 20;
const FISTS_REST = 0.28;
const FISTS_TUCK = 8;
const PROBE = 4;
export const JUMP_AT = 0.34;
export const PUNCH_END = 0.54;
export const PUNCH_DUR = 0.76;

export const WAVE_AT = 0.5;
export const WAVE_DUR = 0.85;
const MOVES: readonly BossMove[] = ["punch", "wave", "jump", "charge", "cast", "burrow"];

export type BossState =
  | "intro"
  | "idle"
  | "wave"
  | "jump"
  | "slam"
  | "charge"
  | "punch"
  | "cast"
  | "burrow"
  | "hurt"
  | "phase"
  | "dead";

export type Wave = {
  x: number;
  y: number;
  vx: number;
  dmg: number;
};

export type Blast = {
  x: number;
  y: number;
  r: number;
  dmg: number;
};

/** Ground a cast has marked: it strikes there once `left` runs out. */
export type Mark = {
  x: number;
  y: number;
  left: number;
};

export type Add = {
  x: number;
  y: number;
  name: EnemyName;
};

const approach = (c: number, t: number, d: number) =>
  c < t ? Math.min(c + d, t) : Math.max(c - d, t);

export class BossBody {
  x: number;
  y: number;
  prevX = 0;
  prevY = 0;
  vx = 0;
  vy = 0;
  facing: 1 | -1 = -1;
  grounded = false;
  hp: number;
  maxHp: number;
  private soaked = 0;
  private crowd = 1;
  private digX = 0;
  state: BossState = "intro";
  stateT = 0;
  phase = 1;
  dead = false;
  hitFlash = 0;
  iframes = 0;

  private attackCd = 1;
  private last: BossMove | null = null;
  /** Where a leap in flight comes down: it passes through everything until then. */
  slamAt: NavPoint | null = null;
  private fell = false;
  pendingWaves: Wave[] = [];
  pendingBlast: Blast | null = null;
  pendingAdds: Add[] | null = null;
  pendingMarks: Mark[] = [];
  readonly kind: BossKind;

  /** Exact authority state; excludes grid, kit and presentation callbacks. */
  checkpoint() {
    return {
      attackCd: this.attackCd,
      dead: this.dead,
      facing: this.facing,
      fell: this.fell,
      grounded: this.grounded,
      hitFlash: this.hitFlash,
      last: this.last,
      hp: this.hp,
      maxHp: this.maxHp,
      soaked: this.soaked,
      crowd: this.crowd,
      digX: this.digX,
      iframes: this.iframes,
      pendingAdds: structuredClone(this.pendingAdds),
      pendingMarks: structuredClone(this.pendingMarks),
      pendingBlast: structuredClone(this.pendingBlast),
      pendingWaves: structuredClone(this.pendingWaves),
      phase: this.phase,
      prevX: this.prevX,
      prevY: this.prevY,
      slamAt: structuredClone(this.slamAt),
      state: this.state,
      stateT: this.stateT,
      vx: this.vx,
      vy: this.vy,
      x: this.x,
      y: this.y,
    };
  }

  /** Restore without simulating, emitting effects or refreshing cooldowns. */
  restore(state: BossBodyCheckpoint) {
    this.x = state.x;
    this.y = state.y;
    this.prevX = state.prevX;
    this.prevY = state.prevY;
    this.vx = state.vx;
    this.vy = state.vy;
    this.facing = state.facing;
    this.grounded = state.grounded;
    this.hp = state.hp;
    this.maxHp = state.maxHp;
    this.soaked = state.soaked;
    this.crowd = state.crowd;
    this.digX = state.digX;
    this.state = state.state;
    this.stateT = state.stateT;
    this.phase = state.phase;
    this.dead = state.dead;
    this.fell = state.fell;
    this.hitFlash = state.hitFlash;
    this.iframes = state.iframes;
    this.attackCd = state.attackCd;
    this.last = state.last;
    this.slamAt = structuredClone(state.slamAt);
    this.pendingWaves = structuredClone(state.pendingWaves);
    this.pendingBlast = structuredClone(state.pendingBlast);
    this.pendingAdds = structuredClone(state.pendingAdds);
    this.pendingMarks = structuredClone(state.pendingMarks);
  }

  private readonly grid: Grid;

  constructor(grid: Grid, x: number, y: number, biome: number, might = 1) {
    this.grid = grid;
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.kind = bossKind(biome);
    this.maxHp = Math.round((34 + biome * 20 * (1 + (biome - 1) * 0.35)) * this.kind.hpMul * might);
    this.hp = this.maxHp;
  }

  /** As much of a fight as there are players for it: one leaving or coming back keeps the share of life it had. */
  face(players: number) {
    if (players === this.crowd || this.dead) {
      return;
    }

    const weight = (1 + (players - 1) * CROWD) / (1 + (this.crowd - 1) * CROWD);
    this.crowd = players;
    this.maxHp *= weight;
    this.hp *= weight;
    this.soaked *= weight;
  }

  get hpFrac() {
    return Math.max(0, this.hp / this.maxHp);
  }

  /** Under the ground, where nothing reaches it. */
  get sunk() {
    return this.state === "burrow" && this.stateT >= SINK && this.stateT < ERUPT;
  }

  get telegraphing() {
    return (
      (this.state === "wave" && this.stateT < 0.5) ||
      (this.state === "jump" && this.stateT < JUMP_AT) ||
      (this.state === "charge" && this.stateT < CHARGE_AT) ||
      (this.state === "cast" && this.stateT < CAST_AT) ||
      (this.state === "punch" && this.stateT < PUNCH_AT)
    );
  }

  hurtBox() {
    const { half, tall } = this.kind;

    return { bottom: this.y, left: this.x - half, right: this.x + half, top: this.y - tall };
  }

  /** Everything of it that can be struck: its body, and a fist it has just brought down. */
  hurtBoxes() {
    const { bothWays, fists } = this.kind;
    const boxes = [this.hurtBox()];
    const swung = this.state === "punch" && this.stateT >= PUNCH_AT;
    const slammed = this.state === "wave" && bothWays === true && this.stateT >= WAVE_AT;

    const landed =
      this.fell && this.state === "idle" && bothWays === true && this.stateT < FISTS_REST;

    if (fists && (swung || slammed || landed)) {
      const [near, far] = fists;
      const tuck = landed ? FISTS_TUCK : 0;

      for (const side of slammed || landed ? [this.facing, -this.facing] : [this.facing]) {
        const at = [this.x + side * (near - tuck), this.x + side * (far - tuck)];
        const left = Math.min(...at);
        const right = Math.max(...at);
        boxes.push({ bottom: this.y, left, right, top: this.y - FIST_TALL });
      }
    }

    return boxes;
  }

  /** Where a blow from `x` lands: on the fist beside it, or else the middle of its body. */
  woundFrom(x: number) {
    const [, ...fists] = this.hurtBoxes();

    const fist = fists.find(
      ({ left, right }) => Math.abs((left + right) / 2 - x) < Math.abs(this.x - x),
    );

    return fist
      ? { x: (fist.left + fist.right) / 2, y: this.y - FIST_TALL / 2 }
      : { x: this.x + Math.sign(x - this.x) * 8, y: this.y - midriff(this.kind) };
  }

  /** Whether a blast of `r` at a point reaches any of it. */
  within(x: number, y: number, r: number) {
    return this.hurtBoxes().some(
      (box) =>
        Math.hypot(
          Math.max(box.left - x, 0, x - box.right),
          Math.max(box.top - y, 0, y - box.bottom),
        ) < r,
    );
  }

  /** What brushing against it touches: its drawing, without the air under it. */
  bodyBox() {
    return { ...this.hurtBox(), bottom: this.y - (this.kind.hover ?? 0) };
  }

  /** Whether brushing against it hurts: only while it throws its whole weight at someone. */
  get harmful() {
    return this.state === "slam";
  }

  attackBox() {
    const { bothWays, lance, reach } = this.kind;

    if (this.state === "punch" && this.stateT >= PUNCH_AT && this.stateT < PUNCH_END) {
      return this.ahead(reach);
    }

    if (
      lance !== undefined &&
      this.state === "wave" &&
      this.stateT >= WAVE_AT &&
      this.stateT < WAVE_AT + THRUST
    ) {
      const thrust = this.ahead(lance);
      const behind = bothWays ? this.open(lance, -this.facing) : 0;

      return {
        ...thrust,
        left: this.facing > 0 ? this.x - behind : thrust.left,
        right: this.facing > 0 ? thrust.right : this.x + behind,
        top: this.y - THRUST_TALL,
      };
    }

    if (this.state === "charge" && this.stateT >= CHARGE_AT && this.stateT < CHARGE_END) {
      const flank = this.kind.half + 6;
      const prow = this.kind.prow ?? flank;

      return {
        bottom: this.y,
        dmg: 1,
        kb: 260,
        left: this.x - (this.facing > 0 ? flank : prow),
        right: this.x + (this.facing > 0 ? prow : flank),
        top: this.y - Math.min(H, this.kind.tall),
      };
    }

    return null;
  }

  private open(far: number, way: number = this.facing) {
    const over = this.y - TILE;

    for (let d = 0; d < far; d += PROBE) {
      const x = this.x + way * d;

      if (this.grid.solidInRect(x - 1, over - 6, x + 1, over - 2)) {
        return Math.max(0, d - PROBE);
      }
    }

    return far;
  }

  private ahead(blow: number) {
    const far = this.open(blow);
    const left = this.facing > 0 ? this.x : this.x - far;

    return { bottom: this.y, dmg: 1, kb: 200, left, right: left + far, top: this.y - H };
  }

  takeHit(dmg: number, _kb: number, _dir: number) {
    if (this.iframes > 0 || this.dead || this.sunk) {
      return false;
    }

    const room = Math.max(0, this.maxHp * SOAK - this.soaked);
    const bite = Math.min(dmg, room) + Math.max(0, dmg - room) * SOAK_BITE;
    this.hp -= bite;
    this.soaked += bite;
    this.hitFlash = 0.08;
    this.iframes = 0.03;

    if (this.hp <= 0) {
      this.dead = true;
      this.breakLeap();
      this.setState("dead");

      return true;
    }

    if (this.phase === 1 && this.hp <= this.maxHp / 2) {
      this.phase = 2;
      this.breakLeap();
      this.setState("phase");
      this.iframes = 0.6;
    }

    return true;
  }

  private breakLeap() {
    if (this.slamAt && this.grid.solidInRect(this.x - HW, this.y - H, this.x + HW, this.y - 1)) {
      const land = footing(this.grid, { x: this.x, y: this.y }, HW, H) ?? this.slamAt;
      this.x = land.x;
      this.y = land.y;
      this.prevX = land.x;
      this.prevY = land.y;
      this.vy = 0;
    }

    this.slamAt = null;
  }

  private setState(s: BossState) {
    this.fell = this.state === "slam";
    this.state = s;
    this.stateT = 0;
  }

  /** Trailer-mode choreography: force an attack state through the real FSM
   * entry (same transition takeHit/idle use), so telegraphs/timings stay
   * authentic. Never called by gameplay. */
  forceState(s: BossState) {
    this.setState(s);
  }

  step(dt: number, tx: number, ty: number) {
    this.prevX = this.x;
    this.prevY = this.y;
    this.stateT += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.iframes = Math.max(0, this.iframes - dt);
    this.soaked = Math.max(0, this.soaked - this.maxHp * SOAK_DRAIN * dt);
    this.attackCd = Math.max(0, this.attackCd - dt);
    const dx = tx - this.x;
    const dist = Math.abs(dx);

    if (Math.abs(dx) > 4 && (this.state === "idle" || this.state === "intro")) {
      this.facing = dx > 0 ? 1 : -1;
    }

    switch (this.state) {
      case "dead": {
        this.vx = approach(this.vx, 0, 400 * dt);
        break;
      }

      case "intro": {
        this.vx = 0;

        if (this.stateT >= INTRO) {
          this.attackCd = FIRST_BEAT;
          this.setState("idle");
        }

        break;
      }

      case "phase": {
        this.phaseShift(dt);
        break;
      }

      case "idle": {
        this.idle(dt, dx, dist, ty);
        break;
      }

      case "wave": {
        this.wave(dt);
        break;
      }

      case "jump": {
        this.jump(dt, tx, ty);
        break;
      }

      case "slam": {
        this.slam();
        break;
      }

      case "charge": {
        this.charge(dt);
        break;
      }

      case "punch": {
        this.punch(dt);
        break;
      }

      case "cast": {
        this.cast(dt, tx, ty);
        break;
      }

      case "burrow": {
        this.burrow(dt, tx, ty);
        break;
      }

      case "hurt": {
        this.vx = approach(this.vx, 0, 500 * dt);

        if (this.stateT >= 0.2) {
          this.setState("idle");
        }

        break;
      }

      default: {
        break;
      }
    }

    this.applyPhysics(dt);
  }

  private phaseShift(dt: number) {
    this.vx = approach(this.vx, 0, 500 * dt);

    if (this.stateT >= 0.8) {
      const { adds } = this.kind;
      this.pendingAdds = adds.map((name, i) => ({
        name,
        x: this.x + (i - (adds.length - 1) / 2) * 58,
        y: this.y,
      }));
      this.setState("idle");
    }
  }

  private cast(dt: number, tx: number, ty: number) {
    this.vx = approach(this.vx, 0, 500 * dt);

    if (this.stateT >= CAST_AT && this.stateT - dt < CAST_AT) {
      this.pendingMarks = this.rain(tx, ty);
    }

    if (this.stateT >= CAST_DUR) {
      this.endAttack();
    }
  }

  private rain(tx: number, ty: number) {
    const more = this.phase === 2 ? 2 : 0;
    const spots: { x: number; wait: number }[] = [];

    switch (this.kind.rain) {
      case "mortar": {
        for (let i = 0; i < 4 + more; i += 1) {
          const off = i === 0 ? 0 : (i % 2 === 0 ? 1 : -1) * (26 + 22 * Math.ceil(i / 2));
          spots.push({ wait: i * 0.12, x: tx + off });
        }

        break;
      }

      case "march": {
        const dir = tx < this.x ? -1 : 1;

        for (let i = 0; i < 7 + more; i += 1) {
          spots.push({ wait: i * 0.11, x: this.x + dir * (30 + i * 30) });
        }

        break;
      }

      case "ring": {
        for (let i = 0; i < 3 + more / 2; i += 1) {
          for (const side of [-1, 1]) {
            spots.push({ wait: i * 0.26, x: tx + side * (112 - i * 52) });
          }
        }

        break;
      }

      default: {
        const unhandled: never = this.kind.rain;
        throw new Error("unhandled case", { cause: unhandled });
      }
    }

    return spots.flatMap(({ wait, x }) => {
      const land = footing(this.grid, { x, y: ty }, 6, 20);

      return land ? [{ left: MARK_WARN + wait, x: land.x, y: land.y }] : [];
    });
  }

  private burrow(dt: number, tx: number, ty: number) {
    const t = this.stateT;
    this.vx = 0;

    if (t < SINK) {
      return;
    }

    if (t < HUNT_END) {
      const pace = HUNT_PACE * dt;
      const from = t - dt < SINK ? this.x : this.digX;
      this.digX = from + Math.min(Math.max(tx - from, -pace), pace);
      const want = { x: this.digX, y: ty };
      const land = footing(this.grid, want, HW, H) ?? { x: this.x, y: this.y };
      this.x = land.x;
      this.y = land.y;
      this.vy = 0;

      return;
    }

    if (t >= ERUPT && t - dt < ERUPT) {
      this.pendingBlast = { dmg: 1, r: this.kind.slamR, x: this.x, y: this.y - 10 };
    }

    if (t >= BURROW_DUR) {
      this.endAttack();
    }
  }

  private wave(dt: number) {
    this.vx = approach(this.vx, 0, 500 * dt);

    if (this.stateT >= WAVE_AT && this.stateT - dt < WAVE_AT) {
      const n = this.kind.fan;

      for (let i = 0; i < n; i += 1) {
        const s = n === 1 ? 0 : i - (n - 1) / 2;

        if (this.kind.bothWays) {
          this.pendingWaves.push({
            dmg: 1,
            vx: -this.facing * this.kind.waveSpeed,
            x: this.x - this.facing * this.open(this.kind.lance ?? 20, -this.facing),
            y: this.y - 8,
          });
        }

        this.pendingWaves.push({
          dmg: 1,
          vx: this.facing * (this.kind.waveSpeed + s * 22),
          x: this.x + this.facing * this.open(this.kind.lance ?? 20),
          y: this.y - 8 - Math.abs(s) * 6,
        });
      }
    }

    if (this.stateT >= WAVE_DUR) {
      this.endAttack();
    }
  }

  private jump(dt: number, tx: number, ty: number) {
    this.vx = approach(this.vx, 0, 400 * dt);

    if (this.stateT >= 0.34) {
      const want = { x: this.x + Math.min(Math.max(tx - this.x, -LEAP_CAP), LEAP_CAP), y: ty };
      const land = footing(this.grid, want, HW, H) ?? { x: this.x, y: this.y };
      const rise = Math.max(0, this.y - land.y) + LEAP_RISE;
      const fall = rise + land.y - this.y;
      const flight = Math.sqrt((2 * rise) / GRAVITY) + Math.sqrt((2 * fall) / GRAVITY);
      this.slamAt = { x: land.x, y: land.y };
      this.vy = -Math.sqrt(2 * GRAVITY * rise);
      this.vx = (land.x - this.x) / flight;
      this.facing = land.x < this.x ? -1 : 1;
      this.grounded = false;
      this.setState("slam");
    }
  }

  private slam() {
    if (this.grounded && this.stateT > 0.05) {
      this.vx = 0;
      this.pendingBlast = { dmg: 1, r: this.kind.slamR, x: this.x, y: this.y - 6 };
      this.endAttack();
    }
  }

  private charge(dt: number) {
    if (this.stateT < 0.4) {
      this.vx = approach(this.vx, 0, 600 * dt);
    } else if (this.stateT < CHARGE_END) {
      this.vx = this.facing * CHARGE_SPEED;
    } else {
      this.vx = approach(this.vx, 0, 900 * dt);

      if (this.stateT >= CHARGE_DUR) {
        this.endAttack();
      }
    }
  }

  private punch(dt: number) {
    this.vx =
      this.stateT >= PUNCH_AT && this.stateT < PUNCH_END
        ? this.facing * 90
        : approach(this.vx, 0, 600 * dt);

    if (this.stateT >= PUNCH_DUR) {
      this.endAttack();
    }
  }

  private idle(dt: number, dx: number, dist: number, ty: number) {
    if (this.attackCd > 0) {
      const want = this.kind.ranged ? 130 : 60;

      if (dist > want + 20) {
        this.vx = approach(this.vx, Math.sign(dx) * 40, 300 * dt);
      } else if (this.kind.ranged && dist < want - 40) {
        this.vx = approach(this.vx, -Math.sign(dx) * 46, 300 * dt);
      } else {
        this.vx = approach(this.vx, 0, 300 * dt);
      }

      return;
    }

    this.vx = 0;
    this.setState(this.choose(dist, Math.abs(ty - this.y) < LEVEL));
  }

  private choose(dist: number, level: boolean) {
    const { moves } = this.kind;
    const deep = moves.burrow !== undefined;

    if (!level || dist > LOST_SIGHT) {
      const seek = deep ? ("burrow" as const) : ("jump" as const);

      return rand() < 0.35 && moves.cast !== undefined ? ("cast" as const) : seek;
    }

    const fits = {
      burrow: true,
      cast: dist > 40,
      charge: dist > 60 && dist < 240,
      jump: dist > 50,
      punch: dist < this.kind.reach + 14,
      wave: dist < 190,
    } satisfies Record<BossMove, boolean>;

    const pool = MOVES.flatMap((move) => {
      const weight = (moves[move] ?? 0) * (move === this.last ? 0.35 : 1);

      return fits[move] && weight > 0 ? [{ move, weight }] : [];
    });

    let roll = rand() * pool.reduce((sum, p) => sum + p.weight, 0);
    let picked: BossMove = deep ? "burrow" : "jump";

    for (const p of pool) {
      roll -= p.weight;

      if (roll <= 0) {
        picked = p.move;
        break;
      }
    }

    this.last = picked;

    return picked;
  }

  private endAttack() {
    this.attackCd = this.kind.cd[this.phase === 2 ? 1 : 0];
    this.setState("idle");
  }

  private applyPhysics(dt: number) {
    if (!this.grounded) {
      this.vy = Math.min(this.vy + GRAVITY * dt, this.slamAt ? 900 : FALL_CAP);
    }

    if (this.slamAt) {
      this.fly(dt, this.slamAt);

      return;
    }

    this.moveX(this.vx * dt);
    this.moveY(this.vy * dt);
    this.grounded = this.footed();

    if (this.grounded && this.vy > 0) {
      this.vy = 0;
    }
  }

  private fly(dt: number, land: NavPoint) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (this.vy > 0 && this.y >= land.y) {
      this.x = land.x;
      this.y = land.y;
      this.vy = 0;
      this.slamAt = null;
      this.grounded = true;
    }
  }

  private footed() {
    const l = this.x - HW + 2;
    const r = this.x + HW - 2;

    return (
      this.grid.solidInRect(l, this.y, r, this.y + 2) ||
      (this.vy >= 0 && this.y % TILE < 1 && this.grid.oneWayInRect(l, this.y, r, this.y + 1))
    );
  }

  private moveX(dx: number) {
    this.x += dx;

    if (!this.blocked(0)) {
      return;
    }

    if (this.state === "charge" && this.grounded && !this.blocked(TILE)) {
      this.y = Math.floor((this.y - EPS) / TILE) * TILE;
    } else {
      if (dx > 0) {
        this.x = Math.floor((this.x + HW) / TILE) * TILE - HW - EPS;
      } else if (dx < 0) {
        this.x = (Math.floor((this.x - HW) / TILE) + 1) * TILE + HW + EPS;
      }

      this.vx = 0;

      if (this.state === "charge") {
        this.stateT = Math.max(this.stateT, CHARGE_END);
      }
    }
  }

  private blocked(up: number) {
    const foot = this.y - up;

    return this.grid.solidInRect(this.x - HW, foot - H + 2, this.x + HW, foot - 2);
  }

  private moveY(dy: number) {
    const l = this.x - HW + 2;
    const r = this.x + HW - 2;
    this.y += dy;

    if (dy > 0) {
      const top = Math.floor((this.y - EPS) / TILE) * TILE;
      const caught = this.y - dy <= top + 1 && this.grid.oneWayInRect(l, top, r, top + 1);

      if (caught || this.grid.solidInRect(l, this.y - 3, r, this.y)) {
        this.y = Math.floor((this.y - EPS) / TILE) * TILE;
        this.vy = 0;
      }
    } else if (dy < 0) {
      const headTop = this.y - H;

      if (this.grid.solidInRect(l, headTop, r, headTop + 3)) {
        this.y = (Math.floor(headTop / TILE) + 1) * TILE + H + EPS;
        this.vy = 0;
      }
    }
  }
}

export type BossBodyCheckpoint = ReturnType<BossBody["checkpoint"]>;
