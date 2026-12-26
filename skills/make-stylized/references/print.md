# Print

A woodblock print (ukiyo-e): few inks, contour waves, paper grain, one red sun.
Suits calm games, strategy, sailing and folklore. Read [drawn.md](drawn.md)
first: it has the module, the wiring and the tuning order that every drawn
style shares.

Copy into the project as `src/looks/print.ts`.

```ts
import type { Liquid, Style } from "../modules/stylize.ts";

const water: Liquid = {
  contours: { color: "#7fabc6", spacing: 0.16 },
  deep: "#123860",
  edge: { color: "#f7edd3", laps: 0.6, width: 0.12 },
  fade: 1.3,
  flow: 0.35,
  shallow: "#8fb7bd",
  sky: 0.1,
  steps: 0.4,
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
  liquid: water,
  shading: { bands: 2, shade: "#8390a8" },
  sky: {
    clouds: { amount: 0.4, color: "#fbeed2", shade: "#ecd3a4" },
    disc: { low: "#e2694a", rise: 12, size: 0.09, top: "#dc4a30" },
    horizon: "#f6e3bb",
    top: "#4d86a8",
  },
  sun: "#fff4de",
};
```

## Make it this game's

- **The inks are the style.** Every colour moves toward the nearest one, so a
  hue with no ink near it changes: a pink wall turns purple. For each main
  material add its lit colour, its shadow (colour × `shade`) and one step
  lighter, then sky, near-black and paper. 12–16 in all. Fewer reads as more
  printed.
- **`palette.mix: 0.7`** leaves a little of the true colour. At 1 it turns into
  a poster.
- **One red.** The sun disc has it; the hero needs it too, and nothing else.
- **Water is contour lines, not foam.** `contours.spacing` is how far apart the
  brush strokes are.

## Watch for

- **Low contrast by nature.** Check the hero and threats in a greyscale capture.
- **A strange stripe across the sea**: the ink halfway between the water and the
  horizon colour is missing.
