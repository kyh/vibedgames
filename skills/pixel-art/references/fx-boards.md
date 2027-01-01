# Ability/spell FX boards (Recipe 6)

One generated board per effect gives every ability a silhouette players read at a glance, where a shared particle pack gives five abilities the same yellow starburst.

## Board shape

A 4×3 grid of 12 consecutive frames, no grid lines, labels or numbers, effect ~60% of the cell, same centre and scale in every cell. The prompt carries a per-frame beat list (1–3 anticipation, 4–8 peak, 9–12 decay) and the kit's palette hexes — `$FX_BOARD_PROMPT` in [prompts.md](prompts.md) (Recipe 6). Matte per the Recipe 5 lanes: energy art on flat black (drawn with ADD, never keyed), matter art on flat `#00FF00` (`#FF00FF` for green effects; keyed in step 3 below). `--background transparent` returns alpha≈254 with a painted glow — never rely on it.

```bash
# Fire async (own Bash tool call each; 4 in parallel is fine), then poll
vg generate image --prompt "$FX_BOARD_PROMPT" --quality high --async --json
vg job status <endpoint_id> <request_id> --result --download ./game-assets/<slug>/runs/<timestamp>-<effect>/board.png --json
```

- Cost and time per board: `vg generate pricing <endpoint_id>` (the id the first call returns). Boards made separately with `vg generate run codex --prompt "…"` honour the matte less reliably; eyeball every board before slicing.

## Slicing a board into a strip

Every step keeps the cell grid: the same crop and scale for all 12 frames, so the effect stays centred in a fixed cell and its growth and decay survive. `<run>` is `game-assets/<slug>/runs/<timestamp>-<effect>`.

```bash
# 1. Uniform 4×3 slice. slice-spritesheet writes the raw, unkeyed cells to <run>/cells/frame-01…12.png
#    before it keys anything; those cells are what you keep. Ignore its own spritesheet.png
#    (keyed against #00FF00 and refit to a 256 canvas). --action only names its outputs.
vg asset slice-spritesheet <run>/board.png --action attack --rows 3 --cols 4 --frames 12 \
  --no-pixel-snap --no-qc --out-dir <run>

# 2. Scale every cell to 128 px. The cells are opaque, so the whole cell is the box:
#    one shared downscale, nothing re-centred.
vg asset normalize-canvas --input-dir <run>/cells --out-dir <run>/fx128 \
  --canvas 128x128 --char-fill 1 --pad 0

# 3. Matter boards only: key the #00FF00 matte (pass --chroma '#FF00FF' for a magenta board).
#    Energy boards skip this: their black stays and ADD draws it as nothing.
vg asset chroma-clean clean --input <run>/fx128 --out-dir <run>/fx128 --glob 'frame-*.png'

# 4. Pack the 12×1 strip and its JSON.
vg asset pack-spritesheet --input-dir <run>/fx128 --columns 12 --fps 24 --action <effect> \
  --out game-assets/<slug>/fx/<effect>.png --json-out game-assets/<slug>/fx/<effect>.json
```

No `vg asset` tool keys a black matte (chroma-clean needs a saturated colour), so energy boards stay opaque on black and are drawn with `BlendModes.ADD`. A board whose aspect isn't 4:3 has non-square cells; normalize-canvas keeps their aspect and leaves a clear band at the top of each 128 cell.

## Placing the effect

- **Directional art points RIGHT** (bolt, dagger fan, arrow) and is rotated at runtime toward the aim; move the origin onto the caster with an x-offset.
- **Ground-anchored art needs a vertical offset** from the anchor point (a cloud above the target, a pillar or flames rising from it).
- Register the strip + its prompt row in the `*-sources.json`; a target-anchored effect only plays if the sim emits its ability event (`vfx` skill, "Wiring FX to sim events").
