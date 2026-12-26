---
name: make-stylized
description: 'Give a 3D game a drawn or graphic look, whole scene at once: cel-shaded or toon, comic with ink and print dots, woodblock print (ukiyo-e), pixelated 3D, synthwave neon, 1-bit dither, PS1 retro, plus stylized water, lava, ice, swamp and glowing water. Use when the person asks to make it cel-shaded, anime, cartoon, comic, neon, low-res or "like" a stylised game, or names no look but wants the game to stop looking like default three.js.'
---

# Make it stylized

A style is not a filter on top. It is the same few decisions made for every
pixel: how many tones light has, what colour shadow is, where lines go, what
the sky and the water do, and how the finished picture is printed. Here those
decisions are one list of settings, and the shaders that read it never change.
A new look is a new list.

This skill owns that sequence, the looks and their code, for 3D games in
three.js. The rest has owners: what the frame should look like and the
pass/fail statements, `look`; realism, `make-realistic`; 2D and sprite pixel
art, `pixel-look`; explosions, trails and splashes, `vfx`; the HUD, `game-ui`.

## 1. Pick the look

If the person named one, use it. If not, pick from what the game is, say which
and why, and show it: it takes one word to change.

| Look     | Reads as                                               | Suits                                     | Watch for                                                            |
| -------- | ------------------------------------------------------ | ----------------------------------------- | -------------------------------------------------------------------- |
| `cel`    | Two flat tones, thin ink, foam drawn on the water      | Adventure, platformers, anything bright   | The default choice. Give it the game's own colours or it looks stock |
| `comic`  | Thick ink, shadows made of dots, banded sunset         | Brawlers, shooters, superheroes           | Dots stay on the screen while things move, so keep them small        |
| `print`  | Woodblock: few inks, contour waves, paper grain        | Calm, strategy, sailing, folklore         | Low contrast by nature. The hero needs the one red                   |
| `pixel`  | 3D drawn at 216 rows in 32 colours                     | Retro action, top-down, dioramas          | Needs a palette made from this game (§3)                             |
| `neon`   | Dark bodies, bright edges, grid ground, striped sun    | Racing, rhythm, arcade, score attack      | Bodies all go dark, so edge colour is all that tells things apart    |
| `oneBit` | Two colours, dither for the middle                     | Horror, puzzles, mystery, one strong idea | Colour-coded items stop working. Use shape                           |
| `retro`  | 240 rows, wobbling vertices, near fog, dithered 15-bit | Horror, nostalgia, driving, walking       | Pretty at a distance, hard to aim in: check small targets            |

**Lava, ice, swamp and glowing water are places, not looks.** Each is a liquid
that can be poured into any look above (§4).

Can't decide between two? Wire `?look=` to the name as in §2, capture the same
frame in both, and let the person choose from pictures.

## 2. Put it in

Copy `modules/stylize.md` into the project as `src/modules/stylize.ts` and
`modules/looks.md` as `src/modules/looks.ts`. They need three.js r187 (what
they were tested on), `WebGLRenderer`, a `PerspectiveCamera` and one
`DirectionalLight` as the sun. On `WebGPURenderer` the injected GLSL never
runs.

```ts
import { Mesh, PlaneGeometry } from "three";
import * as looks from "./modules/looks.ts";
import { applyStyle } from "./modules/stylize.ts";

// Hard tones need a sharp shadow: fit its box to what the player sees, no wider.
sun.castShadow = true; // and castShadow / receiveShadow on the meshes
Object.assign(sun.shadow.camera, { bottom: -20, far: 80, left: -20, near: 1, right: 20, top: 20 });
sun.shadow.camera.updateProjectionMatrix();

// after the scene is built, in place of tone mapping, sky, fog and post passes
const frame = applyStyle(renderer, scene, camera, sun, looks.cel);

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

For a new level, a restart or a change of look, call `frame.dispose()` before
the next `applyStyle`, then `dress` and `pour` again. It gives materials their
own shading back.

**What doesn't carry over**, silently: baked light and AO maps, `transmission`
glass (it turns opaque), a second scene or camera drawn on top (a first-person
weapon: put it in the main scene), and a logarithmic or reversed depth buffer,
which breaks the lines and shorelines.

For `neon`, give the ground its grid before dressing the scene:
`frame.dress(ground, { grid: { color: "#7a2bd0", glow: 1.4, size: 1 } })`.

## 3. Make it this game's look

Straight from the box every game in a look has the same face. Do these in
order, on a capture from the player's camera, and stop when it reads.

1. **Colours of things.** Tones show a material's exact colour, with no film
   curve to flatter it. Muddy browns and mid greys that passed under PBR now
   look like mistakes. Repaint the ten biggest surfaces from one palette.
2. **Colour of shadow.** `shading.shade` multiplies each colour. Keep it off
   grey: blue-violet for day, teal for night, wine for heat. It is the single
   strongest setting in the list.
3. **The palette**, for `pixel` and `print`. Every colour snaps to the nearest
   ink, so a pink wall in a palette with no pink turns purple. Replace the
   list: for each main material its lit colour, its shadow (colour × shade)
   and one step lighter, then sky, near-black and near-white, and the water
   halfway to the horizon colour. A missing one shows as green skin or a
   strange stripe across the sea. 12–32 in all.
4. **Lines.** `outline.width` is in pixels at 1080p: 1–2 reads as drawn, 3–4 as
   comic. Raise `fold` until only shapes that matter have lines; lower `far` if
   the distance turns into scribble. Line colour is a very dark version of the
   shadow, rarely black.
5. **Sky and haze.** `sky.horizon` is also the haze and what water shows at a
   low angle, so change it first. `haze` starts past the last thing the player
   must read.
6. **Light.** One sun, 30–60° up and to the side, so both tones land on every
   object. Straight overhead or behind the camera gives one tone and no form.
7. **Pixel size.** `rows` is the picture's height. The hero should be 24–48
   rows tall in play; if not, move the camera or raise `rows`.

Then write the final list to `art/LOOK.md` (`look` §1).

**Make a new look** by copying the nearest one in `looks.ts` and changing the
list. Change what the light does and what the finish does together: a comic
line over smooth shading, or flat tones with film grain, reads as a filter.

## 4. Liquids

`frame.pour(geometry)` uses the look's own water. Pass another to change the
place: `frame.pour(geometry, looks.lava)`.

One net of moving cells makes all of them. On a pond floor it would be
sunlight. Lifted to the surface and cut hard it is foam, straightened it is a
neon grid, slowed and lit it is cracks in lava, stopped it is broken ice.

| Liquid      | What makes it                                            | Goes with                             |
| ----------- | -------------------------------------------------------- | ------------------------------------- |
| `toonWater` | White net with gaps, a darker one below, drawn shoreline | `cel`, `comic`, `pixel`               |
| `inkWater`  | Contour stripes, no net                                  | `print`                               |
| `neonWater` | Net with `jitter: 0` and glow                            | `neon`                                |
| `lava`      | Glowing net through a dark cover, very slow              | Any. With `bloom` it lights the shore |
| `ice`       | `flow: 0`, thin cracks, a second set below, snow on top  | `cel`, `pixel`                        |
| `swamp`     | Murky at once, cover in `pieces` for duckweed            | `cel`, `print`, `retro`               |
| `glowWater` | Dark, with sparks and a lit shoreline                    | `neon`, or any night sky              |

- **Shoreline.** Foam appears where the liquid is shallower than `edge.width`.
  On a flat beach that is a wide white patch: make the ground slope more
  steeply under the waterline, or narrow the edge.
- **Scale.** `lines.cell` is in metres. Two to three times the hero's height
  reads as sea; under one reads as a puddle.
- **Danger reads as danger.** Water the player can swim in and lava that kills
  must differ in value and movement, not only in hue.
- A liquid doesn't move the player, rise in waves or mirror the scene. Rings
  and splashes are `vfx`, in the edge's colour so they join the same drawing.

## 5. Keep the game playable

- **The hero is the easiest thing to find.** Squint at the capture. If not:
  give the hero the one colour nothing else has, `rim: 0.5`, or a calmer
  floor. In `neon` and `oneBit` colour can't do it, so change the value of each
  with its own wash: `dress(hero, { wash: { amount: 0.85, color: "#ffffff" } })`
  and `dress(ground, { wash: { amount: 0.8, color: "#2c2c2c" } })`.
- **Threats, pickups and exits still tell apart** in play, moving, at the
  distance the player reacts. `neon` and `oneBit` remove colour coding: go back
  to shape, size and motion.
- **Nothing important is one tone from its background.**
- **The HUD is outside the frame** and stays sharp. Restyle it to match
  (`game-ui`): a soft rounded PBR-era panel over a 1-bit game is the giveaway.
- **Flashes and hit effects** use the look's own white and ink. Dithered looks
  hide soft smoke: draw effects as solid shapes.

## 6. Pay for it

The full-size looks cost 4× multisampling and three full-screen passes, plus
bloom in `neon`. A liquid adds a
second draw of everything `dress` touched, for its depth. `pixel`, `oneBit`
and `retro` shade far fewer pixels, which buys some of it back.
Measure on the weakest device. When over budget, give up in this order:

1. Pixel ratio: cap at 1.5, then 1.
2. Multisampling: `applyStyle(…, look, { samples: 0 })`. A cheaper edge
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
  usually don't write it. Make them opaque in a drawn look, or set
  `depthWrite: true`.
- **The far edge of lava or swamp cuts hard against the sky**: `sky.horizon`
  belongs to another place. Move it toward the liquid's own colour.
- **An object kept its old shading**: it spawned after `dress(scene)`, or it is
  a custom shader.
- **Everything is washed out or too dark**: a tone curve or a colour pass is
  still running after `frame.render`. The style replaces them.
- **Photo textures look noisy in flat tones**: `dress(thing, { flatten: 4 })`
  melts them to broad colour. Texture atlases bleed between tiles, so repaint
  those instead.
- **Low-res looks shimmer when the camera drifts.** Snap a fixed-angle camera's
  position to whole drawn pixels, and avoid slow pans.
- **`dress` every light that spawns later**, muzzle flashes included, when there
  is a liquid. Otherwise three looks up every shader again each frame.
- **`dress` runs after existing `onBeforeCompile` code**, so wind and dissolve
  keep working if they use other shader chunks. Look at one before trusting it.

## Done means

- [ ] The same three frames before and after, from the player's camera.
- [ ] Shade, palette and sky are this game's own, not the preset's.
- [ ] Hero, threats and pickups found in under a second in a still capture.
- [ ] Ten seconds of recorded motion: no crawling lines, torn shadows or
      shimmer.
- [ ] Everything that can spawn has been seen on screen in the new look.
- [ ] HUD and effects belong to the same drawing.
- [ ] Frame time measured on the weakest device.
- [ ] The final list in `art/LOOK.md`, then `game-review`.

Where the liquid settings come from: [references/credits.md](references/credits.md).
