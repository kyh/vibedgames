import type { Bitmap, RGB } from "../image/raster.ts";

interface PaintedLeg {
  pixels: Set<number>;
  paint: number[];
  centerX: number;
}

/** What `restoreLegs` made of a cell. `lead` is above 0 when the near leg is further right. */
export interface RestoredLegs {
  image: Bitmap;
  /** Null when either leg is hidden or was not painted. */
  lead: number | null;
}

const NEAR_PAINT = { channel: 0, flat: 200, purity: 0.22 };
const FAR_PAINT = { channel: 2, flat: 150, purity: 0.6 };

const FAR_SHADE: RGB = [0.7, 0.7, 0.78];

const SHADED_PAINT = 80;
const SMALLEST_LEG = 0.001;
const BLEND_ERROR = 30;

const pixelAt = (image: Bitmap, index: number) => [
  ...image.data.subarray(index * 4, index * 4 + 3),
];

const strength = (image: Bitmap, index: number, channel: number, purity: number) => {
  const pixel = pixelAt(image, index);
  const value = pixel[channel] ?? 0;
  pixel[channel] = 0;

  return Math.max(...pixel) < value * purity ? value : 0;
};

const median = (values: number[]) =>
  values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

const neighbours = (image: Bitmap, index: number) => {
  const x = index % image.width;

  return [
    x > 0 ? index - 1 : index,
    x < image.width - 1 ? index + 1 : index,
    index >= image.width ? index - image.width : index,
    index < image.width * (image.height - 1) ? index + image.width : index,
  ];
};

const grow = (
  image: Bitmap,
  pixels: Set<number>,
  from: readonly number[],
  belongs: (index: number) => boolean,
) => {
  const added: number[] = [];

  for (const index of from) {
    for (const near of neighbours(image, index)) {
      if (!pixels.has(near) && belongs(near)) {
        pixels.add(near);
        added.push(near);
      }
    }
  }

  return added;
};

const paintShare = (pixel: readonly number[], paint: readonly number[], chroma: RGB) => {
  let along = 0;
  let length = 0;

  for (const [c, matte] of chroma.entries()) {
    const span = (paint[c] ?? 0) - matte;
    along += ((pixel[c] ?? 0) - matte) * span;
    length += span * span;
  }

  const share = along / length;

  const isBlend = chroma.every((matte, c) => {
    const blended = matte + ((paint[c] ?? 0) - matte) * share;

    return Math.abs((pixel[c] ?? 0) - blended) < BLEND_ERROR;
  });

  return isBlend && share > 0.05 && share < 0.95 ? share : null;
};

const findLeg = (
  image: Bitmap,
  { channel, flat: flatPaint, purity }: typeof NEAR_PAINT,
  chroma: RGB,
) => {
  const total = image.width * image.height;

  const flat = Array.from({ length: total }, (_, index) => index).filter(
    (index) => strength(image, index, channel, purity) >= flatPaint,
  );

  if (flat.length < total * SMALLEST_LEG) {
    return null;
  }

  const paint = [0, 1, 2].map((c) => median(flat.map((index) => image.data[index * 4 + c] ?? 0)));
  const pixels = new Set(flat);
  let shaded = flat;

  while (shaded.length > 0) {
    shaded = grow(
      image,
      pixels,
      shaded,
      (index) => strength(image, index, channel, purity) > SHADED_PAINT,
    );
  }

  let edge = [...pixels];

  for (let step = Math.round(image.width / 100); step > 0; step -= 1) {
    edge = grow(
      image,
      pixels,
      edge,
      (index) =>
        strength(image, index, channel, Math.max(purity, 0.5)) > 0 ||
        paintShare(pixelAt(image, index), paint, chroma) !== null,
    );
  }

  const centerX = median(flat.map((index) => index % image.width)) / image.width;

  return { centerX, paint, pixels } satisfies PaintedLeg;
};

/**
 * Takes the guide paint off one cell of a board drawn with painted legs: the
 * red leg gets `color`, the blue one the same colour in shadow, and both keep
 * the shading they were drawn with.
 */
export const restoreLegs: (cell: Bitmap, color: RGB, chroma: RGB) => RestoredLegs = (
  cell,
  color,
  chroma,
) => {
  const image = cell.copy();

  const recolor = (kind: typeof NEAR_PAINT, target: readonly number[]) => {
    const leg = findLeg(cell, kind, chroma);

    for (const index of leg?.pixels ?? []) {
      const pixel = pixelAt(cell, index);
      const paint = leg?.paint ?? [];
      const share = paintShare(pixel, paint, chroma);
      const light = (pixel[kind.channel] ?? 0) / (paint[kind.channel] ?? 1);

      for (const [c, value] of target.entries()) {
        const matte = chroma[c] ?? 0;
        const restored = share === null ? value * light : matte + (value - matte) * share;
        image.data[index * 4 + c] = Math.min(255, Math.round(restored));
      }
    }

    return leg?.centerX;
  };

  const near = recolor(NEAR_PAINT, color);

  const far = recolor(
    FAR_PAINT,
    color.map((value, c) => value * (FAR_SHADE[c] ?? 1)),
  );

  return { image, lead: near === undefined || far === undefined ? null : near - far };
};

/**
 * The frames of a walk or run whose legs did not swap: each pair is a frame
 * and its partner half a cycle later, both with the same leg in front.
 */
export const unswappedLegs = (leads: readonly (number | null)[]) => {
  const half = leads.length / 2;

  if (!Number.isInteger(half)) {
    return [];
  }

  return Array.from({ length: half }, (_, i) => i).flatMap((i) => {
    const [first, second] = [leads[i] ?? 0, leads[i + half] ?? 0];
    const clear = Math.min(Math.abs(first), Math.abs(second)) > 0.02;

    return clear && first > 0 === second > 0 ? [[i + 1, i + half + 1]] : [];
  });
};
