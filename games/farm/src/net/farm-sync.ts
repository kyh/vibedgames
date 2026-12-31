import { isJsonNumber } from "@vibedgames/multiplayer";
import type { JsonRecord, JsonValue } from "@vibedgames/multiplayer";

import { MAP_H, MAP_W, PENDING_EDIT_MS } from "../config.ts";
import { isClearable } from "../world/world.ts";
import type { World, WorldObject } from "../world/world.ts";
import {
  BARE_TILE,
  applyTileIntent,
  harvestTile,
  packTile,
  tileIdxOfKey,
  tileKey,
  tileValue,
  unpackTile,
  writeTile,
} from "./tile-codec.ts";
import type { TileIntent, TileState } from "./tile-codec.ts";

const TILE_COUNT = MAP_W * MAP_H;
const EPOCH_KEY = "w";
const OBJECT_KEY = /^o(?<id>\d+)$/u;

export const objectKey = (id: number) => `o${id}`;

const objectIdOfKey = (key: string) => {
  const digits = OBJECT_KEY.exec(key)?.groups?.id;

  return digits === undefined ? null : Number(digits);
};

/** The farm epoch a room's shared state names, or null before any farm. */
export const roomEpoch = (shared: JsonRecord | null) => {
  const epoch = shared?.[EPOCH_KEY];

  return isJsonNumber(epoch) ? epoch : null;
};

/** Where the shared keys go: the room's client, or a test double. */
export interface SharedWriter {
  updateSharedState: (patch: JsonRecord) => void;
}

/** The scene side of the sync: the live world and how to redraw it. */
export interface FarmView {
  world: () => World;
  /** A tile's state was rewritten under the scene. */
  redrawTile: (idx: number) => void;
  /** An object left the world under the scene. */
  objectGone: (o: WorldObject) => void;
  /** An object came back into the world under the scene. */
  objectBack: (o: WorldObject) => void;
}

const publishCleared = (net: SharedWriter, id: number) => {
  net.updateSharedState({ [objectKey(id)]: 1 });
};

const hostTile = (shared: JsonRecord | null, idx: number) => {
  const raw = shared?.[tileKey(idx)];

  return raw === undefined ? BARE_TILE : unpackTile(raw);
};

interface PendingTile {
  value: number;
  until: number;
}

export class FarmSync {
  private readonly view: FarmView;
  private readonly generated: () => readonly WorldObject[];
  private clearables: readonly WorldObject[] | null = null;
  private readonly seen = new Map<string, JsonValue>();
  private readonly pendingTiles = new Map<number, PendingTile>();
  private readonly pendingClears = new Map<number, number>();
  private farmEpoch: number | null = null;
  private adoptWholeNext = true;

  /** `generated`: the co-op farm's objects as generated, before anyone cleared one
   *  (its trees, rocks and forage are what the `o<id>` keys can name). */
  constructor(view: FarmView, generated: () => readonly WorldObject[]) {
    this.view = view;
    this.generated = generated;
  }

  /** The farm's epoch in the room — what its claim keys carry — or null
   *  before the room has seen this farm. */
  get epoch() {
    return this.farmEpoch;
  }

  /** Guest edits that can still be rolled back when the host answers. */
  get pending() {
    return this.pendingTiles.size > 0 || this.pendingClears.size > 0;
  }

  /** A new scene start on the same farm: a guest takes the host's farm whole
   *  again on its next adopt; the farm keeps its epoch, so a host back from
   *  the mine republishes under it and its claims stay good. */
  reset() {
    this.seen.clear();
    this.pendingTiles.clear();
    this.pendingClears.clear();
    this.adoptWholeNext = true;
  }

  /** A different farm (a new or loaded one): the room hasn't seen it yet. */
  forget() {
    this.reset();
    this.farmEpoch = null;
  }

  /** Publish these tiles' current state (the SDK drops keys that didn't change). */
  publishTiles(net: SharedWriter, idxs: Iterable<number>) {
    const world = this.view.world();
    const patch: JsonRecord = {};
    let any = false;

    for (const idx of idxs) {
      patch[tileKey(idx)] = tileValue(world, idx);
      any = true;
    }

    if (any) {
      net.updateSharedState(patch);
    }
  }

  /**
   * A new host's first word: every farmed tile and every cleared object, plus
   * a correction for any key the room still holds that this world disagrees
   * with (an earlier host's farm) — under the farm's epoch, or `fresh` for a
   * farm the room hasn't seen.
   */
  publishWorld(net: SharedWriter, shared: JsonRecord | null, fresh: number) {
    const world = this.view.world();
    this.farmEpoch ??= fresh;
    const patch: JsonRecord = { [EPOCH_KEY]: this.farmEpoch };

    for (let idx = 0; idx < TILE_COUNT; idx += 1) {
      const key = tileKey(idx);
      const value = tileValue(world, idx);

      if (value !== 0 || shared?.[key] !== undefined) {
        patch[key] = value;
      }
    }

    const standing = new Set(world.objects.map((o) => o.id));

    for (const o of this.clearable()) {
      const key = objectKey(o.id);
      const gone = !standing.has(o.id);

      if (gone || shared?.[key] !== undefined) {
        patch[key] = gone ? 1 : 0;
      }
    }

    net.updateSharedState(patch);
  }

  /** Host: a guest's farming intent, where the world allows it. True when the tile changed. */
  applyIntent(intent: TileIntent) {
    return applyTileIntent(this.view.world(), intent);
  }

  /** Host: a granted harvest of crop `gen` on tile `idx` — off the farm if it
   *  still grows here, and the tile published. True when the world changed. */
  harvest(net: SharedWriter, idx: number, gen: number) {
    const changed = harvestTile(this.view.world(), idx, gen);
    this.publishTiles(net, [idx]);

    return changed;
  }

  /** Host: a granted clear of object `id` — gone from the farm, published.
   *  Returns the object when it was still standing here. */
  clear(net: SharedWriter, id: number) {
    if (!this.clearable().some((o) => o.id === id)) {
      return null;
    }

    const world = this.view.world();
    const o = world.objects.find((c) => c.id === id);

    if (o) {
      world.removeObject(o);
    }

    publishCleared(net, id);

    return o ?? null;
  }

  /** This farmer just changed tile `idx` and told the host. */
  protectTile(idx: number, now: number) {
    this.pendingTiles.set(idx, {
      until: now + PENDING_EDIT_MS,
      value: tileValue(this.view.world(), idx),
    });
  }

  /** This farmer just cleared object `id` and claimed it. */
  protectClear(id: number, now: number) {
    this.pendingClears.set(id, now + PENDING_EDIT_MS);
  }

  /** This farmer's change to tile `idx` was refused: take the host's state
   *  for it now, rather than shielding the change until it lapses. */
  settleTile(idx: number, shared: JsonRecord | null, now: number) {
    this.pendingTiles.delete(idx);

    if (this.farmEpoch !== null) {
      this.applyTile(idx, hostTile(shared, idx), now);
    }
  }

  /** Fold the host's shared state into the local world. Call when it changes. */
  adopt(shared: JsonRecord, now: number) {
    const epoch = roomEpoch(shared);

    if (epoch !== null && (epoch !== this.farmEpoch || this.adoptWholeNext)) {
      this.farmEpoch = epoch;
      this.adoptWholeNext = false;
      this.adoptWhole(shared, now);

      return;
    }

    for (const [key, value] of Object.entries(shared)) {
      if (this.seen.get(key) === value) {
        continue;
      }

      this.seen.set(key, value);
      const idx = tileIdxOfKey(key);

      if (idx !== null) {
        this.applyTile(idx, unpackTile(value), now);
        continue;
      }

      const id = objectIdOfKey(key);

      if (id !== null) {
        this.applyObject(id, value === 1, now, this.standing(id));
      }
    }
  }

  /** Let protections lapse: a change the host never echoed settles to the
   *  host's value (it refused, or the intent was lost). Call every frame. */
  expire(shared: JsonRecord | null, now: number) {
    for (const [idx, pending] of this.pendingTiles) {
      if (now < pending.until) {
        continue;
      }

      this.pendingTiles.delete(idx);

      if (this.farmEpoch !== null) {
        this.applyTile(idx, hostTile(shared, idx), now);
      }
    }

    for (const [id, until] of this.pendingClears) {
      if (now < until) {
        continue;
      }

      this.pendingClears.delete(id);

      if (this.farmEpoch !== null) {
        this.applyObject(id, shared?.[objectKey(id)] === 1, now, this.standing(id));
      }
    }
  }

  private adoptWhole(shared: JsonRecord, now: number) {
    this.seen.clear();

    for (const [key, value] of Object.entries(shared)) {
      this.seen.set(key, value);
    }

    for (let idx = 0; idx < TILE_COUNT; idx += 1) {
      this.applyTile(idx, hostTile(shared, idx), now);
    }

    const standing = new Map(this.view.world().objects.map((o) => [o.id, o]));

    for (const o of this.clearable()) {
      this.applyObject(o.id, shared[objectKey(o.id)] === 1, now, standing.get(o.id));
    }
  }

  private applyTile(idx: number, host: Readonly<TileState> | null, now: number) {
    if (!host) {
      return;
    }

    const value = packTile(host);
    const pending = this.pendingTiles.get(idx);

    if (pending) {
      if (pending.value !== value && now < pending.until) {
        return;
      }

      this.pendingTiles.delete(idx);
    }

    const world = this.view.world();

    if (tileValue(world, idx) !== value) {
      writeTile(world, idx, host);
      this.view.redrawTile(idx);
    }
  }

  private applyObject(id: number, gone: boolean, now: number, local: WorldObject | undefined) {
    if (gone) {
      this.pendingClears.delete(id);

      if (local) {
        this.view.world().removeObject(local);
        this.view.objectGone(local);
      }

      return;
    }

    const until = this.pendingClears.get(id);

    if (until !== undefined && now < until) {
      return;
    }

    this.pendingClears.delete(id);
    const base = local ? undefined : this.clearable().find((o) => o.id === id);

    if (base) {
      const back = { ...base };
      this.view.world().restoreObject(back);
      this.view.objectBack(back);
    }
  }

  private standing(id: number) {
    return this.view.world().objects.find((o) => o.id === id);
  }

  private clearable() {
    this.clearables ??= this.generated().filter(isClearable);

    return this.clearables;
  }
}
