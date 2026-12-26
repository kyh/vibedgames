---
name: cinematography
description: "Write cinematic image and video prompts for `vg generate`: shot language, camera movement, lighting, lenses, colour grade, blocking. Use when a shot needs direction, or generated images and clips look generic."
---

# Direct shots

Use this skill when the user needs cinematic direction, not generic "make it
cinematic" prompting. Load references as needed:

- `references/shot-language.md`
- `references/lighting-lens-color.md`
- `references/examples.md`

Load `model-catalog` alongside this skill for default endpoint choices.

Write concrete visual direction. Avoid empty prestige words and em dashes.

## Inputs to collect

Ask only for what affects the shot:

- Subject and action.
- Medium: still image, video, image-to-video, edit, storyboard frame.
- Genre and mood.
- Framing: close-up, medium, wide, overhead, POV, profile, locked-off.
- Camera motion for video: push-in, dolly, tracking, handheld, crane, drone.
- Lens feel: wide, normal, telephoto, macro, shallow or deep focus.
- Lighting: natural, practical, studio, noir, high key, low key, backlit.
- Output: aspect ratio, duration, first frame, last frame, download path.
- Preferred model, if the user wants a specific cinematography model or
  quality/cost profile.

## Genmedia workflow

Follow the standard workflow in the [`generate` skill](../generate/SKILL.md): resolve endpoint → inspect schema/pricing → upload references (first/last frame, style, continuity) → run (stills inline, video `--async` + `status`) → download to `./outputs/cinema/{request_id}_{index}.{ext}`. Endpoints: the Model routing section below.

## Prompt build order

Use the SCLCAM structure:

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

## Model routing

Endpoints come from `model-catalog`, the one list kept current; this skill
names the task, the catalog names the model. With no model named:

- Stills: the image default; premium, stylised and fast-draft alternatives in
  `model-catalog` → `references/text-to-image.md`.
- Motion from a strong frame: the image-to-video default; from a prompt, the
  text-to-video default. Kling V3/O3 when multi-prompt or element controls
  matter (`references/text-to-video.md`).
- A sequence: `storytelling`, with this skill for each shot's language.
- Character continuity: `character-design` first, then this skill's variable
  block.

## Done means

Before returning, check:

- Camera movement is physically plausible for the scene.
- Lens, shot size, and camera angle do not contradict each other.
- Lighting direction is clear and consistent.
- Color grade supports the mood without flattening subject detail.
- Video prompt describes one shot unless the selected model supports multiple
  prompts or shot lists.
- Downloaded files come from `downloaded_files[]`.

If a result looks generic, improve specificity in camera, blocking, light, and
environment before adding more adjectives.
