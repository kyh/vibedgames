# Light in a 2D game

The decisions are in the skill (§6). This file is how to carry them out in
Phaser 4, plus the numbers that keep light from breaking a pixel picture.

## Phaser 4 lights (WebGL only)

```ts
// game config: a fixed light budget, and optional self-shadow for every lit object
const config = { type: Phaser.WEBGL, pixelArt: true, render: { maxLights: 12, selfShadow: false } }; // maxLights defaults to 10

// preload: a texture and its normal map share one key (spritesheets take `normalMap` too)
this.load.image({ key: "wall", url: "wall.png", normalMap: "wall_n.png" });
this.load.spritesheet({
  key: "hero",
  url: "hero.png",
  normalMap: "hero_n.png",
  frameConfig: { frameWidth: 32, frameHeight: 32 },
});

// create
this.lights.enable().setAmbientColor(0x1c1a26); // the fill: low, near neutral
const lamp = this.lights.addLight(x, y, 96, 0xffc98a, 1.2); // x, y, radius, colour, intensity, z (default radius × 0.1)
wall.setLighting(true); // per object; breaks batching, so only what needs it
hero.setLighting(true).setSelfShadow(true, 0.5); // contact shadow from the normal map
```

- **Lighting breaks sprite batching.** Turn it on for the objects light must
  model (the play plane, its actors, its props), not for every far layer.
- **Point lights and cone lights (`addConeLight`, 4.2+) only.** There is no
  directional key. A sun is the ambient colour plus the key painted into the
  art, or one very large, high-`z` light off screen. Set `z` from how low the
  light sits: low `z` rakes across relief, high `z` lights flat.
- **`maxLights` is a hard budget.** Past it, the lights farthest from the
  camera centre are dropped, so the key lamp can vanish when a fill is added.
  Count every visible thing that looks like it emits light on day one and
  merge strings of small lamps into a few lights.
- **No normal map, no modelling.** Without one, a lit object only gets
  distance falloff. That is enough for lamp pools on flat ground; a wall,
  cliff or figure needs a normal map to show a lit side and a shade side.
  For generated art, derive one from the unlit sprite with the endpoint
  `model-catalog` names under "Normal, depth and PBR maps"
  (`references/image-to-image.md`). Snap the result to the same grid and
  check it under a light swept across the sprite before trusting it: if
  the lit side comes out upside down, invert the green channel. Small
  rotating parts look better with a flat normal.
- Lights live in the scene root, never in a container. Canvas mode ignores
  all of this.

## Computed light needs unlit art

- **Albedo is the material at mid-tone, unlit.** Bodies sit on a middle step
  of their ramp (luma about 0.22–0.40); no painted top light, no painted
  under-shadow, no painted glow round a lamp. Painted shade gets lit twice and
  ignores every lamp. Measured: a scene with light painted into its art had
  tops to undersides of 1.4 : 1 and a lamp changed 2.7 % of the frame; with
  mid-tone art and engine light it reached 4 : 1 and a lamp changed 73–84 % of
  a room.
- **Check it with lights off and ambient white.** The frame should look like
  flat material swatches. Then with ambient black and one light: the light
  alone should show the structure (pools, the lit side of every big mass).
- Mixing painted-light sprites with computed light is the usual "pasted-in"
  tell. Pick one per layer; the play plane is where it matters.

## Ratios and moods

| mood           | fill (ambient)                   | key                                     | notes                                                     |
| -------------- | -------------------------------- | --------------------------------------- | --------------------------------------------------------- |
| noon, open     | 0.15–0.28                        | strong, from above                      | hard cast shadows; light haze                             |
| golden hour    | low, cool                        | warm, low, long shadows                 | the warm/cool split carries it                            |
| interior lamps | 0.07–0.12 of white, near neutral | lamps 1.0–1.6, radius 2–4× their source | sun-to-shadow about 1.7–2 : 1 on mid-tone art             |
| night, cave    | 0.05–0.12                        | one or two pools                        | darkness with pools; three dark tones in order (skill §4) |

- **Contrast from the ratio, not dark paint.** Ambient 0.25 with a key of
  1.15 measured a flat 1.2–1.4 : 1.
- **Shadows are not black.** Keep the floor of a cast shadow a step or two
  above the palette's ink.
- **Lit surfaces stop below the emitters.** Cap how bright lit non-emissive
  pixels get (lower the intensity or the ambient) so a lit wall never reaches
  the flame's hottest colour.
- **Saturated lamp colours flatten everything they touch.** A deep orange has
  one palette entry and everything it lights snaps to it ("flat salmon"). Use
  a lighter tint and let each material move along its own ramp.

## Light that stays fixed to its layer

Behind the play plane every light, haze, glow and dither term is a function of
the pixel's own layer position. A background layer may only translate at its
parallax and be covered by nearer layers, and it must still look lit.

**Why:** when the camera pans, screen-space light slides over the layers at
the wrong rate. Patches wobble, beams crawl over hills, colour bands swim.
Measured on a screen-space version: 9–87 % of background pixels re-formed per
pan. The opposite fix, no light behind at all, reads as flat cardboard.

**How, in Phaser:**

- Bake background light into the background art (its own painted key, glows
  as part of the texture) or into a `RenderTexture` drawn once per scene, and
  give that layer the same `scrollFactor` as the art it lights.
- Don't put `setLighting(true)` on parallax layers whose lights move with the
  play plane; a light at world position x lights a layer scrolling at 0.3 in
  the wrong place, and the pool slides as you walk.
- Dither and noise patterns are anchored to the layer they belong to, never to
  the screen.
- What may move over the background: particles, weather and bloom halos.
  Things may move _in time_ on a background plane (a drifting cloud shadow, a
  swaying tree line) when they live in that layer's own pixels.
- Every background layer has a scroll factor below 1, even with a locked
  camera; at exactly 1 it joins the play plane.

**Check:** pan the camera 8 px and 64 px and diff the background against the
pan: only translation at the layer's parallax is allowed. Run it with lamps
off and on.

## Flicker, flashes and time of day

- **Flicker the shape, not the light.** Animate the flame's pixels; keep its
  light within ±5 %, or step it a few times a second (no more than ±10 %).
  Measured: ±10 % smooth flicker on one lamp raised the pixels changing per
  frame from 0.20 % to 0.68 %; four flickering lamps on a big wall changed
  5.6 % of the frame every frame. That reads as boil.
- **A flash is the source's pixels, not the room's light.** A short bright
  sprite plus a steady light; an intensity spike on a big light pumps every
  lit surface.
- **A thing that carries a light takes it along**: move the light with the
  object each frame (`lamp.setPosition(...)`), anchored at the emitter.
- **A day cycle** changes ambient colour, key tint and which emitters are on,
  in steps. One darkening rectangle over everything is not a time change: the
  sky, windows and haze have to change too.

## Bloom and glow

- **Glow is bloom of the emitter's own pixels**, small: a correct halo lifts
  its surroundings by about 0.02–0.03 luma over 2–3 px. Never draw halo
  discs or rings; on far layers they slide, on the play plane they read as
  soap bubbles.
- **Bloom threshold above every lit wall.** Only emitters, sparks and glints
  should cross it.
- **Small emitters in front of flat planes still make a disc** one palette
  step bright. Put them against textured surfaces, where the step breaks up.
- **Tiny far emitters stay dim** (a far window, a star): bright ones bloom
  into discs many times their size.
