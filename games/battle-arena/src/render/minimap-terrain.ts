import { floorAt, terrainHeight, WATER_Y } from "../data/terrain.ts";
import { isBlocked, isHill } from "../data/tiles.ts";

type Rgb = readonly [number, number, number];

const WATER: Rgb = [70, 196, 226];
const LAWN: Rgb = [140, 206, 66];
const HILL: Rgb = [176, 224, 92];
const PATH: Rgb = [222, 158, 92];
const TREES: Rgb = [58, 132, 54];

const colorAt = (x: number, y: number) => {
  const floor = floorAt(x, y);

  if (isBlocked(floor)) {
    return TREES;
  }

  const height = terrainHeight(x, y);

  if (height < WATER_Y) {
    return WATER;
  }

  if (floor === "grass") {
    return LAWN;
  }

  return isHill(floor) ? HILL : PATH;
};

/** Paint the ground of the whole arena, `halfWorld` units from middle to edge,
 *  lit from the same corner as the scene. */
export const paintTerrain = (width: number, height: number, halfWorld: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    return canvas;
  }

  const image = ctx.createImageData(width, height);
  const step = (halfWorld * 2) / width;

  for (let py = 0; py < height; py += 1) {
    for (let px = 0; px < width; px += 1) {
      const x = (px + 0.5 - width / 2) * step;
      const y = (py + 0.5 - height / 2) * step;
      const slope = terrainHeight(x, y) - terrainHeight(x + step * 1.5, y + step * 1.5);
      const light = 1 - Math.min(0.42, Math.max(-0.16, slope * 0.3));
      const at = (py * width + px) * 4;

      for (const [i, channel] of colorAt(x, y).entries()) {
        image.data[at + i] = channel * light;
      }

      image.data[at + 3] = 255;
    }
  }

  ctx.putImageData(image, 0, 0);

  return canvas;
};
