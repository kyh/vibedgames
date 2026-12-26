---
name: storytelling
description: "Build multi-shot narrative image, video and audio sequences with `vg generate`: storyboards, shot lists, first-to-last-frame chains, continuity. Use when a game needs an intro, cutscene, reveal or ending."
---

# Tell a story

Use this skill when the user wants a sequence, not a single asset. Load
references as needed:

- `references/shot-planning.md`
- `references/workflows.md`
- `references/examples.md`

Load `model-catalog` alongside this skill for default endpoint choices.

The goal is to produce clear story beats and executable vg generate runs. Avoid
generic inspiration copy, fake dialogue, and em dashes.

## Inputs to collect

Ask only when missing information affects execution.

- Format: intro cinematic, cutscene, boss or item reveal, story card,
  ending. A trailer is the `trailer` skill.
- Duration and aspect ratio.
- Number of shots or allowed range.
- Main subject: character, creature, key item, or location.
- Continuity anchors: character, key item, wardrobe, environment, color,
  and the game's own look (`art/LOOK.md`) so cutscenes match play.
- Source media: first frame, character or item reference, a captured game
  frame, audio track.
- Audio needs: narration, music, sound design, transcript, no audio.
- Preferred model: `model-catalog` defaults unless the user names one.

## Genmedia workflow

Follow the standard workflow in the [`generate` skill](../generate/SKILL.md): resolve endpoint → inspect schema/pricing → upload references (first frame, character, key item, voiceover) → run each shot `--async` + `status` → download to `./outputs/story/{request_id}_{index}.{ext}`. Endpoints: the Model routing section below.

Then choose the sequence route:

- Native multi-prompt: use if schema has shot arrays, prompt lists, or timeline fields.
- First/last frame: controlled transitions between key frames.
- Image-to-video per shot: maximum continuity from approved stills.
- Manual per-shot generation: when the model only supports one prompt.
- Audio-first: generate or upload audio, then plan visual shot lengths.
- Lip-sync or talking avatar: `asset-pipeline` → `references/character-lipsync.md`.

Return a shot table with endpoint, request id, prompt summary, local path, and any continuity issues. Join the clips in shot order with `vg asset trailer-render --video_urls … --clips '<in/out per shot>'` (`--crossfade_seconds` for dissolves, `--music_url` for a bed); it runs on this machine when ffmpeg is installed, else hosted.

## Shot planning

Plan every sequence as beats first:

1. Hook: immediate visual reason to keep watching.
2. Setup: who, what, where, and why it matters.
3. Development: movement, discovery, proof, or escalation.
4. Turn: reveal, transformation, result, or emotional change.
5. Close: final image, the hand-off back into play, or unresolved mood.

For each shot, write:

- Shot number and duration.
- Story purpose.
- Visual prompt.
- Continuity anchor.
- Input reference, if any.
- Genmedia endpoint.
- Expected output path.

## Prompt build order

Use this structure for each shot:

```text
SHOT [number], [duration]:
[story purpose]. [subject and action]. [location and time]. [camera framing].
[camera movement]. [lighting and color]. [continuity anchor]. [transition or
relationship to previous shot].
```

Keep one shot to one clear action unless the selected model supports multi-shot
or timeline prompting.

## Model routing

Endpoints come from `model-catalog`, the one list kept current; this skill
names the task, the catalog names the model. With no model named:

- Each shot: the text-to-video or image-to-video default; `model-catalog` →
  `references/text-to-video.md` lists the multi-shot and 4K specialists
  (Kling V3/O3) and the fast draft models.
- Keyframes, boards and text-heavy frames: the image default.
- Shots with a speaking character: `asset-pipeline` →
  `references/character-lipsync.md`.

## Done means

Before returning:

- Shot order has a clear narrative function.
- The first shot is strong enough for the platform.
- Continuity anchors are repeated without bloating every prompt.
- Camera motion is varied but not random.
- Durations add up to the requested runtime.
- Async request IDs and downloaded files are recorded.
- The model's actual schema, not assumptions, drove the final command.
