import { decodePng } from "@repo/asset-tools";

const SAMPLES_ACROSS = 200;
const MIN_BRIGHTNESS_SPREAD = 4;
const MIN_OPAQUE = 0.01;
const VISIBLE_ALPHA = 8;

/** Whether a screenshot of the game shows nothing: one flat colour, or next to no opaque pixel. */
export const isBlank = (png: Uint8Array) => {
  const { data, height, width } = decodePng(png);
  const stepX = Math.max(1, Math.floor(width / SAMPLES_ACROSS));
  const stepY = Math.max(1, Math.floor(height / SAMPLES_ACROSS));
  let count = 0;
  let opaque = 0;
  let sum = 0;
  let sumOfSquares = 0;

  for (let y = 0; y < height; y += stepY) {
    for (let x = 0; x < width; x += stepX) {
      const i = (y * width + x) * 4;

      const brightness =
        0.299 * (data[i] ?? 0) + 0.587 * (data[i + 1] ?? 0) + 0.114 * (data[i + 2] ?? 0);

      sum += brightness;
      sumOfSquares += brightness * brightness;
      opaque += (data[i + 3] ?? 0) > VISIBLE_ALPHA ? 1 : 0;
      count += 1;
    }
  }

  if (count === 0) {
    return true;
  }

  const mean = sum / count;
  const spread = Math.sqrt(Math.max(0, sumOfSquares / count - mean * mean));

  return spread < MIN_BRIGHTNESS_SPREAD || opaque / count <= MIN_OPAQUE;
};
