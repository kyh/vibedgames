import * as T from "three";

const wrap = (value: number, period: number) => ((value % period) + period) % period;

/* oxlint-disable no-bitwise -- mixing the bits of two integers is the hash */
const hash = (x: number, y: number, salt: number) => {
  let h = Math.imul(x, 374_761_393) ^ Math.imul(y, 668_265_263);
  h = Math.imul(h ^ (h >>> 13) ^ Math.imul(salt, 1_274_126_177), 1_103_515_245);

  return ((h ^ (h >>> 16)) >>> 0) / 4_294_967_296;
};
/* oxlint-enable no-bitwise */

const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const value = (x: number, y: number, period: number, salt: number) => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const u = smooth(x - ix);
  const at = (dx: number, dy: number) => hash(wrap(ix + dx, period), wrap(iy + dy, period), salt);

  return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), smooth(y - iy));
};

const billow = (x: number, y: number, period: number, salt: number) => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let nearest = 9;

  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const cx = wrap(ix + dx, period);
      const cy = wrap(iy + dy, period);
      const px = ix + dx + hash(cx, cy, salt) - x;
      const py = iy + dy + hash(cx, cy, salt + 1) - y;
      nearest = Math.min(nearest, px * px + py * py);
    }
  }

  return 1 - Math.min(1, Math.sqrt(nearest));
};

const octaves = (
  count: number,
  period: number,
  sample: (scale: number, octave: number) => number,
) => {
  let sum = 0;
  let total = 0;

  for (let i = 0; i < count; i += 1) {
    const weight = 0.5 ** i;
    sum += weight * sample(period * 2 ** i, i);
    total += weight;
  }

  return sum / total;
};

const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));

const stretch = (v: number, low: number, high: number) => (v - low) / (high - low);

const tiled = (data: Uint8Array<ArrayBuffer>, size: number) => {
  const texture = new T.DataTexture(data, size, size, T.RGBAFormat);
  texture.wrapS = T.RepeatWrapping;
  texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  return texture;
};

const bakeNoise = () => {
  const size = 256;
  const data = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      const at = (y * size + x) * 4;
      const clouds = octaves(5, 4, (s, i) => value(u * s, v * s, s, 10 + i));
      const lumps = octaves(3, 5, (s, i) => billow(u * s, v * s, s, 40 + i * 3));
      const bend = clouds * 0.22;

      const ridges = octaves(3, 4, (s, i) => {
        const n = value((u + bend) * s, (v - bend) * s, s, 80 + i);

        return (1 - Math.abs(n * 2 - 1)) ** 4;
      });

      data[at] = byte(stretch(clouds, 0.2, 0.8));
      data[at + 1] = byte(stretch(lumps, 0.15, 0.85));
      data[at + 2] = byte(stretch(ridges, 0.05, 0.8));
      data[at + 3] = byte(octaves(2, 64, (s, i) => value(u * s, v * s, s, 120 + i)));
    }
  }

  return tiled(data, size);
};

const plates: (x: number, y: number, period: number, salt: number) => [number, number] = (
  x,
  y,
  period,
  salt,
) => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let best = 9;
  let second = 9;
  let own = 0;
  let wayX = 0;
  let wayY = 0;
  let nextX = 0;
  let nextY = 0;

  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const cx = wrap(ix + dx, period);
      const cy = wrap(iy + dy, period);
      const px = ix + dx + 0.08 + 0.84 * hash(cx, cy, salt) - x;
      const py = iy + dy + 0.08 + 0.84 * hash(cx, cy, salt + 1) - y;
      const d = px * px + py * py;

      if (d < best) {
        second = best;
        nextX = wayX;
        nextY = wayY;
        best = d;
        wayX = px;
        wayY = py;
        own = hash(cx, cy, salt + 2);
      } else if (d < second) {
        second = d;
        nextX = px;
        nextY = py;
      }
    }
  }

  const gap = Math.hypot(nextX - wayX, nextY - wayY);

  return [(second - best) / (2 * Math.max(gap, 1e-4)), own];
};

const bakeCracks = () => {
  const size = 512;
  const data = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      const at = (y * size + x) * 4;
      const bendX = (octaves(3, 8, (s, i) => value(u * s, v * s, s, 200 + i)) - 0.5) * 0.045;
      const bendY = (octaves(3, 8, (s, i) => value(u * s, v * s, s, 220 + i)) - 0.5) * 0.045;
      const [wide, own] = plates((u + bendX) * 9, (v + bendY) * 9, 9, 300);
      const [fine, part] = plates((u - bendY) * 23, (v + bendX) * 23, 23, 340);
      data[at] = byte(wide * 2);
      data[at + 1] = byte(own);
      data[at + 2] = byte(fine * 2);
      data[at + 3] = byte(part);
    }
  }

  return tiled(data, size);
};

const once = (bake: () => T.DataTexture) => {
  let made: T.DataTexture | undefined;

  return () => {
    made ??= bake();

    return made;
  };
};

/** One tiling picture every effect reads: R soft clouds, G round billows, B thin ridges, A fine grain. */
export const noiseTexture = once(bakeNoise);

/** Broken ground, tiling: R distance to the seam (in half cells, 9 cells wide), G a number per plate, B and A the same 23 cells wide. */
export const crackTexture = once(bakeCracks);

/** GLSL: cheap random numbers from a number. */
export const RANDOM = `
#ifndef EFFECT_RANDOM
#define EFFECT_RANDOM
float rnd(float n){return fract(sin(n*91.7+3.1)*43758.5453);}
float rnd(float n,float salt){return rnd(n*1.37+salt*7.9+.17);}
#endif
`;

/** A random number between two others, or the one number. */
export type Range = number | readonly [number, number];

export const pick = (range: Range) =>
  // oxlint-disable-next-line anti-slop/no-runtime-typeof -- one number or a pair is how every option is written
  typeof range === "number" ? range : mix(range[0], range[1], Math.random());
