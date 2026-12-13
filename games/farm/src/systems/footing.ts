import { MAP_W, TILE } from "../config";
import { SPAWN } from "../world/mapgen";
import { tileIdx } from "../world/world";
import type { World } from "../world/world";
import { flood } from "./pathfind";
import type { Waypoint } from "./pathfind";

// The 96×64 animation includes tools and empty space. Only the boots occupy
// ground. Treat their right and bottom edges as exclusive at tile boundaries.
const HALF_WIDTH = 4;
const HALF_HEIGHT = 3;
const firstTile = (edge: number) => Math.floor(edge / TILE);
const lastTile = (edge: number) => Math.ceil(edge / TILE) - 1;

type CollisionGrid = Pick<World, "isSolidTile">;

export const canStand = (world: CollisionGrid, x: number, y: number): boolean => {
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

// Saved positions can land inside new scenery or on an isolated island.
// Share one reachability pass across everyone spawning into the scene.
export const spawnResolver = (world: World) => {
  const start = tileIdx(SPAWN.tx, SPAWN.ty);
  const { dist } = flood(world, start);
  return (point: Waypoint): Waypoint => {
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

// Split long strides so neither axis can skip a tile. Resolve up to the
// contact plane and keep the tangential motion, including in narrow gates.
export const walk = (world: World, feet: Waypoint, dx: number, dy: number): void => {
  // A host can restore an object on a wandering villager or animal.
  if (!canStand(world, feet.x, feet.y)) {
    const safe = spawnResolver(world)(feet);
    feet.x = safe.x;
    feet.y = safe.y;
    return;
  }
  slide(world, feet, dx, dy);
};

// The mine uses the same boots, but has a different grid and spawn.
export const slide = (world: CollisionGrid, feet: Waypoint, dx: number, dy: number): void => {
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
