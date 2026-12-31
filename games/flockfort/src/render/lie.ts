import { GRID } from "../shared/constants.ts";
import { at, inside } from "../sim/map.ts";
import type { Relief } from "../sim/relief.ts";

/** How tall one level of hill is drawn, in tiles. */
export const RISE = 1.95;

const BANK = 3.2;
const SINK = 0.78;
const TREAD = 0.14;
const MOUTH = 1.1;
const FLANK = 1.4;
const SOFT = 1.2;

const NEAR = [-0.4, -0.2, 0, 0.2, 0.4].flatMap(
  (d) =>
    [
      [d, 0],
      [0, d],
    ] as const,
);

const EDGE = 0.001;

interface Back {
  x: number;
  z: number;
  foot: number;
}

interface Mouth {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  low: number;
}

let relief: Relief | null = null;
let mouths: Mouth[] = [];
let backs = new Map<number, Back[]>();

const survey = (from: Relief) => {
  const found = new Map<number, Back[]>();
  const height = (x: number, z: number) => from.heightAt(x + 0.5, z + 0.5);

  for (let z = 1; z < GRID; z += 1) {
    for (let x = 0; x < GRID; x += 1) {
      const foot = height(x, z - 1);

      if (from.cliff(x, z - 1, "south") && height(x, z) > foot) {
        const top = Math.max(Math.floor(foot) + 1, Math.ceil(height(x, z)));

        for (let j = z - 2; j <= z + 3; j += 1) {
          for (let i = x - 3; i <= x + 3; i += 1) {
            if (inside(i, j) && height(i, j) > foot && height(i, j) <= top) {
              found.set(at(i, j), [...(found.get(at(i, j)) ?? []), { foot, x, z }]);
            }
          }
        }
      }
    }
  }

  return found;
};

/** Sets the hills that everything drawn stands on. Call it before asking for any height. */
export const setLie = (next: Relief) => {
  relief = next;
  backs = survey(next);
  mouths = next.ramps.map(({ deep, dx, dy, from, wide, x, y }) => {
    const [w, h] = dx === 0 ? [wide, deep] : [deep, wide];

    return {
      low: from,
      x0: x + Math.min(0, dx * MOUTH),
      x1: x + w + Math.max(0, dx * MOUTH),
      z0: y + (dx === 0 ? Math.min(0, dy * MOUTH) : FLANK),
      z1: y + h + Math.max(0, dy * MOUTH),
    };
  });
};

const calm = (x: number, z: number, high: number) =>
  Math.min(
    1,
    ...mouths.map((m) =>
      high < m.low || high > m.low + 1
        ? 1
        : Math.hypot(Math.max(m.x0 - x, 0, x - m.x1), Math.max(m.z0 - z, 0, z - m.z1)) / SOFT,
    ),
  );

const on = (i: number, j: number, x: number, z: number) => {
  const px = Math.min(i + 1 - EDGE, Math.max(i + EDGE, x));
  const pz = Math.min(j + 1 - EDGE, Math.max(j + EDGE, z));
  const high = relief?.heightAt(px, pz) ?? 0;
  let drawn = high;
  const banked = backs.get(j * GRID + i) ?? [];
  const sunk = banked.length > 0 ? SINK * calm(px, pz, high) : 0;

  for (const back of banked) {
    const far = Math.hypot(Math.max(back.x - px, 0, px - back.x - 1), pz - back.z);
    const near = Math.max(0, 1 - far / BANK);
    drawn = Math.min(drawn, high - (high - back.foot) * sunk * near);
  }

  return drawn * RISE;
};

/** The height the ground is drawn at. The far side of a hill banks down, so it hides nobody. */
export const lie = (x: number, z: number) => on(Math.floor(x), Math.floor(z), x, z);

const stair = (i: number, j: number) => relief?.isRamp(i, j) === true && relief.isStone(i, j);

/** The height feet stand at: the ground, or the treads of the stairs laid on it. */
export const footing = (x: number, z: number) => {
  const laid = NEAR.filter(([i, j]) => stair(Math.floor(x + i), Math.floor(z + j)));

  return lie(x, z) + (laid.length / NEAR.length) * TREAD;
};

/** Whether a ring drawn round a spot could cross the edge of a step. */
export const nearStairs = (x: number, z: number) =>
  [-1.2, 0, 1.2].some((i) =>
    [-1.2, 0, 1.2].some((j) => stair(Math.floor(x + i), Math.floor(z + j))),
  );

/** Which way the ground leans at a spot: how far it climbs per tile, east and south. */
export const lean = (x: number, z: number) => {
  const [i, j] = [Math.floor(x), Math.floor(z)];

  if (relief?.isRamp(i, j) !== true && !backs.has(j * GRID + i)) {
    return { x: 0, z: 0 };
  }

  return {
    x: (on(i, j, i + 0.9, z) - on(i, j, i + 0.1, z)) / 0.8,
    z: (on(i, j, x, j + 0.9) - on(i, j, x, j + 0.1)) / 0.8,
  };
};
