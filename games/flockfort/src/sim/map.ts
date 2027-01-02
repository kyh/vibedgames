import { GRID } from "../shared/constants.ts";
import type { Hill } from "./hills.ts";
import type { Relief } from "./relief.ts";

export const TILE = { fence: 2, grass: 0, rock: 3, tree: 1, water: 4 } as const;

/** What hides things on a tile: nothing, a bush, or a trunk or rock. */
export const COVER = { leaf: 1, none: 0, solid: 2 } as const;

export const MID = GRID / 2;
export const PEN = { x0: MID - 5, x1: MID + 5, y0: MID - 5, y1: MID + 5 };

export interface Point {
  x: number;
  y: number;
}

export interface Prop extends Point {
  kind: "tree" | "rock";
  size: number;
  turn: number;
}

export const SEASONS = 4;

export interface Land {
  /** What the map is called, after what there is most of. */
  name: string;
  /** Which of the four palettes it is painted in. */
  season: number;
  tiles: Uint8Array;
  props: Prop[];
  /** Water, as overlapping circles: a pond is one, a lake a few, a river a string of them. */
  ponds: { x: number; y: number; r: number }[];
  /** Where water runs over a crossing: only paint, anyone can wade it. */
  shallows: { x: number; y: number; r: number }[];
  /** Worn paths, always wide enough for a wolf: den to pen, in from the edges, over every hill. */
  trails: Point[][];
  /** How high the ground lies, and where its cliffs run. */
  relief: Relief;
  hills: Hill[];
}

export interface Field extends Land {
  /** The tiles a bush grows on: anyone can walk in, and nobody sees in from afar. */
  brush: Uint8Array;
}

export const at = (x: number, y: number) => y * GRID + x;

export const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < GRID && y < GRID;

export const inPen = (x: number, y: number, pad = 0) =>
  x > PEN.x0 - pad && x < PEN.x1 + pad && y > PEN.y0 - pad && y < PEN.y1 + pad;

export const DENS = [
  { x: 6, y: 6 },
  { x: GRID - 6, y: 6 },
  { x: GRID - 6, y: GRID - 6 },
  { x: 6, y: GRID - 6 },
] as const;

export const denOf = (seed: number) => DENS[seed % DENS.length] ?? DENS[0];

export const seasonOf = (seed: number) => Math.floor(seed / DENS.length) % SEASONS;

/** A seed for the next round whose den and season both differ from the last one's. */
export const nextSeed = (last: number | null, roll: () => number) => {
  const fresh = (next: number) =>
    last === null || (denOf(next) !== denOf(last) && seasonOf(next) !== seasonOf(last));

  let seed = Math.floor(roll() * 1e6);

  while (!fresh(seed)) {
    seed = Math.floor(roll() * 1e6);
  }

  return seed;
};
