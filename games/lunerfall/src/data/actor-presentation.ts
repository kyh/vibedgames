import {
  CAST_AT,
  CAST_DUR,
  CHARGE_AT,
  CHARGE_DUR,
  CHARGE_END,
  ERUPT,
  INTRO,
  JUMP_AT,
  PUNCH_AT,
  PUNCH_DUR,
  PUNCH_END,
  SINK,
  WAVE_AT,
  WAVE_DUR,
} from "../entities/boss-body.ts";
import type { BossState } from "../entities/boss-body.ts";
import { PLUNGE_HANG } from "../entities/enemy-body.ts";
import type { EnemyState } from "../entities/enemy-body.ts";
import { LIT_FUSE } from "./enemies.ts";
import type { EnemyKind } from "./enemies.ts";
import { BOSS_REELS, FOE_REELS } from "./reels.ts";
import type { Blow, BossReels, FoeReels, Reel } from "./reels.ts";
import type { BossSheet } from "./bosses.ts";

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

const reel = ({ clip, last }: Reel, elapsed: number, duration: number) =>
  frames(clip, 0, last, elapsed, duration);

const windup = ({ at, clip }: Blow, elapsed: number, duration: number) =>
  frames(clip, 0, at - 1, elapsed, duration);

const landing = ({ at, clip, to }: Blow, elapsed: number, duration: number) =>
  frames(clip, at, to, elapsed, duration);

const spent = ({ clip, last, to }: Blow, elapsed: number, duration: number) =>
  frames(clip, Math.min(to + 1, last), last, elapsed, duration);

const DEATH_TIME = 1.1;
const FUSE_FRAMES = 5;
const RAISE_TIME = 0.28;
const FLURRY = 0.055;

const deathPose = (kind: EnemyKind, { clip, last }: Reel, t: number) => {
  if (kind.behavior !== "bomber") {
    return frames(clip, 0, last, t, DEATH_TIME);
  }

  return t < LIT_FUSE
    ? frames(clip, 0, FUSE_FRAMES, t, LIT_FUSE)
    : frames(clip, FUSE_FRAMES + 1, last, t - LIT_FUSE, 0.6);
};

const raisePose = ({ blow, raise }: FoeReels, t: number) => {
  if (!raise) {
    return windup(blow, t, RAISE_TIME);
  }

  if (t < RAISE_TIME) {
    return reel(raise, t, RAISE_TIME);
  }

  const [from, to] = raise.held;

  return {
    clip: raise.clip,
    frame: from + (Math.floor((t - RAISE_TIME) / FLURRY) % (to - from + 1)),
  };
};

const plungePose = ({ blow, plunge }: FoeReels, t: number) => {
  if (!plunge) {
    return landing(blow, t, 0.2);
  }

  return { clip: plunge.clip, frame: t < PLUNGE_HANG ? 0 : plunge.last };
};

/** The drawing a foe holds; locomotion keeps its own loop (null). */
export const enemyPose = (kind: EnemyKind, { elapsed: t, state }: EnemyAction) => {
  const reels: FoeReels = FOE_REELS[kind.name];

  switch (state) {
    case "spawn": {
      return reel(reels.spawn, t, 0.4);
    }

    case "windup": {
      return windup(reels.blow, t, kind.windup ?? kind.fuse ?? 0.4);
    }

    case "brace": {
      return windup(reels.blow, t, 0.5);
    }

    case "raise": {
      return raisePose(reels, t);
    }

    case "attack": {
      return landing(reels.blow, t, kind.active ?? 0.14);
    }

    case "charge": {
      return landing(reels.blow, t, kind.chargeTime ?? 0.4);
    }

    case "plunge": {
      return plungePose(reels, t);
    }

    case "recover": {
      return spent(reels.blow, t, kind.recover ?? 0.3);
    }

    case "hurt": {
      return reel(reels.hit, t, 0.2);
    }

    case "stagger": {
      return { clip: reels.hit.clip, frame: 1 + (Math.floor(t * 7) % 2) };
    }

    case "dead": {
      return deathPose(kind, reels.death, t);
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

const LAND_TIME = 0.42;

const blowPose = (blow: Blow | undefined, t: number, at: number, through: number, end: number) => {
  if (!blow) {
    return null;
  }

  if (t < at) {
    return windup(blow, t, at);
  }

  return t < through
    ? landing(blow, t - at, through - at)
    : spent(blow, t - through, Math.max(0.05, end - through));
};

const dashPose = (blow: Blow | undefined, t: number) => {
  if (!blow) {
    return null;
  }

  if (t < CHARGE_AT) {
    return windup(blow, t, CHARGE_AT);
  }

  return t < CHARGE_END
    ? landing(blow, (t - CHARGE_AT) % 0.24, 0.24)
    : spent(blow, t - CHARGE_END, CHARGE_DUR - CHARGE_END);
};

const PROWL = 0.36;

const burrowPose = ({ prowl, rise, sink }: BossReels, t: number) => {
  if (t < SINK) {
    return sink ? reel(sink, t, SINK) : null;
  }

  if (t < ERUPT) {
    return prowl ? reel(prowl, (t - SINK) % PROWL, PROWL) : null;
  }

  return rise ? reel(rise, t - ERUPT, 0.55) : null;
};

const breakPose = ({ clip, last, whole }: BossReels["death"], t: number) =>
  t < BOSS_BREAKS
    ? frames(clip, 0, whole, t, BOSS_BREAKS)
    : frames(clip, whole + 1, last, t - BOSS_BREAKS, 1);

const bossPose = (reels: BossReels, { elapsed: t, state }: BossAction, landed: boolean) => {
  switch (state) {
    case "punch": {
      return blowPose(reels.punch, t, PUNCH_AT, PUNCH_END, PUNCH_DUR);
    }

    case "wave": {
      return blowPose(reels.wave, t, WAVE_AT, WAVE_AT + 0.1, WAVE_DUR);
    }

    case "cast": {
      return blowPose(reels.cast, t, CAST_AT, CAST_AT + 0.1, CAST_DUR);
    }

    case "burrow": {
      return burrowPose(reels, t);
    }

    case "jump": {
      return reels.leap ? windup(reels.leap, t, JUMP_AT) : null;
    }

    case "slam": {
      return reels.leap ? landing(reels.leap, t, 0.2) : null;
    }

    case "charge": {
      return dashPose(reels.charge, t);
    }

    case "phase": {
      return reel(reels.rage, t, 0.8);
    }

    case "hurt": {
      return reel(reels.hit, t, 0.2);
    }

    case "dead": {
      return breakPose(reels.death, t);
    }

    case "idle": {
      return landed && reels.leap && t < LAND_TIME ? spent(reels.leap, t, LAND_TIME) : null;
    }

    case "intro": {
      return t < INTRO ? reel(reels.spawn, t, reels.spawn.last > 9 ? INTRO : 0.6) : null;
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
  private readonly reels: BossReels;

  constructor(sheet: BossSheet) {
    this.reels = BOSS_REELS[sheet];
  }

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

    return bossPose(this.reels, action, this.landed);
  }
}
