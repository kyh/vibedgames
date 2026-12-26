# Liquids

Lava, ice, swamp and glowing water are places, not styles: each can be poured
into any drawn style. Every style file already has its own water, which
`frame.pour(geometry)` uses. For a place, copy the block below into the project
as `src/looks/liquids.ts` and pass one:

```ts
frame.pour(geometry, lava);
```

Realistic water is a mirror with caustics instead: passes 8 and 9 in
[realistic.md](realistic.md).

One net of moving cells makes all of them. On a pond floor it would be
sunlight. Lifted to the surface and cut hard it is foam, straightened it is a
neon grid, slowed and lit it is cracks in lava, stopped it is broken ice.

| Liquid      | What makes it                                           | Goes with                             |
| ----------- | ------------------------------------------------------- | ------------------------------------- |
| `lava`      | Glowing net through a dark cover, very slow             | Any. With `bloom` it lights the shore |
| `ice`       | `flow: 0`, thin cracks, a second set below, snow on top | cel, pixel                            |
| `swamp`     | Murky at once, cover in `pieces` for duckweed           | cel, print, retro                     |
| `glowWater` | Dark, with sparks and a lit shoreline                   | neon, or any night sky                |

```ts
import type { Liquid } from "../modules/stylize.ts";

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
```

- **Shoreline.** Foam appears where the liquid is shallower than `edge.width`.
  On a flat beach that is a wide white patch: make the ground slope more
  steeply under the waterline, or narrow the edge.
- **Scale.** `lines.cell` is in metres. Two to three times the hero's height
  reads as sea; under one reads as a puddle.
- **Danger reads as danger.** Water the player can swim in and lava that kills
  must differ in value and movement, not only in hue.
- **The far edge of lava or swamp cuts hard against the sky**: `sky.horizon`
  belongs to another place. Move it toward the liquid's own colour.
- A liquid doesn't move the player, rise in waves or mirror the scene. Rings
  and splashes are `make-vfx`, in the edge's colour so they join the same drawing.

Where the starting values come from: [credits.md](credits.md).
