import { MAP_W, TILE } from "../config.ts";
import { SPAWN } from "../world/mapgen.ts";
import { tileIdx } from "../world/world.ts";
import type { World } from "../world/world.ts";
import { flood } from "./pathfind.ts";
import type { Waypoint } from "./pathfind.ts";

const HALF_WIDTH = 4;
const HALF_HEIGHT = 3;
const firstTile = (edge: number) => Math.floor(edge / TILE);
const lastTile = (edge: number) => Math.ceil(edge / TILE) - 1;

type CollisionGrid = Pick<World, "isSolidTile">;

export const canStand = (world: CollisionGrid, x: number, y: number) => {
  const left = firstTile(x - HALF_WIDTH);
  const right = lastTile(x + HALF_WIDTH);
  const top = firstTile(y - HALF_HEIGHT);
  const bottom = lastTile(y + HALF_HEIGHT);

  return !(
    world.isSolidTile(left, top) ||
    world.isSolidTile(right, top) ||
    world.isSolidTile(left, bottom) ||
    world.isSolidTile(right, bottom)
  );
};

export const spawnResolver = (world: World) => {
  const start = tileIdx(SPAWN.tx, SPAWN.ty);
  const { dist } = flood(world, start);

  return (point: Waypoint) => {
    const tile = tileIdx(firstTile(point.x), firstTile(point.y));

    if (canStand(world, point.x, point.y) && (dist[tile] ?? -1) >= 0) {
      return point;
    }

    let best = Infinity;
    let nearest = start;

    for (const [i, distance] of dist.entries()) {
      if (distance < 0 || (i === start && world.isSolidTile(SPAWN.tx, SPAWN.ty))) {
        continue;
      }

      const dx = ((i % MAP_W) + 0.5) * TILE - point.x;
      const dy = (Math.floor(i / MAP_W) + 0.5) * TILE - point.y;
      const squared = dx * dx + dy * dy;

      if (squared < best) {
        best = squared;
        nearest = i;
      }
    }

    return { x: ((nearest % MAP_W) + 0.5) * TILE, y: (Math.floor(nearest / MAP_W) + 0.5) * TILE };
  };
};

export type SpawnResolver = ReturnType<typeof spawnResolver>;

export const walk = (world: World, feet: Waypoint, dx: number, dy: number) => {
  if (!canStand(world, feet.x, feet.y)) {
    const safe = spawnResolver(world)(feet);
    feet.x = safe.x;
    feet.y = safe.y;

    return;
  }

  slide(world, feet, dx, dy);
};

export const slide = (world: CollisionGrid, feet: Waypoint, dx: number, dy: number) => {
  const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / HALF_HEIGHT);

  for (let i = 0; i < steps; i += 1) {
    const x = feet.x + dx / steps;
    const y = feet.y + dy / steps;

    if (canStand(world, x, feet.y)) {
      feet.x = x;
    } else if (dx > 0) {
      feet.x = lastTile(x + HALF_WIDTH) * TILE - HALF_WIDTH;
    } else if (dx < 0) {
      feet.x = (firstTile(x - HALF_WIDTH) + 1) * TILE + HALF_WIDTH;
    }

    if (canStand(world, feet.x, y)) {
      feet.y = y;
    } else if (dy > 0) {
      feet.y = lastTile(y + HALF_HEIGHT) * TILE - HALF_HEIGHT;
    } else if (dy < 0) {
      feet.y = (firstTile(y - HALF_HEIGHT) + 1) * TILE + HALF_HEIGHT;
    }
  }
};
