const FRAME = 16 / 9;
const TALL = { hand: 246, desk: 272 };
const NEAR = { hand: [0.985, 1.06], desk: [0.955, 1.09] } as const;
const LOOSE = [0.79, 1.18] as const;
const FINE = 4;

export const clampAspect = (a: number) => Math.min(2.5, Math.max(1.4, a));

const windowSize = () => {
  if (typeof window === "undefined" || window.innerHeight <= 0) {
    return { aspect: FRAME, dense: false, kind: "desk", tall: TALL.desk, upright: false } as const;
  }

  const { devicePixelRatio, innerHeight, innerWidth } = window;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const upright = innerWidth < innerHeight && coarse;
  const tall = (upright ? innerWidth : innerHeight) * devicePixelRatio;

  return {
    aspect: upright ? innerHeight / innerWidth : innerWidth / innerHeight,
    dense: devicePixelRatio >= 2,
    tall,
    upright,
    kind: coarse ? "hand" : "desk",
  } as const;
};

const wholePixels = (screen: number, kind: keyof typeof TALL, dense: boolean) => {
  const want = TALL[kind];
  const zoom = Math.max(1, Math.round(screen / want));

  const whole = [zoom, zoom + 1, zoom - 1].flatMap((z) => (z > 0 ? [Math.ceil(screen / z)] : []));

  const within = ([lo, hi]: readonly [number, number]) =>
    whole.find((h) => h >= want * lo && h <= want * hi);

  return within(NEAR[kind]) ?? (dense && screen / want >= FINE ? want : (within(LOOSE) ?? want));
};

const { aspect, dense, kind, tall, upright } = windowSize();

/** The page opened on a phone held upright, so the view is only a guess at the screen it will be played on. */
export const GUESSED_VIEW = upright;

/** Whole screen pixels per art pixel wherever that keeps the view's size; on a dense screen the size wins. */
export const BASE_H = wholePixels(tall, kind, dense);
export const BASE_W = Math.round((BASE_H * clampAspect(aspect)) / 2) * 2;
export const TILE = 16;
export const STEP = 1 / 60;

const FILM =
  typeof window !== "undefined" && new URLSearchParams(window.location.search).has("trailer");

/** How fast the game's own time runs against the clock on the wall. `?trailer` films are cut to the full pace. */
export const PACE = FILM ? 1 : 0.88;

/** Seconds of game time in one tick. Ticks themselves stay 60 a second, which is what the net counts. */
export const BEAT = STEP * PACE;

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
