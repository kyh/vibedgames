import { GRID } from "../shared/constants.ts";
import { at, inside } from "../sim/map.ts";
import type { Relief } from "../sim/relief.ts";

/** How tall one level of hill is drawn, in tiles. */
export const RISE = 1.75;

const BANK = 1.7;
const SINK = 0.64;
const EDGE = 0.001;

interface Back {
  x: number;
  z: number;
  foot: number;
}

let relief: Relief | null = null;
let backs = new Map<number, Back[]>();

const survey = (from: Relief) => {
  const found = new Map<number, Back[]>();
  const height = (x: number, z: number) => from.heightAt(x + 0.5, z + 0.5);

  for (let z = 1; z < GRID; z += 1) {
    for (let x = 0; x < GRID; x += 1) {
      const foot = height(x, z - 1);

      if (from.cliff(x, z - 1, "south") && height(x, z) > foot) {
        for (let j = z - 2; j <= z + 1; j += 1) {
          for (let i = x - 2; i <= x + 2; i += 1) {
            if (inside(i, j) && height(i, j) > foot && height(i, j) <= Math.floor(foot) + 1) {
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
};

const on = (i: number, j: number, x: number, z: number) => {
  const px = Math.min(i + 1 - EDGE, Math.max(i + EDGE, x));
  const pz = Math.min(j + 1 - EDGE, Math.max(j + EDGE, z));
  const high = relief?.heightAt(px, pz) ?? 0;
  let drawn = high;

  for (const back of backs.get(j * GRID + i) ?? []) {
    const far = Math.hypot(Math.max(back.x - px, 0, px - back.x - 1), pz - back.z);
    const near = Math.max(0, 1 - far / BANK);
    drawn = Math.min(drawn, high - (high - back.foot) * SINK * near);
  }

  return drawn * RISE;
};

/** The height the ground is drawn at. The far side of a hill banks down, so it hides nobody. */
export const lie = (x: number, z: number) => on(Math.floor(x), Math.floor(z), x, z);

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
