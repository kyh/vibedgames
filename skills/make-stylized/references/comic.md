# Comic

Thick ink, shadows made of print dots, a banded sunset. Suits brawlers,
shooters and superheroes. Read [drawn.md](drawn.md) first: it has the module,
the wiring and the tuning order that every drawn style shares.

Copy into the project as `src/looks/comic.ts`.

```ts
import type { Liquid, Style } from "../modules/stylize.ts";

const water: Liquid = {
  deep: "#0d5fae",
  edge: { color: "#ffffff", width: 0.12 },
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

export const comic: Style = {
  finish: {
    outline: { color: "#0d0b14", far: 70, fold: 0.9, width: 3.2 },
    paper: 0.25,
  },
  haze: [45, 170],
  liquid: water,
  shading: { bands: 2, dots: 14, shade: "#5a4a9c" },
  sky: {
    clouds: { amount: 0.5, color: "#fff7e0", shade: "#f7c9a0" },
    horizon: "#ffd98a",
    steps: 5,
    top: "#f0564a",
  },
  sun: "#fff6e0",
};
```

## Make it this game's

- **`shading.dots` is the print screen**, 14 pixels apart at 1080p. The dots
  stay on the screen while things move under them, so keep them small: large
  ones look like a dirty window.
- **`outline.width` 3–4** is what separates it from cel. Raise `fold` until only
  the shapes that matter carry ink.
- **`sky.steps`** cuts the sky into flat bands. The two sky colours set the mood
  of the whole page, so pick them for this game's hour.
- Hits and explosions are solid shapes with an ink edge, not soft smoke (`vfx`).

## Watch for

- **Busy ground.** Dots, ink and a detailed texture together turn to noise.
  Melt the texture with `dress(ground, { flatten: 4 })`.
- **Far scribble**: lower `outline.far`.
