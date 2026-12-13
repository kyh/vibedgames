import type { TrailRecord } from "./trail-season";
import { MAP_H, MAP_W } from "../config";
import { isJsonNumber, isJsonObject, isJsonString } from "../json";
import { CROPS } from "../data/crops";
import { HOME_REGION, REGION_NAMES } from "../world/regions";
import { generateFarm, SPAWN } from "../world/mapgen";
import { isClearable, resourceKey, tileIdx } from "../world/world";
import type { World, WorldObject } from "../world/world";
import type { WorldMap } from "../world/worldmap";
import { flood } from "./pathfind";
import type { Inventory } from "./inventory";
import type { JsonValue } from "../json";
import type { SkillsJSON } from "./skills";
import type { CollectionsJSON } from "./collections";

const KEY = "farm-rpg-save-v1";

// Per-system save fragments are optional so older saves keep loading as systems
// are added. Concrete shapes are owned by their modules.
export interface AnimalSave {
  id: number;
  kind: string;
  building: "barn" | "coop";
  name: string;
  friendship: number;
  fed: boolean;
  producedToday: boolean;
  lastPettedDay?: number;
  x: number;
  y: number;
}

type WorldData = ReturnType<World["toJSON"]>;
// Before the valley expansion, v3 saves had no dimensions.
type LegacyWorld = Pick<WorldData, "crops" | "tilled" | "watered"> & {
  nextId: number;
  objects: WorldObject[];
};
type ExpandedWorld = LegacyWorld & Pick<WorldData, "width" | "height">;
const LEGACY_WIDTH = 86;
const LEGACY_HEIGHT = 48;

export type SaveData = (
  | { v: 3; world: LegacyWorld }
  | { v: 4; world: ExpandedWorld }
  | { v: 5; world: WorldData }
) & {
  seed: number;
  day: number;
  timeMin: number;
  gold: number;
  energy: number;
  hp: number;
  canCharge: number;
  player: { x: number; y: number };
  inv: ReturnType<Inventory["toJSON"]>;
  skills: SkillsJSON;
  animals?: AnimalSave[];
  animalSeq?: number;
  talkedToday?: string[];
  receivedToday?: string[];
  giftedToday?: string[];
  npcFriendship?: Record<string, number>;
  collections?: CollectionsJSON;
  discoveredRegions?: string[];
  tendedCrop?: boolean;
  trailSeason?: TrailRecord;
  completedRequests?: string[];
  /** Absent for older farms, which keep their original seed-based behavior. */
  privateFarm?: boolean;
  shipping?: Readonly<{ day: number; shipments: number; shippedGold: number }>;
  lessons?: string[];
};

/** Discoveries belong to the local farmer, independent of co-op world state.
 *  Older farms and malformed optional fragments always start with home. */
export const restoreRegions = (raw?: JsonValue): Set<string> => {
  const found = new Set([HOME_REGION]);
  if (Array.isArray(raw)) {
    for (const name of REGION_NAMES) {
      if (raw.includes(name)) {
        found.add(name);
      }
    }
  }
  return found;
};

// Older rules allowed planting inside some props. Keep these plots together
// with their water and growth, without displacing any farmable saved plot.
const rescuePlots = (world: World): void => {
  const { dist } = flood(world, tileIdx(SPAWN.tx, SPAWN.ty));
  for (const [i, distance] of dist.entries()) {
    if (distance >= 0 || !world.tilled[i]) {
      continue;
    }
    let best = Infinity;
    let dest = i;
    for (const [j, reach] of dist.entries()) {
      const x = j % MAP_W;
      const y = Math.floor(j / MAP_W);
      if (reach < 0 || !world.canTill(x, y)) {
        continue;
      }
      const delta = (x - (i % MAP_W)) ** 2 + (y - Math.floor(i / MAP_W)) ** 2;
      if (delta < best) {
        best = delta;
        dest = j;
      }
    }
    if (dest === i) {
      continue;
    }
    const crop = world.crops.get(i);
    if (crop) {
      world.crops.set(dest, crop);
      world.crops.delete(i);
    }
    world.tilled[dest] = 1;
    world.watered[dest] = world.watered[i] ?? 0;
    world.tilled[i] = 0;
    world.watered[i] = 0;
  }
};

/** Versions 3 and 4 saved the standing objects, with ids tied to a specific
 *  asset order. Never bring those ids or old building footprints into co-op. */
const legacyDamage = (data: LegacyWorld | ExpandedWorld, world: World): WorldData["resourceHp"] => {
  const original = !("width" in data);
  const standing = new Map(data.objects.filter(isClearable).map((o) => [resourceKey(o), o.hp]));
  const damage: Record<string, number> = {};
  for (const o of world.objects) {
    if (!isClearable(o) || (original && (o.tx >= LEGACY_WIDTH || o.ty >= LEGACY_HEIGHT))) {
      continue;
    }
    // The mirrored tree beside the porch used to collide two cells east.
    const key = resourceKey(o);
    const hp = standing.get(original && key === "tree:28:16" ? "tree:30:16" : key);
    if (hp !== undefined) {
      damage[key] = hp;
    } else if (data.objects.length < data.nextId - 1) {
      // Older saves have no list of cleared positions. When any are missing,
      // preserve the player's clearing inside the old footprint.
      damage[key] = 0;
    }
  }
  return damage;
};

/** Rebuild against the current map and restore only what the farmer changed.
 * The same seed now gives a fresh and a returning farmer identical co-op ids. */
export const restoreFarm = (data: SaveData["world"], seed: number, map: WorldMap): World => {
  const { world } = generateFarm(seed, map);
  const width = "width" in data ? data.width : LEGACY_WIDTH;
  const height = "height" in data ? data.height : LEGACY_HEIGHT;
  const rebase = (i: number) => tileIdx(i % width, Math.floor(i / width));
  for (let i = 0; i < width * height; i += 1) {
    const dest = rebase(i);
    world.tilled[dest] = data.tilled[i] ?? 0;
    world.watered[dest] = data.watered[i] ?? 0;
  }
  for (const [i, crop] of data.crops) {
    world.crops.set(rebase(i), crop);
  }

  const damage = "resourceHp" in data ? data.resourceHp : legacyDamage(data, world);
  for (const o of world.objects.filter(isClearable)) {
    const hp = damage[resourceKey(o)] ?? o.maxHp;
    const plot = tileIdx(o.tx, o.ty);
    // A map revision may put a trunk or its crown over an established crop.
    if (hp === 0 || world.tilled[plot] || (o.type === "tree" && world.tilled[plot - MAP_W])) {
      world.removeObject(o);
    } else {
      o.hp = Math.min(hp, o.maxHp);
    }
  }
  rescuePlots(world);
  return world;
};

/** "failure" = storage threw (full/blocked); the caller keeps the save dirty and retries. */
export type SaveOutcome = { kind: "success" } | { kind: "disabled" } | { kind: "failure" };

// Trailer mode (src/trailer/): a staged demo run must neither read nor write
// the player's real save. Set once by the trailer director; dead in normal play.
let savesDisabled = false;
export const disableSaves = (): void => {
  savesDisabled = true;
};

// Reject truncated grids and bad crop records before Continue can load a
// world whose tiles either cannot be written or crash the next night.
const isFarmGrid = (grid: JsonValue | undefined, size: number): boolean =>
  Array.isArray(grid) && grid.length === size && grid.every((cell) => cell === 0 || cell === 1);

const isSavedCrop = (entry: JsonValue, size: number): boolean => {
  if (!Array.isArray(entry)) {
    return false;
  }
  const [i, state] = entry;
  return (
    isJsonNumber(i) &&
    Number.isInteger(i) &&
    i >= 0 &&
    i < size &&
    isJsonObject(state) &&
    isJsonString(state["crop"]) &&
    Object.hasOwn(CROPS, state["crop"]) &&
    isJsonNumber(state["daysGrown"]) &&
    state["daysGrown"] >= 0
  );
};

const isSavedWorld = (world: JsonValue | undefined, version: 3 | 4 | 5): boolean => {
  if (!isJsonObject(world)) {
    return false;
  }
  const { width, height, tilled, watered, crops, objects, resourceHp } = world;
  if (
    version === 3
      ? width !== undefined || height !== undefined
      : width !== MAP_W || height !== MAP_H
  ) {
    return false;
  }
  const size = version === 3 ? LEGACY_WIDTH * LEGACY_HEIGHT : MAP_W * MAP_H;
  if (
    !isFarmGrid(tilled, size) ||
    !isFarmGrid(watered, size) ||
    !Array.isArray(crops) ||
    !crops.every((entry) => isSavedCrop(entry, size))
  ) {
    return false;
  }
  if (version === 5) {
    return (
      isJsonObject(resourceHp) &&
      Object.values(resourceHp).every((hp) => isJsonNumber(hp) && Number.isInteger(hp) && hp >= 0)
    );
  }
  return (
    resourceHp === undefined &&
    isJsonNumber(world["nextId"]) &&
    Array.isArray(objects) &&
    objects.every(isJsonObject)
  );
};

const isSaveData = (v: JsonValue): v is JsonValue & SaveData => {
  if (!isJsonObject(v)) {
    return false;
  }
  const { v: version, world, inv, player } = v;
  if ((version !== 3 && version !== 4 && version !== 5) || !isSavedWorld(world, version)) {
    return false;
  }
  const nums = ["seed", "day", "timeMin", "gold", "energy", "hp", "canCharge"];
  return (
    nums.every((k) => isJsonNumber(v[k])) &&
    isJsonObject(player) &&
    isJsonNumber(player["x"]) &&
    isJsonNumber(player["y"]) &&
    isJsonObject(inv) &&
    Array.isArray(inv["slots"]) &&
    (inv["pack"] === undefined || Array.isArray(inv["pack"])) &&
    isJsonObject(v["skills"])
  );
};

export const loadSave = (): SaveData | null => {
  if (savesDisabled) {
    return null;
  }
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) {
      return null;
    }
    const d: JsonValue = JSON.parse(raw);
    return isSaveData(d) ? d : null;
  } catch {
    return null;
  }
};

export const writeSave = (d: SaveData): SaveOutcome => {
  if (savesDisabled) {
    return { kind: "disabled" };
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
    return { kind: "success" };
  } catch {
    return { kind: "failure" };
  }
};

export const clearSave = (): void => {
  if (savesDisabled) {
    return;
  }
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
};
