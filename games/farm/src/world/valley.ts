import { TILE } from "../config";
import { spriteFoot } from "./sprite-foot";
import { Painter, resizeIsland } from "./painter";
import { easternWoods } from "./pine-lake";
import { paintQuarry } from "./quarry";
import { repairEdges } from "./repair-edges";
import { bridgePier, fence } from "./scenery";
import { tidePools } from "./shell-cove";
import { millFields } from "./windmill-fields";
import type { WorldMap } from "./worldmap";

// A direct crossing keeps the first trip to the field within sight of home.
// The hedges and stump on the old east bank would otherwise fence in the exit.
const farmCrossing = (p: Painter) => {
  // Leave a row of cliff above the cottage roof. The two-tile landing
  // turns south around the pair of trees on the east bank.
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
  // Continue the original orange roof to a single eave. The windmill tower
  // above it stays in place. Both gables share the door's center line.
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
  // Keep the fabric awning over the pond-side flower box. Both old
  // tower braces extended into open water past the edges of the roof.
  p.tile("decoration_02", 33, 12, 2000);
  p.tile("decoration_02", 34, 12, 2000);
  p.map.sprites = p.map.sprites.filter(
    (s) => s.sprite !== "spr_deco_beam" || s.x < 28 * TILE || s.x >= 32 * TILE || s.y > 10 * TILE,
  );
  p.tile("paths", 31, 16, 449);
  p.tile("shadows", 31, 16, 870);
  p.tile("decoration_01", 31, 16, -1);
  // Use a slender pine next to the crop instead of the overhanging oak.
  // Keep its trunk on the same tile so a chopped tree stays gone in saves.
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
  // A small planting bed faces the front step, directly under the first hoe target.
  p.tile("paths", 31, 17, -1);
  p.tile("shadows", 31, 17, 449);
};

export const expandMap = (source: WorldMap): WorldMap => {
  const map = resizeIsland(source);
  repairEdges(map);
  const p = new Painter(map);
  // Extend the two narrow southern planks onto both banks with short
  // pilings in the water gap. Preserve the bank rocks on the cliff trail.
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
  // The rail viaduct, quarry crossing, mill road and coastal jetties all
  // run over open water. Avoid the center fishing lanes and bank tiles.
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
