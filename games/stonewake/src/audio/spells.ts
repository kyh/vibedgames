import type { Layer } from "./mixer.ts";

/** What one ability sounds like, in its phases. */
export interface SpellSound {
  /** The wind-up. Its times run from 0 to 1, the release. */
  cast?: readonly Layer[];
  /** The bolt leaves, the dodge starts, or the spell takes hold, with its flight or its zone after it. */
  release: readonly Layer[];
  /** Each blow to an area; for a teleport, the arrival. */
  strike?: readonly Layer[];
  /** How far everyone else steps back for its great moment, 0 to 1. */
  weight?: number;
}

const beats = (times: readonly number[], layer: (k: number) => Omit<Layer, "at">) =>
  times.map<Layer>((at, k) => ({ ...layer(k), at }));

const cael = {
  flare: {
    release: [
      { clip: "bolt", rate: 1.3, gain: 0.8 },
      { clip: "ring", rate: 2.1, gain: 0.3, length: 0.22 },
    ],
  },
  dash: {
    release: [
      { clip: "swing", rate: 1.7, gain: 0.7 },
      { clip: "swish", gain: 0.6 },
      { clip: "ring", rate: 1.9, gain: 0.5, length: 0.3 },
    ],
  },
  crescent: {
    cast: [
      { clip: "ring", rate: 1.1, until: 1, back: true, gain: 0.6 },
      { clip: "cloak", gain: 0.4 },
    ],
    release: [
      { clip: "swing", rate: 0.72, gain: 1 },
      { clip: "gust", rate: 1.25, gain: 0.5, length: 0.4 },
      { clip: "ring", rate: 0.9, gain: 0.35 },
      { clip: "swing", rate: 1.1, at: 0.09, gain: 0.35 },
    ],
    weight: 0.25,
  },
  bladefall: {
    cast: [
      { clip: "ring", rate: 1.5, until: 1, back: true, gain: 0.5 },
      { clip: "chime", rate: 0.9, until: 1, back: true, gain: 0.3 },
    ],
    release: [
      ...beats([0, 0.07, 0.14], (k) => ({
        clip: "ring",
        rate: 1.5 + 0.25 * k,
        gain: 0.45,
        length: 0.45,
      })),
      ...[0.4, 0.56, 0.72, 0.88, 1.04, 1.2].map<Layer>((until, k) => ({
        clip: "swish",
        rate: k === 5 ? 0.9 : 1.5,
        until,
        back: true,
        gain: k === 5 ? 0.5 : 0.28,
      })),
    ],
    strike: [
      { clip: "stab", rate: 1.1, gain: 0.8, length: 0.45 },
      { clip: "stone", rate: 1.7, gain: 0.3, length: 0.25 },
      { clip: "grit", at: 0.03, gain: 0.2, length: 0.35 },
    ],
  },
  mirror: {
    cast: [{ clip: "ring", rate: 1.8, until: 1, back: true, gain: 1 }],
    release: [
      { clip: "ring", rate: 1.45, gain: 0.55 },
      { clip: "chime", rate: 1.1, gain: 0.5 },
      { clip: "swell", rate: 1.7, gain: 0.25, length: 1, above: 500 },
    ],
  },
  riftbreak: {
    cast: [
      { clip: "tear", rate: 1.5, until: 1, gain: 0.55 },
      { clip: "ring", rate: 0.75, until: 1, back: true, gain: 0.35 },
    ],
    release: [
      { clip: "stone", gain: 1 },
      { clip: "tear", rate: 1.15, back: true, gain: 0.6 },
      { clip: "void", rate: 1.3, gain: 0.45, length: 0.6 },
      ...beats([0.1, 0.2, 0.3], (k) => ({
        clip: "stone",
        rate: 1.35 + 0.15 * k,
        gain: 0.45,
        length: 0.5,
      })),
      { clip: "grit", at: 0.42, gain: 0.35 },
    ],
    weight: 0.55,
  },
} satisfies Record<string, SpellSound>;

const varr = {
  salvo: {
    release: [
      { clip: "fire", rate: 1.55, gain: 0.8, length: 0.38 },
      ...beats([0.02, 0.06], (k) => ({ clip: "ember", rate: 0.9 + 0.2 * k, gain: 0.35 })),
    ],
  },
  charge: {
    release: [
      { clip: "fire", rate: 1.25, gain: 0.6, length: 0.5 },
      { clip: "roar", rate: 1.3, gain: 0.4, length: 0.45, fade: 0.3 },
      { clip: "gust", rate: 0.9, gain: 0.45, length: 0.4 },
    ],
  },
  cinderwave: {
    cast: [
      { clip: "lava", rate: 1.1, until: 1, back: true, gain: 0.6 },
      { clip: "grit", rate: 0.7, until: 1, back: true, gain: 0.4 },
    ],
    release: [
      { clip: "fire", rate: 1, gain: 0.8 },
      ...beats([0, 0.15, 0.3, 0.45], (k) => ({
        clip: "rubble",
        rate: 0.9 + 0.1 * k,
        gain: 0.7 - 0.08 * k,
        length: 0.45,
      })),
      { clip: "roar", rate: 0.9, gain: 0.3, length: 1.1, attack: 0.1, fade: 0.6 },
      { clip: "lava", at: 0.55, rate: 0.9, gain: 0.35, fade: 0.5, length: 1 },
    ],
    weight: 0.4,
  },
  meteor: {
    cast: [
      { clip: "roar", rate: 0.8, bend: 1.5, until: 1, attack: 0.25, gain: 0.5 },
      { clip: "drum", rate: 0.9, gain: 0.4 },
    ],
    release: [
      { clip: "falling", rate: 1.05, bend: 0.7, until: 1.2, back: true, gain: 0.8, attack: 0.15 },
      { clip: "roar", rate: 1.6, bend: 0.6, until: 1.2, attack: 0.9, gain: 0.35 },
    ],
    strike: [
      { clip: "slam", rate: 0.9, gain: 1 },
      { clip: "fire", rate: 0.8, gain: 0.8 },
      { clip: "stone", rate: 0.9, at: 0.03, gain: 0.5 },
      { clip: "roar", rate: 0.7, at: 0.05, gain: 0.3, attack: 0.1, fade: 1 },
      { clip: "grit", rate: 0.8, at: 0.35, gain: 0.4 },
    ],
    weight: 0.75,
  },
  shell: {
    cast: [{ clip: "rubble", rate: 1.2, until: 1, back: true, gain: 0.6 }],
    release: [
      { clip: "rubble", rate: 0.8, gain: 0.7, length: 0.6 },
      { clip: "lava", rate: 0.8, gain: 0.45 },
      { clip: "roar", rate: 0.65, until: 1.6, attack: 1, gain: 0.3, below: 1800 },
    ],
    strike: [
      { clip: "fire", rate: 1.1, gain: 0.9 },
      { clip: "stone", rate: 1.3, gain: 0.7, length: 0.6 },
      { clip: "slam", rate: 1.3, gain: 0.45, length: 0.5 },
      { clip: "ember", at: 0.08, gain: 0.3 },
    ],
    weight: 0.5,
  },
  quake: {
    cast: [
      { clip: "grit", until: 1, back: true, gain: 0.5 },
      { clip: "roar", rate: 1.2, until: 1, attack: 0.15, gain: 0.35 },
    ],
    release: [
      { clip: "gust", rate: 0.75, gain: 0.7 },
      { clip: "fire", rate: 1.4, gain: 0.45, length: 0.4 },
      { clip: "falling", rate: 1.9, until: 0.55, back: true, gain: 0.55 },
    ],
    strike: [
      { clip: "slam", rate: 0.74, gain: 1 },
      { clip: "stone", rate: 0.8, gain: 0.9 },
      { clip: "drum", rate: 0.7, gain: 0.5 },
      { clip: "fire", rate: 0.9, at: 0.04, gain: 0.45 },
      { clip: "rubble", rate: 0.85, at: 0.22, gain: 0.45 },
      { clip: "grit", rate: 0.9, at: 0.6, gain: 0.3 },
    ],
    weight: 0.8,
  },
} satisfies Record<string, SpellSound>;

const iria = {
  shard: {
    release: [
      { clip: "spike", rate: 1.25, gain: 0.8, length: 0.3 },
      { clip: "snap", rate: 1.5, gain: 0.3, length: 0.18 },
      { clip: "chime", rate: 1.9, gain: 0.22, length: 0.3 },
    ],
  },
  mist: {
    release: [
      { clip: "frost", rate: 1.5, gain: 0.9, length: 0.35 },
      { clip: "glass", rate: 1.9, gain: 0.45, length: 0.3 },
      { clip: "gust", rate: 1.4, gain: 0.22, length: 0.35, above: 900 },
    ],
    strike: [
      { clip: "chime", rate: 1.6, gain: 0.4 },
      { clip: "gust", rate: 1.7, back: true, length: 0.25, gain: 0.3, above: 600 },
    ],
  },
  glacier: {
    cast: [
      { clip: "frost", rate: 1.2, gain: 0.7, length: 0.28 },
      { clip: "gust", rate: 1.1, until: 1, back: true, gain: 0.35, above: 500 },
    ],
    release: [
      ...beats([0, 0.11, 0.22, 0.33, 0.44], (k) => ({
        clip: "spike",
        rate: 0.85 + 0.09 * k,
        gain: 0.9 - 0.08 * k,
      })),
      { clip: "glass", rate: 1.2, gain: 0.45, length: 0.5 },
      { clip: "stone", rate: 1.8, gain: 0.3, length: 0.3 },
      { clip: "glass", rate: 1.5, at: 0.55, gain: 0.35, length: 0.6 },
    ],
    weight: 0.35,
  },
  blizzard: {
    cast: [
      { clip: "gust", rate: 0.8, until: 1, back: true, gain: 0.6, above: 300 },
      { clip: "frost", until: 1, gain: 0.3 },
    ],
    release: [
      { clip: "wind", rate: 1.7, gain: 2, length: 3.2, attack: 0.35, fade: 0.6, above: 800 },
      { clip: "gust", rate: 0.9, gain: 0.45, above: 300 },
      { clip: "frost", at: 0.2, rate: 0.9, gain: 0.65 },
      { clip: "frost", at: 1.25, rate: 1.1, gain: 0.65 },
      { clip: "frost", at: 2.1, rate: 1, gain: 0.55 },
    ],
    strike: [
      { clip: "spike", rate: 1.4, gain: 0.55, length: 0.25 },
      { clip: "gust", rate: 1.5, gain: 0.25, length: 0.3, above: 700 },
    ],
  },
  bloom: {
    cast: [
      { clip: "chime", rate: 0.8, until: 1, back: true, gain: 0.5 },
      { clip: "frost", rate: 1.5, until: 1, gain: 0.4 },
    ],
    release: [
      { clip: "glass", rate: 0.85, gain: 0.9 },
      { clip: "gust", rate: 1, gain: 0.6, above: 200 },
      { clip: "chime", rate: 0.75, gain: 0.45 },
      { clip: "frost", rate: 1.1, at: 0.1, gain: 0.3 },
    ],
    weight: 0.45,
  },
  zero: {
    cast: [
      { clip: "bell", rate: 1.7, until: 1, back: true, gain: 0.45, above: 400 },
      { clip: "gust", rate: 0.6, until: 1, back: true, gain: 0.3, above: 400 },
    ],
    release: [
      { clip: "frost", rate: 0.9, bend: 1.5, until: 0.9, gain: 0.7, attack: 0.5 },
      { clip: "wind", rate: 1.2, bend: 1.6, until: 0.9, attack: 0.7, gain: 1.4, above: 700 },
      { clip: "glass", rate: 1.1, until: 0.9, back: true, gain: 0.55 },
      { clip: "chime", rate: 0.6, gain: 0.35 },
    ],
    strike: [
      { clip: "glass", rate: 0.6, gain: 1 },
      { clip: "bell", rate: 2, gain: 0.45 },
      { clip: "void", rate: 1.2, gain: 0.45, length: 0.6 },
      { clip: "spike", rate: 0.7, gain: 0.5 },
    ],
    weight: 0.7,
  },
} satisfies Record<string, SpellSound>;

const sola = {
  spark: {
    release: [
      { clip: "sunburst", rate: 1.8, gain: 0.75, length: 0.24 },
      { clip: "chime", rate: 1.45, gain: 0.45, length: 0.25 },
    ],
  },
  glide: {
    release: [
      { clip: "chime", rate: 1.1, gain: 0.5, length: 0.4, back: true },
      { clip: "swish", rate: 1.25, gain: 0.5 },
      { clip: "swell", rate: 2.2, gain: 0.8, length: 0.45, fade: 0.25, attack: 0.02 },
    ],
  },
  sunlance: {
    cast: [
      { clip: "swell", rate: 1.2, bend: 1.9, until: 1, gain: 0.6, attack: 0.3 },
      { clip: "beam", rate: 1.5, until: 1, back: true, gain: 0.35 },
    ],
    release: [
      { clip: "beam", gain: 1, rate: 1.1 },
      { clip: "sunburst", rate: 1.1, gain: 0.6 },
      { clip: "bell", rate: 1.5, gain: 0.3, length: 0.9 },
      { clip: "void", rate: 1.6, gain: 0.3, length: 0.4 },
    ],
    weight: 0.55,
  },
  corona: {
    cast: [
      { clip: "fire", rate: 1.3, until: 1, back: true, gain: 0.5 },
      { clip: "swell", rate: 1.7, until: 1, gain: 0.35 },
    ],
    release: [
      { clip: "sunburst", rate: 0.8, gain: 1 },
      { clip: "fire", rate: 1.05, gain: 0.6 },
      { clip: "gust", rate: 0.85, gain: 0.45 },
      { clip: "ember", at: 0.12, gain: 0.3 },
    ],
    weight: 0.5,
  },
  daybreak: {
    cast: [
      { clip: "bell", rate: 1.6, until: 1, back: true, gain: 0.8 },
      { clip: "heal", rate: 1.2, gain: 0.5, length: 0.3 },
    ],
    release: [
      { clip: "bell", rate: 1.2, gain: 0.8 },
      { clip: "swell", gain: 0.5, attack: 0.3, fade: 0.5, length: 1.55 },
      { clip: "swell", rate: 0.95, at: 1.35, gain: 0.45, attack: 0.3, fade: 0.6 },
    ],
    strike: [
      { clip: "chime", rate: 1.2, gain: 0.32 },
      { clip: "ember", rate: 0.8, gain: 0.2 },
    ],
  },
  zenith: {
    cast: [
      { clip: "bell", rate: 1.1, until: 1, back: true, gain: 0.5 },
      { clip: "swell", rate: 1.1, until: 1, gain: 0.35 },
    ],
    release: [
      { clip: "swell", rate: 1, bend: 2, until: 1, gain: 0.6, attack: 0.5 },
      { clip: "sunburst", rate: 1, until: 1, back: true, gain: 0.7 },
      { clip: "beam", rate: 0.9, until: 1, back: true, gain: 0.45 },
    ],
    strike: [
      { clip: "beam", rate: 0.72, gain: 0.9 },
      { clip: "slam", rate: 1.05, gain: 0.8 },
      { clip: "sunburst", rate: 0.7, gain: 0.6 },
      { clip: "bell", rate: 0.75, gain: 0.55 },
    ],
    weight: 0.7,
  },
} satisfies Record<string, SpellSound>;

const ren = {
  gale: {
    release: [
      { clip: "gust", rate: 1.2, gain: 0.9, length: 0.5 },
      { clip: "drum", rate: 1.7, gain: 0.5, length: 0.3 },
    ],
  },
  gust: {
    release: [
      { clip: "tornado", rate: 2.2, bend: 0.6, gain: 0.7, length: 0.42, fade: 0.3 },
      { clip: "drum", rate: 2.1, gain: 0.45, length: 0.15 },
      { clip: "gust", rate: 1.9, gain: 0.4, length: 0.3 },
    ],
  },
  thunderclap: {
    cast: [
      { clip: "zap", rate: 1.2, until: 1, back: true, gain: 0.5 },
      { clip: "gust", rate: 1.3, until: 1, back: true, gain: 0.4 },
    ],
    release: [
      { clip: "thunder", rate: 1.25, gain: 1, length: 0.9, fade: 0.5 },
      { clip: "drum", rate: 1.2, gain: 0.6, length: 0.5 },
      { clip: "gust", rate: 0.95, gain: 0.5 },
      { clip: "zap", at: 0.06, gain: 0.4 },
    ],
    weight: 0.55,
  },
  cyclone: {
    cast: [
      { clip: "gust", rate: 0.9, until: 1, back: true, gain: 0.6 },
      { clip: "tornado", rate: 1.3, until: 1, attack: 0.3, gain: 0.35 },
    ],
    release: [
      { clip: "tornado", rate: 0.85, bend: 1.45, until: 2, attack: 0.15, fade: 0.25, gain: 0.7 },
      { clip: "gust", rate: 0.8, gain: 0.6 },
      { clip: "gust", rate: 1.1, at: 1.95, gain: 0.6 },
    ],
    weight: 0.2,
  },
  jade: {
    cast: [{ clip: "heal", rate: 1.7, gain: 0.9, length: 0.18 }],
    release: [
      { clip: "heal", rate: 0.95, gain: 0.9 },
      { clip: "gust", rate: 1.2, gain: 0.35, above: 400 },
      { clip: "bell", rate: 1.5, gain: 0.3, length: 1 },
      { clip: "gust", rate: 1.8, at: 0.5, gain: 0.2, above: 700 },
    ],
  },
  dragon: {
    cast: [
      ...beats([0, 0.35, 0.65], (k) => ({
        clip: "zap",
        rate: 0.9 + 0.25 * k,
        gain: 0.35 + 0.12 * k,
        length: 0.18,
      })),
      { clip: "horn", rate: 1.2, bend: 1.6, until: 1, attack: 0.25, gain: 0.35 },
    ],
    release: [
      { clip: "thunder", rate: 1.5, gain: 0.9, length: 0.9, fade: 0.5 },
      { clip: "horn", rate: 2, bend: 0.65, gain: 0.6, length: 0.6, fade: 0.35 },
      { clip: "tornado", rate: 1.6, until: 0.3, gain: 0.4, fade: 0.08 },
      { clip: "zap", at: 0.14, gain: 0.45 },
      { clip: "thunder", rate: 1.1, at: 0.28, gain: 0.5, length: 0.9, fade: 0.6 },
    ],
    weight: 0.6,
  },
} satisfies Record<string, SpellSound>;

const nyx = {
  lance: {
    release: [
      { clip: "void", rate: 2.1, gain: 0.8, length: 0.4 },
      { clip: "bolt", rate: 0.75, gain: 0.5 },
      { clip: "slash", rate: 1.4, gain: 0.35 },
    ],
  },
  shade: {
    release: [
      { clip: "shade", rate: 1.7, gain: 0.7, length: 0.4, back: true },
      { clip: "wings", rate: 1.4, gain: 0.3, length: 0.25 },
    ],
    strike: [
      { clip: "shade", rate: 2, gain: 0.45, length: 0.35 },
      { clip: "void", rate: 2.4, gain: 0.3, length: 0.25 },
    ],
  },
  reap: {
    cast: [
      { clip: "shade", rate: 1.3, until: 1, back: true, gain: 0.6 },
      { clip: "ring", rate: 0.6, until: 1, back: true, gain: 0.35 },
    ],
    release: [
      { clip: "swing", rate: 0.55, gain: 1 },
      { clip: "slash", rate: 0.8, at: 0.03, gain: 0.6 },
      { clip: "shade", rate: 1.1, gain: 0.5 },
      { clip: "void", rate: 1.5, gain: 0.4, length: 0.5 },
    ],
    weight: 0.35,
  },
  ravens: {
    cast: [
      { clip: "wings", rate: 0.9, gain: 0.6 },
      { clip: "shade", rate: 1.2, until: 1, back: true, gain: 0.35 },
    ],
    release: [
      { clip: "raven", rate: 0.95, gain: 0.7 },
      ...beats([0.5, 0.72, 0.94, 1.16, 1.38], (k) => ({
        clip: "raven",
        rate: 1.1 - 0.05 * (k % 3),
        gain: 0.5,
      })),
      ...beats([0.05, 0.42, 0.86, 1.3], (k) => ({
        clip: "wings",
        rate: 1 + 0.1 * (k % 2),
        gain: 0.5,
        length: 0.45,
      })),
    ],
  },
  shroud: {
    cast: [{ clip: "wings", rate: 1.6, gain: 0.8, length: 0.16 }],
    release: [
      { clip: "shade", rate: 0.8, gain: 0.8 },
      { clip: "wings", rate: 0.6, gain: 0.3, below: 1500 },
      { clip: "shade", rate: 1.6, until: 1.3, back: true, gain: 0.35 },
    ],
  },
  singularity: {
    cast: [
      { clip: "void", rate: 1.3, until: 1, back: true, gain: 0.6 },
      { clip: "shade", rate: 0.9, until: 1, back: true, gain: 0.35 },
    ],
    release: [
      { clip: "void", rate: 0.85, until: 1.4, back: true, gain: 0.7 },
      { clip: "shade", rate: 0.7, bend: 1.9, until: 1.4, attack: 0.3, gain: 0.5 },
      { clip: "tear", rate: 0.8, until: 1.4, gain: 0.4 },
    ],
    strike: [
      { clip: "void", rate: 0.9, gain: 1 },
      { clip: "glass", rate: 0.5, gain: 0.4, below: 3500 },
      { clip: "slam", rate: 0.85, gain: 0.5 },
      { clip: "bell", rate: 0.45, at: 0.02, gain: 0.45 },
    ],
    weight: 0.8,
  },
} satisfies Record<string, SpellSound>;

const book = new Map<string, SpellSound>(
  Object.entries({ ...cael, ...varr, ...iria, ...sola, ...ren, ...nyx }),
);

export const soundOf = (kind: string) => book.get(kind);
