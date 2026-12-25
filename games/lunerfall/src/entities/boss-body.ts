import { TILE } from "../config.ts";
import type { EnemyName } from "../data/animations.ts";
import { bossKind } from "../data/bosses.ts";
import type { BossKind } from "../data/bosses.ts";
import type { Grid } from "../sys/grid.ts";
import { footing } from "../sys/nav.ts";
import type { NavPoint } from "../sys/nav.ts";
import { rand } from "../sys/rng.ts";

const GRAVITY = 1400;
const FALL_CAP = 460;
const EPS = 0.0001;
const HW = 18;
const H = 42;
const CHARGE_SPEED = 300;
const LEAP_CAP = 380;
const LEAP_RISE = 74;
const LEVEL = 30;
const LOST_SIGHT = 230;
const INTRO = 1.6;
const FIRST_BEAT = 0.5;
export const PUNCH_AT = 0.4;
export const PUNCH_END = 0.54;
export const PUNCH_DUR = 0.76;

export type BossState =
  | "intro"
  | "idle"
  | "wave"
  | "jump"
  | "slam"
  | "charge"
  | "punch"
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
  readonly maxHp: number;
  state: BossState = "intro";
  stateT = 0;
  phase = 1;
  dead = false;
  hitFlash = 0;
  iframes = 0;

  private attackCd = 1;
  /** Where a leap in flight comes down: it passes through everything until then. */
  slamAt: NavPoint | null = null;
  pendingWaves: Wave[] = [];
  pendingBlast: Blast | null = null;
  pendingAdds: Add[] | null = null;
  readonly kind: BossKind;

  /** Exact authority state; excludes grid, kit and presentation callbacks. */
  checkpoint() {
    return {
      attackCd: this.attackCd,
      dead: this.dead,
      facing: this.facing,
      grounded: this.grounded,
      hitFlash: this.hitFlash,
      hp: this.hp,
      iframes: this.iframes,
      pendingAdds: structuredClone(this.pendingAdds),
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
    this.state = state.state;
    this.stateT = state.stateT;
    this.phase = state.phase;
    this.dead = state.dead;
    this.hitFlash = state.hitFlash;
    this.iframes = state.iframes;
    this.attackCd = state.attackCd;
    this.slamAt = structuredClone(state.slamAt);
    this.pendingWaves = structuredClone(state.pendingWaves);
    this.pendingBlast = structuredClone(state.pendingBlast);
    this.pendingAdds = structuredClone(state.pendingAdds);
  }

  private readonly grid: Grid;

  constructor(grid: Grid, x: number, y: number, biome: number) {
    this.grid = grid;
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.kind = bossKind(biome);
    this.maxHp = Math.round((34 + biome * 20 * (1 + (biome - 1) * 0.35)) * this.kind.hpMul);
    this.hp = this.maxHp;
  }

  get hpFrac() {
    return Math.max(0, this.hp / this.maxHp);
  }
  get telegraphing() {
    return (
      (this.state === "wave" && this.stateT < 0.5) ||
      (this.state === "jump" && this.stateT < 0.34) ||
      (this.state === "charge" && this.stateT < 0.4) ||
      (this.state === "punch" && this.stateT < PUNCH_AT)
    );
  }

  hurtBox() {
    return { bottom: this.y, left: this.x - HW, right: this.x + HW, top: this.y - H };
  }

  /** Whether brushing against it hurts: never while it is still arriving, or already falling. */
  get harmful() {
    return !this.dead && this.state !== "intro";
  }

  attackBox() {
    if (this.state === "punch" && this.stateT >= PUNCH_AT && this.stateT < PUNCH_END) {
      const reach = 30;
      const front = this.facing > 0 ? this.x : this.x - reach;

      return {
        bottom: this.y,
        dmg: 1,
        kb: 200,
        left: front,
        right: front + reach,
        top: this.y - H,
      };
    }

    if (this.state === "charge" && this.stateT >= 0.4 && this.stateT < 0.82) {
      return {
        bottom: this.y,
        dmg: 1,
        kb: 260,
        left: this.x - HW - 6,
        right: this.x + HW + 6,
        top: this.y - H,
      };
    }

    return null;
  }

  takeHit(dmg: number, _kb: number, _dir: number) {
    if (this.iframes > 0 || this.dead) {
      return false;
    }

    this.hp -= dmg;
    this.hitFlash = 0.08;
    this.iframes = 0.03;

    if (this.hp <= 0) {
      this.dead = true;
      this.slamAt = null;
      this.setState("dead");

      return true;
    }

    if (this.phase === 1 && this.hp <= this.maxHp / 2) {
      this.phase = 2;
      this.slamAt = null;
      this.setState("phase");
      this.iframes = 0.6;
    }

    return true;
  }

  private setState(s: BossState) {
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

  private wave(dt: number) {
    this.vx = approach(this.vx, 0, 500 * dt);

    if (this.stateT >= 0.5 && this.pendingWaves.length === 0 && this.stateT < 0.56) {
      const n = this.kind.fan;

      for (let i = 0; i < n; i += 1) {
        const s = n === 1 ? 0 : i - (n - 1) / 2;
        this.pendingWaves.push({
          dmg: 1,
          vx: this.facing * (this.kind.waveSpeed + s * 22),
          x: this.x + this.facing * 20,
          y: this.y - 8 - Math.abs(s) * 6,
        });
      }
    }

    if (this.stateT >= 0.85) {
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
    } else if (this.stateT < 0.82) {
      this.vx = this.facing * CHARGE_SPEED;
    } else {
      this.vx = approach(this.vx, 0, 900 * dt);

      if (this.stateT >= 0.98) {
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
    const r = rand();
    const level = Math.abs(ty - this.y) < LEVEL;

    if (!level || dist > LOST_SIGHT) {
      this.setState("jump");
    } else if (this.kind.charges && dist > 70 && dist < 240 && r < 0.4) {
      this.setState("charge");
    } else if (dist < 42 && !this.kind.ranged) {
      this.setState("punch");
    } else if (this.kind.ranged) {
      this.setState(r < 0.7 ? "wave" : "jump");
    } else if (dist < 150) {
      this.setState(r < 0.55 ? "wave" : "jump");
    } else {
      this.setState("jump");
    }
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

    if (this.grid.solidInRect(this.x - HW, this.y - H + 2, this.x + HW, this.y - 2)) {
      if (dx > 0) {
        this.x = Math.floor((this.x + HW) / TILE) * TILE - HW - EPS;
      } else if (dx < 0) {
        this.x = (Math.floor((this.x - HW) / TILE) + 1) * TILE + HW + EPS;
      }

      this.vx = 0;
    }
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
