import { GRID } from "../shared/constants.ts";

export const TILE = { fence: 2, grass: 0, rock: 3, tree: 1, water: 4 } as const;

export const MID = GRID / 2;
export const PEN = { x0: MID - 5, x1: MID + 5, y0: MID - 5, y1: MID + 5 };

export interface Point {
  x: number;
  y: number;
}

export interface Prop extends Point {
  kind: "tree" | "rock" | "bush";
  size: number;
  turn: number;
}

/** A kind of map: each lays out its water, woods and stones its own way. */
export type Land = "meadow" | "river" | "wildwood" | "lakes" | "crags" | "hedgerows";

export const LANDS: readonly Land[] = [
  "meadow",
  "river",
  "wildwood",
  "lakes",
  "crags",
  "hedgerows",
];

export const LAND_NAMES: Record<Land, string> = {
  crags: "Old Crags",
  hedgerows: "Hedge Fields",
  lakes: "Broad Lakes",
  meadow: "Daisy Meadow",
  river: "Winding River",
  wildwood: "Wildwood",
};

export const SEASONS = 4;

export interface Field {
  land: Land;
  /** Which of the four palettes it is painted in. */
  season: number;
  tiles: Uint8Array;
  props: Prop[];
  /** Water, as overlapping circles: a pond is one, a lake a few, a river a string of them. */
  ponds: { x: number; y: number; r: number }[];
  /** Where water runs over a crossing: only paint, anyone can wade it. */
  shallows: { x: number; y: number; r: number }[];
  /** A worn path from each den to the pen, always wide enough for a wolf. */
  trails: Point[][];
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

export const landOf = (seed: number) => LANDS[seed % LANDS.length] ?? "meadow";

const deep = (seed: number) => Math.floor(seed / LANDS.length);

export const denOf = (seed: number) => DENS[deep(seed) % DENS.length] ?? DENS[0];

export const seasonOf = (seed: number) => Math.floor(deep(seed) / DENS.length) % SEASONS;

/** A seed for the next round whose land and season both differ from the last one's. */
export const nextSeed = (last: number | null, roll: () => number) => {
  const fresh = (next: number) =>
    last === null || (landOf(next) !== landOf(last) && seasonOf(next) !== seasonOf(last));

  let seed = Math.floor(roll() * 1e6);

  while (!fresh(seed)) {
    seed = Math.floor(roll() * 1e6);
  }

  return seed;
};
