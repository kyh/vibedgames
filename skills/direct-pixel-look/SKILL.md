---
name: direct-pixel-look
description: "Art-direct a 2D or pixel-art game's image: internal resolution and integer scale, clusters not speckle, value planes, ramps and one shared palette, parallax depth and haze, 2D light that stays put when the camera pans, few real emissive accents, measured bars. Use when a 2D game looks flat, muddy, noisy, mismatched or like a prototype, or the person wants a polished pixel look."
---

# Direct the pixel look

Art direction for a 2D game, pixel art above all: what the frame should look
like and how to tell whether it does. `make-pixel-art` and
`make-spritesheets` make the assets, `use-phaser` owns the API, `animate-sprites`
owns how sprites move. This skill owns the decisions that make those assets
read as one finished picture. It is the 2D twin of `direct-look`, which covers 3D.

For smooth illustrated characters or a painted scene with a moving rig,
use `draw-vectors`. Apply the pixel grid checks only to pixel-art layers.

References:

- [references/light-2d.md](references/light-2d.md): Phaser 4 lights and
  normal maps, light that stays fixed to its layer, mood numbers, flicker.
- [references/measure.md](references/measure.md): bars you can measure on a
  capture, a snippet that measures them, and the common misses with their
  fixes.
- [references/credits.md](references/credits.md): where these rules come
  from (pixelcore, MIT).

**The brief always wins.** Everything here is a default for when the person
left the choice to you. Their own game, a screenshot of it or a named style
beats every number below. Match it before you "improve" it.

## 1. Write the look down before you draw

Put one block in `art/LOOK.md` (the same page `review-game` →
`references/visual-bar.md` uses), with numbers, before any generation:

```
LIGHT      one sentence: where light enters, its one or two colours, what stays dark, what moves
FRAME      internal W×H and why (smallest thing that must read: … px); integer scale; camera
PLANES     framing ink / play plane / 0–3 background planes: what is on each, its value range, its haze
PALETTE    one ramp per material, dark → light; sky and fog tones; emitter ramps; the light × material mixes; count
ACCENTS    each emissive thing (1–5 a screen), its colour, what it lights
MOTION     at least one mover per plane: thing → cause → period and size in px
BANNED     what this game will not do (from §8, unless the brief asks for it)
```

Then audit it: **would you write this exact block for any similar prompt?**
If yes, push the silhouettes, materials, palette and motion toward this
game's own world. Decide each open choice from the subject's place, materials
and light, write it down, and say it. Pick one direction, not several.

How brief words become numbers:

| the person says            | decide                                                                                                |
| -------------------------- | ----------------------------------------------------------------------------------------------------- |
| "cozy", "warm"             | warm pools on mid-tone art; low fill but not black; saturation p50 ≈ 0.35–0.43; small bright accents  |
| "moody", "dark", "lonely"  | darkness with pools, not murk; three dark tones in fixed order (§4); 1–2 accents                      |
| "misty", "dreamy", "vast"  | three background planes at the hazy set in §7; contrast only on the play plane                        |
| "crisp", "sunny", "noon"   | strong key from above, hard cast shadows, fill 0.15–0.28, light haze                                  |
| "retro", "8-bit", "chunky" | a smaller canvas (320×180), not fewer colours and not outlines everywhere                             |
| "detailed", "lush"         | a larger canvas (short side 360+); more clusters on the play plane, never in the haze; keep 30 % calm |
| "pastel", "earthy", "neon" | the hue bands of the ramps and emitters; the value structure stays the same                           |

## 2. One art pixel is one screen pixel, times a whole number

- **The internal resolution is the art.** Choose it once, from the smallest
  thing that must read: its pixel floor divided by its share of the short
  side. A 3 px pattern cell on a thing a fiftieth of the short side wide needs
  a short side of 150 px or more. Then take the smallest size that shows at a
  whole-number scale on the target (a 1080 px screen: 180, 216, 270, 360 or
  540 high). Fewer px is more style and less to keep consistent.
- **Sizes as shares of the short side.** At a 360 px short side a game hero is
  about 24–32 px (7–9 %). A hero of 11–20 px in a game about that hero reads
  as a sprite from another game. Size props from the hero.
- **Never mix pixel sizes.** An upscaled sprite next to native art is the
  commonest tell of fake pixel art. Every generated sprite and tile goes
  through `vg asset pixel-snapper` to its true grid, then is drawn at the same
  integer scale as everything else. FX, weather and swung weapons may break
  the grid (`make-pixel-art` says why).
- **Position on the grid.** Interpolate the root, round it once, and put every
  part at an integer offset from it. Parts rounded separately shimmer against
  each other. Rotate by inverse mapping (every destination px looks up its
  source) or not at all: forward-mapped rotation leaves a lattice of holes
  that looks like dither.
- In Phaser: `pixelArt: true`, a fixed internal `width`/`height`, integer
  `scale.zoom` (or `Scale.FIT` snapped to a whole multiple), and rounding on
  for grid art (`use-phaser` → Pixel rounding).

## 3. Clusters, not speckle

- **Marks are clumps and strokes of 2–3 px.** A 1 px mark on a surface breaks
  up under light and palette reduction: measured, 93 % of lone px end up as
  lone px in the final frame. A crack is a staircase of 2 px runs, a glint a 2
  px dash.
- **1 px lines only when connected** along their whole length (cables, rims,
  window bars). A dotted 1 px line becomes speckle.
- **Points of light are the exception.** A star, spark, glint or far window on
  a dark field reads at 1 px. Keep the far ones dim, so they stay 2 px instead
  of blooming into a disc.
- **Outlines are selective.** World art has no outline: edges come from value
  and depth steps. Actors get a 1 px dark outline only where they meet the
  background. A ring around every clump reads as cracked mud.
- **Silhouettes by subtraction.** Start from the mass and erode it: chipped
  edges, scalloped undersides, walkable tops within 2 px of the collision
  line. Vary size and spacing and leave bald gaps.
- **Nothing is stamped twice.** A repeated silhouette is spotted at once: no
  two equal trees, rocks or houses in view, no row of identical crests. Every
  repeat is a new variation (height, lean, a gap, a dead one), and a field
  that recedes gets smaller and sparser toward the back.

## 4. Value planes

Every frame reads as three planes with gaps between them:

1. **Framing ink**: one or two flat, unlit tones, the darkest in the palette
   and darker than the darkest room it frames. Anchored at the frame's
   corners and ends, never a constant-width border, never over the action.
2. **The play plane**: all the detail, all the contrast, all the light pools.
3. **The haze** (background planes): fewer, paler, closer tones per plane; no
   fine detail.

- **About 70 % calm, 30 % detail.** Detail goes where people look: walkable
  tops, edges, around interactive things, the subject. Calm is never empty:
  open sky, water or a plain wall still holds 2–4 large steps with narrow
  seams.
- **Numbers:** pixels with luma under 0.135 at most 40 % of the frame; true
  black (under 0.045) close to none outside dark scenes; no single colour
  region over 2.5 % of the frame. `references/measure.md` measures these.
- **Dark scenes are darkness with pools, not murk.** Three dark tones in a
  fixed order: framing ink, darker than room black (about the frame's
  median), darker than the silhouettes and strands. Black-on-black form stays
  readable.

## 5. Ramps and one palette for the whole game

- **A ramp per material, 4–10 steps**, dark → light, about 0.06–0.15 apart in
  Oklab lightness. Darks drift cooler toward one shared near-black, lights
  drift warmer (or toward the key's hue), saturation peaks mid-ramp. **All
  ramps share their darkest step**: that glues separately generated assets
  into one picture.
- **Whole steps, never gradients.** Smooth fields read as airbrush and turn
  into contour rings once colours are reduced. Variation comes in patches
  (about 30 % of an area one step up, 10 % one step down, patches an eighth of
  the short side across), never per pixel and never as a dark rim with a light
  centre on every shape ("pillow shading").
- **24–96 colours on screen**; a full scene uses about 80–90. Each material's
  hue band gets its own ramp, or an accent hue has nowhere to land.
- **Every colour light makes needs a home.** A warm lamp over violet stone
  makes in-between colours. With no palette entry near them they snap to an
  unrelated ramp (khaki "brown paper", grey rings round pools). For each light
  × material pair that covers a big area, add that mix as a ramp, measured
  from a capture of the lit area.
- **Saturation stays low except accents**: frame p50 about 0.3–0.43 (HSV);
  only emitters above 0.6. Fill light and any grade stay near neutral; hue
  comes from the materials, the haze and the emitters.
- **Test the palette against the reference first.** Snap the reference to
  your palette (`paletteFit` in `references/measure.md`). What the reference
  loses there (colours that shift, entries it never uses, warm greys turning
  violet), the game can never have.
- **Generated assets: one palette for all of them.** Each `vg generate` call
  invents its own colours, and `vg asset pixel-snapper --k-colors` picks a
  palette per image. Put the ramp hexes and the key direction in every asset
  prompt (`make-pixel-art` → `references/prompts.md`), snap each asset to its grid,
  then remap it onto the game palette (`paletteFit` again), so sprites, tiles
  and backgrounds share ramps.

## 6. Light

Generated sprites arrive with light painted in. Two honest ways to light a
2D game, decided in `LOOK.md`:

- **Painted light, one key.** Every asset is prompted with the same key
  direction and colour, and the engine adds only what moves: pools under
  lamps, flashes, a day cycle as a tint. Cheapest, and right for most games.
- **Computed light.** Sprites keep mid-tone, unlit colour (prompt for "flat
  even lighting, no cast shadows, no highlights") plus a normal map; the
  engine computes key, lamps and self-shadow. The light view alone then shows
  the picture's structure, and a lamp that comes on changes most of a room.
  Phaser 4 does this with `setLighting(true)`:
  [references/light-2d.md](references/light-2d.md).

Either way:

- **Background light is rigid.** Behind the play plane, light, haze, glow and
  dither belong to the layer's own pixels and scroll with it. Nothing
  computed per frame from the screen sits over a parallax layer: a glow disc
  behind a lamp or a light beam in screen space slides against the hills when
  the camera pans and the depth collapses.
- **Low fill, strong key.** Contrast comes from the ratio, not from dark
  paint: sun to shadow about 1.7–2 : 1 on mid-tone art; tops to undersides 3 :
  1 or more.
- **Lit surfaces stop below the emitters.** Lit walls never reach the
  palette's hottest entries, or the accent is lost.
- **No overlays faking light.** No additive triangles in front of actors, no
  painted rings, no glow discs. Light falls on things.

## 7. Depth and emissive accents

- On a fixed board, separate planes through overlap, scale and value.
  Use openings to reveal a distant silhouette and let a near object
  interrupt a repeated wall pattern. Check the expanded sides at the
  widest aspect ratio. Leave a visible gap between controls, character
  outlines and background rims after snapping to the grid.

- **In scrolling scenes**, give each background plane a distinct parallax factor below 1.
  Each plane farther is fewer tones, closer to the haze colour, smaller
  detail: 2–4 tones at least 0.15 luma apart (closer ones merge once reduced).
- **Haze per plane**, toward the haze colour, for three background planes:
  about 24 / 48 / 70 % by default, 26 / 59 / 79 % for a hazy or misty scene
  as a starting point. Far built masses keep marked darks (openings, shade under
  overhangs) or they turn into pale cardboard boxes.
- **Accents are few, small, bright and real.** 1–5 per screen, each a handful
  of emissive px from its own ramp, each with a real light that lands on
  something nearby (radius 2–4× the accent). Exactly one accent per creature
  reads best. An accent reads when its hue is 40° or more from the scene's key.
- **Glow comes from bloom of the emitter's own px**, never from a drawn halo.
  A correct halo lifts its surroundings by about 0.02–0.03 luma over 2–3 px.
  Small emitters in front of a flat plane still make a disc; put them against
  textured surfaces.
- **Flicker the shape, not the light.** Flicker the flame's px; keep its cast
  light within ±5 %, or step it a few times a second. Light that swings more
  re-colours whole walls every frame.

## 8. Anti-defaults

Defaults to avoid **when the brief leaves the choice to you**. When the brief
asks for one, it is the subject, not a cliché: build it as well as anything
else.

- A 1 px black outline round every object and tile; pillow shading; a painted
  top-left highlight on every sprite.
- Smooth radial gradients, airbrushed glows, lens flares, vignettes, soft drop
  shadows, a glow disc round every light.
- CRT scanlines, chromatic aberration, film grain, screen-space "retro"
  filters.
- Mixed pixel sizes; rotated bitmaps with jaggies; half-pixel offsets; text
  off the grid.
- Per-pixel noise on every surface; dither across whole surfaces (checker
  fields). Dither belongs only in seams of 6 px or less between two steps,
  anchored to its layer so it scrolls with the art.
- A visible grid of identical tiles; stamped copies; perfect symmetry; the
  subject dead centre with empty bands round it.
- A fixed console palette (16 colours, pure black and white) or a rainbow.
- The default subjects: synthwave sunset with a striped sun, neon-rain alley,
  glowing-mushroom forest, cosy cottage with fireflies, knight-slime-chest,
  chibi big heads.
- God rays, dust motes and fireflies in every scene as decoration rather than
  as part of the light story.

## 9. Motion that keeps the picture still

Sprite timing is `animate-sprites`. What the look needs:

- Whole px, a fixed 60 Hz tick (`animate-sprites` → Pixel motion numbers). Soft motion (sway, water, cloth) changes in held
  steps 6–12 times a second, not every frame.
- **No boil.** At rest, at most about 1 % of play-plane px change colour per
  0.25 s, 0.2 % of the background. Never drift fog, haze or noise through a
  reduced palette: every px re-snaps and the picture crawls.
- **Never a statue.** Every plane has a mover; a large area that never changes
  is a backdrop. One wind drives every sway, read at each thing's own position
  (no private sines, no metronome unison). Environment sway is visible but
  small: p50 about 1.5 px, p90 about 3.5 px.
- A thing that carries a light takes its light with it.

## Done means

- [ ] `LOOK.md` block with numbers, audited against "any similar prompt".
- [ ] Integer scale, no mixed pixel sizes, every sprite snapped to its grid.
- [ ] One palette: shared darks, mix ramps for big lit areas, every asset
      prompted and snapped against it.
- [ ] Planes read when squinting; background light and dither scroll with
      their layers on a pan.
- [ ] Captures from the running game pass the bars in
      `references/measure.md`, or each miss is explained (a starfield adds
      lone px on purpose; a fine lattice is busy by nature).
- [ ] Motion checked on a recording, not stills: no boil, no shimmer, no
      still masses.
- [ ] Judged at 1× and in 4× crops against the locked refs (`review-game` →
      Taste critic).

Measured bars are a floor. A frame can pass every one and still be wrong; a
frame that matches its reference and misses a bar shows the bar is wrong for
this subject. Say so.
