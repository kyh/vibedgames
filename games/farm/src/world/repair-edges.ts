import { TILE } from "../config";
import type { WorldMap } from "./worldmap";

// The old camera hid the unfinished edges of cloud banks. Remove each
// affected bank in full, including the shadow below the island.
const finishClouds = (map: WorldMap): void => {
  const { w } = map;
  for (const layer of map.tileLayers) {
    if (!["clouds_01", "clouds_02", "cloud_shadow"].includes(layer.name)) {
      continue;
    }
    const clear = (left: number, top: number, right: number, bottom: number) => {
      for (let y = top; y <= bottom; y += 1) {
        layer.grid.fill(-1, y * w + left, y * w + right + 1);
      }
    };
    clear(74, 0, 85, 17);
    clear(77, 18, 85, 38);
    clear(59, 39, 85, 47);
    clear(0, 41, 7, 47);
    // A complete cloud and its displaced shadow formerly darkened the
    // middle of the new farmhouse bridge, obscuring its edge.
    if (layer.name === "clouds_01") {
      clear(23, 6, 26, 8);
    } else if (layer.name === "clouds_02") {
      clear(44, 44, 54, 47);
    } else if (layer.name === "cloud_shadow") {
      clear(23, 15, 26, 17);
      clear(0, 46, 58, 47);
    }
  }
  const clouds = map.tileLayers.find((l) => l.name === "clouds_01")?.grid;
  const shade = map.tileLayers.find((l) => l.name === "cloud_shadow")?.grid;
  if (!clouds || !shade) {
    return;
  }
  // Repeat complete motifs over open water. The matching shadow tiles
  // are six rows down in the 64-column atlas.
  const stamp = (x: number, y: number, large: boolean) => {
    const [sx, sy, width, height]: [number, number, number, number] = large
      ? [66, 1, 5, 4]
      : [13, 16, 3, 3];
    for (let j = 0; j < height; j += 1) {
      for (let i = 0; i < width; i += 1) {
        const tile = clouds[(sy + j) * w + sx + i] ?? -1;
        if (tile >= 0) {
          clouds[(y + j) * w + x + i] = tile;
          shade[(y + j + 4) * w + x + i] = tile + 384;
        }
      }
    }
  };
  stamp(87, 3, true);
  stamp(91, 6, false);
  stamp(124, 1, false);
  stamp(82, 37, true);
  stamp(111, 39, false);
  stamp(116, 37, true);
  stamp(66, 71, false);
  stamp(71, 74, true);
  stamp(102, 78, false);
  stamp(5, 68, true);
  stamp(8, 72, false);
};

/** Finish cut-off landmarks in the original island art before deriving collision. */
export const repairEdges = (map: WorldMap): void => {
  finishClouds(map);
  const grid = (name: string) => map.tileLayers.find((l) => l.name === name)?.grid;
  const land = grid("land");
  const paths = grid("paths");
  const building = grid("building");
  const props = grid("decoration_01");
  const details = grid("decoration_02");
  const shadows = grid("shadows");
  if (!land || !paths || !building || !props || !details || !shadows) {
    return;
  }
  const { w } = map;
  // The painted cliffs reserve green cuts for their walkable stairs.
  // Lay treads on the path layer, preserving each landing and its width.
  for (const [i, tile] of land.entries()) {
    if (tile >= 270 && tile <= 273 && paths[i] === -1) {
      paths[i] = 870;
    }
  }
  // Continue the gravel track through the windmill's two flights.
  // The original edge caps stopped it a tile short of each stair.
  paths[15 * w + 37] = 449;
  paths[17 * w + 37] = 458;
  paths[18 * w + 37] = 449;
  paths[20 * w + 37] = 449;
  // The field originally extended over the ocean. Fill in real turf so
  // crops in older saves still have a continuous, accessible north edge.
  land.fill(196, 6 * w + 9, 6 * w + 21);
  land[6 * w + 8] = 200;
  land[6 * w + 21] = 260;
  land[7 * w + 8] = 198;
  land.fill(193, 7 * w + 9, 7 * w + 21);
  land[7 * w + 21] = 259;
  land[8 * w + 20] = 193;
  land[8 * w + 21] = 193;
  // Both shrubs straddled the edge of the plots. Replace the exposed
  // halves with small wildflowers that fit within the bank.
  props[8 * w + 22] = 223;
  props[9 * w + 22] = 226;
  // The western watermill was followed by half of an unrelated building.
  for (let y = 31; y <= 35; y += 1) {
    building.fill(-1, y * w, y * w + 2);
  }
  // Continue the quarry's retaining wall across the original western edge.
  for (let y = 36; y <= 47; y += 1) {
    props[y * w] = y === 36 ? 104 : 236;
  }
  // Clear the barrel stack clipped by the wall and give the field's last
  // row the same clear planting space as the plots to its north.
  map.sprites = map.sprites.filter((s) => {
    if (s.x <= TILE && s.y >= 44 * TILE && s.sprite.startsWith("spr_deco_barrel")) {
      return false;
    }
    return !(s.x >= 17 * TILE && s.x < 19 * TILE && s.y >= 11 * TILE && s.y < 12 * TILE);
  });
  // Tuck the crate into the end of the narrow rock shelf to avoid
  // stranding a randomly generated boulder behind it.
  map.sprites = map.sprites.map((s) =>
    s.sprite === "spr_deco_crate_02" && s.x === 392 && s.y === 669 ? { ...s, x: s.x - TILE } : s,
  );
  // Move the pine away from the barn approach. The source sprite must
  // remain unchanged in case another scene builds from the same map.
  map.sprites = map.sprites.map((s) =>
    s.sprite === "spr_deco_tree_02" && s.x === 983 && s.y === 175
      ? { ...s, x: 58.5 * TILE, y: 5 * TILE }
      : s,
  );
  // The farm overlay already hides rows 6–11. Remove the dangling lower
  // halves of the original static vegetables south of the player plots.
  for (const y of [12, 13]) {
    props.fill(-1, y * w + 13, y * w + 18);
    details.fill(-1, y * w + 13, y * w + 18);
  }
  // The original north roof ran off the map. Use the complete small cottage
  // from the riverbank with its own eaves and ground shadow, one row inland.
  for (let y = 0; y <= 3; y += 1) {
    building.fill(-1, y * w + 54, y * w + 59);
    details.fill(-1, y * w + 55, y * w + 58);
    if (y > 0) {
      const src = (y + 16) * w + 22;
      building.copyWithin(y * w + 55, src, src + 3);
    }
  }
  props[54] = -1;
  props[w + 54] = -1;
  shadows.fill(-1, 4 * w + 54, 4 * w + 59);
  shadows.copyWithin(4 * w + 55, 20 * w + 22, 20 * w + 25);
};
