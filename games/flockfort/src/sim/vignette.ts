import { GRID, PIECES } from "../shared/constants.ts";
import type { PieceKind } from "../shared/constants.ts";
import { TILE, at } from "./map.ts";
import { World, newUnit } from "./world.ts";

export const STAGE = { x: 49, y: 45 };

const CLEAR = 11;
const LAWN = 30;

const SET: [PieceKind, number, number][] = [
  ["bale", -8, 2],
  ["bale", -6, 2],
  ["cobble", -4, 2],
  ["cobble", -2, 2],
  ["bale", 1, 2],
  ["bale", 3, 2],
  ["bale", 5, 2],
  ["timber", -8, 0],
  ["timber", -8, -2],
  ["timber", 7, 2],
  ["timber", 7, 0],
  ["barn", -3, -8],
  ["honey", 5, -4],
  ["lantern", 3, -1],
  ["clover", -6, -7],
];

const FLOCK = [
  { name: "Tuft", skin: 6, x: -2.6, y: 0.4 },
  { name: "Pebble", skin: 3, x: 0.3, y: 0.9 },
  { name: "Wick", skin: 0, x: 2.5, y: -2.4 },
  { name: "Dumpling", skin: 4, x: -0.8, y: -2.8 },
];

const PACK = [
  { face: -0.35, name: "Thistle", skin: 0, x: -6.6, y: 5.4 },
  { face: Math.PI + 0.45, name: "Burdock", skin: 1, x: 6.6, y: 5.5 },
];

const BEAT = 1.5;

/** The title's little scene: two wolves gnawing at a fort with the flock behind it. */
export class Vignette {
  readonly world: World;
  private readonly walls: number[];
  private beat = 0;
  now = 100;

  constructor() {
    this.world = new World(18, -1e6);
    const { field, units } = this.world;

    const far = (x: number, y: number) =>
      Math.hypot(x - STAGE.x, y - STAGE.y - 2) > CLEAR &&
      (x > STAGE.x || x < STAGE.x - LAWN || Math.abs(y - STAGE.y - 1) > CLEAR - 2);

    for (let i = 0; i < field.tiles.length; i += 1) {
      if (!far(i % GRID, Math.floor(i / GRID)) && field.tiles[i] !== TILE.fence) {
        field.tiles[i] = TILE.grass;
      }
    }

    field.props = field.props.filter((p) => far(p.x, p.y));
    field.ponds = field.ponds.filter((p) => far(p.x, p.y));

    for (const [kind, x, y] of SET) {
      this.put(kind, STAGE.x + x, STAGE.y + y);
    }

    this.walls = [this.world.tiles[at(STAGE.x - 6, STAGE.y + 2)] ?? 0];
    this.walls.push(this.world.tiles[at(STAGE.x + 5, STAGE.y + 2)] ?? 0);

    for (const s of FLOCK) {
      const unit = newUnit(s.name, "", "sheep", s.skin, true);
      Object.assign(unit, { face: Math.PI / 2, x: STAGE.x + s.x, y: STAGE.y + s.y });
      units.set(unit.id, unit);
    }

    for (const w of PACK) {
      const unit = newUnit(w.name, "", "wolf", w.skin, true);
      Object.assign(unit, { face: w.face, x: STAGE.x + w.x, y: STAGE.y + w.y });
      units.set(unit.id, unit);
    }
  }

  private put(kind: PieceKind, x: number, y: number) {
    const { hp } = PIECES[kind];
    this.world.setPiece({ hp, id: this.world.nextId, kind, owner: "", slingAt: 1e12, x, y });
  }

  /** Move the scene on. Returns the wolf that bites on this step, if one does. */
  step(dt: number) {
    this.now += dt;
    const beat = Math.floor(this.now / BEAT);

    if (beat === this.beat) {
      return null;
    }

    this.beat = beat;
    const side = beat % 2;
    const wall = this.world.pieces.get(this.walls[side] ?? 0);

    if (wall) {
      const { hp } = PIECES[wall.kind];
      wall.hp = wall.hp < hp * 0.3 ? hp : wall.hp - hp * 0.24;
    }

    return PACK[side] ?? null;
  }
}
