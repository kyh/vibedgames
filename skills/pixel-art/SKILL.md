---
name: pixel-art
description: "Generate 2D pixel art assets with `vg generate`: characters, still sprites, backgrounds and parallax layers, background removal, and effect sprites derived from generated video. Also clean up fake pixel art with the pixel snapper: recover the true low-resolution pixel grid from upscaled or AI-generated PNGs, palette-quantize and slice known-layout sheets. Use when a game needs pixel art made, not drawn by hand, or when pixel art has soft edges, uneven pixels or far too much resolution. Skip the cleanup for photos, vector art and art already at its native size."
---

# Make pixel art

> Requires a signed-in `vg` CLI; the Vibedgames server holds the model API keys. If `vg` isn't on PATH or says you're not logged in, follow the `vg-setup` skill (no global install needed: `npx -y vibedgames@latest` stands in for `vg`).

Pipeline for 2D pixel art game assets: character → background removal → game backgrounds → FX. Each recipe is independently invokable, run just the part you need.

Always use `--json` so output is machine-readable. Use `--download` to save files locally. Do **not** curl URLs manually, use the `--download` flag.

> **Animated characters go through `spritesheets`** (walk, run, attack, idle, hurt, death, any facing): one labeled pose board per action, sliced and packed into an engine-loadable `spritesheet.png` + manifest, with the character's identity held across the clip. This skill makes the stills (character, props, backgrounds) and the FX.

**Art direction lives in `pixel-art-direction`**: internal resolution, one palette shared by every asset, value planes, the key direction to write into every prompt. Decide it there before the first generation, so these recipes all produce one picture.

**Craft rule (all paths): no baked shadows in the sprite.** Prompt against cast/contact/ground shadows, base ellipses, and floor lines — the engine adds shadows at render time, and a baked-in shadow fights the engine's.

**Ship pixel art as PNG or lossless WebP, never lossy** (why and how: `asset-pipeline` → PNG dimension listing).

**Craft rule: the uniform-pixel-grid rule applies to sprites and tiles only.** FX, weather particles, and swung weapons may scale, rotate, and move sub-pixel — mixed pixel sizes on those layers read smoother, not wrong (every good pixel-art game cheats here). Don't pixel-snap particle/FX layers or force effects onto the sprite grid.

**Convention: keep prompt + model per sequence in a `*-sources.json` next to the assets** (e.g. `combat-fx-sources.json`), so any sheet can be regenerated without the session that made it.

## Execution rules, follow these strictly

1. **Prepare the prompts.** Each `$NAME_PROMPT` stands for text from [references/prompts.md](references/prompts.md). Set the variable or substitute the prompt inline before running the example.

2. **Parallel jobs → async**: fire each `vg generate run --async` as its own Bash tool call, then poll each `vg job status` in sequence (`generate` → § Chaining and polling).

```bash
# Step 1, fire async (each line = its own Bash tool call, returns request_id immediately)
vg generate run fal-ai/nano-banana-pro --prompt "$CHARACTER_STYLE_PROMPT Character: <hero_desc>" --aspect_ratio "1:1" --resolution "1K" --async --json
vg generate run fal-ai/nano-banana-pro --prompt "$CHARACTER_STYLE_PROMPT Character: <enemy_desc>" --aspect_ratio "1:1" --resolution "1K" --async --json

# Poll each request with vg job status fal-ai/nano-banana-pro <request_id> --json.
# Fetch each result once its status is COMPLETED.
vg job status fal-ai/nano-banana-pro <hero_request_id> --result --download ./game-assets/<hero-slug>/character.png --json
vg job status fal-ai/nano-banana-pro <enemy_request_id> --result --download ./game-assets/<enemy-slug>/character.png --json
```

3. **Chaining and polling** follow `generate` (§ Chaining and polling): the next step takes `result.images[0].url`, never `downloaded_files`; a 400 "still in progress" on `status` means wait and poll again, never re-run.

4. **Background removal** is `vg generate remove-background --image_url <url> --prompt "<what to keep>"`, on the catalog's default cut-out model.

5. **`--download` into the game's own folder**, not the shell's cwd (`generate` → § Chaining and polling).

6. **Folder structure**: generated art is staged in `game-assets/<slug>/` inside the game's project folder, never straight into `public/`. Derive the slug from the character description (kebab-case, e.g. `pirate-carrot`). `spritesheets` uses the same folder:

```
game-assets/<slug>/
  character.png                  kept outputs
  character-transparent.png
  backgrounds/layer1-sky.png …
  fx/<effect>.png
  runs/<timestamp>-<subject>/    scratch: boards, cells, re-rolls, probes
```

Create the folders before downloading (`mkdir -p`). Copy a kept file into `public/` only once it is approved.

7. **End summary**: after all downloads complete, print a summary listing every file path and its CDN URL. Format:

```
=== Game Assets: pirate-carrot ===
character game-assets/pirate-carrot/character.png
https://...
layer1-sky game-assets/pirate-carrot/backgrounds/layer1-sky.png
https://...
```

## Models in the stack

These recipes' prompts are written and tested for Nano Banana Pro (it returns PNG and holds a sheet's grid), so they name it instead of the `ai-models` image default. A single non-pixel sprite or prop uses the catalog default with `--background transparent`.

- **Nano Banana Pro**: `fal-ai/nano-banana-pro`, character + background generation; better quality and faster, recommended default
- **Nano Banana Pro Edit**: `fal-ai/nano-banana-pro/edit`, edits that reference the character (image → pixel art, background layers 2–3)
- **Background removal**: `vg generate remove-background` (the `ai-models` default), on every character and cut-out layer
- For another model, see `ai-models`.

## Recipe 1. Generate character

Ask the user: character description (text) or an existing image to convert.

Substitute the prompt text for `$CHARACTER_STYLE_PROMPT` and `$IMAGE_TO_PIXEL_PROMPT` from [references/prompts.md](references/prompts.md) (Recipe 1) inline, then:

```bash
# Text → pixel art character
vg generate run fal-ai/nano-banana-pro \
 --prompt "$CHARACTER_STYLE_PROMPT Character: <character_desc>" \
 --aspect_ratio "1:1" --resolution "1K" \
 --download ./game-assets/<slug>/character.png --json

# Existing image → pixel art, upload source image first, then run edit
vg generate upload /path/to/image.png --json
vg generate run fal-ai/nano-banana-pro/edit \
 --prompt "$IMAGE_TO_PIXEL_PROMPT" \
 --image_urls "[\"<uploaded_url_from_above>\"]" \
 --aspect_ratio "1:1" --resolution "1K" \
 --download ./game-assets/<slug>/character.png --json
```

Read `result.images[0].url` from the tool result — that is `CHARACTER_URL`, needed by Recipes 2 and 4. (`downloaded_files` holds local paths, not urls.)

## Recipe 2. Animated characters

Animated characters are pose boards: use `spritesheets`. Recipe 1's `CHARACTER_URL` is the identity reference for its anchor step, which re-renders the character on a chroma matte that `slice-spritesheet` can key (Recipe 1's white background can't be).

## Recipe 3. Remove backgrounds

```bash
vg generate remove-background --image_url "<character_url>" --prompt "the character" --download ./game-assets/<slug>/character-transparent.png --json
```

**The cut-out is segmentation, not chroma-key.** It removes the background even when the subject shares the background's color — a white-armored character on a white background comes out clean, with the white armor intact. Do **not** reach for ffmpeg `colorkey`/`chromakey` to cut sprite backgrounds: it punches holes in any same-colored part of the subject. It also handles a multi-frame sheet in a single call, keeping every frame, and the result keeps the input's dimensions.

## Recipe 4. Generate backgrounds

**Pipeline note:** Layer 1 (sky) and the isometric map only need `CHARACTER_DESC`, no image reference. Fire Layer 1 async immediately after character generation so it runs in parallel with the character work. Layers 2 and 3 are sequential (each needs the previous layer's URL from the tool result).

**Side-scroller, 3-layer parallax** — substitute the prompt text for `$LAYER1_SKY_PROMPT`, `$LAYER2_MID_PROMPT`, `$LAYER3_FG_PROMPT`, `$ISO_MAP_PROMPT` from [references/prompts.md](references/prompts.md) (Recipe 4) inline.

```bash
# Layer 1, sky/backdrop. Fire async (no image dep) so it runs in parallel with the character work
vg generate run fal-ai/nano-banana-pro --prompt "$LAYER1_SKY_PROMPT" --aspect_ratio "21:9" --resolution "1K" --async --json

# Poll Layer 1, then read its URL from the result
vg job status fal-ai/nano-banana-pro <layer1_request_id> --result --download ./game-assets/<slug>/backgrounds/layer1-sky.png --json

# Layer 2, midground (needs CHARACTER_URL + layer1 URL from above result)
vg generate run fal-ai/nano-banana-pro/edit --prompt "$LAYER2_MID_PROMPT" --image_urls "[\"<character_url>\", \"<layer1_url>\"]" --aspect_ratio "21:9" --resolution "1K" --download ./game-assets/<slug>/backgrounds/layer2-midground.png --json

# Cut layer 2 out
vg generate remove-background --image_url "<layer2_url>" --prompt "the midground scenery" --download ./game-assets/<slug>/backgrounds/layer2-transparent.png --json

# Layer 3, foreground (needs CHARACTER_URL + layer1 URL + layer2-transparent URL from above result)
vg generate run fal-ai/nano-banana-pro/edit --prompt "$LAYER3_FG_PROMPT" --image_urls "[\"<character_url>\", \"<layer1_url>\", \"<layer2_transparent_url>\"]" --aspect_ratio "21:9" --resolution "1K" --download ./game-assets/<slug>/backgrounds/layer3-foreground.png --json

# Cut layer 3 out
vg generate remove-background --image_url "<layer3_url>" --prompt "the foreground scenery" --download ./game-assets/<slug>/backgrounds/layer3-transparent.png --json
```

**Isometric, single top-down map**

```bash
vg generate run fal-ai/nano-banana-pro --prompt "$ISO_MAP_PROMPT" --aspect_ratio "1:1" --resolution "1K" --download ./game-assets/<slug>/backgrounds/map.png --json
```

## Recipe 5. Animated FX from a generated video (explosions, fire, magic)

Real fire/explosion motion beats an AI-drawn frame strip, and you can sidestep alpha extraction entirely with one trick: **generate the effect on pure black, then render it additively** (`BlendModes.ADD`), where black contributes nothing — no background removal needed.

1. **Generate** a short clip on a pure-black background. Use `$EXPLOSION_PROMPT` from [references/prompts.md](references/prompts.md) (Recipe 5) — it prompts hard for a locked-off camera and no smoke/grey haze (grey survives ADD blend and shows as a haze square):

```bash
# Each line is its own Bash tool call; the first returns endpoint_id + request_id
vg generate video --prompt "$EXPLOSION_PROMPT" --aspect_ratio "1:1" --async --json
# once it completes, keep result.video.url — you need it in step 2
vg job status <endpoint_id> <request_id> --result --json
```

2. **Find the active window.** Clips from different models start and end differently, so look before you cut. `vg asset inspect-video` reports `duration_seconds` and `fps` and exports stills at the frame indices you name (indices past the end are skipped):

```bash
vg asset inspect-video --video_url "<video_url>" --frames 0,6,12,24,36,48,72,96,120 \
  --out ./game-assets/<slug>/runs/<timestamp>-explosion --json
```

A still at index i sits at i ÷ `fps` seconds. Look at them: the window starts where the burst appears (usually after a ramp of about 0.5 s) and ends once the decay has faded to black, often the clip's end.

3. **Extract a frame strip.** Sample that window, scale each frame to a power-of-two, and tile into one horizontal sheet. Pin exact dims so Phaser's `load.spritesheet` math is unambiguous — 16 frames at 128² makes a 2048×128 strip. Leave out `--fps`: it is lowered so `--max_frames` spans the whole window (a window under about 1.3 s yields fewer frames; `result.frames` says how many). It runs on this machine when ffmpeg is installed, else hosted from the URL you already have (billed by the second, from $0.01):

```bash
# 16 frames from the burst to the end of the clip, each 128 wide, into a 2048×128 strip
vg asset video-to-sheet --video_url "<video_url>" --start_seconds <burst_start> \
  --cell_width 128 --columns 16 --max_frames 16 \
  --out ./game-assets/<slug>/fx/explosion.png --json
# add --end_seconds <faded> when the clip holds black after the fade; result.cell_width / cell_height / frames are the frame box for load.spritesheet
```

4. **Render additively** — black reads as transparent, flames glow, frames can overlap/jitter without looking wrong:

```ts
this.load.spritesheet("explosion", "assets/explosion.png", { frameWidth: 128, frameHeight: 128 });
this.anims.create({
  key: "explode",
  frames: this.anims.generateFrameNumbers("explosion", { start: 0, end: 15 }), // end = result.frames - 1
  frameRate: 24, // FX timing: `sprite-animation` skill
});
// per blast tile:
this.add.sprite(x, y, "explosion").setBlendMode(Phaser.BlendModes.ADD).play("explode");
```

This same pattern works for muzzle flashes, magic bursts, impact sparks, and portals — anything that reads as emitted light. For solid/opaque FX (smoke, debris) generate a still board on `#00FF00` (Recipe 6, `vg asset chroma-clean clean`); video→sheet is for emitted light only.

**Still-image FX boards use the same two lanes.** `--background transparent` on the gpt-image endpoints fails for glowing effects — it returns alpha≈254 with the glow painted in (solid sprites and props cut fine). Energy art (fire, lightning, magic) goes on flat black, drawn with ADD. Matter art (smoke, debris, liquid) goes on flat `#00FF00` (`#FF00FF` for green effects) → chroma-key + despill.

## Recipe 6. Ability/spell FX boards (12 still frames)

One board per effect: a 4×3 grid of 12 consecutive frames on a Recipe 5 matte (energy on black, matter on `#00FF00`), sliced to a 128-px 12×1 strip. Prompt shape, the slicing chain and the aim/offset rules live in [references/fx-boards.md](references/fx-boards.md); the template is `$FX_BOARD_PROMPT` in [references/prompts.md](references/prompts.md) (Recipe 6).

## Recipe 7. Clean up fake pixel art (snap to the true grid)

For upscaled or AI-generated art that only _looks_ like pixel art: soft or smudged edges, uneven pixels, far too much resolution. The snapper recovers the low-resolution pixel grid already in the image and palette-quantizes it; with `--cols` and `--rows` it snaps a known-layout sheet to one shared grid.

```bash
vg asset pixel-snapper input.png output.png --k-colors 256
vg asset scale-image upscale output.png output-x8.png --factor 8
```

**Read [references/pixel-snapper.md](references/pixel-snapper.md) before the first run.** The rules that decide whether it works:

- Never resize instead: a Lanczos, bilinear or nearest downscale blurs or aliases. Output resolution is discovered, not set.
- Key the background out first, and feed a large source (≥~512px across the subject; a lone character ~1024²). Regenerate larger rather than upscaling a small one.
- `--k-colors 256` for AI renders; 16, 32 or 64 for retro palettes.
- Judge the ×8 nearest-neighbour upscale by eye beside the source. Exactly 64×64 out means the fallback fired; `--strict` makes a collapse exit 1.
- Always snap from the original, once. Skip photos, vector art and art already at its native size.

## Parameters

- **Background layers**: generate in order (1 → 2 → 3). Each references previous layers. Layer 1 keeps background; layers 2 and 3 get background-removed
