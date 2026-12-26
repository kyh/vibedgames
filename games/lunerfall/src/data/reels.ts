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
  /** What still shows of it while it hunts underground. */
  prowl?: Reel;
  rise?: Reel;
}>;

export const BOSS_REELS: Readonly<Record<BossSheet, BossReels>> = {
  blightmaw: {
    charge: { at: 5, clip: "charge", last: 8, to: 8 },
    death: { clip: "death", last: 15, whole: 5 },
    hit: HIT,
    punch: { at: 5, clip: "punch", last: 9, to: 6 },
    prowl: { clip: "prowl", last: 3 },
    rage: { clip: "roar", last: 8 },
    rise: { clip: "rise", last: 8 },
    sink: { clip: "sink", last: 6 },
    spawn: { clip: "spawn", last: 14 },
  },
  cinderking: {
    cast: { at: 5, clip: "cast", last: 9, to: 6 },
    charge: { at: 4, clip: "charge", last: 7, to: 7 },
    death: { clip: "death", last: 15, whole: 5 },
    hit: HIT,
    leap: { at: 4, clip: "leap", last: 9, to: 5 },
    punch: { at: 4, clip: "punch", last: 8, to: 5 },
    rage: { clip: "roar", last: 8 },
    spawn: { clip: "spawn", last: 12 },
    wave: { at: 4, clip: "wave", last: 8, to: 5 },
  },
  pyrewyrm: {
    death: { clip: "death", last: 15, whole: 5 },
    hit: HIT,
    leap: { at: 4, clip: "leap", last: 9, to: 5 },
    punch: { at: 4, clip: "punch", last: 8, to: 5 },
    rage: { clip: "roar", last: 8 },
    spawn: { clip: "spawn", last: 13 },
    wave: { at: 4, clip: "wave", last: 8, to: 5 },
  },
  rimewarden: {
    cast: { at: 5, clip: "cast", last: 9, to: 6 },
    charge: { at: 4, clip: "charge", last: 7, to: 7 },
    death: { clip: "death", last: 15, whole: 5 },
    hit: HIT,
    leap: { at: 4, clip: "leap", last: 9, to: 5 },
    punch: { at: 4, clip: "punch", last: 8, to: 5 },
    rage: { clip: "roar", last: 8 },
    spawn: { clip: "spawn", last: 12 },
    wave: { at: 4, clip: "wave", last: 8, to: 5 },
  },
  sovereign: {
    cast: { at: 6, clip: "cast", last: 10, to: 7 },
    charge: { at: 5, clip: "charge", last: 8, to: 8 },
    death: { clip: "death", last: 14, whole: 4 },
    hit: HIT,
    prowl: { clip: "prowl", last: 3 },
    rage: { clip: "roar", last: 8 },
    rise: { clip: "rise", last: 6 },
    sink: { clip: "sink", last: 5 },
    spawn: { clip: "spawn", last: 13 },
    wave: { at: 4, clip: "wave", last: 8, to: 5 },
  },
};
