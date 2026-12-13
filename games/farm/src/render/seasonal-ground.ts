import { Tilemaps } from "phaser";
import type Phaser from "phaser";
import type { Season } from "../data/calendar";

const turf = {
  fall: [0x78_59_3a, 0x9d_79_31, 0xb8_94_38, 0xcf_b5_49, 0xd8_bd_50, 0xf3_d4_6a],
  winter: [0x57_7c_94, 0x85_af_c0, 0xa9_d1_dc, 0xcf_e7_eb, 0xd7_ec_ef, 0xee_f8_fa],
};

// Match the atlas's tufts, rim shadows and two alternating grass tones.
// Use bands for small WebP channel differences between adjacent pixels.
const shade = (green: number): number => {
  if (green < 125) {
    return 0;
  }
  if (green < 160) {
    return 1;
  }
  if (green < 185) {
    return 2;
  }
  if (green < 196) {
    return 3;
  }
  return green < 204 ? 4 : 5;
};

// All foliage lookups happen once per seasonal texture, never per frame.
// Grasses and tree crowns have separate value ramps, but share the same
// green test so shadows, bark, soil and water survive the swap.
export const colorFoliage = (
  texture: Phaser.Textures.CanvasTexture,
  palette: readonly number[],
  selector: (green: number, red: number) => number,
): void => {
  const ctx = texture.getContext();
  const image = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    const red = data[i] ?? 0;
    const green = data[i + 1] ?? 0;
    const blue = data[i + 2] ?? 0;
    if (green < red + 12 || green < blue + 9) {
      continue;
    }
    const color = palette[selector(green, red)];
    if (color === undefined) {
      continue;
    }
    data[i] = Math.floor(color / 65_536);
    data[i + 1] = Math.floor(color / 256) % 256;
    data[i + 2] = color % 256;
  }
  ctx.putImageData(image, 0, 0);
  texture.refresh();
};

const terrain = (scene: Phaser.Scene, season: Season) => {
  const base = scene.textures.get("atlas");
  if (season === "spring" || season === "summer") {
    return base;
  }
  const key = `farm-terrain-${season}`;
  if (scene.textures.exists(key)) {
    return scene.textures.get(key);
  }
  const source = base.getSourceImage();
  if (!(source instanceof HTMLImageElement || source instanceof HTMLCanvasElement)) {
    return base;
  }
  const texture = scene.textures.createCanvas(key, source.width, source.height);
  if (!texture) {
    return base;
  }
  const ctx = texture.getContext();
  ctx.drawImage(source, 0, 0);
  colorFoliage(texture, turf[season], shade);
  return texture;
};

// Swap only the farm's tile layer textures, keeping the original atlas
// available to other scenes and individual structures. Tile IDs, animation
// frames, growth and collision remain the same throughout the year.
export const seasonGround = (scene: Phaser.Scene, season: Season): void => {
  const texture = terrain(scene, season);
  for (const child of scene.children.list) {
    if (!(child instanceof Tilemaps.TilemapLayer)) {
      continue;
    }
    for (const tileset of child.tileset) {
      if (tileset.name === "atlas" && tileset.image !== texture) {
        tileset.setImage(texture);
      }
    }
  }
};
