import { TILE } from "../config.ts";

export const COLS = 30;
export const ROWS = 17;

const EPS = 0.0001;

export const CELL = { empty: 0, oneWay: 2, pad: 3, solid: 1, spike: 4 } as const;

export class Grid {
  readonly cols: number;
  readonly rows: number;
  readonly cells: Uint8Array;
  /** Columns of outer wall that end the world: roofed over, and nothing can cling to them. */
  rim = 0;

  constructor(cols: number = COLS, rows: number = ROWS) {
    this.cols = cols;
    this.rows = rows;
    this.cells = new Uint8Array(cols * rows);
  }

  set(cx: number, cy: number, v: number) {
    if (cx < 0 || cx >= this.cols || cy < 0 || cy >= this.rows) {
      return;
    }

    this.cells[cy * this.cols + cx] = v;
  }

  fill(cx0: number, cy0: number, cx1: number, cy1: number, v: number) {
    for (let y = cy0; y <= cy1; y += 1) {
      for (let x = cx0; x <= cx1; x += 1) {
        this.set(x, y, v);
      }
    }
  }

  isSolidCell(cx: number, cy: number) {
    if (cx < 0 || cx >= this.cols || cy >= this.rows) {
      return true;
    }

    if (cy < 0) {
      return this.rim > 0;
    }

    const v = this.cells[cy * this.cols + cx];

    return v === CELL.solid || v === CELL.pad;
  }

  /** Whether the wall a body leans on at this x is the end of the world. */
  isRim(x: number) {
    const cx = Math.floor(x / TILE);

    return cx < this.rim || cx >= this.cols - this.rim;
  }

  /** That x, or the nearest one a body `off` px clear of the end walls can stand at. */
  inside(x: number, off: number) {
    const edge = this.rim * TILE + off;

    return Math.min(Math.max(x, edge), this.cols * TILE - edge);
  }

  cell(cx: number, cy: number) {
    return cx < 0 || cx >= this.cols || cy < 0 || cy >= this.rows
      ? CELL.empty
      : (this.cells[cy * this.cols + cx] ?? CELL.empty);
  }

  /** Whether the ground under these feet is a spring pad. */
  padUnder(x: number, feetY: number) {
    return this.cell(Math.floor(x / TILE), Math.floor((feetY + 1) / TILE)) === CELL.pad;
  }

  /** The nearest standing surface around a height, looking from `up` px over it to `down` under. */
  floorNear(x: number, y: number, up: number, down: number) {
    const cx = Math.floor(x / TILE);
    const last = Math.floor((y + down) / TILE);

    for (let cy = Math.ceil((y - up) / TILE); cy <= last; cy += 1) {
      const holds = this.isSolidCell(cx, cy) || this.isOneWayCell(cx, cy);

      if (holds && !this.isSolidCell(cx, cy - 1)) {
        return cy * TILE;
      }
    }

    return null;
  }

  spikesInRect(l: number, t: number, rt: number, b: number) {
    for (let cy = Math.floor(t / TILE); cy <= Math.floor((b - EPS) / TILE); cy += 1) {
      for (let cx = Math.floor(l / TILE); cx <= Math.floor((rt - EPS) / TILE); cx += 1) {
        if (this.cell(cx, cy) === CELL.spike) {
          return true;
        }
      }
    }

    return false;
  }

  isOneWayCell(cx: number, cy: number) {
    if (cx < 0 || cx >= this.cols || cy < 0 || cy >= this.rows) {
      return false;
    }

    return this.cells[cy * this.cols + cx] === CELL.oneWay;
  }

  solidInRect(l: number, t: number, rt: number, b: number) {
    const cx0 = Math.floor(l / TILE);
    const cx1 = Math.floor((rt - EPS) / TILE);
    const cy0 = Math.floor(t / TILE);
    const cy1 = Math.floor((b - EPS) / TILE);

    for (let cy = cy0; cy <= cy1; cy += 1) {
      for (let cx = cx0; cx <= cx1; cx += 1) {
        if (this.isSolidCell(cx, cy)) {
          return true;
        }
      }
    }

    return false;
  }

  oneWayInRect(l: number, t: number, rt: number, b: number) {
    const cx0 = Math.floor(l / TILE);
    const cx1 = Math.floor((rt - EPS) / TILE);
    const cy0 = Math.floor(t / TILE);
    const cy1 = Math.floor((b - EPS) / TILE);

    for (let cy = cy0; cy <= cy1; cy += 1) {
      for (let cx = cx0; cx <= cx1; cx += 1) {
        if (this.isOneWayCell(cx, cy)) {
          return true;
        }
      }
    }

    return false;
  }
}
