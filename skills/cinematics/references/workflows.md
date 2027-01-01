# Sequence workflows

## Native multi-prompt sequence

Use only when schema supports multiple prompts, shot arrays, scenes, timeline,
or keyframe-like fields.

1. Inspect schema and identify the exact multi-shot fields.
2. Convert the story into concise shot prompts.
3. Keep one continuity anchor outside the repeated shot details if schema
   supports a global prompt.
4. Run async and download the completed result.
5. Check whether the model returned one video or per-shot files.

## Manual per-shot video

Use when the model supports only one shot at a time.

1. Create a shot table.
2. Generate or upload a reference frame for each shot.
3. Run each shot with unique download templates.
4. Record endpoint, request id, prompt, local output path, and defects.
5. Join the clips in shot order with `vg asset trailer-render --video_urls …
   --clips '<in/out per shot>'` (`--crossfade_seconds` for dissolves,
   `--music_url` for a bed).

## First-frame to last-frame

1. Generate or choose the opening frame.
2. Generate or choose the target final frame.
3. Upload both frames if local.
4. Inspect schema for accepted first/last frame fields.
5. Prompt the transition as one physical motion or transformation.
6. Run async and download.

## Character narrative

1. Use `character-design` to create or confirm the anchor.
2. Build shot variables around action, expression, and location.
3. Use image-to-video from approved stills when identity drift matters.
4. Compare each result to the anchor before advancing to the next shot.

## Key item narrative

1. Write the item's anchor (silhouette, materials, markings) from its
   approved reference.
2. Plan the sequence around hook, context, reveal, use, final frame.
3. Use the same item reference for every shot if the schema allows it.
4. Keep motion modest where the item's shape must hold.

## Audio narrative

1. Generate narration, music or sound with `vg generate speech|music|sound`
   (defaults in `ai-models`); search only for a role those don't cover.
2. Inspect schema and run audio jobs with `--download`.
3. Use transcript or beat timing to set shot durations.
4. Return audio path and visual clip paths separately unless a model produces
   combined audio-video output.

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

Use [shot-language.md](shot-language.md) and [lighting-lens-color.md](lighting-lens-color.md) for shot language.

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
   (`asset-pipeline` → `references/video-with-audio.md`).
5. Join the scenes with `vg asset trailer-render` (`--keep_clip_audio`), or
   keep them as separate scene files.
6. Add subtitles.
```

Keep narration, subtitles, and visuals aligned by duration.
