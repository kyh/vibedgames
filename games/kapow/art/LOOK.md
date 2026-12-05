# Kapow! — the look

The target is a comic-book toon look from Kai's reference clip (Dec 2026): a
bright tiled courtyard seen from a steep three-quarter camera, every solid
thing inked with a dark outline, blasts drawn as panel effects (starbursts,
puffy clouds, sound words). All art is original and made in code: canvas
textures in `src/render/textures.ts`, meshes in `src/render/*.ts`, colours in
`src/render/palette.ts`. Change a colour there, not at the call site.

## Pass/fail statements (score a capture against these)

Measured from the reference (950×520 frames): mean luma 0.66; cream floor
`#e6d1a8`, mint floor `#c1d0bb`, crate top `#f6f9e9`, vent body `#889cb7`,
water `#37b8cf`, danger red `#de5f58`, blast yellow `#ffd345`, pink zone top
`#fd99a7`.

**Frame and lens**

- Perspective camera, vertical FOV 30°, pitched 57° down (`PITCH` in `src/game.ts`).
- In play the view spans about 15 cells across at 16:9 (`NEAR_DIST` 15.5); the
  round opens wide (`FAR_DIST`) and swoops in over the countdown.
- The local kid sits just below centre, on a filled red disc with a darker rim
  and an ink edge, with a yellow arrow bobbing well above its head.

**Ink**

- Every solid object (blocks, kids, bombs, puffs, pink) has a dark plum line
  (`INK`, `#231a2b`) about 2–3 px at 1080p on its silhouette and sharp creases.
- Flat things (floor detail, scorch, danger tiles, faces, words) carry their
  own drawn lines; the ink pass never outlines decals.
- No outline is ever lighter than the fill or thicker than about 3 px.

**Light**

- Three-step toon light (`toonRamp` in `src/render/stage.ts`): lit, mid,
  shade. Tops of blocks read lit; sides one step down; no smooth gradients
  on solids.
- One warm sun from behind the camera's left casts soft-edged shadows to the
  right; a soft sky fill keeps shade faces coloured, never grey-black.
- No tone mapping; the palette is the output. Saturation +20 % and a faint
  vignette in the ink pass (colours in `palette.ts` are pre-compensated where
  they must land on a measured value, e.g. the pink).

**Board**

- Floor: square tiles with visible grout, painted in big district patches of
  cream, mint, lavender and peach; a few tiles carry a drain, a scuff or studs.
- Crates: crisp white cubes (`#faf7e9`) about 0.84 of a cell, on a visible tan
  foot, with floor showing between neighbours; clumps of one to four.
- Vents: blue-grey blocks with a dark rounded face and a white four-blade fan.
- Chimneys: red brick columns, cream cap, orange knob: the tallest thing on the board.
- Water: sunk channels and moats in bright cyan with drifting highlights and
  wobbly white foam at the walls; striped ladder bridges; a fin or two.
- Helipads: navy pad, dashed yellow border, white circle, yellow H, moat round it.
- The world outside the board is a sea of soft pink blocks.

**Blasts**

- A set bomb paints every cell its blast will reach with fat red halftone dots
  on a light red wash and a solid red border (the floor still shows); the last
  0.6 s flashes orange-red. The bomb itself stays navy-black.
- A blast lights its cells flat yellow with a dark edge, throws small inked
  puffs (grey, tan, cream, a little yellow) and flashes one inked starburst
  about two cells wide: red spikes, yellow inner star, white core (now and then
  teal, pink or blue).
- Close blasts shout a sound word (BOOM!, WHAM!, POW!, KRUNCH!, BLAMMO!, ZOK!,
  THOOM!, KAPOW!): Bangers lettering, yellow-to-orange fill (blue for KRUNCH!
  and ZOK!, pink for BLAMMO! and THOOM!), ink outline, thick white keyline, no
  drop shadow, slight tilt, pop with overshoot; words close together stack.
- Burnt cells keep dark grey-green star scorch marks for the round, varied in
  size (0.9–1.8 cells), turn and offset so they overlap tiles, not a pattern.

**The pink (closing zone)**

- Rings of pink pillow blocks (`#fd99a7` on screen, darker sides) fall from the
  edge inwards, close enough to read as one sea; the next cells glow
  pink-dotted for 3 s first. Blocks drop from height, squash on landing and
  settle a hair ragged.

**Kids**

- Chunky chibi kids, head as wide as the body, about 1.3 cells tall (a head
  over a crate). Eight builds (bandit, boxbot, ninja, baldy, dino, kitty,
  buzz, cappy) in ten colourways; faces painted on, tilted up toward the
  camera and sitting outside any hat so big white eyes read from above.
- A knocked-out kid becomes a box in its colour with its head on top and a
  "K.O.!" label, and its pick-ups fly out on arcs.

**HUD**

- Comic panels: paper fill, thick ink border, hard drop shadow, Bangers type.
- Bottom-left: a big white roundel, half off the corner, with only the
  number of kids left. Small stat pills beside it. Zone chip top centre,
  knockout feed top right; the yellow caption box shows for a few seconds
  after you are knocked out, then gets out of the way.
- Big moments (countdown, KO!, WINNER!) are giant sound-word lettering, with
  manga speed lines from the edges only on your own knockout or win.
