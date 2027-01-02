# Low-poly

Shapes folded from few flat triangles, soft light, no lines, no textures. Suits
cosy games, exploration, racing, strategy, and small teams: it is the cheapest
style to make and to draw.

## What makes it

- **Tone**: one flat tone per triangle. The step from face to face is the drawing.
- **Shade**: a dusty violet, and faces in shadow still differ, because the sky
  lights the ones that point up.
- **Line**: none. Edges come from the change of tone.
- **Colour**: one plain colour per part, about eight for a scene, a little soft.
  Neighbouring triangles of ground may differ by a few percent.
- **Place**: a two-colour sky, wide haze, water as a sheet of folded triangles
  with one thin line of foam.
- **Assets**: models built from few triangles, with no texture. Ask a generator for
  a low face count, not only for "low poly" in the prompt.

## In three.js

Read [drawn.md](drawn.md) first: the module, the wiring and the tuning order that
every drawn style shares. Copy into the project as `src/looks/low-poly.ts`.

```ts
import type { Liquid, Style } from "../modules/stylize.ts";

const water: Liquid = {
  deep: "#2a86b8",
  edge: { color: "#eefaf6", width: 0.07 },
  facets: { size: 1.1, tilt: 0.7 },
  fade: 0.9,
  flow: 0.35,
  shallow: "#6fd0cf",
  sky: 0.6,
};

export const lowPoly: Style = {
  finish: {},
  haze: [30, 140],
  liquid: water,
  shading: { bands: 16, facets: true, fill: 0.6, shade: "#7d7fb8" },
  sky: { horizon: "#fbe3cf", top: "#7fb8e6" },
  sun: "#fff0dc",
};
```

`facets` flattens the light, not the model. On a smooth model it draws a disco
ball, so bring the triangle count down first:

- Built-in shapes: `IcosahedronGeometry(r, 1)` for trees and rocks,
  `ConeGeometry(r, h, 7)`, `CapsuleGeometry(r, l, 2, 7)`.
- Models: about 50–500 triangles for a prop and 500–1,500 for a hero.
  `vg asset inspect-model` counts them, `vg asset optimize --target-triangles` lowers
  them, and `ai-models` → `references/3d.md` names the generator that takes a
  face count.
- Ground: triangles as wide as the hero is tall, or wider.

Colour that is painted on corners blurs across a face. Give each triangle its own:

```ts
/** One colour per triangle, picked from the height of its middle. */
const paintFaces = (smooth: BufferGeometry, pick: (height: number) => Color) => {
  const faces = smooth.toNonIndexed();
  const at = faces.getAttribute("position");
  const colors = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i += 3) {
    const color = pick((at.getY(i) + at.getY(i + 1) + at.getY(i + 2)) / 3);
    for (let corner = 0; corner < 3; corner++) {
      color.toArray(colors, (i + corner) * 3);
    }
  }
  faces.setAttribute("color", new BufferAttribute(colors, 3));
  return faces; // with vertexColors: true on the material
};
```

## In 2D (Phaser 4)

Draw each round thing as triangles that meet at one raised point, and let the way
each one faces pick its tone. Bake to a texture (`vector-art` has the drawing
craft). Boxes and walls need only a lit side and a shaded side.

```ts
type Point = readonly [number, number];
/** A shape as triangles that meet at one raised point, each a flat tone by the way it faces. */
const facets = (
  ctx: CanvasRenderingContext2D,
  outline: readonly Point[],
  peak: Point,
  [shade, lit]: readonly [string, string],
  toSun: Point,
) => {
  const from = Phaser.Display.Color.HexStringToColor(shade);
  const to = Phaser.Display.Color.HexStringToColor(lit);
  const sun = Math.hypot(...toSun);
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    const x = (a[0] + b[0]) / 2 - peak[0];
    const y = (a[1] + b[1]) / 2 - peak[1];
    const facing = (x * toSun[0] + y * toSun[1]) / (Math.hypot(x, y) * sun || 1);
    const tone = Phaser.Display.Color.Interpolate.ColorWithColor(from, to, 100, 50 + 50 * facing);
    ctx.fillStyle = ctx.strokeStyle = `rgb(${tone.r}, ${tone.g}, ${tone.b})`;
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.lineTo(...peak);
    ctx.closePath();
    ctx.fill();
    ctx.stroke(); // closes the hairline between neighbours
  });
};
```

`shade` is the colour × the dusty violet, never the violet mixed in, which turns
grey. Put `peak` a little toward the sun from the middle.

## Make it this game's

- **Silhouettes do the work.** With no line and no texture, a thing is known by its
  outline alone. Exaggerate: fat trunks, big heads, one odd angle per object.
- **Pick the hour.** The preset is a peach morning. `sky`, `sun` and `shade` change
  together: cold blue shade under a yellow sun for noon, plum under orange for dusk.
- **`fill`** is how much the shadow side still shows its folds. Raise it when the
  shaded half of a model goes flat, lower it for harder light.
- **`water.facets`**: `size` in metres, `tilt` for how rough the sea is.

## Watch for

- **Everything has the same amount of detail.** Spend triangles where the player
  looks: hands, faces and vehicles more, hills and trees fewer.
- **Mixed density.** One smooth model among faceted ones looks unfinished.
- **`shine` lights a whole triangle.** Keep it near 0.3 on metal and wet things.
- **The hero is lost** on ground of the same value. There is no ink to save them:
  change their value, or use `rim`.
- **Ragged shadows on small faces**: narrow the shadow box (`drawn.md`, Traps), or
  leave `receiveShadow` off small characters.

Places that go well: ice and lava ([liquids.md](liquids.md)).
