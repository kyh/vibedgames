import type { Cube, LootBox } from "../combat/combat.ts";
import type { Gas } from "../combat/gas.ts";
import type { Brawler } from "../entities/brawler.ts";
import type { Game } from "../game.ts";
import { clamp, dist } from "../utils.ts";
import type { World } from "../world/world.ts";

/** Pull straight toward the arena centre until well inside the safe zone. */
export const escapeGoal = (world: World, gas: Gas, b: Brawler) => {
  const safeHalf = Math.max(0, gas.half - 4.5);
  const reach = Math.max(Math.abs(b.x), Math.abs(b.z), 0.001);
  const scale = Math.min(1, safeHalf / reach);

  return world.nearestOpen(b.x * scale, b.z * scale);
};

/** Run away from the target, biased a little toward the centre so we never flee into the gas. */
export const fleeGoal = (world: World, gas: Gas, b: Brawler, target: Brawler, range: number) => {
  const ux = (b.x - target.x) / (range || 1);
  const uz = (b.z - target.z) / (range || 1);
  const bound = Math.max(2, gas.half - 3);
  const x = clamp(b.x + ux * 6 - b.x * 0.15, -bound, bound);
  const z = clamp(b.z + uz * 6 - b.z * 0.15, -bound, bound);

  return world.nearestOpen(x, z);
};

/** Closest dropped power cube within 9 units that is not already in the gas. */
export const nearestCube = (game: Game, b: Brawler) => {
  let best: Cube | null = null;
  let bestRange = 9;

  for (const cube of game.combat.cubes) {
    const range = dist(b.x, b.z, cube.x, cube.z);

    if (range < bestRange && game.gas.depthAt(cube.x, cube.z) < -0.5) {
      best = cube;
      bestRange = range;
    }
  }

  return best;
};

/** Closest intact loot box within 26 units, comfortably clear of the gas, that this bot has not given up on. */
export const nearestBox = (game: Game, b: Brawler) => {
  let best: LootBox | null = null;
  let bestRange = 26;

  for (const box of game.combat.boxes) {
    if (!box.alive || box.skipBy === b.id) {
      continue;
    }

    const range = dist(b.x, b.z, box.x, box.z);

    if (range < bestRange && game.gas.depthAt(box.x, box.z) < -2) {
      best = box;
      bestRange = range;
    }
  }

  return best;
};
