import { GRID } from "../shared/constants.ts";
import { MID, TILE, at, inside } from "./map.ts";
import type { Land, Point } from "./map.ts";

const THICKETS = 34;
const UNDERWOOD = 0.16;
const PEN_ROOM = 9;
const DEN_ROOM = 8;
const TRAIL_ROOM = 1.5;

const grows = ({ relief, shallows, tiles, trails }: Land, den: Point) => {
  const tracks = trails.flat();

  return (x: number, y: number) => {
    const [mx, my] = [x + 0.5, y + 0.5];

    return (
      inside(x, y) &&
      tiles[at(x, y)] === TILE.grass &&
      !relief.isRamp(x, y) &&
      !relief.isStone(x, y) &&
      Math.hypot(mx - MID, my - MID) > PEN_ROOM &&
      Math.hypot(mx - den.x, my - den.y) > DEN_ROOM &&
      shallows.every((p) => Math.hypot(p.x - mx, p.y - my) > p.r + 0.5) &&
      tracks.every((t) => Math.hypot(t.x - mx, t.y - my) > TRAIL_ROOM)
    );
  };
};

const wooded = ({ tiles }: Land, x: number, y: number) => {
  let trees = 0;

  for (let j = -1; j <= 1; j += 1) {
    for (let i = -1; i <= 1; i += 1) {
      trees += inside(x + i, y + j) && tiles[at(x + i, y + j)] === TILE.tree ? 1 : 0;
    }
  }

  return trees > 1;
};

/** Where bushes grow: thickets out in the grass, big enough to hide a few, and some between the trees. */
export const sprout = (field: Land, den: Point, rng: () => number) => {
  const brush = new Uint8Array(GRID * GRID);
  const fits = grows(field, den);
  const open = (x: number, y: number) => fits(x, y) && !wooded(field, x, y);

  for (let done = 0, tries = 0; done < THICKETS && tries < 900; tries += 1) {
    const x = 2 + Math.floor(rng() * (GRID - 4));
    const y = 2 + Math.floor(rng() * (GRID - 4));
    const [wide, deep] = [1.1 + rng() * 1.5, 0.9 + rng() * 0.9];

    if (!open(x, y)) {
      continue;
    }

    done += 1;

    for (let j = -3; j <= 3; j += 1) {
      for (let i = -3; i <= 3; i += 1) {
        if ((i / wide) ** 2 + (j / deep) ** 2 <= 1 && open(x + i, y + j)) {
          brush[at(x + i, y + j)] = 1;
        }
      }
    }
  }

  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      if (rng() < UNDERWOOD && wooded(field, x, y) && fits(x, y)) {
        brush[at(x, y)] = 1;
      }
    }
  }

  return brush;
};
