# Pixel

A 3D scene drawn at 216 rows in 32 colours. Suits retro action, top-down games
and dioramas. For sprites and 2D pixel art use `direct-pixel-look`, not this.

## What makes it

- **Tone**: three steps, so small shapes still turn.
- **Shade**: a saturated blue-violet.
- **Line**: one drawn pixel, dark navy.
- **Colour**: one fixed palette of 12–32 for everything, sky included.
- **Finish**: a small picture scaled up by a whole number, with hard pixels.
- **Assets**: simple models with flat colours. Fine texture is lost at this size.

## In three.js

Read [drawn.md](drawn.md) first: the module, the wiring and the tuning order that
every drawn style shares. Copy into the project as `src/looks/pixel.ts`.

```ts
import type { Liquid, Style } from "../modules/stylize.ts";

const water: Liquid = {
  deep: "#1467d8",
  edge: { color: "#f6fcff", laps: 1, width: 0.08 },
  fade: 1.1,
  flow: 0.5,
  lines: {
    bend: 1,
    cell: 2.6,
    color: "#f6fcff",
    gaps: 0.85,
    jitter: 1,
    under: { color: "#0f54bd", depth: 0.5 },
    width: 0.1,
  },
  shallow: "#4fc3f2",
  sky: 0.15,
  steps: 0.35,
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
  liquid: water,
  shading: { bands: 3, shade: "#5f6cb0" },
  sky: {
    clouds: { amount: 0.5, color: "#ffffff", shade: "#9adcf8" },
    horizon: "#9adcf8",
    top: "#2f86d6",
  },
  sun: "#ffffff",
};
```

## In 2D (Phaser 4)

That is `direct-pixel-look` (the picture) and `make-pixel-art` (the sprites). Neither needs
this module: the art is drawn on the grid instead of being reduced to it.

## Make it this game's

- **Build the palette from this game before judging anything.** Every colour
  snaps to the nearest entry, so a pink wall in a palette with no pink turns
  purple. For each main material: its lit colour, its shadow (colour × `shade`)
  and one step lighter. Then sky, near-black, near-white, and the water halfway
  to the horizon colour. 12–32 in all. A missing one shows as green skin or a
  strange stripe across the sea.
- **`rows` is the picture's height.** The hero should be 24–48 rows tall in
  play. If not, move the camera or raise `rows`.
- **`dither: 0`** gives clean clusters. Raise it only for large smooth areas
  such as sky, where bands would show.
- `outline.width: 1` is one drawn pixel. Two is already heavy.

## Watch for

- **Shimmer when the camera drifts.** Snap a fixed-angle camera's position to
  whole drawn pixels, and avoid slow pans.
- **Thin things vanish**: railings, ropes and antennae under one row tall
  flicker in and out. Thicken the model.
- **The HUD** stays sharp outside the frame. Use a pixel font at a whole-number
  scale so it belongs.
