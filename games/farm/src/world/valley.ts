import { TILE } from "../config.ts";
import { spriteFoot } from "./sprite-foot.ts";
import { Painter, resizeIsland } from "./painter.ts";
import { easternWoods } from "./pine-lake.ts";
import { paintQuarry } from "./quarry.ts";
import { repairEdges } from "./repair-edges.ts";
import { bridgePier, fence } from "./scenery.ts";
import { tidePools } from "./shell-cove.ts";
import { millFields } from "./windmill-fields.ts";
import type { WorldMap } from "./worldmap.ts";

const farmCrossing = (p: Painter) => {
  p.map.sprites = p.map.sprites.map((s) =>
    s.sprite === "spr_deco_barrel_water" && s.x === 334 && s.y === 241 ? { ...s, y: 225 } : s,
  );

  for (let x = 21; x <= 26; x += 1) {
    p.tile("shadows", x, 14, 744);
    p.tile("paths", x, 15, 808);
    p.tile("shadows", x, 15, -1);
    p.tile("decoration_01", x, 15, -1);
    p.tile("shadows", x, 16, -1);
    p.tile("decoration_01", x, 16, -1);
    p.tile("paths", x, 16, x < 25 ? 872 : 808);
  }

  fence(p, 21, 26, 14);
  p.tile("decoration_01", 25, 17, -1);
  p.tile("decoration_01", 27, 17, -1);
};

const farmhouse = (p: Painter) => {
  const facade = [
    [1807, 1808, 1808, 1808, 1808, 1808, 1809],
    [1807, 1808, 1808, 1808, 1808, 1808, 1809],
    [1871, 1872, 1872, 1872, 1872, 1872, 1873],
    [1935, 1889, 1889, 1889, 1937],
    [1935, 1879, 1880, 1881, 1937],
    [1935, 1889, 845, 1889, 1937],
  ];

  for (const [row, tiles] of facade.entries()) {
    for (const [col, tile] of tiles.entries()) {
      p.tile("building", 29 + col, 10 + row, tile);
      p.tile("decoration_02", 29 + col, 10 + row, -1);
    }
  }

  for (let x = 30; x <= 32; x += 1) {
    for (let y = 12; y <= 15; y += 1) {
      p.tile("decoration_01", x, y, -1);
    }

    p.tile("decoration_02", x, 10, 1632 + x - 30);
    p.tile("decoration_02", x, 11, 1760 + x - 30);
    p.tile("decoration_02", x, 12, 1824 + x - 30);
    p.tile("decoration_02", x, 14, 1824 + x - 30);
  }

  p.tile("decoration_02", 33, 12, 2000);
  p.tile("decoration_02", 34, 12, 2000);
  p.map.sprites = p.map.sprites.filter(
    (s) => s.sprite !== "spr_deco_beam" || s.x < 28 * TILE || s.x >= 32 * TILE || s.y > 10 * TILE,
  );
  p.tile("paths", 31, 16, 449);
  p.tile("shadows", 31, 16, 870);
  p.tile("decoration_01", 31, 16, -1);

  p.map.sprites = p.map.sprites.map((s) => {
    const def = p.map.deco[s.sprite];

    if (!def || s.sprite !== "spr_deco_tree_01") {
      return s;
    }

    const foot = spriteFoot(s, def);

    if (Math.floor(foot.x / TILE) !== 32 || Math.floor((foot.y - 1) / TILE) !== 17) {
      return s;
    }

    return { ...s, sprite: "spr_deco_tree_02", sx: 1, sy: 1, x: 32.5 * TILE, y: 18 * TILE };
  });

  p.tile("paths", 31, 17, -1);
  p.tile("shadows", 31, 17, 449);
};

export const expandMap = (source: WorldMap) => {
  const map = resizeIsland(source);
  repairEdges(map);
  const p = new Painter(map);

  for (const [x, y] of [
    [48, 42],
    [61, 37],
  ] as const) {
    for (let i = x - 1; i <= x + 1; i += 1) {
      p.tile("paths", i, y, 358);
      p.tile("shadows", i, y, -1);
    }

    p.tile("decoration_01", x, y - 1, 294);
    p.tile("decoration_01", x, y + 1, 422);
  }

  p.tile("decoration_01", 62, 38, p.read("decoration_01", 62, 37));
  p.tile("decoration_01", 62, 37, -1);
  farmCrossing(p);
  farmhouse(p);
  paintQuarry(p);
  easternWoods(p);
  millFields(p);
  tidePools(p);

  for (const [x, y] of [
    [38, 47],
    [20, 55],
    [66, 60],
    [91, 54],
    [108, 55],
    [144, 71],
  ] as const) {
    bridgePier(p, x, y);
  }

  return map;
};
