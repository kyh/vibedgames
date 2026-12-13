import { edgeTile, footbridge, variation } from "./painter";
import type { Painter } from "./painter";
import { bridge, coast, cottage, fence, trail } from "./scenery";

// Transform the atlas's south-facing surf. Each diagonal has a painted
// sand half inside the bank and a matching animated crest over the sea.
const NORTH = 3_146_068;
const SOUTH = 340;
const WEST = 4_194_644;
const EAST = 7_340_372;
const westBank = (y: number) =>
  112 + Math.max(0, 53 - y, y - 76) + Math.max(0, 5 - Math.abs(y - 64));
const eastBank = (y: number) =>
  142 - Math.max(0, 52 - y, y - 76) - Math.max(0, 4 - Math.abs(y - 57));

const beach = (p: Painter) => {
  for (let y = 46; y <= 82; y += 1) {
    const left = westBank(y);
    const right = eastBank(y);
    for (let x = left; x <= right; x += 1) {
      const noise = variation(x, y);
      p.tile("land", x, y, noise < 0.18 ? 71 + Math.floor(noise * 16) : 69);
      if ((y === 46 || y === 82) && x > left && x < right) {
        p.tile("land", x, y === 46 ? 45 : 83, y === 46 ? NORTH : SOUTH);
      }
    }
    p.tile("land", left - 1, y, WEST);
    p.tile("land", right + 1, y, EAST);
    for (const dy of [-1, 1]) {
      if (westBank(y + dy) > left) {
        p.tile("land", left, y, dy < 0 ? 3_146_067 : 4_194_643);
        p.tile("land", left - 1, y, dy < 0 ? 5_243_283 : 4_194_707);
      }
      if (eastBank(y + dy) < right) {
        p.tile("land", right, y, dy < 0 ? 7_340_371 : 339);
        p.tile("land", right + 1, y, dy < 0 ? 7_340_435 : 403);
      }
    }
  }
};

// The boathouse and the red-roofed home use whole facades from the town.
const facade = (p: Painter, x: number, y: number, sx: number, sy: number, height: number) => {
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < height; j += 1) {
      p.tile("building", x + i, y + j, p.read("building", sx + i, sy + j));
    }
  }
};

const bluff = (p: Painter) => {
  coast(p, 120, [
    [123, 57, 63],
    [131, 54, 65],
    [136, 56, 63],
  ]);
  for (let x = 120; x <= 136; x += 1) {
    const bottom = x >= 124 && x <= 131 ? 65 : 63;
    p.tile("land", x, bottom + 1, 203);
    p.tile("land", x, bottom + 2, 69);
  }
  // Grassy slopes at the back of the village taper into the sand.
  for (const [x, y, v] of [
    [120, 57, 327],
    [124, 54, 327],
    [131, 54, 326],
    [136, 56, 326],
  ] as const) {
    p.tile("land", x, y, v);
  }
  cottage(p, 126, 57);
  facade(p, 132, 57, 30, 26, 4);
  trail(p, [
    [121, 61],
    [127, 61],
    [127, 62],
    [134, 62],
    [134, 61],
  ]);
  trail(p, [
    [127, 60],
    [127, 65],
  ]);
  p.tile("paths", 127, 66, 810);
  fence(p, 129, 131, 64);
  fence(p, 120, 123, 63);
  p.prop("spr_deco_well_covered", 124, 60);
  p.prop("spr_deco_crate_01", 128, 60);
  p.prop("spr_deco_barrel_water", 129, 60);
  p.prop("spr_deco_mushroom_blue_01", 130, 56);
  for (const [x, y] of [
    [121, 59],
    [122, 60],
    [125, 56],
    [128, 55],
    [131, 58],
    [135, 62],
    [130, 63],
  ] as const) {
    p.prop("spr_deco_tree_01", x, y);
  }
  for (const [x, y] of [
    [122, 62],
    [124, 58],
    [125, 62],
    [129, 57],
    [131, 60],
    [133, 61],
    [131, 55],
  ] as const) {
    p.tile("decoration_01", x, y, 225 + (x % 3));
  }
};

// Reuse the four-layer beacon from the offshore lighthouse, including
// both roof caps. The porch lives on a detail layer in the source.
const lighthouse = (p: Painter) => {
  for (const layer of ["building", "walls", "decoration_02", "decoration_03"]) {
    for (let x = 72; x <= 75; x += 1) {
      for (let y = 1; y <= 12; y += 1) {
        p.tile(layer, x + 65, y + 39, p.read(layer, x, y));
      }
    }
  }
  for (let x = 138; x <= 140; x += 1) {
    p.tile("building", x, 51, p.read("decoration_02", x, 51));
    p.tile("decoration_02", x, 51, -1);
  }
  p.prop("spr_deco_barrel_open", 137, 52);
  p.prop("spr_deco_crate_02", 137, 51);
};

// Pale, compacted sand links the wharves. Keep these paths on dry sand.
const sandTrail = (p: Painter, route: readonly (readonly [number, number])[]) => {
  let [previous] = route;
  for (const [x, y] of route) {
    if (previous) {
      const [px, py] = previous;
      const count = Math.max(Math.abs(x - px), Math.abs(y - py));
      for (let i = 0; i <= count; i += 1) {
        const tx = px + i * Math.sign(x - px);
        const ty = py + i * Math.sign(y - py);
        p.tile("paths", tx, ty, variation(tx + 21, ty) < 0.25 ? 490 : 482);
        for (const [dx, dy, v] of [
          [0, -1, 485],
          [0, 1, 550],
          [-1, 0, 487],
          [1, 0, 548],
        ] as const) {
          if (p.read("paths", tx + dx, ty + dy) < 0) {
            p.tile("paths", tx + dx, ty + dy, v);
          }
        }
      }
    }
    previous = [x, y];
  }
};

const fishingPort = (p: Painter) => {
  lighthouse(p);
  sandTrail(p, [
    [113, 55],
    [119, 55],
    [122, 52],
    [124, 52],
    [126, 50],
    [133, 50],
    [135, 52],
    [136, 52],
  ]);
  sandTrail(p, [
    [135, 49],
    [135, 52],
  ]);
  sandTrail(p, [
    [127, 48],
    [127, 50],
  ]);
  facade(p, 116, 51, 70, 26, 3);
  p.tile("decoration_02", 117, 53, 1700);
  p.tile("decoration_02", 118, 53, 1829);
  p.prop("spr_deco_barrel_closed", 115, 53);
  p.prop("spr_deco_crate_01", 114, 53);
  p.prop("spr_deco_crate_02", 114, 54);
  p.prop("spr_deco_coracle_land", 120, 54);
  p.prop("spr_deco_oar", 121, 54);
  p.prop("spr_deco_coracle", 110, 51);
  p.prop("spr_deco_coracle", 130, 43);
  p.prop("spr_deco_duck_01", 124, 43);
  footbridge(p, 135, 36, 48);
  bridge(p, 105, 112, 55);
  // A narrow jetty enclosing the moorings, with a clear fishing tip.
  for (let y = 42; y <= 47; y += 1) {
    p.tile("paths", 127, y, 360);
  }
  for (let x = 127; x <= 131; x += 1) {
    p.tile("paths", x, 41, 358);
  }
  p.prop("spr_deco_bucket", 127, 45);
  p.prop("spr_deco_bird_01", 131, 41);
  fence(p, 123, 125, 48);
  fence(p, 129, 131, 48);
  p.prop("spr_deco_crate_02", 130, 49);
  p.prop("spr_deco_barrel_open", 131, 49);
};

// Tidal channels expose sea through the land layer. The same foam tiles
// govern collision, so paths across the pools need actual planks.
const inlet = (p: Painter, left: number, top: number, right: number, bottom: number) => {
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      let v = -1;
      if (y === top) {
        v = edgeTile(x === left, x === right, 339, SOUTH, 341);
      } else if (y === bottom) {
        v = edgeTile(x === left, x === right, 2_097_491, NORTH, 2_097_493);
      } else if (x === left) {
        v = EAST;
      } else if (x === right) {
        v = WEST;
      }
      p.tile("land", x, y, v);
    }
  }
};

const rockPools = (p: Painter) => {
  inlet(p, 115, 69, 121, 73);
  inlet(p, 132, 74, 143, 78);
  for (let y = 74; y <= 78; y += 1) {
    // Clip surf to the receding bank at the open end of the channel.
    for (let x = eastBank(y + 1) + 1; x <= 143; x += 1) {
      p.tile("land", x, y, -1);
    }
  }
  for (let y = 74; y <= 78; y += 1) {
    p.tile("paths", 134, y, 360);
  }
  for (let x = 115; x <= 121; x += 1) {
    p.tile("paths", x, 71, 358);
  }
  sandTrail(p, [
    [127, 67],
    [127, 68],
    [129, 68],
    [131, 70],
    [133, 70],
    [134, 71],
    [140, 71],
  ]);
  sandTrail(p, [
    [134, 71],
    [134, 73],
  ]);
  p.prop("spr_deco_coracle", 137, 77);
  bridge(p, 141, 145, 71);
  p.prop("spr_deco_duck_01", 145, 68);
  p.prop("spr_deco_campfire", 125, 72);
  p.prop("spr_deco_chair_01", 123, 72);
  p.prop("spr_deco_chair_01", 127, 72);
  p.prop("spr_deco_crate_01", 128, 70);
  p.prop("spr_deco_barrel_closed", 129, 70);
  p.prop("spr_deco_chest_02_closed", 119, 76);
  p.prop("spr_deco_crate_02", 120, 76);
  p.prop("spr_deco_barrel_open", 119, 75);
  p.prop("spr_deco_mushroom_red_01", 120, 74);
  p.prop("spr_deco_mushroom_blue_02", 135, 80);
  for (const [x, y] of [
    [116, 68],
    [114, 69],
    [121, 74],
    [132, 73],
    [131, 77],
    [137, 80],
    [117, 56],
    [138, 60],
  ] as const) {
    p.tile("decoration_01", x, y, 1591);
    p.tile("decoration_01", x + 1, y, 287);
  }
};

const dunes = (p: Painter) => {
  // The little headland shelters a second, more secluded fishing spot.
  p.grass(122, 76, 129, 80);
  for (let x = 122; x <= 129; x += 1) {
    p.tile("land", x, 81, 203);
    p.tile("land", x, 82, 69);
  }
  p.tile("land", 122, 76, 327);
  p.tile("land", 129, 76, 326);
  p.tile("paths", 125, 81, 810);
  p.prop("spr_deco_tree_02", 123, 78);
  p.prop("spr_deco_tree_01", 124, 79);
  p.prop("spr_deco_tree_02", 128, 77);
  p.prop("spr_deco_mushroom_blue_01", 127, 79);
  p.prop("spr_deco_mushroom_red_01", 125, 77);
  p.tile("decoration_01", 126, 77, 226);
  p.tile("decoration_01", 128, 80, 159);
  fence(p, 126, 129, 80);
  for (const [x, y] of [
    [139, 64],
    [118, 58],
    [113, 74],
    [132, 67],
    [136, 72],
    [121, 47],
  ] as const) {
    p.tile("decoration_01", x, y, 1523);
    p.tile("decoration_01", x + 1, y, 1524);
    p.tile("decoration_01", x, y + 1, 1587);
    p.tile("decoration_01", x + 1, y + 1, 1588);
  }
};

const shells = (p: Painter) => {
  const accents = [287, 288, 289, 290, 1273, 1274, 1275, 1276];
  for (let y = 46; y <= 82; y += 1) {
    for (let x = westBank(y); x <= eastBank(y); x += 1) {
      const noise = variation(x + 83, y);
      if (
        noise < 0.89 ||
        p.read("land", x, y) !== 69 ||
        p.read("decoration_01", x, y) >= 0 ||
        p.read("building", x, y) >= 0 ||
        p.read("paths", x, y) >= 0
      ) {
        continue;
      }
      p.tile(
        "decoration_01",
        x,
        y,
        accents[Math.floor(variation(x, y + 60) * accents.length)] ?? 287,
      );
    }
  }
};

export const tidePools = (p: Painter) => {
  beach(p);
  bluff(p);
  fishingPort(p);
  rockPools(p);
  dunes(p);
  shells(p);
};
