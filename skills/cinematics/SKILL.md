---
name: cinematics
description: "Cinematography and storytelling: write cinematic image and video prompts for `vg generate` (shot language, camera movement, lighting, lenses, colour grade, blocking) and build cutscenes: multi-shot narrative image, video and audio sequences with storyboards, shot lists, first-to-last-frame chains, continuity and lip-sync. Use when a game needs an intro, cutscene, reveal or ending, when a shot needs direction or a character has to speak on screen, or when generated images and clips look generic."
---

# Direct cinematics

Use this skill when the user needs cinematic direction, not generic "make it
cinematic" prompting. One shot needs "Direct a shot". A cutscene, intro, reveal
or ending needs "Build a sequence" too, with the shot rules for every shot in it.

Load `ai-models` alongside this skill for default endpoint choices.

Write concrete visual direction. Avoid empty prestige words, generic
inspiration copy, fake dialogue and em dashes.

## References

| Reference                                                   | Load when                                                                 |
| ----------------------------------------------------------- | ------------------------------------------------------------------------- |
| [shot-language.md](references/shot-language.md)             | Choosing shot size, angle, camera movement or composition                 |
| [lighting-lens-color.md](references/lighting-lens-color.md) | Choosing lighting, lens, depth of field, colour grade or texture          |
| [shot-examples.md](references/shot-examples.md)             | Writing a single shot's prompt and wanting a pattern                      |
| [shot-planning.md](references/shot-planning.md)             | Planning a sequence: shapes by length, continuity anchors, pacing         |
| [workflows.md](references/workflows.md)                     | Running a sequence: multi-prompt, per shot, first/last frame, audio-first |
| [sequence-examples.md](references/sequence-examples.md)     | Wanting a full storyboard as a pattern: reveal, opening, reunion, item    |
| [character-lipsync.md](references/character-lipsync.md)     | A character speaks on screen: talking head, avatar or lip-sync to a clip  |

## Inputs to collect

Ask only for what affects the shot or its execution.

For any shot:

- Subject and action.
- Medium: still image, video, image-to-video, edit, storyboard frame.
- Genre and mood.
- Framing: close-up, medium, wide, overhead, POV, profile, locked-off.
- Camera motion for video: push-in, dolly, tracking, handheld, crane, drone.
- Lens feel: wide, normal, telephoto, macro, shallow or deep focus.
- Lighting: natural, practical, studio, noir, high key, low key, backlit.
- Output: aspect ratio, duration, first frame, last frame, download path.
- Preferred model, if the user wants a specific cinematography model or
  quality/cost profile; `ai-models` defaults unless the user names one.

For a sequence, also:

- Format: intro cinematic, cutscene, boss or item reveal, story card,
  ending. A trailer is the `trailers` skill.
- Duration of the whole, and the number of shots or allowed range.
- Main subject: character, creature, key item, or location.
- Continuity anchors: character, key item, wardrobe, environment, color,
  and the game's own look (`art/LOOK.md`) so cutscenes match play.
- Source media: first frame, character or item reference, a captured game
  frame, audio track.
- Audio needs: narration, music, sound design, transcript, no audio.

## Genmedia workflow

Follow the standard workflow in the [`generate` skill](../generate/SKILL.md): resolve endpoint → inspect schema/pricing → upload references (first/last frame, style, continuity, character, key item, voiceover) → run (stills inline, video `--async` + `status`, each shot of a sequence on its own) → download to `./outputs/cinema/{request_id}_{index}.{ext}` for a shot or `./outputs/story/{request_id}_{index}.{ext}` for a sequence. Endpoints: the Model routing section below.

## Direct a shot

Build the prompt in this order (the SCLCAM structure):

1. Subject: who or what is in frame.
2. Context: location, time, weather, story moment.
3. Lens/framing: distance, angle, focal length feel, depth of field.
4. Camera motion: only for video or if motion blur is desired.
5. Atmosphere: haze, rain, practicals, reflections, texture.
6. Mood/color: palette, contrast, grade, exposure style.
7. Output controls: aspect ratio, duration, first-frame continuity.

Example structure:

```text
[subject] in [context], framed as [shot size and angle], [lens feel],
[lighting setup], [camera movement if video], [color grade], [texture],
[duration or aspect ratio], [continuity constraints]
```

## Build a sequence

The goal is clear story beats and executable `vg generate` runs. Plan every
sequence as beats first:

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

Use this structure for each shot's prompt:

```text
SHOT [number], [duration]:
[story purpose]. [subject and action]. [location and time]. [camera framing].
[camera movement]. [lighting and color]. [continuity anchor]. [transition or
relationship to previous shot].
```

Keep one shot to one clear action unless the selected model supports multi-shot
or timeline prompting.

Then choose the sequence route:

- Native multi-prompt: use if schema has shot arrays, prompt lists, or timeline fields.
- First/last frame: controlled transitions between key frames.
- Image-to-video per shot: maximum continuity from approved stills.
- Manual per-shot generation: when the model only supports one prompt.
- Audio-first: generate or upload audio, then plan visual shot lengths.
- Lip-sync or talking avatar: [character-lipsync.md](references/character-lipsync.md).

Return a shot table with endpoint, request id, prompt summary, local path, and any continuity issues. Join the clips in shot order with `vg asset trailer-render --video-urls … --clips '<in/out per shot>'` (`--crossfade-seconds` for dissolves, `--music-url` for a bed); it runs on this machine when ffmpeg is installed, else hosted.

## Model routing

Endpoints come from `ai-models`, the one list kept current; this skill
names the task, the catalog names the model. With no model named:

- Stills, keyframes, boards and text-heavy frames: the image default;
  premium, stylised and fast-draft alternatives in `ai-models` →
  `references/text-to-image.md`.
- Motion from a strong frame: the image-to-video default; from a prompt, the
  text-to-video default. Kling V3/O3 when multi-prompt or element controls
  matter; `ai-models` → `references/text-to-video.md` also lists the
  multi-shot and 4K specialists and the fast draft models.
- Shots with a speaking character:
  [character-lipsync.md](references/character-lipsync.md).
- Character continuity: `character-design` first, then this skill's shot
  structure as the variable block.

## Done means

Before returning any shot, check:

- Camera movement is physically plausible for the scene.
- Lens, shot size, and camera angle do not contradict each other.
- Lighting direction is clear and consistent.
- Color grade supports the mood without flattening subject detail.
- Video prompt describes one shot unless the selected model supports multiple
  prompts or shot lists.
- Downloaded files come from `downloaded_files[]`.
- The model's actual schema, not assumptions, drove the final command.

For a sequence, also:

- Shot order has a clear narrative function.
- The first shot is strong enough for the platform.
- Continuity anchors are repeated without bloating every prompt.
- Camera motion is varied but not random.
- Durations add up to the requested runtime.
- Async request IDs and downloaded files are recorded.

If a result looks generic, improve specificity in camera, blocking, light, and
environment before adding more adjectives.
