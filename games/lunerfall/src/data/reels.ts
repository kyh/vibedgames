import type { EnemyName } from "./animations.ts";
import type { BossSheet } from "./bosses.ts";

/** A blow as the artist drew it: wound up before frame `at`, landing until `to`, then spent until `last`. */
export type Blow = Readonly<{ clip: string; at: number; to: number; last: number }>;

/** A whole clip, played once from its first frame to its last. */
export type Reel = Readonly<{ clip: string; last: number }>;

/** Which of a foe's own drawings stand for what it does. */
export type FoeReels = Readonly<{
  spawn: Reel;
  hit: Reel;
  death: Reel;
  blow: Blow;
  /** Its point goes up, then `held` keeps it there. */
  raise?: Reel & { held: readonly [number, number] };
  plunge?: Reel;
}>;

const SPAWN: Reel = { clip: "spawn", last: 7 };
const RISEN: Reel = { clip: "spawn", last: 4 };
const HIT: Reel = { clip: "hit", last: 2 };

/** Contact frames counted off the sheets themselves; a foe with no blow of its own lands nothing. */
export const FOE_REELS = {
  archer: {
    blow: { at: 5, clip: "shoot", last: 8, to: 4 },
    death: { clip: "death", last: 14 },
    hit: HIT,
    spawn: SPAWN,
  },
  bomber: {
    blow: { at: 8, clip: "electrocute", last: 11, to: 7 },
    death: { clip: "explode", last: 13 },
    hit: HIT,
    spawn: SPAWN,
  },
  fallen: {
    blow: { at: 5, clip: "attack", last: 9, to: 6 },
    death: { clip: "death", last: 13 },
    hit: HIT,
    plunge: { clip: "plunge", last: 1 },
    spawn: RISEN,
  },
  moth: {
    blow: { at: 5, clip: "attack", last: 10, to: 6 },
    death: { clip: "death", last: 8 },
    hit: HIT,
    spawn: { clip: "spawn", last: 5 },
  },
  spearman: {
    blow: { at: 3, clip: "strike", last: 8, to: 5 },
    death: { clip: "death", last: 15 },
    hit: HIT,
    raise: { clip: "charge", held: [7, 9], last: 7 },
    spawn: SPAWN,
  },
  stormcaller: {
    blow: { at: 7, clip: "attack", last: 14, to: 6 },
    death: { clip: "death", last: 11 },
    hit: HIT,
    spawn: RISEN,
  },
  warden: {
    blow: { at: 7, clip: "attack", last: 14, to: 8 },
    death: { clip: "death", last: 14 },
    hit: HIT,
    spawn: RISEN,
  },
  warrior: {
    blow: { at: 3, clip: "strike", last: 9, to: 3 },
    death: { clip: "dead", last: 17 },
    hit: HIT,
    raise: { clip: "slashes", held: [3, 8], last: 2 },
    spawn: SPAWN,
  },
} satisfies Record<EnemyName, FoeReels>;

/** The same for a boss, a drawing for every move it has. */
export type BossReels = Readonly<{
  /** How it steps in. */
  spawn: Reel;
  /** What it does with its rage as its second half begins. */
  rage: Reel;
  hit: Reel;
  /** Whole until `whole`, then in pieces. */
  death: Reel & { whole: number };
  punch?: Blow;
  wave?: Blow;
  cast?: Blow;
  charge?: Blow;
  /** Up, over and down, all on one clip. */
  leap?: Blow;
  sink?: Reel;
  rise?: Reel;
}>;

export const BOSS_REELS: Readonly<Record<BossSheet, BossReels>> = {
  blightmaw: {
    charge: { at: 5, clip: "charge", last: 9, to: 9 },
    death: { clip: "death", last: 14, whole: 2 },
    hit: HIT,
    punch: { at: 5, clip: "punch", last: 10, to: 5 },
    rage: { clip: "punch", last: 4 },
    rise: { clip: "rise", last: 12 },
    sink: { clip: "sink", last: 10 },
    spawn: RISEN,
  },
  cinderking: {
    cast: { at: 7, clip: "cast", last: 14, to: 7 },
    charge: { at: 3, clip: "charge", last: 8, to: 8 },
    death: { clip: "death", last: 14, whole: 7 },
    hit: HIT,
    leap: { at: 7, clip: "cast", last: 14, to: 7 },
    punch: { at: 3, clip: "punch", last: 9, to: 3 },
    rage: { clip: "cast", last: 6 },
    spawn: RISEN,
    wave: { at: 5, clip: "wave", last: 10, to: 5 },
  },
  rimewarden: {
    cast: { at: 12, clip: "cast", last: 23, to: 12 },
    charge: { at: 5, clip: "charge", last: 10, to: 10 },
    death: { clip: "death", last: 13, whole: 1 },
    hit: HIT,
    leap: { at: 3, clip: "leap", last: 6, to: 3 },
    punch: { at: 5, clip: "punch", last: 9, to: 5 },
    rage: { clip: "cast", last: 11 },
    spawn: RISEN,
    wave: { at: 3, clip: "wave", last: 8, to: 3 },
  },
  salamander: {
    death: { clip: "death", last: 22, whole: 13 },
    hit: HIT,
    leap: { at: 8, clip: "flame-slam", last: 18, to: 10 },
    punch: { at: 6, clip: "fire-punch", last: 16, to: 6 },
    rage: { clip: "flame-slam", last: 10 },
    spawn: { clip: "flame-slam", last: 18 },
    wave: { at: 7, clip: "flame-wave", last: 17, to: 7 },
  },
  sovereign: {
    cast: { at: 11, clip: "cast", last: 16, to: 11 },
    charge: { at: 6, clip: "charge", last: 8, to: 8 },
    death: { clip: "death", last: 11, whole: 3 },
    hit: HIT,
    rage: { clip: "cast", last: 10 },
    rise: { clip: "rise", last: 7 },
    sink: { clip: "sink", last: 5 },
    spawn: RISEN,
    wave: { at: 6, clip: "wave", last: 13, to: 8 },
  },
};
