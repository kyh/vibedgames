import { cottage, headland, roundPaths } from "./scenery";
import { edgeTile, footbridge, variation } from "./painter";
import type { Painter } from "./painter";
import type { World } from "./world";

type Points = readonly (readonly [number, number])[];

// Paint a ribbon of variable width. Each span is one cross-section of the
// route; neighbouring spans overlap so the path always turns on dry land.
const ribbon = (p: Painter, axis: "east" | "south", start: number, spans: Points): void => {
  for (const [i, [low, high]] of spans.entries()) {
    const cursor = start + i;
    if (axis === "east") {
      p.trail(cursor, low, cursor, high);
    } else {
      p.trail(low, cursor, high, cursor);
    }
  }
};

// Complete the three ore deposits cut across by the old south boundary.
// Every new seam is a single two-by-two stamp from the existing tile sheet.
const vein = (p: Painter, x: number, y: number, first: number): void => {
  for (let i = 0; i < 4; i += 1) {
    const row = Math.floor(i / 2);
    p.tile("decoration_02", x + (i % 2), y + row, first + 64 * row + (i % 2));
  }
};

const track = (p: Painter, x: number, top: number, bottom: number): void => {
  for (let y = top; y <= bottom; y += 1) {
    p.tile("decoration_01", x, y, 560);
  }
};

const excavation = (p: Painter): void => {
  headland(
    p,
    0,
    Array.from({ length: 19 }, () => 48),
    [62, 62, 63, 64, 65, 65, 65, 65, 64, 63, 62, 62, 62, 63, 63, 62, 61, 60, 59],
  );
  // Continue the excavated dark soil, tapering to a grassy shelf by the sea.
  for (let y = 48; y <= 59; y += 1) {
    const edge = Math.min(15, 70 - y);
    for (let x = 0; x < edge; x += 1) {
      const mottling = (x * x + 3 * y + x * y) % 13;
      p.tile("land", x, y, mottling < 3 ? 2058 + mottling : 2061);
    }
    p.tile("land", edge, y, y < 56 ? p.read("land", 15, 47) : 3_145_728 + 2124);
    p.tile("land", 16, y, 193);
  }
  for (let x = 0; x <= 10; x += 1) {
    p.tile("land", x, 60, 7_340_032 + 2125);
  }
  for (let x = 9; x <= 11; x += 1) {
    p.tile("paths", x, 48, p.read("paths", x - 8, 45));
  }
  for (let y = 48; y <= 62; y += 1) {
    p.tile("decoration_01", 0, y, 236);
  }
  track(p, 7, 48, 55);
  p.tile("decoration_01", 7, 56, p.read("decoration_01", 4, 46));
  for (let x = 8; x <= 15; x += 1) {
    p.tile("decoration_01", x, 56, 495);
  }
  p.prop("spr_deco_minecart", 7, 51);
  p.prop("spr_deco_minecart", 7, 52);
  vein(p, 2, 50, 1779);
  vein(p, 11, 52, 1777);
  vein(p, 4, 57, 1907);
  p.tile("decoration_01", 6, 58, 497);
  p.tile("decoration_01", 3, 52, 498);
  p.tile("decoration_01", 10, 53, 561);
  p.prop("spr_deco_mushroom_blue_01", 2, 59);
  p.prop("spr_deco_mushroom_blue_02", 13, 50);
};

const depot = (p: Painter): void => {
  headland(
    p,
    23,
    [52, 51, 50, 50, 50, 51, 51, 51, 50, 49, 48, 48, 48],
    [59, 60, 61, 62, 63, 63, 63, 64, 64, 64, 63, 62, 61],
  );
  headland(
    p,
    41,
    Array.from({ length: 24 }, () => 48),
    [
      61, 62, 63, 64, 65, 65, 65, 65, 65, 66, 67, 67, 66, 65, 65, 65, 66, 67, 67, 67, 66, 65, 64,
      63,
    ],
  );
  // Join both sides of the old rail bridge without a second shoreline.
  for (let y = 48; y <= 51; y += 1) {
    for (let x = 32; x <= 35; x += 1) {
      p.tile("land", x, y, x === 35 ? 259 : 193);
    }
    for (let x = 41; x <= 64; x += 1) {
      p.tile("land", x, y, p.read("land", x, 47));
    }
  }
  p.tile("land", 32, 48, 198);
  p.tile("land", 32, 49, 198);
  p.tile("land", 32, 50, 194);
  for (let x = 36; x <= 40; x += 1) {
    p.tile("decoration_01", x, 48, 872);
  }
  track(p, 33, 48, 53);
  track(p, 52, 48, 54);
  for (const x of [54, 60, 63]) {
    for (let dx = 0; dx <= 1; dx += 1) {
      p.tile("decoration_02", x + dx, 48, p.read("decoration_02", x + dx, 47) + 64);
    }
  }
  vein(p, 43, 51, 1521);
  vein(p, 55, 50, 1779);
  vein(p, 57, 51, 1777);
  vein(p, 61, 54, 1907);
  vein(p, 44, 62, 1523);
  p.prop("spr_deco_minecart", 33, 51);
  p.prop("spr_deco_minecart", 52, 53);
  p.prop("spr_deco_minecart", 52, 54);
  ribbon(p, "south", 48, [
    [34, 34],
    [34, 34],
    [34, 34],
    [34, 34],
    [33, 34],
    [33, 34],
    [31, 34],
    [27, 32],
    [25, 30],
    [26, 27],
    [26, 27],
    [27, 28],
    [27, 28],
    [27, 27],
    [27, 27],
  ]);
  p.trail(24, 55, 27, 55);
  ribbon(p, "south", 51, [
    [26, 27],
    [26, 27],
    [26, 28],
    [27, 28],
  ]);
  ribbon(p, "south", 48, [
    [46, 47],
    [46, 47],
    [46, 46],
    [46, 46],
    [45, 46],
    [45, 46],
    [45, 46],
    [46, 47],
    [46, 48],
    [46, 49],
    [47, 49],
    [48, 49],
    [49, 49],
    [49, 49],
    [48, 49],
    [48, 48],
    [48, 48],
  ]);
  ribbon(p, "east", 50, [
    [57, 58],
    [57, 58],
    [57, 57],
    [57, 57],
    [57, 58],
    [57, 58],
    [57, 58],
    [58, 58],
    [58, 59],
    [58, 60],
    [59, 60],
    [60, 60],
    [60, 60],
    [60, 60],
  ]);
  // Extend the town's unfinished pier to provide a second way in.
  // The joint is a walkway, and the old end posts no longer sit below it.
  p.tile("decoration_01", 26, 45, -1);
  p.tile("paths", 26, 45, 424);
  p.tile("decoration_01", 26, 46, -1);
  p.tile("decoration_01", 25, 46, -1);
  for (let y = 46; y <= 50; y += 1) {
    p.tile("paths", 26, y, 360);
    p.tile("paths", 25, y, 359);
    p.tile("paths", 27, y, 361);
  }
  for (let x = 18; x <= 23; x += 1) {
    for (let dy = -1; dy <= 1; dy += 1) {
      // The transparent border above and below the planks is not a deck.
      const layer = dy === 0 ? "paths" : "decoration_01";
      p.tile(layer, x, 55 + dy, p.read("paths", x - 9, 22 + dy));
    }
  }
};

const grove: Points = [
  [16, 52],
  [2, 61],
  [5, 63],
  [8, 61],
  [11, 61],
  [30, 51],
  [32, 61],
  [25, 58],
  [35, 57],
  [42, 56],
  [44, 60],
  [47, 63],
  [51, 65],
  [53, 63],
  [57, 65],
  [60, 65],
  [63, 61],
  [19, 83],
  [22, 70],
  [24, 71],
  [27, 84],
  [32, 83],
  [37, 69],
  [40, 71],
  [41, 81],
  [43, 84],
  [45, 85],
  [49, 72],
  [51, 76],
  [51, 80],
  [47, 84],
  [16, 59],
  [14, 61],
  [23, 58],
  [25, 60],
  [34, 58],
  [24, 52],
  [29, 61],
  [31, 62],
  [42, 58],
  [46, 64],
  [63, 57],
  [58, 64],
  [4, 61],
  [7, 62],
  [12, 60],
  [17, 77],
  [15, 74],
  [16, 81],
  [21, 83],
  [23, 72],
  [25, 73],
  [30, 84],
  [34, 83],
  [37, 83],
  [42, 82],
  [50, 74],
  [49, 83],
  [46, 72],
  [33, 60],
  [42, 54],
  [44, 56],
  [42, 61],
  [50, 63],
  [54, 62],
  [55, 64],
  [60, 63],
  [62, 62],
  [62, 51],
  [17, 73],
  [18, 75],
  [21, 71],
  [16, 79],
  [18, 82],
  [22, 80],
  [25, 83],
  [29, 73],
  [32, 72],
  [34, 73],
  [41, 72],
  [43, 73],
  [44, 75],
  [45, 82],
  [48, 81],
  [52, 79],
  [39, 83],
  [31, 82],
];

// Repeat complete motifs from the original island, with their shadows.
const landmarks = (p: Painter): void => {
  // Miners' cottage and a small open-air forge by the track.
  cottage(p, 30, 57);
  p.trail(28, 60, 31, 60);
  p.prop("spr_deco_barrel_closed", 32, 60);
  p.prop("spr_deco_anvil", 50, 55);
  p.prop("spr_deco_campfire", 49, 54);
  p.prop("spr_deco_crate_01", 48, 54);
  p.prop("spr_deco_crate_02", 48, 55);
  p.prop("spr_deco_barrel_water", 50, 53);
  p.prop("spr_deco_fire_01", 49, 54);
  p.prop("spr_deco_barrel_swords", 54, 55);
  p.prop("spr_deco_ore_gold", 55, 55);
  p.prop("spr_deco_ore_coal", 54, 56);
  p.prop("spr_deco_ore_coal", 56, 55);
  p.prop("spr_deco_glint_01", 58, 52);
  p.prop("spr_deco_glint_01", 3, 51);
  p.prop("spr_deco_crate_02", 16, 56);
  p.prop("spr_deco_barrel_closed", 16, 57);
  p.prop("spr_deco_mushroom_blue_03", 6, 64);
  p.prop("spr_deco_mushroom_blue_02", 43, 60);
  p.prop("spr_deco_mushroom_blue_01", 52, 66);
  p.prop("spr_deco_mushroom_red_01", 59, 66);
  p.prop("spr_deco_mushroom_red_01", 28, 62);
  p.prop("spr_deco_mushroom_red_01", 46, 85);
  // A flower-lined walk from the memorial to the spring.
  for (let dx = 0; dx < 2; dx += 1) {
    for (let dy = 0; dy < 4; dy += 1) {
      p.tile("decoration_01", 30 + dx, 75 + dy, p.read("decoration_01", 7 + dx, 31 + dy));
    }
    p.tile("shadows", 30 + dx, 79, p.read("shadows", 7 + dx, 35));
  }
  for (let x = 19; x <= 25; x += 1) {
    p.tile("decoration_01", x, 74, 109);
  }
  p.tile("decoration_01", 19, 74, 108);
  p.tile("decoration_01", 25, 74, 110);
  for (const x of [19, 21, 23, 25, 29, 32]) {
    p.tile("decoration_01", x, 78, 227);
    p.tile("decoration_01", x, 77, 225);
    p.tile("decoration_01", x, 76, 161);
  }
  const berries: Points = [
    [15, 61],
    [24, 57],
    [43, 59],
    [56, 60],
    [61, 64],
    [15, 76],
    [19, 72],
    [24, 81],
    [33, 81],
    [29, 82],
    [44, 81],
    [45, 76],
    [49, 77],
  ];
  for (const [x, y] of berries) {
    const first = x % 2 === 0 ? 241 : 113;
    for (let dx = 0; dx < 2; dx += 1) {
      p.tile("decoration_01", x + dx, y - 1, first + dx);
      p.tile("decoration_01", x + dx, y, first + 64 + dx);
    }
  }
};

const spring = (p: Painter): void => {
  headland(
    p,
    13,
    [
      76, 75, 74, 73, 72, 71, 70, 69, 69, 69, 69, 70, 70, 70, 70, 70, 71, 72, 72, 71, 70, 69, 69,
      68, 68, 68, 69, 70, 71, 71, 71, 70, 69, 69, 69, 70, 71, 72, 73, 74, 75, 76,
    ],
    [
      79, 80, 81, 82, 83, 84, 85, 85, 85, 84, 83, 83, 84, 85, 86, 86, 85, 84, 84, 84, 84, 85, 85,
      85, 85, 84, 84, 83, 83, 83, 84, 85, 86, 86, 86, 85, 84, 83, 82, 81, 80, 79,
    ],
  );
  footbridge(p, 27, 63, 70);
  footbridge(p, 48, 65, 70);
  ribbon(p, "south", 71, [
    [27, 27],
    [27, 28],
    [27, 28],
    [27, 28],
    [27, 27],
    [26, 27],
    [26, 27],
    [26, 27],
    [25, 28],
    [26, 28],
  ]);
  ribbon(p, "east", 29, [
    [79, 80],
    [79, 80],
    [79, 80],
    [79, 79],
    [79, 79],
    [79, 79],
    [79, 79],
    [79, 79],
    [79, 80],
    [79, 80],
    [79, 80],
    [79, 80],
    [79, 79],
    [78, 79],
    [78, 79],
    [78, 79],
    [78, 78],
    [78, 78],
    [78, 78],
  ]);
  ribbon(p, "south", 71, [
    [48, 48],
    [47, 48],
    [47, 48],
    [47, 47],
    [47, 48],
    [47, 48],
    [48, 48],
    [48, 48],
  ]);
  // Narrow inlet below the grove. The diagonal bank tiles retain their
  // walkable grass lips, leaving the deeper turquoise center fishable.
  const pond = [
    [36, 473, 473, 473],
    [35, 471, 470, 470, 470, 472],
    [34, 475, 470, 470, 543, 470, 470, 536],
    [34, 475, 470, 470, 470, 470, 470, 472],
    [34, 471, 470, 470, 470, 470, 470, 470, 472],
    [33, 475, 470, 470, 470, 470, 470, 470, 470, 470, 536],
    [33, 475, 470, 470, 542, 470, 470, 470, 544, 470, 536],
    [34, 474, 470, 470, 470, 470, 470, 470, 534],
    [35, 538, 538, 538, 538, 538, 538],
  ] as const;
  for (const [i, [left, ...row]] of pond.entries()) {
    for (const [dx, value] of row.entries()) {
      p.tile("land", left + dx, 70 + i, value);
    }
  }
  p.prop("spr_deco_duck_01", 39, 76);
  p.prop("spr_deco_glint_01", 37, 73);
  p.tile("decoration_01", 33, 74, 161);
  p.tile("decoration_01", 42, 75, 227);
  p.tile("decoration_01", 34, 72, 225);
  p.prop("spr_deco_duck_01", 37, 77);
  for (const [x, y] of grove) {
    p.prop((x + y) % 3 === 0 ? "spr_deco_tree_01" : "spr_deco_tree_02", x, y);
  }
  for (const x of [20, 22, 24]) {
    for (const y of [75, 77]) {
      const marker = 1067 + ((x + y) % 5);
      p.tile("decoration_01", x, y, marker);
      p.tile("decoration_01", x, y + 1, marker + 64);
    }
  }
  const mushrooms: Points = [
    [17, 80],
    [19, 81],
    [28, 76],
    [35, 83],
    [38, 82],
    [43, 76],
    [46, 83],
  ];
  for (const [x, y] of mushrooms) {
    p.prop("spr_deco_mushroom_red_01", x, y);
  }
};

// Stretch just the middle of the original offshore sandbar. Its painted
// diagonal corners and foaming outer edge stay intact around a larger beach.
const cove = (p: Painter): void => {
  // Duplicate full sand rows and columns only, never the diagonal corners.
  const sourceRows = [2, 3, 4, 5, 5, 5, 6, 7, 8];
  for (const [j, sy] of sourceRows.entries()) {
    const columns =
      sy < 5 ? [77, 78, 79, 79, 79, 80, 81, 82, 83] : [77, 78, 78, 78, 79, 80, 81, 82, 83];
    for (const [i, sx] of columns.entries()) {
      if (sy === 8 && sx === 77) {
        continue;
      }
      const x = i + 2;
      const y = j + 73;
      if (j === 3 || j === 4) {
        // These two rows are inserted between the upper and lower banks.
        p.tile(
          "land",
          x,
          y,
          edgeTile(i === 0, i === 8, p.read("land", 77, 4), 69, p.read("land", 83, 5)),
        );
      } else {
        p.tile("land", x, y, p.read("land", sx, sy));
      }
    }
  }
  // A weathered plank crossing carries on through the gap in the trees.
  for (let x = 10; x <= 13; x += 1) {
    p.tile("paths", x, 78, 358);
    p.tile("decoration_01", x, 77, 294);
    p.tile("decoration_01", x, 79, 422);
  }
  p.prop("spr_deco_coracle", 6, 72);
  p.prop("spr_deco_oar", 5, 74);
  p.prop("spr_deco_crate_01", 4, 75);
  p.prop("spr_deco_barrel_open", 5, 75);
  p.prop("spr_deco_mushroom_blue_01", 3, 76);
  p.prop("spr_deco_mushroom_blue_02", 5, 77);
  p.prop("spr_deco_mushroom_blue_01", 8, 79);
  p.tile("decoration_01", 7, 76, 1277);
  p.tile("decoration_01", 9, 79, 1274);
  p.tile("decoration_01", 8, 75, 1273);
  p.tile("decoration_01", 6, 77, 288);
  p.tile("decoration_01", 9, 77, 290);
};

// Scatter pebbles by the tracks and wildflowers near the spring. Stay off
// paths and water, and don't overwrite the rail, ore or monument stamps.
const scatter = (p: Painter): void => {
  for (let y = 49; y <= 83; y += 1) {
    for (let x = 1; x <= 63; x += 1) {
      const land = p.read("land", x, y);
      if (land !== 193 && (land < 2058 || land > 2061)) {
        continue;
      }
      if (
        p.read("paths", x, y) >= 0 ||
        p.read("building", x, y) >= 0 ||
        p.read("decoration_01", x, y) >= 0 ||
        p.read("decoration_02", x, y) >= 0
      ) {
        continue;
      }
      const density = variation(x + 19, y + 41);
      if (density < 0.16) {
        const base = y < 60 ? 287 : 95 + Math.floor(variation(x, y + 12) * 3) * 64;
        p.tile("decoration_01", x, y, base + Math.floor(density * 25));
      } else if (land === 193 && density < 0.26) {
        p.tile("decoration_01", x, y, 91 + Math.floor(variation(x, y + 6) * 4));
      }
    }
  }
};

export const paintQuarry = (p: Painter): void => {
  excavation(p);
  depot(p);
  spring(p);
  landmarks(p);
  cove(p);
  roundPaths(p, 20, 48, 63, 84);
  scatter(p);
};

const rocks: Points = [
  [3, 48],
  [5, 49],
  [11, 50],
  [2, 54],
  [4, 53],
  [5, 54],
  [9, 54],
  [13, 54],
  [2, 58],
  [8, 58],
  [10, 57],
  [29, 52],
  [30, 53],
  [32, 52],
  [43, 49],
  [45, 50],
  [49, 51],
  [53, 52],
  [54, 54],
  [57, 54],
  [59, 50],
  [61, 52],
  [59, 55],
  [60, 56],
  [52, 61],
  [56, 62],
];

export const addQuarryRocks = (world: World): void => {
  for (const [tx, ty] of rocks) {
    world.addObject({ h: 1, hp: 3, maxHp: 3, tx, ty, type: "rock", w: 1 });
  }
};
