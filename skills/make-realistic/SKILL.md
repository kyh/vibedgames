---
name: make-realistic
description: 'Turn a flat-looking 3D game into a realistic one, pass by pass: sun and sky, procedural noise, normal and roughness detail, ambient occlusion, soft shadows, subsurface light, reflections, caustics, rim light, volumetric fog, bloom, filmic tone mapping. Use when the person says "make it realistic", "photorealistic" or "next-gen graphics", or the scene is flat colours and untextured shapes.'
---

# Make it realistic

"Make it realistic" is not an instruction a renderer can follow. These twelve
techniques are. Apply them to the game that already exists, in the order below,
one at a time, looking at the same frame after each.

This skill owns that sequence and its code. The rest has owners: what the
frame should look like and the pass/fail statements, `look`; every other
technique by name, `look` → `references/rendering-techniques.md`; smoke, dust,
fire and explosions, `vfx`. For 2D and pixel art use `pixel-look`. A game that
is meant to be stylised gets `make-stylized`, not this.

## 1. Before the first pass

1. **Pick three frames of real play** from the player's camera: the usual
   view, the busiest one, and one facing the light. Give each a test hook
   (`playtest` → `references/scripted-playtest.md`) so every capture is the
   same moment. Save them as the "before".
2. **Name the place and the hour**: "salt desert, low sun ahead, dust". Light
   direction, sky, palette and fog all follow from it. With no reference, get
   one first (`look` §1). Low sun ahead or to the side shows every pass;
   noon overhead hides most of them.
3. **Write down the frame time** on the weakest target device.
4. **List what must stay readable**: player, enemies, pickups, hazards, and
   the colour each is known by.

## 2. The module

Copy `modules/realism.md` into the project as `src/modules/realism.ts`. It
needs three.js r187 (what it was tested on) with `WebGLRenderer`, and one `DirectionalLight` as
the sun. On `WebGPURenderer` the injected GLSL never runs: build the
same passes from the TSL nodes in `rendering-techniques.md`.

```ts
import { ACESFilmicToneMapping, Color, DirectionalLight, PCFShadowMap, Vector3 } from "three";
import {
  bakeDetail,
  fitSunShadow,
  makeFrame,
  makeReal,
  makeSky,
  realismTime,
} from "./modules/realism.ts";

const toSun = new Vector3(0.2, 0.25, -1).normalize();
const sun = new DirectionalLight("#ffc48a", 6);
sun.position.copy(toSun);
scene.add(sun, sun.target); // and remove every AmbientLight and HemisphereLight

renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.8;

const dome = makeSky(renderer, scene, toSun, {
  ground: new Color(0.34, 0.17, 0.09), // what the ground bounces up
  horizon: new Color(0.8, 0.42, 0.18),
  sun: new Color(2.6, 1.4, 0.5),
  zenith: new Color(0.13, 0.11, 0.11),
});

const frame = makeFrame(renderer, scene, camera, sun, {
  base: 0,
  density: 0.0035,
  falloff: 12,
  far: 500,
  sky: new Color(0.13, 0.07, 0.036),
  sun: 0.085,
});
// Every later effect starts off, so each capture shows one change.
frame.ao.enabled = false;
frame.fog.enabled = false;
frame.bloom.enabled = false;

// Passes 2–4 and 10. Add `palette`, then `normal`, then `rough` and `wear`, then `rim`.
const maps = bakeDetail(); // once, behind the loading screen
makeReal(groundMaterial, maps, {
  surface: {
    cracks: 0.35,
    normal: 0.55,
    palette: [new Color("#8a4a26"), new Color("#d99a62")],
    rough: [0.7, 0.95],
    scale: 5,
    topOnly: true,
  },
});
makeReal(carMaterial, maps, {
  rim: { power: 3.5, strength: 0.25 },
  surface: {
    normal: 0.12,
    rough: [0.28, 0.5],
    scale: 1.3,
    space: "object", // it moves
    wear: { amount: 0.24, color: new Color("#4a2212"), rough: 0.92 },
  },
});

// Pass 5
frame.ao.enabled = true;

// Pass 6
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
const followSun = fitSunShadow(sun, { depth: 200, width: 90 });

// Passes 11 and 12
frame.fog.enabled = true;
frame.bloom.enabled = true;

// each frame, in place of renderer.render(scene, camera)
realismTime.value = seconds;
followSun(player.position); // from pass 6
dome.position.copy(camera.position);
frame.composer.render();

// on resize, beside renderer.setSize
frame.composer.setPixelRatio(renderer.getPixelRatio());
frame.composer.setSize(innerWidth, innerHeight);
```

Colours given as three numbers are scene-linear light and may pass 1. Hex
colours are surfaces. The camera's far plane must reach the dome (radius 900).

## 3. The twelve passes

Light and the tone curve go first even though they sound like finishing: every
value after them is judged through them, and changing the curve last means
tuning everything twice. A roughness map with no sky to reflect does nothing.

| #   | Pass                        | What to do                                                                                                                                                                                             | It worked when                                                                     |
| --- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| 1   | **Filmic tone mapping**     | `makeSky`, one warm sun, ACES once at the end. No ambient light: the sky fills the shadows.                                                                                                            | Lit and shaded sides differ in temperature, not only brightness.                   |
| 2   | **Procedural noise**        | `surface.palette` on ground, rock and walls: two colours from the place, not the old flat one lightened and darkened. `strata` for layered rock.                                                       | No surface is one colour, and no repeat shows from play height.                    |
| 3   | **Normal mapping**          | `surface.normal`: ground 0.4–0.6, rock 0.8–1, painted metal 0.05–0.15. `scale` is metres per tile, so cracks match the size of a person.                                                               | Low sun rakes across the bumps. A painted panel still looks like sheet metal.      |
| 4   | **Roughness map**           | `surface.rough` as a range, `metalness: 1` on bare metal only, `wear` for rust and dirt. Chrome 0.08–0.3, paint 0.28–0.5, rubber and sand 0.7–0.95.                                                    | Chrome, paint, rubber and rust can be told apart in a greyscale capture.           |
| 5   | **Ambient occlusion**       | `frame.ao.enabled = true`. Set `radius` to about half a character's width through `frame.ao.updateGtaoMaterial`.                                                                                       | Gaps, wheel arches and rock bases darken. Open flat ground does not.               |
| 6   | **Soft directional shadow** | `castShadow` / `receiveShadow` on, `fitSunShadow` as narrow as the play view allows. `softness` 2–4.                                                                                                   | Nothing floats. Shadow edges stay still while the player moves.                    |
| 7   | **Subsurface scattering**   | `backlight` on thin things: flags, sails, leaves, ears, tents. `color` is the cloth's own hue, brighter; `strength` 0.3–0.6; `shadowRange` is the shadow camera's depth. Material `side: DoubleSide`.  | Facing the sun, the flag glows with its folds still visible.                       |
| 8   | **Planar reflection**       | `makeWater` on one flat sheet per view. It draws the scene twice.                                                                                                                                      | At a low angle the world is mirrored; looking down you see the bed.                |
| 9   | **Water caustics**          | `caustics` on whatever lies under the water: the bed and the rocks in it. `level` is the water's height.                                                                                               | Bright ripples drift over sunken rocks, fade with depth, and stop in shadow.       |
| 10  | **Fresnel rim light**       | `rim` on characters, vehicles and props, strength 0.2–0.4. Never on ground, walls or large flat panels: at a grazing angle the whole face lights up.                                                   | In shade the hero's outline separates from the background.                         |
| 11  | **Volumetric fog**          | `frame.fog.enabled = true`, `scene.fog = null`. Raise `density` until the farthest landmark is half gone, no more. Keep `sky` well under the sun's share, or shafts drown.                             | Distance steps back in layers, and something tall in front of the sun cuts a beam. |
| 12  | **Emissive bloom**          | Give real light sources HDR colour (2–6): flames, lamps, screens. Flat cones become additive cores (`vfx`). Pair each big one with a pooled point light. Bloom stays at threshold 1, strength 0.3–0.4. | Only sources and glints glow. The ground near a flame takes its colour.            |

After each pass, capture the same three frames and put them beside the
previous set. If a pass can't be seen, it is wired wrong or too weak: fix it
before the next one. If it is the first thing you see, halve it.

**Skip what the place doesn't have.** No water means no 8 or 9; nothing thin
means no 7. Indoors, the sky becomes a probe of the room, the sun is what comes
through the window, and fog is thin dust in that beam (`look` →
`references/lighting.md`). Never add a lake to use up a pass.

## 4. What the passes cannot fix

Rendering doesn't change shapes, and flat shading was hiding them.

- **Silhouettes.** Box cliffs and smooth-sphere boulders stay boxes and
  spheres. Break up the outline (displaced rock, bevelled edges, torn cloth
  edges) or replace the model: `threejs` → `references/procedural-art.md`,
  `blender`, or `vg generate 3d`.
- **Solid-ball dust and smoke** become soft, lit, short-lived cards: `vfx`.
- **Speed.** Photoreal ground passing without blur or dust looks slower than
  flat colour did. Re-check it with `game-feel`.
- **Models that already have textures.** Leave out `palette`: the noise then
  varies the model's own colour. Leave out `normal` and `rough` too when it
  has its own normal and roughness maps; they are kept.

## 5. Keep the game playable

- **Known colours survive.** Warm light turns teal green and wear hides paint.
  Look at each item on the readability list in the final frame: a player should
  still name its colour. If not, cut `wear`, then the coloured light, then
  raise the palette's saturation.
- **Threats clear the fog.** Enemies and pickups at reaction distance show
  against it, by contrast or their own light.
- **The HUD is outside the frame.** Keep it in the DOM or draw it after
  the composer, then re-check its contrast: the old sky was a plain backdrop
  and the new one isn't.
- **Colliders haven't moved.** Displace only what the player can't reach, or
  rebuild the collider from the displaced mesh.

## 6. Pay for it

Measure on the device from step 1 after passes 5, 6, 8 and 11, the expensive
ones. When over budget, give up in this order, never the light or the surfaces:

1. Pixel ratio: cap at 1.5, then 1.
2. Water mirror: smaller `width` / `height`, then a plain shiny plane.
3. Fog: `fogSteps: 8`, then `frame.fog.enabled = false` and a plain
   `FogExp2` in the horizon colour.
4. AO: `frame.ao.enabled = false`, with a contact blob under each character.
5. `samples: 2`; shadow `map: 1024`.
6. `topOnly: true` on every surface seen from above.

Quality tiers, budgets and adaptive scaling: `ship-ready` →
`references/performance.md`.

## Traps

- **The pattern swims over a moving object**: it needs `space: "object"`.
  Instanced meshes work in that mode, but every instance wears the same patch
  of pattern.
- **`makeReal` replaces `onBeforeCompile`.** A material that already injects
  code (wind, dissolve) needs the two merged by hand.
- **Everything looks grey and washed out**: a second tone curve in a post
  pass, or the old ambient light still in the scene.
- **Black frame or a missing pass**: read the console for a shader error
  before touching values.
- **Shafts or shadows stop at a line**: the shadow box ended. Widen it and
  raise `map` to match, or keep tall casters inside it.
- **Fog reads the sun's map**, so it follows `DirectionalLight` only, not
  `SunLight` or `CSM`.
- **Sky or water ignores the fog or tone curve**: a custom `ShaderMaterial`
  authored in display colours. Give it scene-linear values.

## Done means

- [ ] Before and after captures of the same three frames, side by side, from
      the player's camera.
- [ ] Each pass used can be switched off and its absence spotted; each pass
      skipped has a reason.
- [ ] Everything on the readability list still reads at play distance.
- [ ] Ten seconds of recorded motion with no crawl, swimming, shimmer or pop.
- [ ] Frame time inside budget on the weakest device, measured there.
- [ ] The final values written to `art/LOOK.md` (`look` §1), then `game-review`.
