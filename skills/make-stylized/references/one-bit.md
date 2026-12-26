# One-bit

Two colours, with dither for everything between them. Suits horror, puzzles,
mystery and games with one strong idea. Read [drawn.md](drawn.md) first: it has
the module, the wiring and the tuning order that every drawn style shares.

Copy into the project as `src/looks/one-bit.ts`.

```ts
import type { Liquid, Style } from "../modules/stylize.ts";

const water: Liquid = {
  contours: { color: "#5a5a5a", spacing: 0.5 },
  deep: "#050505",
  edge: { color: "#ffffff", width: 0.1 },
  fade: 2,
  flow: 0.3,
  shallow: "#0a0a0a",
  sky: 0,
};

export const oneBit: Style = {
  finish: {
    outline: { color: "#000000", far: 60, fold: 0.8, onDark: "#ffffff", width: 1 },
    palette: { colors: ["#1b1a24", "#f2efdc"], dither: 0.7, mix: 1 },
    rows: 360,
  },
  haze: [30, 120],
  liquid: water,
  shading: { bands: 3, shade: "#000000", wash: { amount: 0.1, color: "#ffffff" } },
  sky: {
    disc: { low: "#ffffff", rise: 22, size: 0.07, top: "#ffffff" },
    horizon: "#000000",
    stars: 1,
    top: "#000000",
  },
  sun: "#ffffff",
};
```

## Make it this game's

- **Pick the two inks.** Off-white on a coloured near-black has a mood; pure
  black and white looks like a broken display.
- **Compose with value, because there is nothing else.** Give each group its own
  wash, so the hero is light, the floor is dark and the rest dithers between:

  ```ts
  frame.dress(hero, { wash: { amount: 0.85, color: "#ffffff" } });
  frame.dress(ground, { wash: { amount: 0.8, color: "#2c2c2c" } });
  frame.dress(scene);
  ```

- **`palette.dither`** is how much of the picture is pattern. Lower it when
  shapes dissolve.
- **`outline.onDark`** draws white lines over dark areas. Keep it: without it a
  dark thing on a dark floor is gone.

## Watch for

- **Colour-coded items stop working.** Keys, teams, health and rarity need
  shape, size or motion.
- **Effects.** Dither hides soft smoke: draw effects as solid shapes.
- **Shimmer when the camera drifts.** Snap a fixed-angle camera's position to
  whole drawn pixels, and avoid slow pans.
