# Retro

The first PlayStation: 240 rows, wobbling vertices, near fog, dithered 15-bit
colour, no outline. Suits horror, nostalgia, driving and walking. Read
[drawn.md](drawn.md) first: it has the module, the wiring and the tuning order
that every drawn style shares.

Copy into the project as `src/looks/retro.ts`.

```ts
import type { Liquid, Style } from "../modules/stylize.ts";

const water: Liquid = {
  deep: "#1d4f6b",
  edge: { color: "#c9dadb", width: 0.06 },
  fade: 0.9,
  flow: 0.4,
  contours: { color: "#2f6b80", spacing: 0.7 },
  shallow: "#5f9c9c",
  sky: 0.4,
};

export const retro: Style = {
  finish: { levels: 31, rows: 240 },
  haze: [12, 55],
  liquid: water,
  shading: { bands: 16, shade: "#4a4668", snap: 240 },
  sky: { horizon: "#9aa3a8", top: "#5c6f8a" },
  sun: "#ffe9c9",
};
```

## Make it this game's

- **Fog is the mood.** `haze` starts at 12 metres and closes at 55. Set it from
  the distance the player must react at, and colour it with `sky.horizon`.
- **`shading.snap`** is the vertex wobble. Lower numbers wobble more. Leave it
  equal to `rows` to begin with.
- **`finish.levels: 31`** is 15-bit colour. Lower it for a harsher picture.
- **Models have to join in.** A smooth, dense model gives the trick away: use few
  triangles and small textures with `NearestFilter`.

## Watch for

- **Hard to aim in.** Pretty at a distance, but small targets lose their shape:
  check them at the distance the player shoots.
- **Shimmer when the camera drifts.** Snap a fixed-angle camera's position to
  whole drawn pixels, and avoid slow pans.

Places that go well: swamp ([liquids.md](liquids.md)).
