import { PUNCH_AT, PUNCH_DUR, PUNCH_END } from "../entities/boss-body.ts";
import type { BossState } from "../entities/boss-body.ts";
import { PLUNGE_HANG } from "../entities/enemy-body.ts";
import type { EnemyState } from "../entities/enemy-body.ts";
import type { EnemyName } from "./animations.ts";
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

const DEATHS = {
  archer: [14, 1.5],
  bomber: [13, 0.4],
  fallen: [16, 1.4],
  lantern: [3, 0.5],
  spearman: [15, 1.6],
  stormcaller: [14, 1.5],
  warden: [17, 1.8],
  warrior: [17, 1.8],
} satisfies Record<EnemyName, readonly [last: number, seconds: number]>;

const enemyDeathPose = (kind: EnemyKind, t: number) => {
  const [last, seconds] = DEATHS[kind.name];

  if (kind.name === "bomber") {
    return t < LIT_FUSE
      ? frames("electrocute", 0, 7, t, LIT_FUSE)
      : frames("explode", 7, last, t - LIT_FUSE, seconds);
  }

  return frames(kind.sheet === "warrior" ? "dead" : "death", 0, last, t, seconds);
};

const meleePose = (kind: EnemyKind, state: EnemyState, t: number) => {
  const [clip, last] = kind.guard === undefined ? ["strike", 9] : ["slashes", 10];

  if (state === "windup") {
    return frames(clip, 0, 2, t, kind.windup ?? 0.3);
  }

  if (state === "attack") {
    return { clip, frame: 3 };
  }

  if (state === "recover") {
    return frames(clip, 4, last, t, kind.recover ?? 0.3);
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
  const clip = kind.behavior === "storm" ? "super-shoot" : "shoot";

  if (state === "windup") {
    return frames(clip, 0, 4, t, kind.windup ?? 0.46);
  }

  if (state === "recover") {
    return frames(clip, 5, 8, t, kind.recover ?? 0.25);
  }

  return null;
};

const bomberPose = (kind: EnemyKind, state: EnemyState, t: number) =>
  state === "windup" ? frames("electrocute", 0, 7, t, kind.fuse ?? 0.55) : null;

const flyerPose = (kind: EnemyKind, state: EnemyState, t: number) => {
  if (state === "windup") {
    return frames("windup", 0, 4, t, kind.windup ?? 0.55);
  }

  if (state === "charge") {
    return frames("swoop", 0, 1, t, kind.chargeTime ?? 0.6);
  }

  return state === "recover" ? frames("recover", 0, 3, t, kind.recover ?? 1) : null;
};

const rivalPose = (kind: EnemyKind, state: EnemyState, t: number) => {
  if (state === "windup") {
    return frames("skill", 3, 13, t, 0.24);
  }

  if (state === "charge") {
    return frames("skill", 14, 17, t, kind.chargeTime ?? 0.3);
  }

  if (state === "brace") {
    return frames("surprise-jump", 0, 13, t, 0.5);
  }

  if (state === "plunge") {
    return t < PLUNGE_HANG ? { clip: "attack", frame: 12 } : { clip: "attack", frame: 14 };
  }

  return state === "recover" ? frames("skill", 18, 28, t, kind.recover ?? 0.7) : null;
};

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

    case "flyer": {
      return flyerPose(kind, state, t);
    }

    case "storm": {
      return archerPose(kind, state, t);
    }

    case "rival": {
      return rivalPose(kind, state, t);
    }

    default: {
      const unhandled: never = kind.behavior;
      throw new Error("unhandled case", { cause: unhandled });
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
    if (kind.name === "fallen") {
      return frames("attack", 12, 22, t, 0.4);
    }

    return frames("spawn", 0, kind.name === "lantern" ? 3 : 7, t, 0.4);
  }

  if (action.state === "hurt" || action.state === "stagger") {
    const reel = action.state === "hurt" ? t : 0.07 + (t % 0.32) * 0.4;

    return frames(kind.name === "fallen" ? "hurt" : "hit", 0, 2, reel, 0.2);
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
