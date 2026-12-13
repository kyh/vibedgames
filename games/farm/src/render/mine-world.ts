import type Phaser from "phaser";
import { DEPTH, TILE } from "../config";

// Original atlas cells: plain stone, small loose stones, continuous masonry.
// All three fill their 16px cells; partial arch/corner tiles are not floor tiles.
const STONE = 1032;
const GRIT = 1037;
const MASONRY = 961;

// Surface workings, water-stained shale, then violet crystal seams.
const strata = [
  { core: "#fff3bf", floor: 0x84_6f_6b, light: "#ffaf53", seam: "#ba8161", wall: 0xb0_9b_90 },
  { core: "#deffef", floor: 0x51_7f_81, light: "#40efcc", seam: "#69b699", wall: 0x7a_bc_af },
  { core: "#ffe4ff", floor: 0x80_67_93, light: "#d97cff", seam: "#c591d5", wall: 0xaa_8d_ca },
] as const;
const stratum = (depth: number) => {
  if (depth < 3) {
    return strata[0];
  }
  return depth < 6 ? strata[1] : strata[2];
};

const hasLamp = (x: number, y: number, seed: number): boolean =>
  y === 0 ? x % 8 === 4 : seed % 7 === 0;

// Appearance must never use the gameplay RNG or affect ore placement.
const patternAt = (x: number, y: number, depth: number): number =>
  // oxlint-disable-next-line no-bitwise -- mix coordinates into an unsigned seed
  (Math.imul(x + depth, 73_856_093) ^ Math.imul(y + 31, 19_349_663)) >>> 0;

type Palette = ReturnType<typeof stratum>;

const paintStone = (
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  seed: number,
  palette: Palette,
): void => {
  // Low-contrast, broken sediment bands span cells. Keep the ground matte
  // and reserve specular highlights for raised edges and interactive ore.
  for (let dy = 0; dy < TILE; dy += 2) {
    for (let dx = 0; dx < TILE; dx += 4) {
      const x = px + dx;
      const y = py + dy;
      const band =
        Math.sin(x / 23 + y / 9) + Math.cos(y / 17 - x / 35) + Math.sin(x / 8 + y / 5) * 0.36;
      if (band > 0.8 || band < -0.65) {
        ctx.fillStyle = band < 0 ? "#0b0c191c" : palette.seam + (band > 1.55 ? "25" : "14");
        ctx.fillRect(x, y, 4, 2);
      }
    }
  }
  if (seed % 9 === 0) {
    let offset = 5 + (seed % 6);
    for (let i = 0; i < 3 + (seed % 3); i += 1) {
      const length = 1 + ((seed + i) % 3);
      ctx.fillStyle = "#0b0c1970";
      ctx.fillRect(px + i * 3, py + offset, length, 1);
      ctx.fillStyle = `${palette.seam}42`;
      ctx.fillRect(px + i * 3, py + offset + 1, length, 1);
      offset += seed % 7 < 3 ? -1 : 1;
    }
  }
};

const paintLamp = (ctx: CanvasRenderingContext2D, x: number, y: number, palette: Palette): void => {
  const light = ctx.createRadialGradient(x, y, 1, x, y, 42);
  light.addColorStop(0, `${palette.light}99`);
  light.addColorStop(0.4, `${palette.light}30`);
  light.addColorStop(1, `${palette.light}00`);
  ctx.fillStyle = light;
  ctx.fillRect(x - 42, y - 42, 84, 84);
  ctx.fillStyle = "#201922";
  ctx.fillRect(x - 4, y - 5, 8, 11);
  ctx.fillRect(x - 2, y - 7, 4, 2);
  ctx.fillStyle = "#8b5942";
  ctx.fillRect(x - 4, y - 5, 8, 1);
  ctx.fillRect(x - 4, y + 4, 8, 1);
  ctx.fillStyle = palette.light;
  ctx.fillRect(x - 3, y - 3, 6, 6);
  ctx.fillStyle = palette.core;
  ctx.fillRect(x - 2, y - 2, 4, 4);
};

/** Static dressing only. The caller retains the untouched collision grid. */
export const buildMineWorld = (
  scene: Phaser.Scene,
  walls: Uint8Array,
  width: number,
  height: number,
  level: number,
): void => {
  const palette = stratum(level);
  const blocked = (x: number, y: number): boolean =>
    x < 0 || y < 0 || x >= width || y >= height || walls[y * width + x] === 1;
  const floor: number[][] = [];
  const stone: number[][] = [];
  for (let y = 0; y < height; y += 1) {
    const floorRow: number[] = [];
    const wallRow: number[] = [];
    for (let x = 0; x < width; x += 1) {
      const pattern = patternAt(x, y, level);
      floorRow.push(!blocked(x, y) && pattern % 13 === 0 ? GRIT : STONE);
      wallRow.push(blocked(x, y) ? MASONRY : -1);
    }
    floor.push(floorRow);
    stone.push(wallRow);
  }

  const layer = (data: number[][], depth: number, tint: number): void => {
    const map = scene.make.tilemap({ data, tileHeight: TILE, tileWidth: TILE });
    const atlas = map.addTilesetImage("atlas");
    if (!atlas) {
      map.destroy();
      return;
    }
    const tiles = map.createLayer(0, atlas, 0, 0);
    if (!tiles) {
      map.destroy();
      return;
    }
    tiles.setDepth(depth);
    tiles.forEachTile((tile) => {
      tile.tint = tint;
    });
  };
  layer(floor, DEPTH.ground, palette.floor);
  layer(stone, DEPTH.ground + 0.25, palette.wall);

  // Faces stay inside solid cells; shallow cast shadows sit below ladders/ore.
  // Shared wall edges receive neither a seam nor a second shadow.
  // Bake a single pixel overlay per floor. All raised detail stays inside
  // solid cells, with only translucent light and shadow reaching the path.
  const key = "mine-stone-details";
  const texture = scene.textures.createCanvas(key, width * TILE, height * TILE);
  if (!texture) {
    return;
  }
  const ctx = texture.context;
  const lamps: [number, number][] = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const px = x * TILE;
      const py = y * TILE;
      const seed = patternAt(x, y, level);
      if (!blocked(x, y)) {
        paintStone(ctx, px, py, seed, palette);
        continue;
      }
      if (!blocked(x, y - 1)) {
        ctx.fillStyle = palette.seam;
        ctx.fillRect(px, py, TILE, 1);
      }
      if (!blocked(x - 1, y)) {
        ctx.fillStyle = `${palette.seam}99`;
        ctx.fillRect(px, py, 1, TILE);
      }
      if (!blocked(x + 1, y)) {
        ctx.fillStyle = "#151923";
        ctx.fillRect(px + TILE - 1, py, 1, TILE);
        ctx.fillStyle = "#0c101a55";
        ctx.fillRect(px + TILE, py + 2, 2, TILE - 2);
      }
      if (!blocked(x, y + 1)) {
        ctx.fillStyle = "#191724";
        ctx.fillRect(px, py + 10, TILE, 6);
        ctx.fillStyle = `${palette.seam}cc`;
        ctx.fillRect(px, py + 10, TILE, 1);
        ctx.fillStyle = `${palette.seam}4d`;
        ctx.fillRect(px, py + 11, 6, 3);
        ctx.fillRect(px + 7, py + 11, 8, 4);
        ctx.fillStyle = "#0c101a77";
        ctx.fillRect(px, py + TILE, TILE, 3);
        if (hasLamp(x, y, seed)) {
          lamps.push([px + 8, py + 8]);
        }
      }
      if (y === 0) {
        // Heavy timber lintel along the mouth of the level.
        ctx.fillStyle = "#281c24";
        ctx.fillRect(px, py, TILE, 6);
        ctx.fillStyle = "#774b3b";
        ctx.fillRect(px, py + 1, TILE - 1, 3);
        ctx.fillStyle = "#b57e52";
        ctx.fillRect(px, py + 1, TILE - 1, 1);
      }
      if (seed % 3 === 0) {
        ctx.fillStyle = `${palette.seam}99`;
        ctx.fillRect(px + 3, py + 7, 4, 1);
        ctx.fillRect(px + 7, py + 6, 3, 1);
        ctx.fillRect(px + 10, py + 5, 2, 1);
      }
    }
  }
  for (const [x, y] of lamps) {
    paintLamp(ctx, x, y, palette);
  }
  texture.refresh();
  scene.add
    .image(0, 0, key)
    .setOrigin(0)
    .setDepth(DEPTH.ground + 0.5);
  scene.events.once("shutdown", () => scene.textures.remove(key));
};
