import { GRID } from "../shared/constants.ts";
import { seeded } from "../shared/random.ts";

export const TILE = { fence: 2, grass: 0, rock: 3, tree: 1, water: 4 } as const;

export const MID = GRID / 2;
export const PEN = { x0: MID - 5, x1: MID + 5, y0: MID - 5, y1: MID + 5 };

export interface Prop {
  kind: "tree" | "rock" | "bush";
  x: number;
  y: number;
  size: number;
  turn: number;
}

export interface Field {
  tiles: Uint8Array;
  props: Prop[];
  ponds: { x: number; y: number; r: number }[];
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

const penFence = (tiles: Uint8Array) => {
  for (let i = -5; i < 5; i += 1) {
    const gate = i >= -2 && i < 2;

    if (gate || i % 2 === 0) {
      continue;
    }

    tiles[at(MID + i, PEN.y0)] = TILE.fence;
    tiles[at(MID + i, PEN.y1 - 1)] = TILE.fence;
  }

  for (let i = -5; i < 5; i += 2) {
    tiles[at(PEN.x0, MID + i)] = TILE.fence;
    tiles[at(PEN.x1 - 1, MID + i)] = TILE.fence;
  }

  for (const x of [PEN.x0, PEN.x1 - 1]) {
    for (const y of [PEN.y0, PEN.y1 - 1]) {
      tiles[at(x, y)] = TILE.fence;
    }
  }
};

const clearOfDens = (x: number, y: number, pad: number) =>
  DENS.every((den) => Math.hypot(x - den.x, y - den.y) > pad);

const digPonds = (rng: () => number, tiles: Uint8Array) => {
  const ponds: Field["ponds"] = [];

  for (let tries = 0; ponds.length < 3 && tries < 200; tries += 1) {
    const x = 9 + rng() * (GRID - 18);
    const y = 9 + rng() * (GRID - 18);
    const r = 2.6 + rng() * 1.6;

    if (
      Math.hypot(x - MID, y - MID) > 14 + r &&
      clearOfDens(x, y, 9 + r) &&
      ponds.every((p) => Math.hypot(p.x - x, p.y - y) > 16)
    ) {
      ponds.push({ r, x, y });
    }
  }

  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      if (ponds.some((p) => Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < p.r)) {
        tiles[at(x, y)] = TILE.water;
      }
    }
  }

  return ponds;
};

const roomy = (tiles: Uint8Array, x: number, y: number, size: number) => {
  for (let dy = -3; dy < size + 3; dy += 1) {
    for (let dx = -3; dx < size + 3; dx += 1) {
      if (inside(x + dx, y + dy) && tiles[at(x + dx, y + dy)] !== TILE.grass) {
        return false;
      }
    }
  }

  return true;
};

const plantGrove = (rng: () => number, tiles: Uint8Array, gx: number, gy: number) => {
  const props: Prop[] = [];

  for (let j = -2; j <= 2; j += 1) {
    for (let i = -2; i <= 2; i += 1) {
      const x = gx + i * 2;
      const y = gy + j * 2;

      if (Math.hypot(i, j) < 2.3 && inside(x, y) && rng() < 0.82) {
        tiles[at(x, y)] = TILE.tree;
        props.push({ kind: "tree", size: 1, turn: rng() * Math.PI * 2, x: x + 0.5, y: y + 0.5 });
      }
    }
  }

  return props;
};

const plantLoose = (rng: () => number, tiles: Uint8Array) => {
  const props: Prop[] = [];

  for (let tries = 0; props.length < 34 && tries < 900; tries += 1) {
    const kind = rng() < 0.7 ? "tree" : "rock";
    const size = kind === "tree" ? 1 : 2;
    const x = 2 + Math.floor(rng() * (GRID - 5));
    const y = 2 + Math.floor(rng() * (GRID - 5));

    if (Math.hypot(x - MID, y - MID) < 12 || !clearOfDens(x, y, 7) || !roomy(tiles, x, y, size)) {
      continue;
    }

    for (let dy = 0; dy < size; dy += 1) {
      tiles.fill(kind === "tree" ? TILE.tree : TILE.rock, at(x, y + dy), at(x + size, y + dy));
    }

    props.push({ kind, size, turn: rng() * Math.PI * 2, x: x + size / 2, y: y + size / 2 });
  }

  return props;
};

/** The meadow for a seed: the same ponds, trees and rocks on every client. */
export const makeField = (seed: number) => {
  const rng = seeded(seed * 7919 + 13);
  const tiles = new Uint8Array(GRID * GRID);
  const props: Prop[] = [];
  penFence(tiles);
  const ponds = digPonds(rng, tiles);

  for (let groves = 0, tries = 0; groves < 9 && tries < 300; tries += 1) {
    const gx = 7 + Math.floor(rng() * (GRID - 14));
    const gy = 7 + Math.floor(rng() * (GRID - 14));

    if (
      Math.hypot(gx - MID, gy - MID) >= 15 &&
      clearOfDens(gx, gy, 11) &&
      roomy(tiles, gx - 3, gy - 3, 7)
    ) {
      groves += 1;
      props.push(...plantGrove(rng, tiles, gx, gy));
    }
  }

  props.push(...plantLoose(rng, tiles));

  return { ponds, props, tiles } satisfies Field;
};
