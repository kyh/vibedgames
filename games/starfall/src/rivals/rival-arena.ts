import type { EnemyState, PlayerNetState, SharedState, Vec } from "../shared/constants.ts";
import type { Terrain } from "../shared/terrain.ts";
import type { TargetRef } from "../sys/beam.ts";
import { isRival } from "./rival-id.ts";
import type { OreFields } from "./ore-fields.ts";
import type { Rival } from "./rival.ts";
import type { WayFinder } from "./way-finder.ts";

const OPENING_PEACE_MS = 75_000;
const RESPAWN_PEACE_MS = 8000;
const HUNTERS_MAX = 2;
const PROVOKED = 45;
const ASKED_FOR_IT = 100;

/** What a foe looks like from a rival's seat. */
export interface Foe extends Vec {
  ref: TargetRef;
  vx: number;
  vy: number;
  /** How big it is, px. */
  r: number;
}

/** All a rival can know of the arena this frame. */
export interface Arena {
  world: SharedState;
  terrain: Terrain;
  fields: OreFields;
  ways: WayFinder;
  /** Every ship in the room, players' and rivals'. */
  ships: ReadonlyMap<string, PlayerNetState>;
  crew: ReadonlyMap<string, Rival>;
  /** Since when each ship has been alive this time. */
  upSince: ReadonlyMap<string, number>;
  roundStart: number;
  /** Ore someone dropped as they died, which they have first call on. */
  owed: (shard: string) => boolean;
  now: number;
  /** Seconds since the last frame. */
  dt: number;
  /** One route is worked out a frame: true once it is taken. */
  routed: boolean;
}

/** Whether a ship has given a rival cause to fight it. One stray shot of a
 *  person's is let go. */
export const provoked = (r: Rival, id: string, now: number, harm = PROVOKED) => {
  const sore = r.mind.grudges.get(id);

  return sore !== undefined && sore.until > now && (isRival(id) || sore.harm >= harm);
};

const huntersOf = (arena: Arena, id: string, but: Rival) => {
  let n = 0;

  for (const other of arena.crew.values()) {
    const { goal } = other.mind;

    const after =
      (goal.kind === "stalk" && goal.id === id) ||
      (goal.kind === "fight" && goal.foe.kind === "player" && goal.foe.id === id);

    if (other !== but && other.pilot.alive && after) {
      n += 1;
    }
  }

  return n;
};

/** A ship a rival may go for: out in the open, and not one it would be unfair
 *  to gang up on. A player gets peace at the start of a round, and just after
 *  a death, from any rival it has not shot at. */
export const fairGame = (arena: Arena, r: Rival, id: string, st: PlayerNetState) => {
  if (id === r.id || !st.alive || !st.present || st.invuln || st.veiled) {
    return false;
  }

  if (arena.terrain.shopAt(st.x, st.y) || st.shieldMod?.phased === true) {
    return false;
  }

  const { now } = arena;

  if (!isRival(id) && !provoked(r, id, now, ASKED_FOR_IT)) {
    const up = arena.upSince.get(id) ?? now;

    if (now - arena.roundStart < OPENING_PEACE_MS || now - up < RESPAWN_PEACE_MS) {
      return false;
    }
  }

  return huntersOf(arena, id, r) < HUNTERS_MAX;
};

const enemyFoe = (e: EnemyState, r: number) =>
  ({ r, ref: { id: e.id, kind: "enemy" }, vx: e.vx, vy: e.vy, x: e.x, y: e.y }) satisfies Foe;

/** Where a foe is now, or null once it is gone or out of sight. */
export const foeAt: (arena: Arena, ref: TargetRef) => Foe | null = (arena, ref) => {
  switch (ref.kind) {
    case "enemy": {
      const e = arena.world.enemies.find((one) => one.id === ref.id);

      return e ? enemyFoe(e, e.kind === "dreadnought" ? 60 : 10) : null;
    }

    case "player": {
      const st = arena.ships.get(ref.id);

      if (!st || !st.alive || st.veiled || arena.terrain.shopAt(st.x, st.y)) {
        return null;
      }

      return { r: 8, ref, vx: st.vx, vy: st.vy, x: st.x, y: st.y };
    }

    case "asteroid": {
      const a = arena.world.asteroids.find((one) => one.id === ref.id);

      return a ? { r: a.radius, ref, vx: a.vx, vy: a.vy, x: a.x, y: a.y } : null;
    }

    case "ufo": {
      const u = arena.world.ufo;

      return u ? { r: 20, ref, vx: 0, vy: 0, x: u.x, y: u.y } : null;
    }

    default: {
      return ref satisfies never;
    }
  }
};
