const FRAME = 16 / 9;
const TALL = { hi: 272, lo: 208, want: 238 };

export const clampAspect = (a: number) => Math.min(2.5, Math.max(1.4, a));

const windowSize = () => {
  if (typeof window === "undefined" || window.innerHeight <= 0) {
    return { aspect: FRAME, tall: TALL.want, upright: false };
  }

  const { devicePixelRatio, innerHeight, innerWidth } = window;
  const upright = innerWidth < innerHeight && window.matchMedia("(pointer: coarse)").matches;
  const tall = (upright ? innerWidth : innerHeight) * devicePixelRatio;

  return { aspect: upright ? innerHeight / innerWidth : innerWidth / innerHeight, tall, upright };
};

const wholePixels = (screen: number) => {
  const zoom = Math.max(1, Math.round(screen / TALL.want));

  const fits = [zoom, zoom + 1, zoom - 1]
    .map((z) => (z > 0 ? Math.ceil(screen / z) : 0))
    .find((h) => h >= TALL.lo && h <= TALL.hi);

  return fits ?? TALL.want + 2;
};

const { aspect, tall, upright } = windowSize();

/** The page opened on a phone held upright, so the view is only a guess at the screen it will be played on. */
export const GUESSED_VIEW = upright;

export const BASE_H = wholePixels(tall);
export const BASE_W = Math.round((BASE_H * clampAspect(aspect)) / 2) * 2;
export const TILE = 16;
export const STEP = 1 / 60;

/** How far apart two heroes start, so that nobody stands inside the other. */
export const APART = 22;

export const MAX_STEPS = 5;
export const MAX_LAG = 0.25;

export const interp = (prev: number, curr: number, alpha: number) =>
  Math.abs(curr - prev) > 30 ? curr : prev + (curr - prev) * alpha;

export const HERO_FRAME = 144;
export const ENEMY_FRAME = 80;

export const HERO_ORIGIN_Y = 79.5 / HERO_FRAME;
export const ENEMY_ORIGIN_Y = 47 / ENEMY_FRAME;

/** Crisp only at multiples of 8 px. */
export const PIXEL_FONT = '"Luner Pixel", monospace';

export const COLORS = {
  bg: 0x0b_0e_14,
  bgDeep: 0x05_07_0b,
  ink: 0x0a_0c_11,
  magenta: 0xe8_3f_a0,
  /** The other player's marker and name. */
  partner: 0xff_c8_57,
  stone: 0x14_19_22,
  stoneEdge: 0x1e_27_33,
  teal: 0x34_e5_c8,
  white: 0xf4_f7_fb,
} as const;
