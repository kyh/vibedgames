# `looks.ts`

Copy this file into the project as `src/modules/looks.ts` and edit it there: it is
the game's look. `stylize.md` documents each setting at its type.

```ts
import type { Liquid, Style } from "./stylize.ts";

// Each liquid is only a list of settings. Pour any of them into any style.

const foam = {
  bend: 1,
  cell: 2.6,
  color: "#f6fcff",
  gaps: 0.85,
  jitter: 1,
  under: { color: "#0f54bd", depth: 0.5 },
  width: 0.07,
};

export const toonWater: Liquid = {
  deep: "#1467d8",
  edge: { color: "#f6fcff", laps: 1, width: 0.08 },
  fade: 1.1,
  flow: 0.5,
  lines: foam,
  shallow: "#4fc3f2",
  sky: 0.15,
  steps: 0.35,
};

export const inkWater: Liquid = {
  contours: { color: "#7fabc6", spacing: 0.16 },
  deep: "#123860",
  edge: { color: "#f7edd3", laps: 0.6, width: 0.12 },
  fade: 1.3,
  flow: 0.35,
  shallow: "#8fb7bd",
  sky: 0.1,
  steps: 0.4,
};

export const neonWater: Liquid = {
  deep: "#0a0322",
  edge: { color: "#19e8ff", glow: 1.6, width: 0.07 },
  fade: 2,
  flow: 0.4,
  lines: { bend: 0, cell: 2, color: "#ff1fc0", gaps: 0, glow: 2.2, jitter: 0, width: 0.03 },
  shallow: "#1a0640",
  sky: 0.5,
};

export const lava: Liquid = {
  cover: { amount: 0.95, color: "#33241f", size: 4 },
  deep: "#5a1003",
  edge: { color: "#ff8a1e", glow: 1.5, width: 0.12 },
  fade: 1,
  flow: 0.12,
  lines: { bend: 1.6, cell: 2.2, color: "#ff4a08", gaps: 0.45, glow: 3, jitter: 1, width: 0.09 },
  shallow: "#c23205",
  sky: 0,
  slabs: 0.5,
  steps: 0.4,
};

export const ice: Liquid = {
  cover: { amount: 0.35, color: "#ffffff", size: 6 },
  deep: "#2c7ba3",
  edge: { color: "#f4fbff", width: 0.2 },
  fade: 0.7,
  flow: 0,
  lines: {
    bend: 0.45,
    cell: 3,
    color: "#eefaff",
    gaps: 0.6,
    jitter: 1,
    under: { color: "#7cc0db", depth: 0.7 },
    width: 0.03,
  },
  shallow: "#a9dbea",
  sky: 0.6,
  slabs: 0.25,
};

export const swamp: Liquid = {
  cover: { amount: 0.7, color: "#86a432", pieces: 1, size: 3.5 },
  deep: "#1b2110",
  edge: { color: "#6f7d3a", width: 0.05 },
  fade: 4,
  flow: 0.08,
  shallow: "#4b4a26",
  sky: 0.55,
};

export const glowWater: Liquid = {
  deep: "#031528",
  edge: { color: "#2f9bff", glow: 2, laps: 0.4, width: 0.08 },
  fade: 1.2,
  flow: 0.4,
  shallow: "#0a3a5c",
  sky: 0.4,
  sparks: { color: "#3fb8ff", glow: 3 },
};

const black: Liquid = {
  contours: { color: "#5a5a5a", spacing: 0.5 },
  deep: "#050505",
  edge: { color: "#ffffff", width: 0.1 },
  fade: 2,
  flow: 0.3,
  shallow: "#0a0a0a",
  sky: 0,
};

// ---------------------------------------------------------------- whole styles

export const cel: Style = {
  finish: { outline: { color: "#1c2440", far: 60, fold: 0.9, width: 2 } },
  haze: [40, 160],
  liquid: toonWater,
  shading: { bands: 2, shade: "#7a86c9" },
  sky: {
    clouds: { amount: 0.55, color: "#ffffff", shade: "#cfe6fb" },
    horizon: "#c4ecff",
    top: "#1f86ee",
  },
  sun: "#ffffff",
};

export const comic: Style = {
  finish: {
    outline: { color: "#0d0b14", far: 70, fold: 0.9, width: 3.2 },
    paper: 0.25,
  },
  haze: [45, 170],
  liquid: { ...toonWater, deep: "#0d5fae", edge: { color: "#ffffff", width: 0.12 } },
  shading: { bands: 2, dots: 14, shade: "#5a4a9c" },
  sky: {
    clouds: { amount: 0.5, color: "#fff7e0", shade: "#f7c9a0" },
    horizon: "#ffd98a",
    steps: 5,
    top: "#f0564a",
  },
  sun: "#fff6e0",
};

export const print: Style = {
  finish: {
    outline: { color: "#14233f", far: 60, fold: 0.9, width: 3 },
    palette: {
      colors: [
        "#14233f",
        "#2d5f8c",
        "#4d86a8",
        "#8fb7bd",
        "#f7edd3",
        "#e3c48a",
        "#c08a52",
        "#dc4a30",
        "#8a9c63",
        "#4f6b4a",
        "#6b4a3a",
        "#8e9a8c",
        "#c9d3c4",
        "#7d665c",
        "#7b7c76",
        "#47657f",
      ],
      dither: 0,
      mix: 0.7,
    },
    paper: 0.8,
  },
  haze: [25, 120],
  liquid: inkWater,
  shading: { bands: 2, shade: "#8390a8" },
  sky: {
    clouds: { amount: 0.4, color: "#fbeed2", shade: "#ecd3a4" },
    disc: { low: "#e2694a", rise: 12, size: 0.09, top: "#dc4a30" },
    horizon: "#f6e3bb",
    top: "#4d86a8",
  },
  sun: "#fff4de",
};

export const pixel: Style = {
  finish: {
    outline: { color: "#141a3a", far: 45, fold: 1.4, width: 1 },
    palette: {
      colors: [
        "#0f1230",
        "#1b2350",
        "#23396f",
        "#275ca8",
        "#2f86d6",
        "#56b4f0",
        "#9adcf8",
        "#dff6ff",
        "#0b4f66",
        "#0f7f8c",
        "#18b0a6",
        "#a8f0d0",
        "#1d4a34",
        "#2f7a3f",
        "#62a83f",
        "#b0d45a",
        "#6b4a35",
        "#a3744a",
        "#d3a463",
        "#f0cf8a",
        "#fbeebc",
        "#3a3f55",
        "#5d6680",
        "#8d99ac",
        "#c2ccd4",
        "#ffffff",
        "#5a1420",
        "#a3261f",
        "#e2461b",
        "#ff8b3d",
        "#fff1d0",
        "#7a4fa0",
      ],
      dither: 0,
      mix: 1,
    },
    rows: 216,
  },
  haze: [40, 160],
  liquid: { ...toonWater, lines: { ...foam, width: 0.1 } },
  shading: { bands: 3, shade: "#5f6cb0" },
  sky: {
    clouds: { amount: 0.5, color: "#ffffff", shade: "#9adcf8" },
    horizon: "#9adcf8",
    top: "#2f86d6",
  },
  sun: "#ffffff",
};

export const neon: Style = {
  finish: {
    bloom: { radius: 0.6, strength: 0.5 },
    outline: { color: "#19e8ff", far: 90, fold: 0.6, own: 0.8, width: 2 },
  },
  haze: [30, 130],
  liquid: neonWater,
  shading: { bands: 3, shade: "#2a1260", wash: { amount: 0.86, color: "#140738" } },
  sky: {
    disc: { low: "#ff1f7a", rise: 9, size: 0.2, stripes: true, top: "#ffd83d" },
    horizon: "#6b1670",
    stars: 0.8,
    top: "#080220",
  },
  sun: "#ff9df0",
};

export const oneBit: Style = {
  finish: {
    outline: { color: "#000000", far: 60, fold: 0.8, onDark: "#ffffff", width: 1 },
    palette: { colors: ["#1b1a24", "#f2efdc"], dither: 0.7, mix: 1 },
    rows: 360,
  },
  haze: [30, 120],
  liquid: black,
  shading: { bands: 3, shade: "#000000", wash: { amount: 0.1, color: "#ffffff" } },
  sky: {
    disc: { low: "#ffffff", rise: 22, size: 0.07, top: "#ffffff" },
    horizon: "#000000",
    stars: 1,
    top: "#000000",
  },
  sun: "#ffffff",
};

export const retro: Style = {
  finish: { levels: 31, rows: 240 },
  haze: [12, 55],
  liquid: {
    deep: "#1d4f6b",
    edge: { color: "#c9dadb", width: 0.06 },
    fade: 0.9,
    flow: 0.4,
    contours: { color: "#2f6b80", spacing: 0.7 },
    shallow: "#5f9c9c",
    sky: 0.4,
  },
  shading: { bands: 16, shade: "#4a4668", snap: 240 },
  sky: { horizon: "#9aa3a8", top: "#5c6f8a" },
  sun: "#ffe9c9",
};
```
