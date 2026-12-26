import { CAST_AT, ERUPT, PUNCH_AT, PUNCH_DUR, PUNCH_END, SINK } from "../entities/boss-body.ts";
import type { BossState } from "../entities/boss-body.ts";
import { PLUNGE_HANG } from "../entities/enemy-body.ts";
import type { EnemyState } from "../entities/enemy-body.ts";
import { LIT_FUSE } from "./enemies.ts";
import type { EnemyKind } from "./enemies.ts";
import { LAST_FRAME } from "./figure-clips.ts";
import type { FigureClip } from "./figure-clips.ts";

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

/** Seconds a slain boss holds together before the last blast takes it apart. */
export const BOSS_BREAKS = 0.66;

const frames = (clip: string, first: number, last: number, elapsed: number, duration: number) => {
  const progress = Math.max(0, Math.min(1, elapsed / duration));

  return { clip, frame: Math.min(last, first + Math.floor(progress * (last - first + 1))) };
};

const DEATH_MS = 0.76;

const full = (clip: FigureClip, elapsed: number, duration: number) =>
  frames(clip, 0, LAST_FRAME[clip], elapsed, duration);

const throb = (elapsed: number) => ({ clip: "windup", frame: 3 + (Math.floor(elapsed * 16) % 4) });

const deathPose = (kind: EnemyKind, t: number) => {
  if (kind.behavior !== "bomber") {
    return full("death", t, DEATH_MS);
  }

  return t < LIT_FUSE ? throb(t) : full("death", 0.4 + (t - LIT_FUSE) * 2, DEATH_MS);
};

/** The drawing a foe holds; locomotion keeps its own loop (null). */
export const enemyPose = (kind: EnemyKind, { elapsed: t, state }: EnemyAction) => {
  switch (state) {
    case "spawn": {
      return full("spawn", t, 0.4);
    }

    case "windup": {
      return kind.behavior === "bomber" && t > 0.2
        ? throb(t)
        : full("windup", t, kind.windup ?? kind.fuse ?? 0.4);
    }

    case "brace": {
      return full("windup", t, 0.5);
    }

    case "raise": {
      return full("raise", t, 0.28);
    }

    case "attack": {
      return full("strike", t, kind.active ?? 0.14);
    }

    case "charge": {
      return full("strike", t, 0.16);
    }

    case "plunge": {
      return t < PLUNGE_HANG ? { clip: "windup", frame: LAST_FRAME.windup } : full("strike", 1, 1);
    }

    case "recover": {
      return full("recover", t, kind.recover ?? 0.3);
    }

    case "hurt": {
      return full("hit", t, 0.2);
    }

    case "stagger": {
      return full("hit", 0.03 + (t % 0.32) * 0.4, 0.2);
    }

    case "dead": {
      return deathPose(kind, t);
    }

    case "chase": {
      return null;
    }

    default: {
      const unhandled: never = state;
      throw new Error("unhandled case", { cause: unhandled });
    }
  }
};

const punchPose = (t: number) => {
  if (t < PUNCH_AT) {
    return full("windup", t, PUNCH_AT);
  }

  return t < PUNCH_END
    ? full("strike", t - PUNCH_AT, 0.08)
    : full("recover", t - PUNCH_END, PUNCH_DUR - PUNCH_END);
};

const throwPose = (t: number, at: number) =>
  t < at ? full("windup", t, at) : full("strike", t - at, 0.12);

const burrowPose = (t: number) => {
  if (t < SINK) {
    return frames("spawn", 0, LAST_FRAME.spawn, SINK - t, SINK);
  }

  return t < ERUPT ? { clip: "spawn", frame: 0 } : full("strike", t - ERUPT, 0.3);
};

const bossPose = (state: BossState, t: number, landed: boolean) => {
  switch (state) {
    case "punch": {
      return punchPose(t);
    }

    case "wave": {
      return throwPose(t, 0.5);
    }

    case "cast": {
      return throwPose(t, CAST_AT);
    }

    case "burrow": {
      return burrowPose(t);
    }

    case "jump": {
      return full("windup", t, 0.34);
    }

    case "slam": {
      return { clip: "windup", frame: LAST_FRAME.windup - 1 };
    }

    case "charge": {
      return throwPose(t, 0.4);
    }

    case "phase": {
      return full("windup", t % 0.3, 0.3);
    }

    case "hurt": {
      return full("hit", t, 0.2);
    }

    case "dead": {
      return full("death", t < BOSS_BREAKS ? t * 0.3 : 0.2 + (t - BOSS_BREAKS) * 3, 1.1);
    }

    case "idle": {
      return landed && t < 0.24 ? full("recover", t, 0.24) : null;
    }

    case "intro": {
      return full("spawn", t, 0.7);
    }

    default: {
      const unhandled: never = state;
      throw new Error("unhandled case", { cause: unhandled });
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
