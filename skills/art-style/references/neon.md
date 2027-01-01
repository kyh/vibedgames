# Neon

Synthwave: dark bodies, bright edges, a grid ground, a striped sun. Suits
racing, rhythm, arcade and score attack.

## What makes it

- **Tone**: bodies sink to near-black violet. Light lives on the edges.
- **Line**: about 2 px at 1080p, and each edge takes the hue of its own object,
  at full brightness.
- **Colour**: two neon hues and one accent on a dark ground.
- **Place**: a glowing grid floor, stars, a large low sun with stripes cut out.
- **Finish**: a light bloom, from the edges only.
- **Assets**: bright flat colours and clear silhouettes. Texture disappears.

## In three.js

Read [drawn.md](drawn.md) first: the module, the wiring and the tuning order that
every drawn style shares. Copy into the project as `src/looks/neon.ts`.

```ts
import type { Liquid, Style } from "../modules/stylize.ts";

const water: Liquid = {
  deep: "#0a0322",
  edge: { color: "#19e8ff", glow: 1.6, width: 0.07 },
  fade: 2,
  flow: 0.4,
  lines: { bend: 0, cell: 2, color: "#ff1fc0", gaps: 0, glow: 2.2, jitter: 0, width: 0.03 },
  shallow: "#1a0640",
  sky: 0.5,
};

export const neon: Style = {
  finish: {
    bloom: { radius: 0.6, strength: 0.5 },
    outline: { color: "#19e8ff", far: 90, fold: 0.6, own: 0.8, width: 2 },
  },
  haze: [30, 130],
  liquid: water,
  shading: { bands: 3, shade: "#2a1260", wash: { amount: 0.86, color: "#140738" } },
  sky: {
    disc: { low: "#ff1f7a", rise: 9, size: 0.2, stripes: true, top: "#ffd83d" },
    horizon: "#6b1670",
    stars: 0.8,
    top: "#080220",
  },
  sun: "#ff9df0",
};
```

Give the ground its grid before dressing the scene, because a material keeps the
first style it is given:

```ts
frame.dress(ground, { grid: { color: "#7a2bd0", glow: 1.4, size: 1 } }); // size in metres
frame.dress(scene);
```

## In 2D (Phaser 4)

Fill each shape with a near-black violet, stroke it in its own bright hue, and let
the camera add the glow:

```ts
Phaser.Actions.AddEffectBloom(this.cameras.main, {
  blendAmount: 0.8,
  blurRadius: 3,
  threshold: 0.6, // only the strokes pass it
});
```

If a fill glows, it is too bright: darken the fill before raising the threshold.

## Make it this game's

- **Two hues and one accent.** The preset's cyan, magenta and yellow sun are
  every synthwave poster. Pick the pair for this game, then use the third only
  for what the player must reach or avoid.
- **`outline.own: 0.8`** colours an edge from the thing itself, so repaint
  materials bright: the body goes dark, and the edge is what the player sees.
- **`shading.wash`** is what makes bodies dark. Lower `amount` when shapes get
  lost.
- **Bloom is seasoning.** If the edges look soft, lower `bloom.strength` before
  touching the lines.

## Watch for

- **Everything reads the same.** Edge colour is all that tells things apart. Go
  back to shape, size and motion for enemies, pickups and exits, or lift the
  hero with their own wash:
  `dress(hero, { wash: { amount: 0.85, color: "#ffffff" } })`.
- **Bloom costs passes** the other styles don't pay for. When to drop it:
  `drawn.md`, Pay for it.

Places that go well: glowing water and lava ([liquids.md](liquids.md)).
