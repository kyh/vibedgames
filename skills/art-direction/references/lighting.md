# Lighting a 3D game

The goal is a place that reads, with characters that never turn into
silhouettes. API details (shadow maps, acne, bias) are in `threejs` →
`references/graphics-recipes.md`.

## Characters first

- **No character is a silhouette.** Every character, creature and held item
  shows form and colour against every background it appears on. Add a rim or
  back light relative to the camera before making the key light prettier.
- **A rim light is behind, not beside.** About 150° round from the camera and a
  little above draws a thin line; at 120° it only fills the shaded side. It takes
  2–4× the key's intensity, in the sky's colour. In three.js a light hits
  everything (`layers` don't limit it to one object), so at that strength it
  also washes the floor towards the camera. Use a real one in cutscenes, menus
  and dark scenes, and in play the rim on the material, 0.2–0.4, which touches
  only the character (`threejs` → `references/graphics-recipes.md`, "Fresnel rim glow";
  in the realistic style, `rim` in `art-style` → `modules/realism.md`).
- **Light about the line to the eye.** Under a wide lens a figure at the frame
  edge must show a lit side and a shade side just like one at the centre. A
  key that only works from the default camera angle fails at the edges.
- **Shadow is darker than light, and a different temperature.** Shaded faces
  of a material are clearly darker than lit faces, warm against cool.

## Budget the lights on day one

- Count every visible thing that looks like it emits light, and measure how
  many real lights the renderer can afford (including what adaptive quality
  does to that number) **before** anyone tunes.
- **One shadow-casting key.** One directional light casts the world's
  shadows (cascaded shadow maps via `SunLight` or `CSM` only for big outdoor
  views), with contact shadows or a blob under each character where the map
  is too coarse to ground them. Its shadow camera covers the play area around the player only, and
  follows the player in texel-sized steps so shadow edges don't crawl as they
  walk.
- **A fixed pool of real lights.** The number of point/spot lights never
  changes during play (adding or removing lights recompiles shaders mid-game).
  Keep N lights in the scene and move them to the lamps that matter most near
  the camera, fading intensity rather than swapping. Size each by how far it must
  reach, the sun's intensity × metres² (`threejs` → "Lighting").
- **Emissive is not a light.** Anything that looks like it lights its
  surroundings does, through a pool light or baked light. Otherwise it reads
  as a sticker.

## Exposure

- **Expose each map from a meter.** Pick written targets per map: share of
  blown pixels (≤ 1%), share of crushed pixels, mean luminance of the play
  area. Read them from a capture of the player's camera; adjust the light,
  then exposure.
- **Darkness is reached with light, not exposure.** A dark scene is made by
  removing light, not by turning the camera down. Keep the population (enemies,
  pickups) visible in it, measured with them present.
- **Auto-exposure, if any, meters what is lit** and adapts slowly, so a lit
  subject never burns white, unlit space can fall to black, and a muzzle
  flash never strobes the whole frame.
- **One owner for exposure**, and each screen (arena, menu, results) has its
  own rig. A menu's lights never leak into play.

## Indirect light and reflections

- **Bounce is real.** A sunlit floor warms the wall beside it; a corridor is
  darker than a courtyard. Use baked lightmaps, light probes
  (`LightProbeGenerator`, irradiance volumes) or AO, not a brighter ambient.
- **A room lit by one sun, on WebGL** (`LightProbeGridWebGL`, three.js r187).
  A grid of 6 × 4 × 6 probes with two bounces took 0.3 s to bake without a
  graphics card, and turned a black corner into one lit by the red wall beside it:

  ```ts
  import { LightProbeGridWebGL } from "three/addons/lighting/LightProbeGridWebGL.js";

  // Half a metre past every wall, floor and ceiling: a surface outside the grid gets nothing.
  const probes = new LightProbeGridWebGL(width + 1, height + 1, depth + 1, 6, 4, 6);

  probes.position.copy(middleOfRoom);
  scene.add(probes);
  // Once, with the lights in place and before anything that moves is added.
  probes.bake(renderer, scene, { bounces: 2, cubemapSize: 16, far: 30, near: 0.05 });
  ```

  One probe every 1.5–2 m is enough. Take out the ambient or hemisphere light
  that stood in for the bounce. Bake during loading, and again when a wall goes.
  In real time on WebGPU: `art-style` → `modules/webgpu-frame.md`, tier `high`.

- **A level made from a grid** (maze, tiles, blocks) can have its floor darkened along
  every wall from the map itself, in one draw and with no shadow pass, so phones get it
  too: `threejs` → `references/graphics-recipes.md`, "Floor shade from a grid map".
- **Reflections show something real**: an environment map from the sky or a
  probe of the place (`PMREMGenerator`), never a default studio HDR in a cave.
  The web's hybrid reflection is screen-space reflections (`SSRPass` /
  `SSRNode`) over a reflection probe fallback, with at most one planar
  `Reflector` per view; ray-traced reflections don't exist in the browser.
- **GI in the browser** is baked lightmaps or a probe grid
  (`LightProbeGrid` / `LightProbeGridWebGL`) first; `SSGINode` and
  `VXGINode` (WebGPU-only, static geometry for VXGI) only where measured
  frame time allows. Never DDGI, ReSTIR or path tracing: none run here.
- **Effects take the scene's light.** Particles, smoke and decals are lit by
  where they are, unless they emit.

## First person: hands, held items, carried lights

- **A carried light leaves from its mount**, with a hot centre and soft spill,
  and the player's own body or weapon never shadows it.
- **Hands and held items read in the dark.** Light them with a fill that only
  affects the view model (a separate layer or scene rendered over the world),
  so they stay readable, stay darker than the brightest lit world surface,
  and never pump with exposure.
- **View-model fills never reach the world**, and the view model never casts
  into it.
- Before editing a near-camera texture, find which light term (direct,
  ambient, environment, emissive) carries its brightness.
