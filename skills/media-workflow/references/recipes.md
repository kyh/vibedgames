# Workflow recipes

## Multi-scene cutscene

Input: the beat it tells, the game's art direction (`art/LOOK.md`), duration, aspect ratio.

```text
1. Planner creates N scenes with start frame prompt, end frame edit prompt, and motion prompt.
2. Generate start frames in parallel.
3. Edit start frames into end frames in parallel.
4. Run image-to-video for each scene with start and end frames if schema supports it.
5. Download clips.
6. Join the clips in order with `vg asset trailer-render` (in/out per clip).
7. Return clip manifest in playback order.
```

Use `storytelling` and `cinematography` references for shot language.

## Character continuity sequence

Input: approved character reference, scene list.

```text
1. Use character anchor and uploaded reference.
2. Generate approved still for each scene or expression.
3. Run image-to-video per shot from approved stills.
4. Reject clips with face, hair, wardrobe, or age drift.
5. Return shot order and local clip paths.
```

Use `character-design` for anchor and prompt patterns.

## Narrated intro or story card

Input: the script, runtime, voice direction, the game's art direction.

```text
1. Planner creates scene table with narration, visual prompt, and duration.
2. Generate TTS or upload voiceover.
3. Generate images or clips per scene.
4. Lay each scene's audio on its clip with `vg asset trailer-render`
   (video-with-audio.md).
5. Join the scenes with `vg asset trailer-render` (`--keep_clip_audio`), or
   keep them as separate scene files.
6. Add subtitles.
```

Keep narration, subtitles, and visuals aligned by duration.

## Style exploration

Input: a reference asset from the game and the target style family.

```text
1. Build a variation matrix with one changed axis per row.
2. Run image edit or generation nodes in parallel.
3. Download all variants.
4. Return a selection table with style axis, endpoint, output path, and notes.
```

Use systematic variation before random shotgun variation unless the user asks
for broad ideation.

## Store and social batch

Input: the game's key art (or a captured frame), the store or social targets (`distribute` → each portal's listing sizes).

```text
1. Generate or choose master asset.
2. Resize or crop for each platform.
3. Add platform-safe text externally or through text utility.
4. Compress for web delivery.
5. Return outputs grouped by platform and aspect ratio.
```

Do not rely on generated in-image text for the title or copy: set it in the
game's own typeface.
