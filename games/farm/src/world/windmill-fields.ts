import { TILE } from "../config";
import { footbridge, variation } from "./painter";
import type { Painter } from "./painter";
import { bridge, headland, roundPaths, cottage, fence, lake, trail } from "./scenery";

const millRoad = (p: Painter) => {
  footbridge(p, 70, 37, 42);
  footbridge(p, 97, 35, 43);
  trail(p, [
    [70, 43],
    [70, 47],
    [83, 47],
    [83, 52],
    [84, 52],
    [84, 57],
    [86, 57],
    [86, 59],
    [99, 59],
    [99, 58],
    [101, 58],
    [101, 55],
    [105, 55],
  ]);
  trail(p, [
    [83, 47],
    [85, 47],
    [85, 46],
    [90, 46],
    [90, 45],
    [100, 45],
    [100, 48],
    [102, 48],
    [102, 53],
    [101, 53],
    [101, 55],
  ]);
  trail(p, [
    [97, 43],
    [97, 45],
  ]);
  trail(p, [
    [69, 60],
    [81, 60],
    [81, 59],
    [86, 59],
  ]);
  bridge(p, 64, 69, 60);
};

// Bare planting beds live below dynamic soil, leaving the underlying grass
// tillable. The existing farm's animated duck moves from the yard to the pond.
const garden = (p: Painter) => {
  p.map.sprites = p.map.sprites.map((s) =>
    s.sprite === "spr_deco_duck_01" && s.x === 1228 && s.y === 740
      ? { ...s, x: 96 * TILE, y: 54 * TILE }
      : s,
  );
  p.prop("spr_deco_well_covered", 81, 49);
  p.prop("spr_deco_bucket", 82, 49);
  p.prop("spr_deco_trough", 71, 49);
  p.prop("spr_deco_barrel_closed", 80, 45);
  p.prop("spr_deco_crate_02", 79, 45);
  p.prop("spr_deco_crate_01", 80, 44);
  p.prop("spr_deco_barrel_water", 80, 58);
  for (const y of [49, 58]) {
    fence(p, 72, 74, y);
    fence(p, 77, 79, y);
  }
  p.trail(75, 48, 75, 59);
  for (const left of [71, 77]) {
    for (let x = left; x < left + 4; x += 1) {
      for (let y = 51; y <= 56; y += 1) {
        p.tile("shadows", x, y, variation(x, y) < 0.25 ? 468 : 460);
      }
    }
  }
  // A double-height sunflower border on the seaward side of the gardens.
  for (const [x, y] of [
    [69, 51],
    [70, 51],
    [69, 54],
    [70, 55],
    [70, 57],
    [81, 52],
    [81, 54],
    [81, 56],
  ] as const) {
    p.tile("shadows", x, y - 1, 1078);
    p.tile("shadows", x, y, 1142);
  }
};

const pond = (p: Painter) => {
  lake(p, 88, 48, 99, 57);
  // A fishing platform at the end of a short timber jetty.
  bridge(p, 87, 91, 54);
  for (const x of [89, 91]) {
    p.tile("decoration_01", x, 53, 233);
    p.tile("decoration_01", x, 55, 233);
  }
  p.prop("spr_deco_bucket", 87, 53);
  p.prop("spr_deco_chair_01", 86, 53);
  p.prop("spr_deco_coracle", 95, 51);
  p.prop("spr_deco_mushroom_blue_02", 89, 49);
  p.prop("spr_deco_mushroom_red_01", 103, 58);
  fence(p, 91, 94, 46);
  fence(p, 96, 98, 58);
};

const orchard = (p: Painter) => {
  cottage(p, 77, 62);
  trail(p, [
    [78, 60],
    [81, 60],
    [81, 65],
    [78, 65],
  ]);
  p.prop("spr_deco_barrel_open", 76, 65);
  p.prop("spr_deco_crate_02", 75, 65);
  p.prop("spr_deco_chair_01", 79, 66);
  p.prop("spr_deco_sidetable_01", 80, 66);
  p.prop("spr_deco_mushroom_blue_01", 73, 63);
  p.prop("spr_deco_mushroom_red_01", 91, 65);
  p.prop("spr_deco_mushroom_blue_02", 98, 64);
  for (const x of [85, 88, 91, 94, 97]) {
    p.prop("spr_deco_tree_01", x, 62);
    p.prop("spr_deco_tree_01", x - 1, 65);
  }
  for (const [x, y] of [
    [86, 61],
    [92, 61],
    [95, 61],
    [85, 64],
    [88, 64],
    [94, 64],
    [69, 62],
    [101, 60],
    [81, 43],
  ] as const) {
    p.tile("decoration_01", x, y, 241);
    p.tile("decoration_01", x + 1, y, 242);
    p.tile("decoration_01", x, y + 1, 305);
    p.tile("decoration_01", x + 1, y + 1, 306);
  }
  fence(p, 84, 88, 67);
  fence(p, 91, 94, 67);
};

const hedgerows = (p: Painter) => {
  for (const [x, y] of [
    [81, 41],
    [83, 43],
    [85, 43],
    [87, 45],
    [94, 42],
    [102, 46],
    [104, 48],
    [105, 51],
    [86, 49],
    [87, 51],
    [90, 57],
    [99, 50],
    [100, 52],
    [100, 56],
    [105, 59],
    [101, 62],
    [99, 64],
    [89, 68],
    [82, 68],
    [74, 65],
    [71, 63],
  ] as const) {
    p.prop(variation(x, y) < 0.45 ? "spr_deco_tree_01" : "spr_deco_tree_02", x, y);
  }
  // White and gold meadow flowers around the fields, blue forget-me-nots
  // beside the pond. Keep the four crossings and the crop beds clear.
  for (let y = 39; y <= 69; y += 1) {
    for (let x = 69; x <= 105; x += 1) {
      const land = p.read("land", x, y);
      if (
        (land !== 193 && (land < 129 || land > 134)) ||
        p.read("paths", x, y) >= 0 ||
        p.read("shadows", x, y) >= 0 ||
        p.read("building", x, y) >= 0 ||
        p.read("decoration_01", x, y) >= 0 ||
        (x >= 71 && x <= 81 && y >= 50 && y <= 57)
      ) {
        continue;
      }
      const palette =
        x >= 86 && y <= 57 ? [95, 97, 98, 225, 156, 284] : [225, 226, 227, 304, 93, 285];
      const value = variation(x + 100, y);
      if (value < 0.32) {
        p.tile("shadows", x, y, palette[Math.floor(value * 18)] ?? 225);
      }
    }
  }
};

export const millFields = (p: Painter) => {
  headland(
    p,
    69,
    [
      41, 41, 41, 41, 41, 41, 40, 39, 39, 39, 39, 39, 40, 41, 41, 41, 42, 43, 43, 43, 42, 42, 42,
      42, 42, 41, 41, 41, 42, 42, 43, 43, 44, 45, 46, 47, 48,
    ],
    [
      63, 64, 64, 65, 65, 66, 66, 67, 67, 68, 68, 68, 69, 69, 69, 69, 68, 68, 68, 68, 69, 69, 69,
      69, 68, 68, 68, 67, 67, 66, 65, 65, 64, 63, 62, 61, 60,
    ],
  );
  millRoad(p);
  garden(p);
  pond(p);
  orchard(p);
  hedgerows(p);
  roundPaths(p, 69, 40, 105, 68);
};
