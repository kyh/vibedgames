import type { Vec } from "../shared/constants.ts";
import { nodeSpot, CELL, GRID } from "../shared/terrain.ts";
import type { Terrain } from "../shared/terrain.ts";

const SIDE = 16;
const FIELDS = Math.floor(GRID / SIDE);
const STRIDE = 2;
const MIN_NODES = 3;

/** A patch of the map with one kind of ore in its rock. */
export interface OreField extends Vec {
  kind: number;
  /** How much was seen there, in nodes looked at. */
  rich: number;
  i: number;
  j: number;
}

/** Where the ore is: the map surveyed once a round, a strip a frame, so no
 *  frame pays for it. */
export class OreFields {
  readonly list: OreField[] = [];

  private row = 0;

  private seed = -1;

  private readonly terrain: Terrain;

  constructor(terrain: Terrain) {
    this.terrain = terrain;
  }

  /** Survey the next strip. True once the whole map is known. */
  survey() {
    if (this.seed !== this.terrain.seed) {
      this.seed = this.terrain.seed;
      this.row = 0;
      this.list.length = 0;
    }

    if (this.row >= FIELDS) {
      return true;
    }

    for (let i = 0; i < FIELDS; i += 1) {
      this.look(i, this.row);
    }

    this.row += 1;

    return false;
  }

  /** Nothing left in it. */
  drop(field: OreField) {
    const i = this.list.indexOf(field);

    if (i !== -1) {
      this.list.splice(i, 1);
    }
  }

  private look(i: number, j: number) {
    const found = new Map<number, number>();

    for (let dj = 0; dj < SIDE; dj += STRIDE) {
      for (let di = 0; di < SIDE; di += STRIDE) {
        const kind = this.terrain.oreIn(i * SIDE + di, j * SIDE + dj);

        if (kind > 0) {
          found.set(kind, (found.get(kind) ?? 0) + 1);
        }
      }
    }

    for (const [kind, rich] of found) {
      if (rich >= MIN_NODES) {
        const x = (i + 0.5) * SIDE * CELL;
        this.list.push({ i, j, kind, rich, x, y: (j + 0.5) * SIDE * CELL });
      }
    }
  }

  /** The nearest ore of its kind still in a field's rock, or null once it is
   *  dug out. */
  nextIn(field: OreField, from: Vec) {
    let best: Vec | null = null;
    let bestDist = Infinity;

    for (let dj = 0; dj < SIDE; dj += 1) {
      for (let di = 0; di < SIDE; di += 1) {
        const i = field.i * SIDE + di;
        const j = field.j * SIDE + dj;

        if (this.terrain.oreIn(i, j) !== field.kind) {
          continue;
        }

        const at = nodeSpot(j * GRID + i);
        const dist = Math.hypot(at.x - from.x, at.y - from.y);

        if (dist < bestDist) {
          best = at;
          bestDist = dist;
        }
      }
    }

    return best;
  }
}
