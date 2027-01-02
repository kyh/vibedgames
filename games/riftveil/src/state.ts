import type { Aloft } from "./arena.ts";
import type { Effects } from "./elements.ts";

export interface Point {
  x: number;
  z: number;
}

/** Something a spell left in the arena. All of it follows from `life`. */
export interface Zone extends Point {
  id: number;
  /** Seat of the caster. */
  i: number;
  kind: string;
  /** Unit vector from the caster to the aim. */
  fx: number;
  fz: number;
  life: number;
  duration: number;
  radius: number;
  /** How far a lane runs before cover stops it. 0 for the rest. */
  length: number;
  bonus: number;
  /** Seats a lane has already struck. */
  hits: number[];
}

export interface Shot extends Point {
  id: number;
  i: number;
  kind: string;
  life: number;
  bonus: number;
  vx: number;
  vz: number;
}

/**
 * What the picture and the sound react to. `cast` and `release` frame a spell, `fire` a bolt,
 * `strike` a blow to an area, `hit` and `ko` a fighter. `fizzle` is a spell broken off by `owner`
 * before its release.
 */
export interface CombatEvent extends Point {
  id: number;
  k: string;
  i: number;
  t: number;
  spell?: string;
  owner?: number;
  damage?: number;
  radius?: number;
  boltId?: number;
  /** Where a spell was aimed. */
  tx?: number;
  tz?: number;
  pushX?: number;
  pushZ?: number;
  /** The blow knocks its victim off the feet. */
  heavy?: boolean;
}

export type Aura = "" | "jade" | "mirror" | "shell" | "shroud";

export interface Fighter extends Point, Effects, Aloft {
  /** Index of the hero. */
  kit: number;
  /** Seat a beaten player watches. */
  target: number;
  /** Seat a bot in this place goes after, or -1. */
  foe: number;
  /** No person plays this seat. */
  bot: boolean;
  h: number;
  vx: number;
  vz: number;
  dx: number;
  dz: number;
  fx: number;
  fz: number;
  cd: number[];
  dash: number;
  /** Seconds nothing can touch the fighter after a teleport. */
  ward: number;
  doubleJumped: boolean;
  jumpHeld: boolean;
  jumpCd: number;
  /** Seconds left in which a press that came too early still counts. */
  jumpWish: number;
  dashWish: number;
  fireWish: number;
  fireHeld: boolean;
  escapeCd: number;
  recovery: number;
  dashHeld: boolean;
  /** Slot being wound up, or -1. */
  castSlot: number;
  /** Seconds until it is released. */
  cast: number;
  castX: number;
  castZ: number;
  /** Seconds left of the slow follow-through. */
  hold: number;
  /** Seconds left frozen solid. */
  root: number;
  /** Seconds left knocked off the feet. */
  reel: number;
  /** Seconds left of a leap or lunge of its own. */
  leap: number;
  aura: Aura;
  auraT: number;
  /** Upgrades picked so far, as indices into `upgradeSlots`. */
  up: number[];
  pick: number;
}

export interface Input {
  x?: number;
  z?: number;
  aim?: { x: number; z: number };
  pick?: number;
  jump?: boolean;
  dashTap?: boolean;
  /** One for each slot: true fires, dodges or casts at `aim`. */
  keys?: boolean[];
}

export interface Round {
  phase: "ready" | "draw" | "pick" | "fight" | "end";
  time: number;
  r: number;
  coverHp: number[];
  shots: Shot[];
  zones: Zone[];
  p: Fighter[];
}

export interface Game extends Round {
  t: number;
  round: number;
  score: number[];
  id: number;
  events: CombatEvent[];
  win?: number;
}

export const at = <T>(items: readonly T[], index: number) => {
  const value = items[index];

  if (value === undefined) {
    throw new RangeError(`Missing item at ${index}`);
  }

  return value;
};
