import { PUNCH_AT, PUNCH_DUR, PUNCH_END } from "../entities/boss-body.ts";
import type { BossState } from "../entities/boss-body.ts";
import type { EnemyState } from "../entities/enemy-body.ts";
import { LIT_FUSE } from "./enemies.ts";
import type { EnemyKind } from "./enemies.ts";

/** Authoritative state age, in seconds. Cosmetic only; never advances a body. */
export type EnemyAction = {
  state: EnemyState;
  elapsed: number;
};

export type BossAction = {
  state: BossState;
  elapsed: number;
};

export interface ActorPose {
  clip: string;
  frame: number;
}

const frames = (clip: string, first: number, last: number, elapsed: number, duration: number) => {
  const progress = Math.max(0, Math.min(1, elapsed / duration));

  return { clip, frame: Math.min(last, first + Math.floor(progress * (last - first + 1))) };
};

const enemyDeathPose = (kind: EnemyKind, t: number) => {
  if (kind.name === "bomber") {
    return t < LIT_FUSE
      ? frames("electrocute", 0, 7, t, LIT_FUSE)
      : frames("explode", 7, 13, t - LIT_FUSE, 0.4);
  }

  if (kind.name === "warrior") {
    return frames("dead", 0, 17, t, 1.8);
  }

  if (kind.name === "archer") {
    return frames("death", 0, 14, t, 1.5);
  }

  return frames("death", 0, 15, t, 1.6);
};

const meleePose = (kind: EnemyKind, state: EnemyState, t: number) => {
  if (state === "windup") {
    return frames("strike", 0, 2, t, kind.windup ?? 0.3);
  }

  if (state === "attack") {
    return { clip: "strike", frame: 3 };
  }

  if (state === "recover") {
    return frames("strike", 4, 9, t, kind.recover ?? 0.3);
  }

  return null;
};

const chargerPose = (kind: EnemyKind, state: EnemyState, t: number) => {
  if (state === "windup") {
    return frames("strike", 0, 2, t, kind.windup ?? 0.42);
  }

  if (state === "charge") {
    return frames("strike", 3, 5, t, kind.chargeTime ?? 0.45);
  }

  if (state === "recover") {
    return frames("strike", 6, 8, t, kind.recover ?? 0.5);
  }

  return null;
};

const archerPose = (kind: EnemyKind, state: EnemyState, t: number) => {
  if (state === "windup") {
    return frames("shoot", 0, 4, t, kind.windup ?? 0.46);
  }

  if (state === "recover") {
    return frames("shoot", 5, 8, t, 0.25);
  }

  return null;
};

const bomberPose = (kind: EnemyKind, state: EnemyState, t: number) =>
  state === "windup" ? frames("electrocute", 0, 7, t, kind.fuse ?? 0.55) : null;

const attackPose = (kind: EnemyKind, state: EnemyState, t: number) => {
  switch (kind.behavior) {
    case "melee": {
      return meleePose(kind, state, t);
    }

    case "charger": {
      return chargerPose(kind, state, t);
    }

    case "archer": {
      return archerPose(kind, state, t);
    }

    case "bomber": {
      return bomberPose(kind, state, t);
    }

    default: {
      return null;
    }
  }
};

/** Contact indices measured from the original atlas tags, not new artwork.
 * Warrior Strike 3 / Archer Shoot 5 / Spearman Strike 3 are the forward contacts.
 * Spearman's separately named Charge draws an overhead plant, not its flat lunge.
 * Normal locomotion keeps its existing authored loop (null).
 */
export const enemyPose = (kind: EnemyKind, action: EnemyAction) => {
  const t = action.elapsed;

  if (action.state === "spawn") {
    return frames("spawn", 0, 7, t, 0.4);
  }

  if (action.state === "hurt") {
    return frames("hit", 0, 2, t, 0.2);
  }

  if (action.state === "dead") {
    return enemyDeathPose(kind, t);
  }

  return attackPose(kind, action.state, t);
};

const punchPose = (t: number) => {
  if (t < PUNCH_AT) {
    return frames("fire-punch", 0, 5, t, PUNCH_AT);
  }

  if (t < PUNCH_END) {
    return { clip: "fire-punch", frame: 6 };
  }

  return frames("fire-punch", 7, 16, t - PUNCH_END, PUNCH_DUR - PUNCH_END);
};

const wavePose = (t: number) => {
  if (t < 0.5) {
    return frames("flame-wave", 0, 6, t, 0.5);
  }

  if (t < 0.6) {
    return { clip: "flame-wave", frame: 7 };
  }

  return frames("flame-wave", 8, 17, t - 0.6, 0.25);
};

const chargePose = (t: number) => {
  if (t < 0.4) {
    return frames("fire-punch", 0, 5, t, 0.4);
  }

  if (t < 0.82) {
    return frames("dash", 0, 3, (t - 0.4) % 0.2, 0.2);
  }

  return { clip: "dash", frame: 3 };
};

const bossPose = (state: BossState, t: number, landed: boolean) => {
  switch (state) {
    case "punch": {
      return punchPose(t);
    }

    case "wave": {
      return wavePose(t);
    }

    case "jump": {
      return frames("flame-slam", 0, 7, t, 0.34);
    }

    case "slam": {
      return frames("flame-slam", 8, 10, t, 0.2);
    }

    case "charge": {
      return chargePose(t);
    }

    case "phase": {
      return frames("flame-slam", 0, 10, t, 0.8);
    }

    case "hurt": {
      return frames("hit", 0, 2, t, 0.2);
    }

    case "dead": {
      return frames("death", 0, 22, t, 0.95);
    }

    case "idle": {
      return landed && t < 0.24 ? frames("flame-slam", 11, 18, t, 0.24) : null;
    }

    case "intro": {
      return null;
    }

    default: {
      return null;
    }
  }
};

/** One bounded transition memory lets a real slam landing finish its drawing.
 * A first/late idle baseline cannot invent that landing, and a new state always
 * interrupts it. All other poses derive directly from the supplied sim age.
 */
export class BossActing {
  private previous: BossState | null = null;
  private previousAge = 0;
  private landed = false;

  reset() {
    this.previous = null;
    this.previousAge = 0;
    this.landed = false;
  }

  pose(action: BossAction) {
    const { state, elapsed: t } = action;

    if (state !== this.previous) {
      this.landed = this.previous === "slam" && state === "idle";
    } else if (t < this.previousAge) {
      this.landed = false;
    }

    this.previous = state;
    this.previousAge = t;

    return bossPose(state, t, this.landed);
  }
}
