import { isJsonNumber, isJsonObject, isJsonString } from "@vibedgames/multiplayer";
import type { JsonValue } from "@vibedgames/multiplayer";

import { clampToArena } from "./map.ts";
import { FLOOR_TYPES, GRID_N, tileCenter, tileCoord } from "./tiles.ts";
import type { FloorType } from "./tiles.ts";

/** Render-only prop placement (mirrors decor.ts's Decor shape). */
export interface MapProp {
  model: string;
  x: number;
  y: number;
  rot: number;
  scale: number;
  /** Topple the prop 90° on Z (fallen debris). */
  lie?: boolean;
  /** Extra Y lift above the terrain (dais-top props, wall-mounted trophies). */
  h?: number;
}

/** Circle collider the sim resolves against. `model` is a render hint: "post"
 *  and "stone" are drawn in the forest's own stone, any other name is a loaded
 *  prop planted at the collider. */
export interface MapCollider {
  x: number;
  y: number;
  radius: number;
  height: number;
  model?: string;
}

/** One repainted tile: (x, y) is the tile's center (sim plane), `t` what it
 *  becomes. Tiles not listed keep the default forest. */
export interface MapFloorCell {
  x: number;
  y: number;
  t: FloorType;
}

export interface MapData {
  version: 1;
  props: MapProp[];
  colliders: MapCollider[];
  floor?: MapFloorCell[];
}

/** The editor's offline-draft slot (read at boot for ?auto quick-starts). */
export const MAP_STORAGE_KEY = "ba-map";

/** KayKit pieces registered in the ModelLibrary at boot (main.ts loads each
 *  from ./models/kit/{name}.gltf). Lives here — not main.ts — so the
 *  editor's palette can import the vocabulary without pulling in the boot
 *  module's side effects. */
export const KIT_MODELS = [
  "torch_lit",
  "crate_large",
  "crates_stacked",
  "barrel_large",
  "keg",
  "keg_decorated",
  "chest",
  "chest_gold",
  "chest_large_gold",
  "chest_mimic",
  "coin_stack_small",
  "coin_stack_medium",
  "rocks_gold",
  "sword_shield_broken",
  "bucket_pickaxes",
];

/** Everything the editor palette can place. */
export const PLACEABLE_MODELS: string[] = [
  ...KIT_MODELS,
  "vampire_throne",
  "paladin_statue",
  "mushroom",
];

const MAX_PROPS = 2000;
const MAX_COLLIDERS = 512;
const MAX_FLOOR_CELLS = GRID_N * GRID_N;
const POS_MARGIN = -3;

const clampNum = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const parseProp = (v: JsonValue) => {
  if (!isJsonObject(v)) {
    return null;
  }

  const { model } = v;

  if (!isJsonString(model) || model.length === 0 || model.length > 64) {
    return null;
  }

  if (!isJsonNumber(v.x) || !isJsonNumber(v.y) || !isJsonNumber(v.rot) || !isJsonNumber(v.scale)) {
    return null;
  }

  const { lie } = v;

  if (lie !== undefined && lie !== true && lie !== false) {
    return null;
  }

  const { h } = v;

  if (h !== undefined && !isJsonNumber(h)) {
    return null;
  }

  const pos = clampToArena(v.x, v.y, POS_MARGIN);

  const out: MapProp = {
    model,
    rot: v.rot,
    scale: clampNum(v.scale, 0.05, 10),
    x: pos.x,
    y: pos.y,
  };

  if (lie === true) {
    out.lie = true;
  }

  if (h !== undefined) {
    out.h = clampNum(h, -10, 20);
  }

  return out;
};

const parseCollider = (v: JsonValue) => {
  if (!isJsonObject(v)) {
    return null;
  }

  if (
    !isJsonNumber(v.x) ||
    !isJsonNumber(v.y) ||
    !isJsonNumber(v.radius) ||
    !isJsonNumber(v.height)
  ) {
    return null;
  }

  const { model } = v;

  if (model !== undefined && (!isJsonString(model) || model.length === 0 || model.length > 64)) {
    return null;
  }

  const pos = clampToArena(v.x, v.y, POS_MARGIN);

  const out: MapCollider = {
    height: clampNum(v.height, 0.1, 30),
    radius: clampNum(v.radius, 0.05, 20),
    x: pos.x,
    y: pos.y,
  };

  if (model !== undefined) {
    out.model = model;
  }

  return out;
};

const isFloorType = (v: JsonValue | undefined): v is FloorType => FLOOR_TYPES.some((t) => t === v);

const parseFloorCell = (v: JsonValue) => {
  if (!isJsonObject(v)) {
    return null;
  }

  if (!isJsonNumber(v.x) || !isJsonNumber(v.y) || !isFloorType(v.t)) {
    return null;
  }

  return {
    t: v.t,
    x: tileCenter(tileCoord(v.x)),
    y: tileCenter(tileCoord(v.y)),
  };
};

/** Boundary parser: unknown JSON → MapData or null (never throws). Validates
 *  types, clamps numeric ranges, and clamps positions into the hex (+apron).
 *  Strict per-entry — one malformed prop rejects the whole map, so a bad file
 *  falls back to the default forest instead of half-loading. */
export const parseMapData = (raw: JsonValue) => {
  if (!isJsonObject(raw)) {
    return null;
  }

  if (raw.version !== 1) {
    return null;
  }

  const rawProps = raw.props;
  const rawColliders = raw.colliders;

  if (!Array.isArray(rawProps) || !Array.isArray(rawColliders)) {
    return null;
  }

  if (rawProps.length > MAX_PROPS || rawColliders.length > MAX_COLLIDERS) {
    return null;
  }

  const propList = rawProps;
  const colliderList = rawColliders;
  const props: MapProp[] = [];

  for (const p of propList) {
    const parsed = parseProp(p);

    if (!parsed) {
      return null;
    }

    props.push(parsed);
  }

  const colliders: MapCollider[] = [];

  for (const c of colliderList) {
    const parsed = parseCollider(c);

    if (!parsed) {
      return null;
    }

    colliders.push(parsed);
  }

  const out: MapData = { colliders, props, version: 1 };
  const rawFloor = raw.floor;

  if (rawFloor !== undefined) {
    if (!Array.isArray(rawFloor) || rawFloor.length > MAX_FLOOR_CELLS) {
      return null;
    }

    const floorList = rawFloor;
    const floor: MapFloorCell[] = [];

    for (const f of floorList) {
      const parsed = parseFloorCell(f);

      if (!parsed) {
        return null;
      }

      floor.push(parsed);
    }

    if (floor.length > 0) {
      out.floor = floor;
    }
  }

  return out;
};

/** Pretty JSON for download / localStorage (the editor's output). */
export const serializeMapData = (d: MapData) => JSON.stringify(d, null, 2);
