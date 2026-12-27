import { now as simNow } from "../shared/clock.ts";
import { WORLD_H, WORLD_W } from "../shared/constants.ts";
import type { SharedState } from "../shared/constants.ts";

/** Index an entity array by id (reconcile does many find-by-id lookups). */
export const indexById = <T extends { id: string }>(list: readonly T[]) => {
  const map = new Map<string, T>();

  for (const e of list) {
    map.set(e.id, e);
  }

  return map;
};

/** Drop the entity with this id (a client claimed or consumed it). */
export const removeById = (list: { id: string }[], id: string) => {
  const idx = list.findIndex((e) => e.id === id);

  if (idx !== -1) {
    list.splice(idx, 1);
  }
};

export const emptyShared: () => SharedState = () => ({
  arenaEpoch: simNow(),
  asteroids: [],
  beacon: null,
  enemies: [],
  enemyShots: [],
  items: [],
  playH: WORLD_H,
  playW: WORLD_W,
  pulls: [],
  rockSeed: null,
  round: 0,
  roundBossIdx: -1,
  shards: [],
  ufo: null,
});

/** Replace every field of the working copy in place. The world record is
 *  shared by reference with every collaborator, so adoption (host admission,
 *  solo seed) must mutate it rather than swap the object. */
export const adoptShared = (target: SharedState, next: SharedState) => {
  target.arenaEpoch = next.arenaEpoch;
  target.asteroids = next.asteroids;
  target.beacon = next.beacon;
  target.enemies = next.enemies;
  target.enemyShots = next.enemyShots;
  target.items = next.items;
  target.playH = next.playH;
  target.playW = next.playW;
  target.pulls = next.pulls;
  target.rockSeed = next.rockSeed;
  target.round = next.round;
  target.roundBossIdx = next.roundBossIdx;
  target.shards = next.shards;
  target.ufo = next.ufo;
};
