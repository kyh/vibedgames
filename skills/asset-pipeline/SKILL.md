---
name: asset-pipeline
description: "Prepare game assets, chain voice, animation and video generation, validate manifests and normalize sprite sheets and tilesets. Use when assets need fixing, checking or chaining before they go into the game."
---

# Prepare game assets

- For narration, batch generation and custom multi-step chains, follow [multi-step media](references/media.md). The [video sound](references/video-with-audio.md) guide covers individual shots. Cutscenes, talking portraits and lip-sync are `cinematics`.
- For 3D authoring, use the `blender` skill. Inspect and optimize the resulting GLB with `vg asset inspect-model` and `vg asset optimize`, and compress textures that fill graphics memory with `vg asset texture-compress --format ktx2` (loading them: `threejs` → `modules/asset-loader.md`).
- For sprites and tiles, build the manifest below and check it against the files before shipping.

`vg asset` commands keep a game's art pipeline consistent and debuggable. Run from repo root. No Python, no `uv`, nothing to install beyond `vg`.

## Asset index theory

An asset index (manifest) is the single source of truth for game art — centralized loading by logical name, frame metadata (grid dims, sequences, timing), and validation that disk matches code.

Conventions that worked:

- Prefer a **native** manifest format (Lua table for Love2D) but keep it **JSON-shaped** for export.
- Categorize by **how the asset is used**, not by size.
- Pick a **tile size** first for tilesets, then derive `columns/rows`.
- Treat sprite sheets as **sparse**: store **non-empty** `{col,row}` frames (alpha-based), don't assume a full grid.
- Use **stable, sanitized keys**; keep `path` as on-disk truth (case + spaces preserved).
- Always run a **coverage check** after asset changes.

### Output formats

- **JSON** (preferred) — universal, any engine.
- **Lua table** — Love2D / Lua projects.

### Asset categories

| Category       | Purpose                                     | Key metadata                                                              |
| -------------- | ------------------------------------------- | ------------------------------------------------------------------------- |
| `backgrounds`  | Parallax/scrolling layers, static backdrops | `path`, `width`, `height`                                                 |
| `tilesets`     | Grid-based level tiles                      | `path`, `tileWidth`, `tileHeight`, `columns`, `rows`, `margin`, `spacing` |
| `images`       | Static sprites (no animation)               | `path`, `width`, `height`                                                 |
| `spritesheets` | Animated sprites                            | `path`, `frameWidth`, `frameHeight`, `fps`, `frames` or `animations`      |

### Manifest structure

```json
{
  "meta": {
    "version": 1,
    "root": "assets/game",
    "defaultFps": 10
  },
  "backgrounds": {
    "clouds": { "path": "Backgrounds/clouds.png", "width": 256, "height": 128 }
  },
  "tilesets": {
    "desert": {
      "path": "Tilesets/desert.png",
      "width": 192,
      "height": 96,
      "tileWidth": 16,
      "tileHeight": 16,
      "columns": 12,
      "rows": 6
    }
  },
  "images": {
    "deco": {
      "bush": { "path": "Deco/bush.png", "width": 32, "height": 16 }
    }
  },
  "spritesheets": {
    "enemies": {
      "chicken": {
        "path": "Enemies/chicken.png",
        "width": 224,
        "height": 64,
        "frameWidth": 32,
        "frameHeight": 32,
        "columns": 7,
        "rows": 2,
        "animations": {
          "idle": {
            "fps": 6,
            "frames": [
              [0, 0],
              [1, 0]
            ]
          },
          "run": {
            "fps": 10,
            "frames": [
              [0, 1],
              [1, 1],
              [2, 1],
              [3, 1]
            ]
          }
        }
      }
    }
  }
}
```

Frames are `[column, row]` pairs, zero-based (`[0,0]` = first cell). Grid is `frameWidth × frameHeight`. Use explicit `frames` for sparse sheets; group sequences + timing under `animations`.

Sparse also means **padding cells inside a row**: a non-square pack lays clips on a fixed-width sheet (8 wide: idle = cells 0–5, walk = 8–13, cells 6/7/14/15 blank), so a naive `start..end` range sweeps blank frames into the clip. Stop each range before the padding — `vg asset inspect-image sheet.png --frame WxH` lists the filled columns of each row. And derive `frameWidth` from the **smallest** PNG width in the pack folder (`vg asset inspect-image <folder>`), not the biggest: the widest file is usually a strip of several cells.

### Workflow: Building an asset index

1. **Inventory** — `vg asset inspect-image <folder>` for all PNG dimensions.
2. **Probe sheets** — `vg asset inspect-image <sheet> --frame WxH` for the cells with art and faulty frames.
3. **Categorize** — background / tileset / static image / spritesheet.
4. **Define animations** — frame sequences + fps for spritesheets.
5. **Write manifest** — JSON (or Lua for Love2D).
6. **Validate** — `vg asset manifest-check` for manifest ↔ disk sync.

## Animation normalization

When importing frames from pose boards or hand-made strips into game-sized frames, **preserve sequence framing first, normalize second, derive collision/body bounds only after the normalized export exists.**

- Use one **approved in-game frame** as the size reference, one **shared runtime anchor** for placement, one **shared scale** for the whole sequence (don't scale frames independently unless the source is genuinely inconsistent).
- Pick the shared-scale reference deliberately:
  - **the median of the lower frames** for attack/hurt — taller frames shouldn't rescale the character.
  - **the first frame** for crouch-like states — frame `01` matches idle height, later frames stay shorter.
- Align with a stable rule (**fixed center + fixed bottom**, or your runtime anchor). Don't re-center each frame from its own silhouette unless frames were hand-authored as isolated cells.

Why: per-frame cropping/alignment creates fake drift ("skateboarding"); per-frame scaling shrinks tall poses; many "animation" problems are registration problems from import.

If a character looks like it's **floating above its shadow** or stands at different heights by direction, check visible alpha bounds: measure the lowest non-transparent pixel per frame, compare the bottom baseline across directions/states, normalize PNG frames so feet land on a shared baseline (commonly `bottomY = frameHeight - 1`), then tune engine sprite origin / shadow offsets. Don't use the manifest as the first fix for bad foot placement — it describes size/atlas/frame/fps/pivot but can't repair transparent padding inside the PNG. Nearest-neighbor import preserves pixels; if in-betweens still look soft, the softness is in the source frames.

## Tools

### Manifest coverage check (`vg asset manifest-check`)

Verify every PNG on disk appears in the manifest and vice versa.

`missing` is art on disk the manifest never declares (it will never load);
`extra` is art the manifest promises that nobody shipped (it 404s at runtime).
Relative paths resolve through `meta.root`, in both Lua and JSON manifests.

```bash
vg asset manifest-check
vg asset manifest-check --manifest path/to/assets_index.lua --root assets
vg asset manifest-check --json tmp/coverage.json
vg asset manifest-check --strict   # exit 1 on any mismatch
```

Pass `--strict` from a script or CI: without it the command reports the
mismatch and still exits 0, which reads as a pass.

### Manifest export (`vg asset manifest-export-json`)

Export `assets_index.lua` (Love2D-style) to a portable `assets_index.json`. By default it folds `meta.root` into every `path`, rewrites them relative to `--out`'s folder, and sets `meta.root` to `"."` — so the JSON works from wherever it lands. Write it next to the assets it describes if you want the result copyable/zippable; exporting to a `tmp/` sibling gives correct-but-`../`-prefixed paths. `--keep-paths` leaves the manifest's own paths and root untouched.

```bash
vg asset manifest-export-json --manifest path/to/assets_index.lua --out path/to/assets_index.json
```

### Image and sheet report (`vg asset inspect-image`)

Without `--frame` it lists PNG sizes, for files or whole folders (`assets/` by default). With `--frame WxH` it also reports each sheet's grid, the cells with art and the faulty frames. A sheet with its `pack-spritesheet` JSON beside it needs no `--frame`.

```bash
vg asset inspect-image assets/                              # every PNG's size
vg asset inspect-image sheet.png --frame 32x32              # filled columns per row, then the verdict
vg asset inspect-image sheets/ --frame 16x16 --json > tmp/sheets.json
```

In the JSON, `sheet.occupied` holds the zero-based `[column, row]` cells with art: build `frames` arrays from it. `sheet.checks` counts frames from 1. A sparse sheet's padding cells count as blank frames, so expect an `empty` warning there and don't gate it with `--strict`. What each check means is in `spritesheets`.

### Sprite baseline audit/fix (`vg asset sprite-baseline`)

Audit visible alpha bounds inside a sheet grid and optionally write baseline-corrected copies. Use when a character floats above its shadow in one direction, a directional idle was made from an attack frame, AI sheets have inconsistent transparent padding under the feet, or engine origins are correct but visual foot placement differs. It's a runtime export guardrail — it verifies final PNG frames agree with engine sprite-origin/shadow assumptions, not animation quality.

```bash
# Report per-frame alpha bounds, visible bottom pixel, required shift.
vg asset sprite-baseline public/assets/kaede --frame 256x256 --json tmp/kaede-baselines.json

# Write fixed copies whose visible feet land on y=255 (staged like generated art, `pixel-art` Execution rule 6).
vg asset sprite-baseline public/assets/kaede --frame 256x256 --target-bottom 255 --out-dir game-assets/kaede/runs/<timestamp>-baseline

# Also normalize horizontal center (for idle/standing sources).
vg asset sprite-baseline public/assets/kaede/idle-n.png --frame 256x256 --target-bottom 255 --target-center-x 128 --out game-assets/kaede/runs/<timestamp>-baseline/idle-n.png
```

### Smaller sheets

Shrinking sheets for shipping: pixel art goes to **lossless** WebP (`sharp().webp({ lossless: true })` in the build). Lossy WebP makes flat-colour sheets 51–85% _bigger_ than the PNG and blurs the pixel grid; lossless is the only mode that wins on both.

### Tileset/tilemap exports and editor (`vg asset tilemap-editor`)

Manifest-driven checks that `tileWidth`/`tileHeight` grid math and `columns`/`rows` are what you think they are. A wrong `margin` or `spacing` is invisible in the manifest and shows up in-game as tiles sheared by a pixel — these exports make it obvious before that happens.

Start with the self-test map: it places every non-empty tile at its own coordinate, so rendering it should reproduce the tileset exactly. If the render doesn't match the sheet, the grid metadata is wrong.

```bash
# Grid-overlay PNG for a tileset
vg asset tilemap-editor \
  --manifest path/to/assets_index.json --tileset <tileset_name> \
  --export-tileset-grid tmp/tileset_grid.png --label-ids --scale 6 --trim

# Self-test tilemap (all non-empty tiles in-place) and render it
vg asset tilemap-editor \
  --manifest path/to/assets_index.json --tileset <tileset_name> \
  --make-selftest-map tmp/selftest.json
vg asset tilemap-editor \
  --manifest path/to/assets_index.json --map tmp/selftest.json \
  --export-map-render tmp/selftest.png --scale 6 --trim

# Background color + fill rectangles behind tiles (concept mockups)
vg asset tilemap-editor \
  --manifest path/to/assets_index.json --map tmp/selftest.json \
  --export-map-render tmp/selftest_bg.png --scale 6 --bg '#77cfd8' --fill-rect '0,40,24,6,#12a7d5'
```

#### Painting a map by hand (`--edit`)

`--edit` serves a painting editor over loopback and prints a URL — nothing to
install, and the map format is the same one the exports read. Left-click paints
the selected tile, right-click erases, dragging strokes; arrows move the cursor,
WASD moves the palette selection, `[`/`]` switch tileset, `+`/`-` zoom, `G`
toggles the grid, `Ctrl-S`/`F5` saves and `Ctrl-L`/`F9` reloads.

```bash
vg asset tilemap-editor \
  --manifest path/to/assets_index.json --map maps/level1.json --edit
```

The URL includes a per-run token that every request must repeat, and saves are
refused outside the working directory (`--write-root` moves that boundary).
`--port` pins the port; without it the OS picks a free one.

An agent generally does not need this — generating a map JSON directly is
faster, and `--export-map-render` is how you check it. Reach for `--edit` when a
human wants to lay out a level by eye.
