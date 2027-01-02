---
name: art-direction
description: "Art-direct a 3D game's image: turn a reference into pass/fail statements, one tone curve, sky/fog/horizon, lens, a grade per level, honest materials, lighting that keeps characters readable, exposure from a meter, shimmer-free detail, and an audit that improves an existing game's graphics in its own style. Use when it looks flat, washed out, plastic, too dark, like a prototype, or the person wants better graphics, or a cinematic or AAA look."
---

# Direct the look

This is art direction for a three.js (or any 3D) game: what the frame should
look like and how to tell whether it does. Use `vector-art` for illustrated 2D and
`pixel-art-direction` for pixel art. The `threejs` skill owns the API
(materials, post, shadows, z-fighting fixes); this skill owns the decisions.
Lighting specifics: [references/lighting.md](references/lighting.md). Each
technique a reference or brief names (GI, HDRI, CSM, GTAO, SSR, TAA, clear coat,
volumetric fog, surface imperfections, micro-bevels, panel seams, clutter…) as the three.js r187 class to use, its target, and the
substitute for what the browser can't run (ray tracing, virtual shadow maps,
virtual texturing): [references/rendering-techniques.md](references/rendering-techniques.md).
What a big game has beside its light (models, wear, motion, sound, scale): `game-playbook` → `references/aaa-techniques.md`.
To choose a style by name and build it, one file per style with code (realistic,
cel-shaded, low-poly, comic, pixelated, neon and more): `art-style`. The bar
and the critic loop that judge it: `game-review` →
`references/visual-bar.md`, `references/critic-loop.md`,
`references/quality-bar.md`.

## 1. Write the look down before you tune it

Studios call this look development: lock lighting, materials, grade and lens
on one small test scene against the references before building content.

- **Turn the reference into statements a stranger can mark pass or fail** on a
  capture. Not "make it moody" but "with nothing lit, the night is near black,
  not dusk blue"; "the player always shows a lit side and a shade side";
  "vertical FOV 55°". Cover the lens, exposure, where light comes from, the
  palette, the ground, the hands or held item, the HUD.
- **Measure the reference** (reference matching). Sample its frames: average luminance, share of
  crushed blacks and blown whites, dominant hues, saturation, FOV estimate.
  Write those numbers beside each statement. An adjective in a note ("a bit
  warmer") is a direction, never a slider to turn up three times.
- **No shot of the game's own world to match?** Render a gray-box capture
  of the test scene in the intended look (`ai-models` →
  `references/video-to-video.md`, "Blockout to look target") and measure
  that. Keep it labelled as generated: it shows a target, never the game.
  Before there is a test scene, generate one concept frame per key moment
  of play (the menu, the core action, top speed, the arrival) and settle
  them with the person first: "too realistic", "too simple" costs one
  image here and a rebuild later. Include a frame in motion (speed lines,
  dust, blur), since a still-only target never covers how speed looks.
- **Name how each statement gets built.** Before the look page is done, open
  [references/rendering-techniques.md](references/rendering-techniques.md) and
  write beside each statement the technique, its target number and its cost, or
  the substitute when the browser can't run it. "Wet ground that reflects the
  lamps" without a technique arrives as flat grey ground.
- **One look page per game, `.vgzero/visual.md` in Zero runs or `art/LOOK.md` by default, with one table of values per
  level** (exposure, fog colour and density, grade, key light). The bar that
  judges it lives in the brief or `art/BAR.md` (`game-review` → `references/visual-bar.md`).
  Every later change edits the look page, not a scattered constant.

## 2. Fix global causes before tuning any one map

Run these over the whole game before touching a single level's grade:

- Sun above the terrain that frames the play space (no level lit from under
  the horizon).
- No accidental mirrors: roughness never 0 on non-glass, metalness only 0 or 1
  unless the look page says otherwise.
- Albedo in physical ranges (roughly 0.04–0.9 linear). Nothing pure black,
  nothing pure white.
- One texture per name in the build; no level inheriting another screen's
  grade or lights (menus included).
- Every LOD uses the same material as its base mesh; no opaque material marked
  alpha-test.
- **No accidental miniature.** A full-size world that reads as a model
  village has a scale cue wrong, not a texture. Check, in this order, the
  camera's eye height against a person in the shot, a door or character of
  known size near the subject, the horizon against the reference, depth of
  field (a shallow blur on distant buildings is the tilt-shift toy look:
  turn it off), and how fast the ground passes at walking speed.
- **No copied street.** Repeated rooflines, equal roof heights and the same
  damage or sign on every block give a kit away. Vary a few facades,
  heights and rooflines per address from a fixed seed, so the route still
  looks the same on the way back.

## 3. The image pipeline

- **Render linear, tone map once.** `renderer.toneMapping =
  ACESFilmicToneMapping` (or AgX/Neutral) and `outputColorSpace = SRGBColorSpace`,
  and no second curve in a post pass. **Pick the curve by the palette**: ACES for
  realistic and high-contrast games, `NeutralToneMapping` for pastel, toy, cartoon and
  flat-colour ones. At exposure 1, ACES and AgX took a third to a half of the saturation
  out of pastel pink, mint and sky blue; Neutral kept it. Set exposure and light again after a change of curve. Colour textures are `SRGBColorSpace`;
  data maps (normal, roughness, metalness, AO) stay linear.
- **Washed out? Find which of these it is, in this order**: a curve that greys the
  palette (above) or a second curve in a post pass; exposure or fill so high that every
  surface sits in one band of brightness; grey or white fill and fog, where the shade
  needs a colour; layers of see-through surfaces. Compare the average saturation
  and brightness of a capture with the cover or reference, so you know how far off it is.
- **The sky lives inside the exposure range.** If changing the sky's colour
  doesn't change the screen, it is clipped. Bring it into range.
- **Fog is the horizon.** Fog takes the sky's horizon colour so distance
  dissolves into sky, not into grey. Fog applies to geometry, not the sky dome
  (`material.fog = false` on the dome).
- **The far plane reaches everything drawn**, and distance haze never
  shimmers. Check every weather and every camera the game uses.
- **Lens from the concept.** Record the vertical FOV the reference implies
  (most third-person games 50–65°, first-person 70–80° horizontal-equivalent)
  and make every capture tool read the game's value.
- **A grade per level**: exposure, contrast, saturation, lift and gain, with
  shadows cooler than highlights (or the reverse, on purpose). Built once as a
  LUT or a small colour pass, values in the look page.
- **Bloom only where light is**: emissive sources, specular glints, effects.
  Threshold high enough that a lit wall never glows. Small emitters (eyes,
  reticles, filaments) glow at their own size, never as a white flower.

## 4. Materials before props

- **Find the broken channel before touching colour.** A surface that looks
  wrong is traced to normals, albedo, material flags, lights or post, and to
  the object drawing it, by hiding one thing at a time.
- **Honest materials.** Bare metal is metal; everything else is dielectric.
  Roughness never maxed and always varied across the surface (a roughness map,
  or at least noise). Generated material maps are graded before use: coated
  metal reads coated, wood reads wood, black reads black under the game's own
  light.
- **Dark materials get dark through sheen and light, not albedo.** Keep albedo
  above its family's floor; never lower albedo to fight auto-exposure.
- **Shared material roles, not a colour per mesh.** Hazard, reward, trim,
  signal and ground-contact materials are each one shared material, and the
  world's signal colours are the HUD's (`threejs` →
  `references/procedural-art.md` → "Material roles").
- **Materials first, then dressing.** Hero surfaces hold up at standing
  distance with real normal and roughness and no visible repeat (break tiling
  with a second, differently-scaled sample or triplanar blend) before any
  prop pass is judged. Rock, architecture, foliage and backdrop share one
  scale of finish.

## 5. Nothing crawls

- Thin geometry (wires, railings, slats, grates) is never thinner than about a
  pixel at the distance it is seen. Swap in a far version or fade it; don't
  widen it or dither it.
- Mipmaps and anisotropy (4–8) on every repeating texture; specular aliasing
  tamed with roughness at distance.
- **Anti-aliasing is chosen, not defaulted**: MSAA for geometry edges,
  `alphaToCoverage` on foliage cards, `TRAANode` on WebGPU when post
  effects rule MSAA out, with no ghosting behind moving players. Gradients and
  fog dithered (`material.dithering`) so nothing bands.
- **Texel density is one number per game** (e.g. 512 px/m third-person),
  with hero surfaces within ±2× of it, so no prop reads blurrier or sharper
  than its neighbours.
- Foliage keeps its silhouette under motion, zoom and every quality tier;
  plants that hide players hide them on every tier.
- Near fire and smoke show no card edges or flat fills: soft particles
  (depth fade), several layered cards, and lit by the scene.

## 6. Stylised and painterly looks

The code and the ready looks are in `art-style`. These rules hold for any of
them, and for painterly looks it has no preset for:

- Paint in the painting's own space: strokes belong to 2D layers arranged the
  way the painting composes them, not to the faces of 3D blocks.
- Fewer, bigger strokes over solid masses of value. Stepped values with
  coloured shade (shadows shift hue, not only darken), an ink line where the
  style has one, and nothing that boils frame to frame unless the motion is
  eased and intended.
- Each place gets its own palette and landmark, not a recolour of the last.

## 7. Improving the look of an existing game

For "make the graphics better" on a game that already has a style. To change the
style itself, use `art-style`.

1. **Write down what stays**: the style in one sentence, the colours players know
   things by, and the rules, speeds, colliders and controls. A flat or dark look may
   be on purpose: ask the look page, the cover and the trailer before you "fix" it.
2. **Capture before you read code.** The three frames of `art-style` → "2. Before you
   change anything", ten seconds of recorded play, frame time and draw calls. Put
   them beside two or three shipped games in the **same** style and beside the game's
   own cover, which is the promise the game has to keep. Take colour, light and finish
   from the cover, and try its shapes at play distance before you copy them. To get the
   **same moment** twice, seed the randomness and step the clock by hand, since a seed
   alone drifts in real time (`trailers` → `references/capture-hooks.md`). The same
   stepped run, logged before and after, proves in step 6 that the rules didn't move.
3. **Audit the frames, not the source.** Answer each row from the pictures, mark it
   **present**, **partial**, **missing** or **not suitable**, and only then find the
   file and line that causes it.

   | Area     | Ask of the frame                                                                                                                             |
   | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
   | Read     | Squint: is the hero the first thing you find, and the threat the second?                                                                     |
   | Value    | Is there a real dark, a middle and a light, or does everything sit in one band?                                                              |
   | Light    | Can you point at where it comes from? Do lit and shaded sides differ in colour, not only brightness?                                         |
   | Colour   | Do the walls, the floor and the background each have their own hue? Don't split one kind of thing into several: a colour reads as a meaning. |
   | Contact  | Does everything that stands on the ground darken it?                                                                                         |
   | Surfaces | Could you name each material with the colours removed? Is any large area one flat colour the style didn't ask for?                           |
   | Depth    | Do near, middle and far separate?                                                                                                            |
   | Edges    | Does the outline of the hero and the big shapes hold at play distance, or show as boxes and facets?                                          |
   | Motion   | In the recording, does anything live without the player? Does anything crawl, flicker or pop?                                                |
   | Effects  | Does each hit, pickup and landing answer, and differently by what was hit (`vfx`)?                                                           |
   | HUD      | Does it look like part of this game (`game-ui`)?                                                                                             |

4. **Pick at most five changes.** Put first what fills most of the screen for most of
   the play, and order the rest like this: what is broken, light and exposure, contact,
   surfaces, depth, motion, effects, post last. Post on a badly lit scene only hides it.
5. **Build one at a time, each behind its own switch** (a development flag, gone before
   you ship; changes that only work together share one), and capture the same frames
   after each. Show the pair to someone who doesn't know which is new: if they can't
   tell, take it out; if they name the effect instead of the game, halve it.
6. **Prove the game is the same.** Its tests pass, the readability list still holds in
   the busiest frame, and frame time stays inside budget on the weakest device, with a
   lower tier for what costs most (`ship-ready` → `references/performance.md`).
7. **Hand over the pairs, the frame time before and after, and what is faked or left
   out**, with the reason. A technique that isn't visible in the pairs isn't in the list.

## Done means

- [ ] Look page with pass/fail statements and measured numbers per level.
- [ ] Global checks pass across every map.
- [ ] Captures from the **player's camera**, at play distance and default
      settings, scored against the reference (`game-review` →
      `references/critic-loop.md`).
- [ ] Motion checked on recorded video, not stills: no shimmer, crawl or pop.
