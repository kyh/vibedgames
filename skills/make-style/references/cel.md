# Cel

Two flat tones, thin ink, foam drawn on the water. Suits adventure, platformers
and anything bright.

## What makes it

- **Tone**: two steps, light and shade, with a hard edge between them. No
  gradient on any object.
- **Shade**: the object's colour times a blue-violet, never grey or black.
- **Line**: 1–2 px at 1080p, a very dark blue, on silhouettes and sharp folds.
- **Colour**: clean and saturated, about ten main colours. No texture noise.
- **Place**: a smooth sky gradient, clouds with two tones of their own, water as
  flat colour with white drawn foam.
- **Assets**: flat colour maps, no baked light. Ask a generator for "flat cel
  shading, two tones, clean line art".

## In three.js

Read [drawn.md](drawn.md) first: the module, the wiring and the tuning order that
every drawn style shares. Copy into the project as `src/looks/cel.ts`.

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
    width: 0.07,
  },
  shallow: "#4fc3f2",
  sky: 0.15,
  steps: 0.35,
};

export const cel: Style = {
  finish: { outline: { color: "#1c2440", far: 60, fold: 0.9, width: 2 } },
  haze: [40, 160],
  liquid: water,
  shading: { bands: 2, shade: "#7a86c9" },
  sky: {
    clouds: { amount: 0.55, color: "#ffffff", shade: "#cfe6fb" },
    horizon: "#c4ecff",
    top: "#1f86ee",
  },
  sun: "#ffffff",
};
```

## In 2D (Phaser 4)

The art carries this style, so no camera filter is needed. Draw each shape once in
its lit colour. Then clip to that shape, and fill the part a shifted copy of it
doesn't cover with colour × shade. Stroke the outline last. Bake to a texture
(`vector-art` has the drawing craft). One shift, away from the sun, for every
object in the game. Sprites from a generator: ask for the lines in **Assets**
above, and give all of them the same light side.

## Make it this game's

- **The preset looks stock.** The blue sky, the violet shade and the white clouds
  are the parts people recognise. Change all three before anything else.
- **`bands: 2` is the style.** Three tones start to look like soft shading, so
  use them only when the shapes are too simple to read in two.
- **Ink stays thin**, `outline.width` 1–2, in a very dark version of the shade.
- Give metal, eyes and wet things `dress(thing, { shine: 0.8 })`: one hard
  highlight says "shiny" where a gradient can't.

## Watch for

- **Muddy materials.** Nothing hides a dull brown here. Repaint it.
- **Torn shadow edges**, which this style shows more than any other: narrow the
  shadow box (`drawn.md`, Traps).

Places that go well: ice and swamp ([liquids.md](liquids.md)).
