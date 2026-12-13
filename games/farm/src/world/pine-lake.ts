import { TILE } from "../config";
import { spriteFoot } from "./sprite-foot";
import { edgeTile, footbridge, variation } from "./painter";
import type { Painter } from "./painter";
import { bridge, bridgePier, coast, fence } from "./scenery";

type Points = readonly (readonly [number, number])[];

const mainland = (p: Painter) => {
  coast(p, 86, [
    [89, 14, 27],
    [91, 12, 27],
    [94, 10, 33],
    [96, 9, 34],
    [100, 7, 36],
    [104, 5, 35],
    [108, 4, 33],
    [111, 3, 34],
    [117, 4, 35],
    [121, 5, 35],
    [125, 4, 33],
    [129, 6, 32],
    [132, 5, 34],
    [137, 4, 36],
    [140, 7, 34],
    [143, 10, 31],
    [145, 15, 25],
  ]);
  // Where the next band continues south, this is a straight cliff
  // face rather than a second end cap over the neighbouring plateau.
  for (let x = 92; x <= 145; x += 1) {
    for (let y = 25; y <= 37; y += 1) {
      const corner = p.read("land", x, y);
      if (corner !== 147 && corner !== 149) {
        continue;
      }
      const next = p.read("land", x + (corner === 147 ? 1 : -1), y);
      if (next >= 193 && next <= 263) {
        p.tile("land", x, y, 203);
        p.tile("land", x, y + 1, 148);
      }
    }
  }
  for (let y = 14; y <= 27; y += 1) {
    p.tile("land", 86, y, edgeTile(y === 14, y === 27, 196, 193, 261));
  }
  for (let x = 86; x < 92; x += 1) {
    p.tile("land", x, 28, 203);
    p.tile("land", x, 29, 203);
    p.tile("land", x, 30, 148);
  }
  // Close the cutaway inn's eastern wall and floor.
  for (let y = 15; y <= 24; y += 1) {
    p.tile("building", 86, y, p.read("building", 85, y));
    p.tile("building", 87, y, edgeTile(y === 15, y === 24, 585, 583, 647));
  }
};

// Paint diagonals where two sides meet. Order is north, east, south,
// west, then NE, SE, SW, NW. Isolated cells get no fringe.
const contour = (p: Painter, layer: string, fill: number, tiles: readonly number[]) => {
  const inside = (x: number, y: number) => p.read(layer, x, y) === fill;
  for (let y = 5; y <= 35; y += 1) {
    for (let x = 86; x <= 144; x += 1) {
      if (inside(x, y) || (layer === "paths" && p.read("land", x, y) > 193)) {
        continue;
      }
      const mask =
        Number(inside(x, y - 1)) +
        Number(inside(x + 1, y)) * 2 +
        Number(inside(x, y + 1)) * 4 +
        Number(inside(x - 1, y)) * 8;
      const index = [0, 1, 2, 5, 3, 0, 6, 6, 4, 8, 0, 8, 7, 7, 7, 0][mask] ?? 0;
      const tile = tiles[index - 1];
      if (tile !== undefined) {
        p.tile(layer, x, y, tile);
      }
    }
  }
};

// The northwest inlet opens on the fishing pier, the eastern cove narrows
// around a wooded point, and the southern channel spills over the sea cliff.
const basin = (p: Painter) => {
  const spans: Points = [
    [111, 115],
    [110, 116],
    [109, 119],
    [108, 120],
    [107, 121],
    [106, 122],
    [105, 123],
    [105, 123],
    [106, 122],
    [107, 121],
    [107, 122],
    [108, 124],
    [108, 125],
    [109, 125],
    [110, 124],
    [111, 118],
    [113, 116],
    [114, 116],
    [115, 115],
  ];
  for (const [row, [left, right]] of spans.entries()) {
    for (let x = left; x <= right; x += 1) {
      p.tile("land", x, row + 10, 470);
    }
  }
  for (let y = 29; y <= 35; y += 1) {
    p.tile("land", 115, y, 470);
  }
  contour(p, "land", 470, [538, 475, 473, 536, 474, 471, 472, 534]);
  for (let y = 10; y <= 35; y += 1) {
    for (let x = 105; x <= 125; x += 1) {
      if (p.read("land", x, y) === 470 && variation(x + 50, y) < 0.13) {
        p.tile("land", x, y, 542);
      }
    }
  }
  for (let y = 35; y <= 37; y += 1) {
    for (let x = 114; x <= 116; x += 1) {
      p.tile("land", x, y, p.read("land", x - 77, y + 4));
    }
  }
  p.prop("spr_deco_coracle", 119, 19);
  p.prop("spr_deco_duck_01", 108, 17);
  p.prop("spr_deco_duck_01", 110, 18);
  p.prop("spr_deco_duck_01", 121, 23);
  p.prop("spr_deco_glint_01", 112, 12);
  p.prop("spr_deco_glint_02", 116, 22);
};

const path = (p: Painter, points: Points) => {
  for (const [i, [x, y]] of points.entries()) {
    const [x0, y0] = points[i - 1] ?? [x, y];
    const steps = Math.max(Math.abs(x - x0), Math.abs(y - y0)) * 2;
    for (let j = 1; j <= steps; j += 1) {
      const tx = Math.round(x0 + ((x - x0) * j) / steps);
      const ty = Math.round(y0 + ((y - y0) * j) / steps);
      p.tile("paths", tx, ty, 449);
    }
  }
};

const lanes = (p: Painter) => {
  path(p, [
    [85, 26],
    [91, 26],
    [94, 24],
    [97, 23],
    [99, 21],
    [99, 17],
    [103, 14],
    [103, 12],
    [106, 9],
    [110, 7],
    [115, 7],
    [118, 8],
    [122, 8],
    [126, 11],
    [127, 14],
    [129, 16],
    [133, 16],
    [136, 19],
    [136, 22],
    [134, 24],
    [134, 26],
    [132, 28],
    [128, 28],
    [125, 27],
    [122, 27],
    [119, 30],
    [111, 30],
    [107, 27],
    [104, 27],
    [100, 24],
    [97, 23],
  ]);
  path(p, [
    [97, 35],
    [97, 31],
    [95, 29],
    [95, 25],
    [97, 23],
  ]);
  path(p, [
    [92, 32],
    [96, 32],
    [97, 31],
  ]);
  path(p, [
    [91, 21],
    [92, 23],
    [94, 24],
  ]);
  path(p, [
    [132, 28],
    [135, 31],
    [135, 35],
  ]);
  path(p, [
    [129, 16],
    [128, 19],
    [126, 19],
  ]);
  path(p, [
    [133, 16],
    [135, 14],
  ]);
  contour(p, "paths", 449, [517, 454, 452, 515, 453, 450, 451, 513]);
  for (let y = 6; y <= 35; y += 1) {
    for (let x = 86; x <= 138; x += 1) {
      if (p.read("paths", x, y) === 449 && variation(x, y + 14) < 0.38) {
        p.tile("paths", x, y, 458);
      }
    }
  }
  bridge(p, 81, 92, 32);
  bridge(p, 113, 117, 30);
  bridge(p, 113, 117, 16);
  // The village bridge uses separate deck, railing and stilt layers.
  // Keep supports in open water and preserve the existing north landing.
  fence(p, 83, 91, 31);
  for (let x = 83; x <= 91; x += 1) {
    p.tile("decoration_01", x, 33, 39);
  }
  for (const x of [85, 89]) {
    bridgePier(p, x, 32, true);
  }
  footbridge(p, 115, 7, 15);
  for (const x of [113, 117]) {
    p.tile("paths", x, 15, 744);
    p.tile("decoration_01", x, 17, 39);
    bridgePier(p, x, 16);
  }
  fence(p, 113, 117, 29);
  for (let x = 113; x <= 117; x += 1) {
    p.tile("decoration_01", x, 31, 39);
  }
  p.tile("paths", 115, 15, 808);
  p.prop("spr_deco_bucket", 113, 16);
  p.prop("spr_deco_oar", 117, 16);
  p.prop("spr_deco_bird_01", 117, 15);
};

// Reuse complete houses, including their original eaves, shutters and
// chimney trim. Each stamp ends at the door so the front lane stays open.
const lodge = (p: Painter) => {
  for (const layer of ["building", "decoration_02"]) {
    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 5; x += 1) {
        p.tile(layer, 90 + x, 16 + y, p.read(layer, 32 + x, 19 + y));
      }
    }
  }
  for (let x = 90; x <= 94; x += 1) {
    p.tile("shadows", x, 21, edgeTile(x === 90, x === 94, 78, 76, 1_048_654));
  }
  p.prop("chimneysmoke_04", 91, 16);
  p.prop("spr_deco_flowers_house_01", 94, 20);
  p.prop("spr_deco_flowers_house_02", 92, 20);
  p.prop("spr_deco_well_covered", 96, 19);
  p.prop("spr_deco_bucket", 95, 20);
  p.prop("spr_deco_crate_02", 89, 21);
  p.prop("spr_deco_barrel_open", 90, 21);
  p.prop("spr_deco_mushroom_red_01", 100, 13);
  p.prop("spr_deco_mushroom_blue_02", 98, 15);
  p.prop("spr_deco_jar_01", 93, 21);
  fence(p, 89, 91, 24);
  fence(p, 104, 107, 25);
  fence(p, 120, 123, 26);
};

const camp = (p: Painter) => {
  // A green bunkhouse at the tree line, above the bend in the trail.
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      p.tile("building", 132 + x, 7 + y, p.read("building", 21 + x, 25 + y));
    }
  }
  for (let x = 132; x <= 135; x += 1) {
    p.tile("shadows", x, 11, edgeTile(x === 132, x === 135, 78, 76, 1_048_654));
  }
  p.prop("spr_deco_campfire", 135, 13);
  p.prop("spr_deco_flowers_house_02", 135, 10);
  p.prop("spr_deco_chair_01", 133, 13);
  p.prop("spr_deco_chair_01", 136, 12);
  p.prop("spr_deco_chest_02_closed", 137, 12);
  p.prop("spr_deco_crate_01", 137, 13);
  p.prop("spr_deco_barrel_water", 132, 11);
  p.prop("spr_deco_mushroom_blue_01", 132, 12);
  p.prop("spr_deco_mug_01", 134, 13);
  p.prop("spr_deco_bucket", 136, 14);
  fence(p, 138, 141, 15);
};

// Bright fruit bushes near the banks, stone outcrops on the high ground.
const clearings = (p: Painter) => {
  const stumps: Points = [
    [89, 18],
    [122, 25],
    [101, 19],
    [118, 9],
    [126, 13],
    [128, 29],
  ];
  for (const [x, y] of stumps) {
    p.tile("decoration_01", x, y, variation(x, y) < 0.5 ? 351 : 352);
  }
  const berries: Points = [
    [95, 16],
    [104, 23],
    [129, 21],
    [138, 13],
    [140, 25],
    [109, 31],
    [100, 28],
    [112, 5],
  ];
  for (const [x, y] of berries) {
    const top = variation(x + 4, y) < 0.5 ? 241 : 369;
    for (let dx = 0; dx < 2; dx += 1) {
      p.tile("decoration_01", x + dx, y - 1, top + dx);
      p.tile("decoration_01", x + dx, y, top + 64 + dx);
    }
  }
  const rocks: Points = [
    [98, 11],
    [102, 30],
    [129, 8],
    [140, 20],
    [132, 31],
  ];
  for (const [x, y] of rocks) {
    for (let i = 0; i < 4; i += 1) {
      const dy = Math.floor(i / 2);
      p.tile("decoration_01", x + (i % 2), y + dy, 1523 + (i % 2) + 64 * dy);
    }
    p.tile("decoration_01", x - 1, y + 1, 289);
    p.tile("decoration_01", x + 2, y + 1, 290);
  }
};
const groves = (p: Painter) => {
  // Plant in clumps around clearings. Adjacent rows are staggered, leaving
  // open channels through every stand and a clear view of the winding trail.
  const stands: Points = [
    [92, 14],
    [96, 11],
    [101, 9],
    [100, 17],
    [103, 22],
    [97, 27],
    [101, 31],
    [105, 30],
    [109, 5],
    [116, 5],
    [121, 10],
    [129, 17],
    [123, 6],
    [128, 11],
    [139, 10],
    [140, 18],
    [141, 22],
    [139, 28],
    [131, 22],
    [130, 25],
    [131, 31],
    [137, 33],
    [119, 33],
    [111, 32],
  ];
  const buffer = new Set<number>();
  const reserve = (tx: number, ty: number) => {
    for (let y = ty - 1; y <= ty + 1; y += 1) {
      for (let x = tx - 1; x <= tx + 1; x += 1) {
        buffer.add(y * p.map.w + x);
      }
    }
  };
  for (const sprite of p.map.sprites) {
    const def = p.map.deco[sprite.sprite];
    if (def && sprite.x > 86 * TILE) {
      const foot = spriteFoot(sprite, def);
      reserve(Math.floor(foot.x / TILE), Math.floor((foot.y - 1) / TILE));
    }
  }
  for (let y = 4; y <= 35; y += 1) {
    for (let x = 88; x <= 144; x += 1) {
      const ground = p.read("land", x, y);
      if (ground !== 193 && (ground < 129 || ground > 134)) {
        continue;
      }
      if (
        p.read("paths", x, y) >= 0 ||
        p.read("building", x, y) >= 0 ||
        p.read("decoration_01", x, y) >= 0
      ) {
        continue;
      }
      const inWoods = stands.some(([cx, cy]) => (x - cx) ** 2 + 1.5 * (y - cy) ** 2 < 13);
      const count = p.map.sprites.length;
      greenery(p, x, y, inWoods, buffer.has(y * p.map.w + x));
      if (p.map.sprites.length !== count) {
        reserve(x, y);
      }
    }
  }
};

const greenery = (p: Painter, x: number, y: number, inWoods: boolean, reserved: boolean) => {
  const noise = variation(x + 2, y + 16);
  if (
    !reserved &&
    inWoods &&
    noise < 0.44 &&
    p.read("paths", x, y - 1) < 0 &&
    p.read("building", x, y - 1) < 0 &&
    p.read("decoration_01", x, y - 1) < 0
  ) {
    p.prop(variation(x + 8, y) < 0.68 ? "spr_deco_tree_02" : "spr_deco_tree_01", x, y);
  } else if (!reserved && inWoods && noise > 0.97) {
    p.prop(x % 2 === 0 ? "spr_deco_mushroom_blue_01" : "spr_deco_mushroom_red_01", x, y);
  } else if (noise > 0.63) {
    const flora = inWoods
      ? [91, 155, 159, 161, 219, 283, 304]
      : [91, 93, 159, 161, 224, 225, 226, 227, 285, 286];
    p.tile("decoration_01", x, y, flora[Math.floor(variation(x + 11, y) * flora.length)] ?? 225);
  }
};

export const easternWoods = (p: Painter) => {
  mainland(p);
  basin(p);
  lanes(p);
  lodge(p);
  camp(p);
  clearings(p);
  groves(p);
};
