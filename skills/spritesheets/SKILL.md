---
name: spritesheets
description: "Generate a character's animation frames (idle, run, attack, death…) as one labeled pose board, then slice, key and pack them into an engine-ready spritesheet. Also use to pack frames already on disk into a sheet and JSON atlas: `vg asset pack-spritesheet` does it, so do not write a packer. Use when a 2D character needs an animated sheet."
---

# Make spritesheets

Turn a character into a packed, engine-loadable spritesheet by generating **one
labeled pose-board image** — a grid of the _same_ character in the frames of an
action — then recovering/slicing it. This is the **image-generation** method.

> **Why image generation, not image-to-video.** One generation per action keeps
> identity consistent (cloak/face/weapon stay the same across frames); video
> morphs the character mid-clip. Trade-off: fewer frames (a model reliably lays
> out ~4–12 grid cells, not a long strip), so motion is choppier — per-frame pose
> labels + pixel-snapping make the few frames count.
>
> **Many actions or directions of one character?** Render them from a rigged model
> instead (`blender` → `references/sprites.md`): every frame matches, in the
> pre-rendered look rather than a drawn one.

## The happy path

Every step is a `vg asset` command — no Python, no `uv`, nothing else to install.

```bash
# 0. (once) An approved character anchor PNG on a flat chroma matte (the identity
#    reference). Make it with `vg asset sprite-prompt anchor` (pixel-art's Recipe 1
#    prompts a white background, which slice-spritesheet's chroma key can't cut cleanly).
#    The prompt treats image 1 as the identity: run it as an edit of the character
#    image (e.g. pixel-art Recipe 1's CHARACTER_URL), as in step 2:
vg asset sprite-prompt anchor --direction e --chroma '#00FF00'

# 1. PROMPT — the pose board: what each frame shows, on an implied grid.
#    FRAME COUNT comes from `sprite-animation` → Frame budgets (that table owns it; here 8).
#    Pick the board that count fills, so no cell is wasted:
#      six = 3x2, 1536x1024 · eight = 4x2, 2048x1024 · standard = 4x3, up to 12 frames
#    --paint-legs is for a walk or run seen from the side (see "Legs that take turns"):
vg asset sprite-prompt pose-board --action walk --direction e --frames 8 \
  --pose-board eight --paint-legs --chroma '#00FF00'

# 2. GENERATE the board with the anchor as the identity reference, at the board's
#    exact size. Without `background: opaque` the model may drop the matte:
vg generate run openai/gpt-image-2.6/flare/edit --prompt "<from step 1>" \
  --image_urls '["<anchor_url>"]' --image_size '{"width":2048,"height":1024}' \
  --background opaque --quality high --download <run>/board.png --json

# 3. LOOK at every cell before going on, and repair the ones that are wrong
#    (see "Fix one frame, not the board").

# 4. PROCESS into runtime frames, with the same --frames and the board's grid. Give
#    every action of one character the same --character file. --leg-color goes with
#    --paint-legs: the legs' real color, read off the anchor:
vg asset slice-spritesheet <run>/board.png --action walk --rows 2 --cols 4 --frames 8 \
  --character game-assets/hero/character.json --leg-color '#5D1B3E' --out-dir <run>
```

`<run>` is `game-assets/<slug>/runs/<timestamp>-<action>`. `vg asset sprite-presets
--action walk --json` gives the fps and loop policy; its `defaultFrames` run higher
than the budgets, so don't use them.

> **`--download x.png` does not make the file a PNG.** The model chooses the
> output format, so an endpoint that answers JPEG writes JPEG bytes into the
> `.png` you named, and every `vg asset` image tool — they read PNG only, by design —
> rejects it with `Not a PNG file (bad signature)`. `vg generate` warns when
> the bytes contradict the extension; when it does, pick an endpoint that
> returns PNG rather than trying to convert (there is no converter in this
> toolkit, and no ImageMagick/ffmpeg to fall back on). `gpt-image-2.6/flare/edit`
> returns PNG; `flux/dev` returns JPEG.

The deliverable is `<out-dir>/spritesheet.png` + `spritesheet.json`, with
`runtime/` frames and `review/<action>.gif`. Generated art is staged under
`game-assets/<slug>/` (the layout is in `pixel-art`, Execution rule 6): runs go in
`runs/<timestamp>-<subject>/`, and a sheet you keep is copied to
`game-assets/<slug>/` and into `public/` only once approved. Load it:

```ts
// spritesheet.json -> { frameWidth, frameHeight, frameCount, fps, animations }
this.load.spritesheet("attack", "assets/hero-attack/spritesheet.png", {
  frameWidth: 256,
  frameHeight: 256,
});
this.anims.create({
  key: "attack",
  frameRate: 10,
  frames: this.anims.generateFrameNumbers("attack", { start: 0, end: 5 }),
}); // end = frameCount - 1
```

Ship it as PNG or **lossless** WebP, never lossy (`asset-pipeline` → PNG dimension listing). slice-spritesheet packs one 256-px row (fine up to 16 frames); for more, repack `runtime/` with `vg asset pack-spritesheet --columns` so no side exceeds 4096 px — mobile GPUs load a wider strip as an empty texture.

## Legs that take turns

An image model draws the same leg in front in both halves of a walk or run, whatever
the words say, and the cycle limps. Paint fixes it: `--paint-legs` asks for one red leg
and one blue leg and names the leading color in every frame. `slice-spritesheet --leg-color`
then gives both legs their own color back, the far one darker, and keeps their shading.

- It also compares the two halves. `frames 1 and 4 have the same leg in front` means that
  one of them is wrong: the painted cells are in `<run>/cells/`, and the prompt says which
  color leads. Repair that frame.
- It cannot see depth. Look for a cell where the blue leg covers the red one, and repair it.
- Do not ask the model to put the colors back: it sometimes invents new ones.
- Skip it for a costume with bright red or strong blue in it, a robe that hides the legs, legs of
  two different colors, or a view from the front or back.
- Arms are not painted, because the model then recolors them without moving them. They tend
  to hold one pose through a run: check the gif, and repair a frame if it matters.

## Fix one frame, not the board

A new board is a new roll for every frame, the good ones too. Repair the bad one:

```bash
# Same arguments as the board, --paint-legs included. Run the prompt as an edit:
# image 1 = the board, image 2 = the anchor, same size.
vg asset sprite-prompt repair --action walk --direction e --frames 8 --pose-board eight \
  --paint-legs --frame 4 --wrong 'the red leg is in front, it must be the blue one'

# The edit redraws its neighbours a little. Take only the repaired frame from it:
vg asset slice-spritesheet <run>/board.png --patch <run>/repaired.png --patch-frames 4 …
```

Make a new board when more than about a third of the frames are wrong, or the grid itself is.

## One size and palette per character

Boards come back at different scales: the same head measured 20 to 28% bigger on one
than on another. `--character <file.json>` fixes the size and palette for all of them.

- The first action writes the file. Start with the **idle or walk**, upright with the
  head clear, and check it before the rest: every later action copies it.
- Later actions find that head, match its size, and use its palette. The line
  `matched: this board drew the character at 81% of its size` says what was corrected.
- A warning that the head wasn't found means that the size was not matched: compare
  the gif with the first action's.
- Raise `--snap-k-colors` to 32 on the first action if the costume loses a color. The
  palette is fixed from then on.
- All actions of a character are pixel-snapped, or none is.

## What `vg asset slice-spritesheet` does (under the hood)

1. **slice / recover** — default is a naive uniform `--rows × --cols` slice (the
   robust path). `--recover` instead re-centers each cell's foreground component to
   rescue a pose that drifted off-grid; it can't split poses that merged into one
   blob, so it falls back to the uniform slice when it can't fill the cells —
   passing `--recover` is always safe. `--frames N` takes the first N cells.
2. `vg asset chroma-clean clean` — key the matte → fringe → despill → decontaminate
   (global speck-removal so dark/low-contrast sprites stay clean).
3. **pixel snap (on by default)** — recover crisp native pixels from the AI's
   fake-pixel "mixels". All frames are assembled into one strip and snapped
   together so the snapper finds a _single_ grid pitch for the action — every frame
   ends up the same scale, so the character doesn't "breathe" size between frames.
   `--no-pixel-snap` keeps the smooth high-res look (for painterly/non-pixel
   sprites); `--snap-k-colors` sets palette size. Needs ≥~512px cells to work well,
   which `six` and `eight` give (see `pixel-art` → `references/pixel-snapper.md`). The snapper is a port of an
   MIT-licensed upstream; attribution in `references/credits.md`.
4. `vg asset normalize-canvas` — place each frame on a shared 256×256 anchor with
   **headroom** (`--char-fill`, default ~0.5 of the cell) so attack arcs and big
   poses never clip the edge. After a pixel snap it scales by a whole multiple
   with nearest sampling, so the grid stays crisp; run by hand on snapped frames,
   pass `--pixel-art`.
5. `vg asset pack-spritesheet` — pack to `spritesheet.png` + manifest.
6. QC of the packed sheet, ending in a verdict (same token in the
   `--json` `qc` field and the human badge, just uppercased there): **`clean`** /
   **`review`** (soft hints to eyeball — size outliers, possible facing flips) /
   **`warn`** (hard defects — empty cells, edge-clipping, foot-baseline wander,
   an inked cell grid). Runs automatically; `--no-qc` skips it. **Read the
   verdict:** on `warn`, repair the frame it names, or make a new board if it names
   most of them; eyeball `review/<action>.gif` on `review`. **`clean` says nothing about
   the poses**: a walk that limps passes, so watch the gif every time. Run it standalone too: `vg asset inspect-image spritesheet.png [--json] [--strict]`, with `--frame WxH` for a sheet that has no JSON beside it. There the verdict is `sheet.verdict` in the `--json`.
   The `grid` check deserves special attention: models routinely ink the cell
   outlines despite the prompt forbidding them, and the uniform slice bakes a
   black rule into every frame. That rule then joins each frame's bounding box,
   so size/baseline/facing get measured against the rectangle rather than the
   character — a `grid` warn makes the rest of the report meaningless, so
   regenerate rather than reading past it.

## Craft

- **Consistency is the whole point.** Prompt "identical character, do not redesign
  between frames," and reference the anchor as identity.
- **Headroom.** Draw the character small with margin (~20–50% of the frame) so
  effects/arcs have room.
- **Grid the model can do.** A 4×3 board holds up to 12 frames, more than any
  budget in `sprite-animation` needs; fewer, larger cells give more pixels to each pose. Past ~12 cells the model loses layout consistency.
- **Make it ONE motion, not N poses.** The model's default failure is each cell as
  a separate dramatic pose, so frames jump around instead of tracing one swing.
  Two prompt moves beat this, both built into `vg asset sprite-prompt pose-board`:
  (1) it always frames the used cells as _consecutive film frames of one continuous
  motion sampled at evenly-spaced instants_; (2) with `--frame-prompt-style specific`
  (the default) it writes per-frame labels as **monotonic spatial progression along a single path**
  (weapon back → wind-up peak → mid-strike across centerline → contact →
  follow-through → recover), not abstract beats. A walk or run is written as two
  halves, the second with the legs swapped.
- **Lock the facing.** The model loves to mirror a cell (often frame 1). The
  pose-board prompt pins facing in _every_ cell;
  `--direction e`/`w` adds a side-profile lock. `vg asset inspect-image` catches gross flips;
  eyeball the gif for subtle ones.
- **Top-down 4-way walkers**: anchor with `--game-view top-down`, then boards
  facing `s`, `n` and `e`; mirror `e` for west (`setFlipX`).
- **Lock the scale.** Same _size_ in every cell on a shared foot baseline — pose
  change fine, scale change not. The prompt says so, and `--character` matches whole
  boards to each other. Neither can un-drift mixed scales inside one board, so `vg asset inspect-image` flags size outliers (sparing monotonic
  pose arcs like a death collapse).
- **Matte.** Flat `#00FF00` (`#FF00FF` if the subject is green). Generate-time
  prompts must forbid baked shadows — the engine adds those.
- **Frame counts** come from `sprite-animation` → Frame budgets; `vg asset sprite-presets`
  gives the action list, fps, loop policy and profiles.

## Remember

One labeled pose-board image, one consistent character, recovered into frames.
Fewer frames than a video clip, but they're the _same_ character across the whole
animation — which is what a game sprite needs most.

For 3D props built the same generate-one-reference-image way (rigged,
procedural Three.js instead of frames), see `image-to-threejs`.
