# Kablam! — the look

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
- The local kid sits just below centre, with a red ring at its feet and a
  yellow arrow bobbing over its head.

**Ink**
- Every solid object (blocks, kids, bombs, puffs, pink) has a dark plum line
  (`INK`, `#231a2b`) about 2 px at 1080p on its silhouette and sharp creases.
- Flat things (floor detail, scorch, danger tiles, faces, words) carry their
  own drawn lines; the ink pass never outlines decals.
- No outline is ever lighter than the fill or thicker than about 3 px.

**Light**
- Three-step toon light (`toonRamp` in `src/render/stage.ts`): lit, mid,
  shade. Tops of blocks read lit; sides one step down; no smooth gradients
  on solids.
- One warm sun from up-right-behind casts soft-edged shadows down-left; a
  soft sky fill keeps shade faces coloured, never grey-black.
- No tone mapping; the palette is the output. Saturation +10 % and a light
  vignette in the ink pass.

**Board**
- Floor: square tiles with visible grout, painted in big district patches of
  cream, mint, lavender and peach; a few tiles carry a drain, a scuff or studs.
- Crates: white soft cubes on a tan foot, in clumps of one to four.
- Vents: blue-grey blocks with a dark rounded face and a white four-blade fan.
- Chimneys: red brick columns, cream cap, orange knob: the tallest thing on the board.
- Water: sunk channels and moats in bright cyan with drifting highlights and
  wobbly white foam at the walls; striped ladder bridges; a fin or two.
- Helipads: navy pad, dashed yellow border, white circle, yellow H, moat round it.
- The world outside the board is a sea of soft pink blocks.

**Blasts**
- A set bomb paints every cell its blast will reach with red halftone dots
  and a dashed red border; the last 0.6 s flashes orange-red.
- A blast lights its cells bright yellow, throws inked puffs (yellow, cream,
  lavender) and flashes a spiky starburst in a random colour.
- Close blasts shout a sound word (BOOM!, KABLAM!, WHAM!, FWOOM!, KRAK!,
  BLAM!, POW!): Bangers lettering, yellow-to-orange fill (blue for KRAK!,
  pink for BLAM!), ink outline, white keyline, slight tilt, pop with
  overshoot; words close together stack.
- Every burnt cell keeps a dark star-shaped scorch mark for the round.

**The pink (closing zone)**
- Rings of pink pillow blocks fall from the edge inwards; the next cells glow
  pink-dotted for 3 s first. Blocks drop from height, squash on landing and
  settle a hair ragged.

**Kids**
- Chunky chibi kids, head as wide as the body, about 1.3 cells tall (a head
  over a crate). Eight builds (bandit, boxbot, ninja, baldy, dino, kitty,
  buzz, cappy) in ten colourways; faces painted on.
- A knocked-out kid becomes a box in its colour with its head on top and a
  "K.O.!" label, and its pick-ups fly out on arcs.

**HUD**
- Comic panels: paper fill, thick ink border, hard drop shadow, Bangers type.
- Bottom-left roundel: kids left. Stat pills beside it. Zone chip top centre,
  knockout feed top right, yellow caption box for the narrator.
- Big moments (countdown, KO!, WINNER!) are giant sound-word lettering, with
  manga speed lines from the edges on a knockout.
