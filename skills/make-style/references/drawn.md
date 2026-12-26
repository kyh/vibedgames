# Drawn styles in three.js: the shared part

Cel, low-poly, comic, print, pixel, neon, one-bit and retro are one module and
eight lists of settings. The shaders that read a list never change: a new style is a new
list. This file is the wiring, the order to tune in, the cost and the traps. The
list, and what is particular to a style, is in that style's own file.

## 1. Put it in

Copy [stylize.md](../modules/stylize.md) into the project as
`src/modules/stylize.ts`, and the settings from the style's file as
`src/looks/<style>.ts`. They need three.js r187 (what they were tested on),
`WebGLRenderer`, a `PerspectiveCamera` and one `DirectionalLight` as the sun. On
`WebGPURenderer` the injected GLSL never runs: build the same steps from the
style's **What makes it** list with TSL nodes.

In React Three Fiber, take `gl`, `scene` and `camera` from `useThree`, set `flat` on
the `Canvas`, and call `frame.render` in `useFrame(callback, 1)`: a priority above 0
hands you the drawing.

```ts
import { PlaneGeometry } from "three";
import { cel } from "./looks/cel.ts";
import { applyStyle } from "./modules/stylize.ts";

// Hard tones need a sharp shadow: fit its box to what the player sees, no wider.
sun.castShadow = true; // and castShadow / receiveShadow on the meshes
Object.assign(sun.shadow.camera, { bottom: -20, far: 80, left: -20, near: 1, right: 20, top: 20 });
sun.shadow.camera.updateProjectionMatrix();

// after the scene is built, in place of tone mapping, sky, fog and post passes
const frame = applyStyle(renderer, scene, camera, sun, cel);

// Heroes and glossy things first: a material keeps the first style it is given.
frame.dress(sword, { shine: 0.8 });
frame.dress(hero, { rim: 0.5 });
frame.dress(scene);

// Water, if the place has any. Remove the old plane.
const sea = frame.pour(new PlaneGeometry(400, 400));
sea.rotation.x = -Math.PI / 2;
scene.add(sea);

// whatever spawns later
frame.dress(enemy);

// each frame, in place of renderer.render(scene, camera)
frame.render(seconds);

// on resize, after renderer.setSize
frame.setSize(innerWidth, innerHeight);
```

`dress` patches stock lit materials (`Standard`, `Physical`, `Lambert`,
`Phong`, `Toon`) and keeps their colour, map, skinning, instancing and
shadows. `MeshBasicMaterial`, sprites and custom shaders pass through as they
are: they were already flat, so check their colours against the new ones.
Ambient, hemisphere and environment light no longer show. `shading.shade`
fills the shadows now, so there is one place to set them.

For a new level, a restart or a change of style, call `frame.dispose()` before
the next `applyStyle`, then `dress` and `pour` again. It gives materials their
own shading back.

**What doesn't carry over**, silently: baked light and AO maps, `transmission`
glass (it turns opaque), a second scene or camera drawn on top (a first-person
weapon: put it in the main scene), and a logarithmic or reversed depth buffer,
which breaks the lines and shorelines.

## 2. Make it this game's

Straight from the box every game in a style has the same face. Do these in
order, on a capture from the player's camera, and stop when it reads.

1. **Colours of things.** Tones show a material's exact colour, with no film
   curve to flatter it. Muddy browns and mid greys that passed under PBR now
   look like mistakes. Repaint the ten biggest surfaces from one palette.
2. **Colour of shadow.** `shading.shade` multiplies each colour. Keep it off
   grey: blue-violet for day, teal for night, wine for heat. It is the single
   strongest setting in the list.
3. **The palette**, in pixel and print: their files say how to build it. Every
   colour snaps to the nearest entry, so it has to come from this game.
4. **Lines.** `outline.width` is in pixels at 1080p: 1–2 reads as drawn, 3–4 as
   comic. Raise `fold` until only shapes that matter have lines; lower `far` if
   the distance turns into scribble. Line colour is a very dark version of the
   shadow, rarely black.
5. **Sky and haze.** `sky.horizon` is also the haze and what water shows at a
   low angle, so change it first. `haze` starts past the last thing the player
   must read.
6. **Light.** One sun, 30–60° up and to the side, so both tones land on every
   object. Straight overhead or behind the camera gives one tone and no form.
7. **Pixel size**, in pixel, one-bit and retro. `rows` is the picture's height.
   The hero should be 24–48 rows tall in play; if not, move the camera or raise
   `rows`.

**Make a new style** by copying the nearest file's settings and changing them.
Change what the light does and what the finish does together: a comic line over
smooth shading, or flat tones with film grain, reads as a filter.

## 3. Readability in flat tones

- **The hero is lost**: give them the one colour nothing else has, `rim: 0.5`, or
  a calmer floor. In neon and one-bit colour can't do it, so change the value of
  each with its own `wash`.
- **Flashes and hit effects** use the style's own white and ink. Dithered styles
  hide soft smoke: draw effects as solid shapes.

## 4. Pay for it

The full-size styles cost 4× multisampling and three full-screen passes, plus
bloom in neon. A liquid adds a second draw of everything `dress` touched, for its
depth. Pixel, one-bit and retro shade far fewer pixels, which buys some of it
back.
Measure on the weakest device. When over budget, give up in this order:

1. Pixel ratio: cap at 1.5, then 1.
2. Multisampling: `applyStyle(…, cel, { samples: 0 })`. A cheaper edge
   smoothing pass stays on.
3. Shoreline draw: `object.layers.disable(SHORE)` on everything far from the
   liquid.
4. Bloom.
5. Shadow map 1024, with a narrower shadow box to match.

## Traps

- **Shadow edges look torn, or stripes cover lit faces.** Hard tones show every
  texel of the shadow map. Narrow `sun.shadow.camera` further, before
  `applyStyle`, which sizes the bias from it.
- **Lines show through glass.** Lines come from depth, and see-through things
  usually don't write it. Make them opaque, or set
  `depthWrite: true`.
- **An object kept its old shading**: it spawned after `dress(scene)`, or it is
  a custom shader.
- **Something else changed with the hero**: they share a material. Clone it
  before giving the hero their own `shine`, `rim` or `wash`.
- **Everything is washed out or too dark**: a tone curve or a colour pass is
  still running after `frame.render`. The style replaces them.
- **Photo textures look noisy in flat tones**: `dress(thing, { flatten: 4 })`
  melts them to broad colour. Texture atlases bleed between tiles, so repaint
  those instead.
- **`dress` every light that spawns later**, muzzle flashes included, when there
  is a liquid. Otherwise three looks up every shader again each frame.
- **`dress` runs after existing `onBeforeCompile` code**, so wind and dissolve
  keep working if they use other shader chunks. Look at one before trusting it.
