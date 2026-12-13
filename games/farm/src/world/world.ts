import { MAP_W, MAP_H } from "../config";
import type { Season } from "../data/calendar";
import { CROPS } from "../data/crops";
import type { CropId } from "../data/crops";
import { CELL, buildSemantics } from "./worldmap";
import type { Cell, WorldMap } from "./worldmap";

// Legacy ground vocabulary kept for the scenes: grass = tillable, water =
// fishable/refill, sand = any other walkable ground.
export const GROUND = { grass: 0, sand: 2, water: 1 } as const;
export type Ground = (typeof GROUND)[keyof typeof GROUND];

export interface CropState {
  crop: CropId;
  // watered days accumulated
  daysGrown: number;
}

export type ObjType =
  | "tree"
  | "rock"
  | "house"
  | "shop"
  | "bin"
  | "cave"
  | "barn"
  | "coop"
  | "forage"
  // ore nodes used in the mine
  | "ore";

export interface WorldObject {
  id: number;
  type: ObjType;
  tx: number;
  // anchor tile (bottom for buildings/trees)
  ty: number;
  // footprint width in tiles (collision)
  w: number;
  // footprint height in tiles (collision)
  h: number;
  // Optional row widths from the bottom up, aligned to the footprint's left edge.
  rowWidths?: readonly number[];
  hp: number;
  maxHp: number;
  // e.g. forage kind, ore kind, tree art
  variant?: string;
  // override: forage is non-solid (walk over to pick)
  solid?: boolean;
}

export const inBounds = (tx: number, ty: number): boolean =>
  tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H;

/** Trees, rocks and forage: the objects a farmer can take off the map. */
export const isClearable = (o: WorldObject): boolean =>
  o.type === "tree" || o.type === "rock" || o.type === "forage";

// Generated ids are stable only within the current co-op room. Save files
// instead identify a resource by its kind and position across map revisions.
export const resourceKey = (o: WorldObject): string => `${o.type}:${o.tx}:${o.ty}`;

export const tileIdx = (tx: number, ty: number): number => ty * MAP_W + tx;

// Wide footprints straddle their anchor column, leaning left on even widths.
const footprintX0 = (o: WorldObject): number => o.tx - Math.floor((o.w - 1) / 2);

// Buildings/trees occupy their footprint counting up from the anchor tile.
const covers = (o: WorldObject, tx: number, ty: number): boolean => {
  const x0 = footprintX0(o);
  const width = o.rowWidths?.[o.ty - ty] ?? o.w;
  return tx >= x0 && tx < x0 + width && ty >= o.ty - o.h + 1 && ty <= o.ty;
};

const footprintKeys = (o: WorldObject): number[] => {
  const keys: number[] = [];
  const x0 = footprintX0(o);
  for (let ty = o.ty - o.h + 1; ty <= o.ty; ty += 1) {
    for (let tx = x0; tx < x0 + o.w; tx += 1) {
      if (inBounds(tx, ty) && covers(o, tx, ty)) {
        keys.push(tileIdx(tx, ty));
      }
    }
  }
  return keys;
};

export class World {
  // static, derived from the world map — never serialized
  kind: Uint8Array = new Uint8Array(MAP_W * MAP_H);
  // dynamic state
  tilled: Uint8Array = new Uint8Array(MAP_W * MAP_H);
  watered: Uint8Array = new Uint8Array(MAP_W * MAP_H);
  crops = new Map<number, CropState>();
  // co-op: crops planted on each tile in this farm's run, naming each crop in
  // claim keys (net/claims). Never saved: a loaded farm starts a new run.
  gens: Uint16Array = new Uint16Array(MAP_W * MAP_H);
  objects: WorldObject[] = [];
  nextId = 1;
  private readonly cleared = new Set<string>();
  // tile idx -> first object (in array order) covering it. Objects never move,
  // so the index only changes in addObject/removeObject/restoreObject.
  private occupied = new Map<number, WorldObject>();

  constructor(worldMap?: WorldMap) {
    if (worldMap) {
      this.kind = buildSemantics(worldMap).kind;
    }
  }

  cellKind(tx: number, ty: number): Cell {
    const v = inBounds(tx, ty) ? (this.kind[tileIdx(tx, ty)] ?? CELL.void) : CELL.void;
    // SAFETY: `kind` bytes are only ever written from CELL constants (the
    // buildSemantics classifiers), so every stored value is a Cell member.
    return v as Cell;
  }

  getGround(tx: number, ty: number): Ground {
    switch (this.cellKind(tx, ty)) {
      case CELL.grass: {
        return GROUND.grass;
      }
      case CELL.water:
      case CELL.void: {
        return GROUND.water;
      }
      default: {
        return GROUND.sand;
      }
    }
  }

  addObject(o: Omit<WorldObject, "id">): WorldObject {
    const obj = { ...o, id: this.nextId };
    this.nextId += 1;
    this.objects.push(obj);
    this.indexObject(obj);
    return obj;
  }

  /** Put back an object removed earlier, under its original id — co-op object
   *  keys name generated ids, which addObject would not keep. */
  restoreObject(o: WorldObject): void {
    this.cleared.delete(resourceKey(o));
    this.objects.push(o);
    this.indexObject(o);
    this.nextId = Math.max(this.nextId, o.id + 1);
  }

  removeObject(o: WorldObject): void {
    const i = this.objects.indexOf(o);
    if (i !== -1) {
      this.objects.splice(i, 1);
      if (isClearable(o)) {
        this.cleared.add(resourceKey(o));
      }
    }
    for (const key of footprintKeys(o)) {
      if (this.occupied.get(key) !== o) {
        continue;
      }
      this.occupied.delete(key);
      // an overlapping object may have been shadowed on this tile
      const tx = key % MAP_W;
      const ty = Math.trunc(key / MAP_W);
      const other = this.objects.find((c) => covers(c, tx, ty));
      if (other) {
        this.occupied.set(key, other);
      }
    }
  }

  private indexObject(o: WorldObject): void {
    for (const key of footprintKeys(o)) {
      if (!this.occupied.has(key)) {
        this.occupied.set(key, o);
      }
    }
  }

  // Object occupying a tile (for collision / targeting).
  objectAt(tx: number, ty: number): WorldObject | null {
    if (!inBounds(tx, ty)) {
      return null;
    }
    return this.occupied.get(tileIdx(tx, ty)) ?? null;
  }

  isTerrainBlocked(tx: number, ty: number): boolean {
    if (!inBounds(tx, ty)) {
      return true;
    }
    const k = this.cellKind(tx, ty);
    return k === CELL.solid || k === CELL.water || k === CELL.void;
  }

  isSolidTile(tx: number, ty: number): boolean {
    if (this.isTerrainBlocked(tx, ty)) {
      return true;
    }
    const o = this.objectAt(tx, ty);
    return o !== null && o.solid !== false;
  }

  canTill(tx: number, ty: number): boolean {
    if (!inBounds(tx, ty)) {
      return false;
    }
    if (this.cellKind(tx, ty) !== CELL.grass) {
      return false;
    }
    if (this.tilled[tileIdx(tx, ty)]) {
      return false;
    }
    if (this.objectAt(tx, ty)) {
      return false;
    }
    // A standing tree's crown draws over the tile north of its trunk, so a crop
    // there would grow unseen. Felling the tree frees the tile with the trunk's.
    return this.objectAt(tx, ty + 1)?.type !== "tree";
  }

  /**
   * The soil's night before a day in `season`: crops out of season wither,
   * watered (or rained-on) ones grow a day, and the soil dries — or stays wet
   * under rain. Returns the tiles that changed, so co-op sends only those.
   */
  growOvernight(season: Season, rainy: boolean): Set<number> {
    const changed = new Set<number>();
    for (const [i, cs] of this.crops) {
      const def = CROPS[cs.crop];
      if (!def.seasons.includes(season)) {
        this.crops.delete(i);
        changed.add(i);
      } else if ((this.watered[i] === 1 || rainy) && cs.daysGrown < def.growthDays) {
        cs.daysGrown += 1;
        changed.add(i);
      }
    }
    for (let i = 0; i < this.watered.length; i += 1) {
      const wet = rainy && this.tilled[i] === 1 ? 1 : 0;
      if (this.watered[i] !== wet) {
        this.watered[i] = wet;
        changed.add(i);
      }
    }
    return changed;
  }

  // ---- serialization (dynamic state only; terrain rebuilds from the world map) ----
  toJSON() {
    // Omitted resources are untouched. Zero means cleared. A returned
    // co-op resource no longer appears here after the host corrects a claim.
    const resourceHp: Record<string, number> = {};
    for (const key of this.cleared) {
      resourceHp[key] = 0;
    }
    for (const o of this.objects) {
      if (isClearable(o) && o.hp < o.maxHp) {
        resourceHp[resourceKey(o)] = o.hp;
      }
    }
    return {
      crops: [...this.crops.entries()],
      height: MAP_H,
      resourceHp,
      tilled: [...this.tilled],
      watered: [...this.watered],
      width: MAP_W,
    };
  }
}
