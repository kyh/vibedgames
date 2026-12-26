import type Phaser from "phaser";
import { Textures } from "phaser";

import { TILE } from "../config.ts";
import type { BiomePalette } from "../data/biomes.ts";
import { CELL } from "../sys/grid.ts";
import type { Grid } from "../sys/grid.ts";

const KEY = "lf-terrain";
const BLOCK = 32;
const BLOCK_END = 4;
const FRINGE = 6;

export const hash = (n: number) => {
  const s = Math.sin(n * 12.9898) * 43_758.5453;

  return s - Math.floor(s);
};

export const css = (color: number, alpha = 1) =>
  `rgba(${Math.floor(color / 0x1_00_00) % 256},${Math.floor(color / 0x1_00) % 256},${color % 256},${alpha})`;

const canvas = (scene: Phaser.Scene, key: string, width: number, height: number) => {
  const existing = scene.textures.exists(key) ? scene.textures.get(key) : null;

  if (existing instanceof Textures.CanvasTexture) {
    existing.setSize(width, height);
    existing.context.clearRect(0, 0, width, height);

    return existing;
  }

  const made = scene.textures.createCanvas(key, width, height);

  if (!made) {
    throw new Error(`Could not create the ${key} texture`);
  }

  made.setFilter(Textures.FilterMode.NEAREST);

  return made;
};

const scratch = (width: number, height: number) => {
  const sheet = document.createElement("canvas");
  sheet.width = width;
  sheet.height = height;
  const context = sheet.getContext("2d");

  if (!context) {
    throw new Error("No 2D canvas here");
  }

  return { canvas: sheet, context };
};

/** A canvas texture that later scenes re-use under the same key, cleared. */
export const canvasTexture = canvas;

type Blit = (sx: number, sy: number, w: number, h: number, x: number, y: number) => void;

const pick = (lowOpen: boolean, highOpen: boolean, seed: number) => {
  if (lowOpen) {
    return 0;
  }

  return highOpen ? BLOCK_END : 1 + Math.floor(hash(seed) * 3);
};

const drawStone = (grid: Grid, cx: number, cy: number, blit: Blit) => {
  const x = cx * TILE;
  const y = cy * TILE;
  const seed = cx * 7.13 + cy * 31.7;
  const up = !grid.isSolidCell(cx, cy - 1);
  const down = !grid.isSolidCell(cx, cy + 1);
  const west = !grid.isSolidCell(cx - 1, cy);
  const east = !grid.isSolidCell(cx + 1, cy);
  const sx = west && east ? 128 : BLOCK + pick(west, east, seed) * TILE;
  const sy = up && down ? 128 : BLOCK + pick(up, down, seed + 3) * TILE;
  blit(sx, sy, TILE, TILE, x, y);

  if (up || down || west || east) {
    return;
  }

  const corners: [number, number, number, number][] = [
    [1, 1, 160, 32],
    [-1, 1, 192, 32],
    [1, -1, 160, 64],
    [-1, -1, 192, 64],
  ];

  for (const [dx, dy, u, v] of corners) {
    if (!grid.isSolidCell(cx + dx, cy + dy)) {
      blit(u, v, TILE, TILE, x, y);
    }
  }

  if (hash(seed * 1.3) < 0.05) {
    blit(32 + Math.floor(hash(seed * 2.1) * 4) * TILE, 176, TILE, TILE, x, y);
  }
};

const drawFringe = (grid: Grid, cx: number, cy: number, blit: Blit) => {
  const x = cx * TILE;
  const y = cy * TILE;
  const k = Math.floor(hash(cx * 3.7 + cy * 11.9) * 5) * TILE;

  if (grid.cell(cx, cy - 1) === CELL.empty) {
    blit(BLOCK + k, BLOCK - FRINGE, TILE, FRINGE, x, y - FRINGE + 1);
  }

  if (grid.cell(cx, cy + 1) === CELL.empty && cy + 1 < grid.rows) {
    blit(BLOCK + k, 111, TILE, FRINGE, x, y + TILE - 1);
  }

  if (cx > 0 && !grid.isSolidCell(cx - 1, cy)) {
    blit(BLOCK - FRINGE, BLOCK + k, FRINGE, TILE, x - FRINGE + 1, y);
  }

  if (cx + 1 < grid.cols && !grid.isSolidCell(cx + 1, cy)) {
    blit(111, BLOCK + k, FRINGE, TILE, x + TILE - 1, y);
  }
};

const drawGrowth = (grid: Grid, cx: number, cy: number, blit: Blit) => {
  const x = cx * TILE;
  const y = cy * TILE;
  const seed = cx * 5.31 + cy * 17.3;
  const roll = hash(seed);
  const k = Math.floor(hash(seed * 1.9) * 4) * TILE;

  if (grid.cell(cx, cy - 1) === CELL.empty && !grid.isSolidCell(cx, cy - 1)) {
    const wide = grid.isSolidCell(cx + 1, cy) && grid.cell(cx + 1, cy - 1) === CELL.empty;

    if (roll < 0.04 && wide) {
      blit(432, 208, 32, 32, x, y - 31);
    } else if (roll < 0.34) {
      blit(368 + k, 129, TILE, 15, x, y - 14);
    }
  }

  if (grid.cell(cx, cy + 1) === CELL.empty && cy + 1 < grid.rows) {
    if (roll > 0.95) {
      blit(448, 256, TILE, 32, x, y + TILE - 1);
    } else if (roll > 0.72) {
      blit(368 + k, 176, TILE, 14, x, y + TILE - 1);
    }
  }
};

const drawVein = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: number,
  seed: number,
) => {
  ctx.fillStyle = css(color, 0.05);
  ctx.fillRect(x - 9, y - 5, 18, 10);
  ctx.fillRect(x - 6, y - 8, 12, 16);

  for (let i = 0; i < 4; i += 1) {
    const h = 2 + Math.floor(hash(seed + i) * 5);
    const sx = x - 5 + i * 3;
    const sy = y + 3 - Math.floor(hash(seed + i * 7) * 3);
    ctx.fillStyle = css(color, 0.5);
    ctx.fillRect(sx, sy - h, 2, h);
    ctx.fillStyle = css(0xff_ff_ff, 0.45);
    ctx.fillRect(sx, sy - h, 1, 1);
  }
};

const drawPlank = (grid: Grid, cx: number, cy: number, pal: BiomePalette, blit: Blit) => {
  const x = cx * TILE;
  const y = cy * TILE;
  const k = Math.floor(hash(cx * 9.1 + cy) * 3) * TILE;
  blit(48 + k, 31, TILE, 5, x, y);

  if (!grid.isOneWayCell(cx - 1, cy)) {
    blit(32, 33, 4, 6, x, y);
  }

  if (!grid.isOneWayCell(cx + 1, cy)) {
    blit(108, 33, 4, 6, x + 12, y);
  }

  return { color: pal.oneway, x, y };
};

const COVER = 3;

const buried = (grid: Grid, cx: number, cy: number) => {
  for (let up = 0; up <= COVER; up += 1) {
    if (
      !grid.isSolidCell(cx, cy - up) ||
      !grid.isSolidCell(cx - 1, cy) ||
      !grid.isSolidCell(cx + 1, cy)
    ) {
      return false;
    }
  }

  return true;
};

const bury = function* bury(ctx: CanvasRenderingContext2D, grid: Grid, pal: BiomePalette) {
  const glow = pal.growth ?? pal.lamp;

  for (let cy = 0; cy < grid.rows; cy += 1) {
    for (let cx = 0; cx < grid.cols; cx += 1) {
      if (buried(grid, cx, cy)) {
        const x = cx * TILE;
        const y = cy * TILE;

        for (let px = 0; px < TILE; px += 2) {
          const wave = Math.round(Math.sin((x + px) * 0.031) * 4 + Math.sin((x + px) * 0.083) * 2);
          ctx.fillStyle = css(glow, hash(x + px + cy * 3.3) < 0.62 ? 0.16 : 0.07);
          ctx.fillRect(x + px, y + 7 + wave, 2, 1);
        }

        const roll = hash(cx * 4.7 + cy * 23.9);

        if (roll < 0.075) {
          drawVein(ctx, x + 8, y + 8, glow, roll * 900);
        }
      }
    }

    yield;
  }
};

/** Which of two sets of textures a biome paints on, so the next can be made while one is on screen. */
export const sideOf = (biome: number) => `${biome % 2}`;

export const terrainKey = (side: string) => `${KEY}-${side}`;

/**
 * Paint the whole map into one texture: autotiled stone, then what grows on it, then what glows.
 *
 * @yields {void} after each row or pass, so it can be spread over frames.
 */
export const terrainWork = function* terrainWork(
  scene: Phaser.Scene,
  grid: Grid,
  pal: BiomePalette,
  side: string,
) {
  const width = grid.cols * TILE;
  const height = grid.rows * TILE;
  const texture = canvas(scene, terrainKey(side), width, height);
  yield;
  const growth = scratch(width, height);
  yield;
  const sheet = scene.textures.get("env:tiles").getSourceImage();
  const ctx = texture.context;
  const green = growth.context;

  if (!(sheet instanceof HTMLImageElement || sheet instanceof HTMLCanvasElement)) {
    throw new TypeError("The tile sheet has not loaded");
  }

  const onto: (to: CanvasRenderingContext2D) => Blit = (to) => (sx, sy, w, h, x, y) => {
    to.drawImage(sheet, sx, sy, w, h, x, y, w, h);
  };

  const stone = onto(ctx);
  const plant = onto(green);
  const planks: { x: number; y: number; color: number }[] = [];
  const spikes: { x: number; y: number; k: number }[] = [];

  for (let cy = 0; cy < grid.rows; cy += 1) {
    for (let cx = 0; cx < grid.cols; cx += 1) {
      const v = grid.cell(cx, cy);

      if (v === CELL.solid || v === CELL.pad) {
        drawStone(grid, cx, cy, stone);
        drawFringe(grid, cx, cy, plant);

        if (v === CELL.solid) {
          drawGrowth(grid, cx, cy, plant);
        }
      } else if (v === CELL.oneWay) {
        planks.push(drawPlank(grid, cx, cy, pal, stone));
      } else if (v === CELL.spike) {
        spikes.push({ k: cx % 3, x: cx * TILE, y: cy * TILE });
      }
    }

    yield;
  }

  ctx.fillStyle = css(pal.tile);
  ctx.globalCompositeOperation = "multiply";
  ctx.fillRect(0, 0, width, height);
  yield;
  ctx.globalCompositeOperation = "destination-in";
  const mask = scratch(width, height);

  for (let cy = 0; cy < grid.rows; cy += 1) {
    for (let cx = 0; cx < grid.cols; cx += 1) {
      const v = grid.cell(cx, cy);

      if (v === CELL.solid || v === CELL.pad) {
        mask.context.fillRect(cx * TILE, cy * TILE, TILE, TILE);
      } else if (v === CELL.oneWay) {
        mask.context.fillRect(cx * TILE, cy * TILE, TILE, 5);
      }
    }
  }

  ctx.drawImage(mask.canvas, 0, 0);
  yield;
  ctx.globalCompositeOperation = "source-over";

  if (pal.growth !== null) {
    green.globalCompositeOperation = "source-atop";
    green.fillStyle = css(pal.growth, 0.72);
    green.fillRect(0, 0, width, height);
    green.globalCompositeOperation = "source-over";
  }

  yield;
  ctx.drawImage(growth.canvas, 0, 0);

  yield;
  yield* bury(ctx, grid, pal);

  for (const s of spikes) {
    stone(544 + s.k * TILE, 32, TILE, TILE, s.x, s.y);
  }

  for (const p of planks) {
    ctx.fillStyle = css(p.color, 0.9);
    ctx.fillRect(p.x, p.y - 1, TILE, 1);
    ctx.fillStyle = css(p.color, 0.5);
    ctx.fillRect(p.x, p.y, TILE, 1);
    ctx.fillStyle = css(p.color, 0.14);
    ctx.fillRect(p.x, p.y - 3, TILE, 2);
    ctx.fillRect(p.x, p.y + 5, TILE, 3);
  }

  yield;
  texture.refresh();
};
