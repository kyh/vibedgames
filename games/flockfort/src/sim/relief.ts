import { GRID } from "../shared/constants.ts";
import { at, inside } from "./map.ts";
import type { Point } from "./map.ts";

/** A slope four tiles wide that climbs one level along (dx, dy). */
export interface Ramp {
  x: number;
  y: number;
  wide: number;
  deep: number;
  dx: number;
  dy: number;
  /** The level at its foot. */
  from: number;
  /** Whether it is a stair up a stone hill; a slope of trodden earth up a grass one if not. */
  stone: boolean;
}

const LEDGE = 0.25;

/** How high the ground lies, in levels: flat hilltops, ramps between them, cliffs everywhere else. */
export class Relief {
  /** The level of each tile: a ramp's is the one at its foot. */
  readonly level = new Uint8Array(GRID * GRID);
  readonly ramps: Ramp[] = [];
  private readonly corners = new Float32Array(GRID * GRID * 4);
  private readonly sloped = new Uint8Array(GRID * GRID);
  private readonly east = new Uint8Array(GRID * GRID);
  private readonly south = new Uint8Array(GRID * GRID);
  private readonly stony = new Uint8Array(GRID * GRID);

  raise(x: number, y: number, level: number, stone: boolean) {
    this.stony[at(x, y)] = stone ? 1 : 0;
    this.level[at(x, y)] = level;
    this.corners.fill(level, at(x, y) * 4, at(x, y) * 4 + 4);
  }

  slope(ramp: Ramp) {
    this.ramps.push(ramp);
    const { deep, dx, dy, from, x, y } = ramp;
    const [w, h] = Relief.span(ramp);

    const climb = (px: number, py: number) => {
      const along = dx === 0 ? (py - y) * dy : (px - x) * dx;

      return from + (along + (dx + dy < 0 ? deep : 0)) / deep;
    };

    for (let j = y; j < y + h; j += 1) {
      for (let i = x; i < x + w; i += 1) {
        this.sloped[at(i, j)] = 1;
        this.stony[at(i, j)] = ramp.stone ? 1 : 0;
        this.corners.set(
          [climb(i, j), climb(i + 1, j), climb(i, j + 1), climb(i + 1, j + 1)],
          at(i, j) * 4,
        );
      }
    }
  }

  /** How many tiles a ramp covers across and down. */
  static span({ deep, dx, wide }: Ramp) {
    return dx === 0 ? ([wide, deep] as const) : ([deep, wide] as const);
  }

  /** Find the cliffs, once every hill and ramp is in. */
  settle() {
    const c = (x: number, y: number, k: number) => this.corners[at(x, y) * 4 + k] ?? 0;

    for (let y = 0; y < GRID; y += 1) {
      for (let x = 0; x < GRID; x += 1) {
        const right = x < GRID - 1 ? c(x + 1, y, 0) + c(x + 1, y, 2) : c(x, y, 1) + c(x, y, 3);
        const below = y < GRID - 1 ? c(x, y + 1, 0) + c(x, y + 1, 1) : c(x, y, 2) + c(x, y, 3);
        const stepX = Math.abs(c(x, y, 1) + c(x, y, 3) - right) / 2;
        const stepY = Math.abs(c(x, y, 2) + c(x, y, 3) - below) / 2;
        this.east[at(x, y)] = stepX > LEDGE ? 1 : 0;
        this.south[at(x, y)] = stepY > LEDGE ? 1 : 0;
      }
    }
  }

  /** The height of the ground at a point, in levels. */
  heightAt(x: number, y: number) {
    const [i, j] = [Math.floor(x), Math.floor(y)];

    if (!inside(i, j)) {
      return 0;
    }

    const k = at(i, j) * 4;
    const [u, v] = [x - i, y - j];
    const top = (this.corners[k] ?? 0) * (1 - u) + (this.corners[k + 1] ?? 0) * u;
    const low = (this.corners[k + 2] ?? 0) * (1 - u) + (this.corners[k + 3] ?? 0) * u;

    return top * (1 - v) + low * v;
  }

  isRamp(x: number, y: number) {
    return inside(x, y) && this.sloped[at(x, y)] === 1;
  }

  /** Whether a tile is part of a stone hill, or of a stair up to one. */
  isStone(x: number, y: number) {
    return inside(x, y) && this.stony[at(x, y)] === 1;
  }

  /** Whether a cliff runs between a tile and the one to its right, or the one below it. */
  cliff(x: number, y: number, way: "east" | "south") {
    return inside(x, y) && this[way][at(x, y)] === 1;
  }

  /** Whether a cliff runs through a block of tiles. */
  broken(x0: number, y0: number, x1: number, y1: number) {
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        if ((x < x1 && this.cliff(x, y, "east")) || (y < y1 && this.cliff(x, y, "south"))) {
          return true;
        }
      }
    }

    return false;
  }

  /** Whether a straight line steps over a cliff edge. */
  divides(from: Point, to: Point) {
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) * 5);
    let [x, y] = [Math.floor(from.x), Math.floor(from.y)];

    for (let i = 1; i <= steps; i += 1) {
      const nx = Math.floor(from.x + ((to.x - from.x) * i) / steps);
      const ny = Math.floor(from.y + ((to.y - from.y) * i) / steps);

      if (
        (nx !== x && this.cliff(Math.min(nx, x), y, "east")) ||
        (ny !== y && this.cliff(nx, Math.min(ny, y), "south"))
      ) {
        return true;
      }

      [x, y] = [nx, ny];
    }

    return false;
  }
}
