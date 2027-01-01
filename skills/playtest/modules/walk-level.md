# `walk-level.ts`

A bot that walks a whole 3D level, a corridor or an open field of snow, and writes down where the real player gets stuck, falls out or can't go. It plans on a navigation mesh, which knows only what is drawn, and steers the game's own controller, which hits what is really there. Where the two disagree is a bug: an invisible wall, a step that is too high, a gap in the floor.

Copy it into the project's tests and run it after every change to a map. It took 0.2 s for 26 goals in a test room, and found the invisible wall planted there.

1. `npm install -D recast-navigation @recast-navigation/three`, then `await init()`.
2. Build the mesh from the **drawn** level, never from the colliders: `threeToSoloNavMesh(meshes, config)`. In `config`, `cs` 0.1–0.2 m and `ch` 0.05 m are the cell sizes. `walkableRadius`, `walkableHeight` and `walkableClimb` count cells, so divide the player's radius by `cs`, and the height and step height by `ch`.
3. Goals: every objective, pickup, door, spawn and arena in the order of the game, then a point every 4 m over the walkable floor. Leave out points inside solid things.
4. `Walker` drives the real controller through `__GAME_TEST_HOOKS__`, at the game's fixed step. Never write a second controller for the bot.
5. First plant an invisible wall and see it reported. Then read the list: `stuck` is a collider that isn't drawn or a snag, `fell` a hole, `slow` a corner that catches the body, and `no-route` a step too high, a door too narrow or an island.

For each trouble, put the player there with `setState`, save a screenshot named after the spot, and look at it: code that compiles can still have a road tile over half the stairs. Fix the cause, never the bot, walk again, and commit each version that passes.

Every objective must be reached. Of the other points, look at each one that isn't. It can't jump, climb or fight, so begin again from the far side of each jump, and use the scripted playtest for the rest.

```ts
import type { NavMeshQuery } from "recast-navigation";

export interface Spot {
  x: number;
  y: number;
  z: number;
}

/** The game, as the bot sees it. Drive the real controller through the test hooks, never a copy. */
export interface Walker {
  /** Where the player's feet are. */
  at(): Spot;
  /** One fixed step with the stick held along (x, z), a unit vector. */
  step(x: number, z: number): void | Promise<void>;
  /** Puts the player down on a spot, after it got stuck. */
  place(spot: Spot): void | Promise<void>;
}

export interface Trouble {
  kind: "stuck" | "fell" | "slow" | "no-route";
  at: Spot;
  goal: Spot;
}

const flat = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Walks to every goal along the navigation mesh and writes down where the real player can't follow.
 * `speed` is the walking speed in units a second.
 */
export const walkLevel = async (
  query: NavMeshQuery,
  walker: Walker,
  goals: readonly Spot[],
  { hz = 60, speed }: { hz?: number; speed: number },
) => {
  const troubles: Trouble[] = [];
  let reached = 0;

  for (const goal of goals) {
    const start = walker.at();
    const { path, success } = query.computePath(start, goal);
    const last = path.at(-1);

    if (!success || last === undefined || flat(last, goal) > 0.6 || Math.abs(last.y - goal.y) > 1) {
      troubles.push({ at: start, goal, kind: "no-route" });
      continue;
    }

    let trouble: Trouble["kind"] | null = null;
    let frames = 0;
    let length = 0;
    let since = 0;
    let mark = start;

    for (const [index, corner] of path.entries()) {
      length += index === 0 ? 0 : flat(path[index - 1] ?? corner, corner);
    }

    const most = (length / speed) * 2 * hz + hz * 2;

    for (const corner of path) {
      while (trouble === null && flat(walker.at(), corner) > 0.25) {
        const now = walker.at();
        const away = flat(now, corner);

        await walker.step((corner.x - now.x) / away, (corner.z - now.z) / away);
        frames += 1;
        since += 1;

        if (walker.at().y < Math.min(now.y, corner.y) - 4) {
          trouble = "fell";
        } else if (since >= hz) {
          trouble = flat(walker.at(), mark) < speed * 0.2 ? "stuck" : null;
          mark = walker.at();
          since = 0;
        }

        if (frames > most) {
          trouble ??= "slow";
        }
      }
    }

    if (trouble === null) {
      reached += 1;
    } else {
      troubles.push({ at: walker.at(), goal, kind: trouble });
      await walker.place(goal);
    }
  }

  return { reached, share: goals.length === 0 ? 0 : reached / goals.length, troubles };
};
```
