# Pipeline patterns

## Fan-out parallel pipeline

Use for multi-scene video, batches, datasets, and variant exploration.

```text
planner -> structured plan
planner -> extract shot 1 -> generate 1 -> utility 1
planner -> extract shot 2 -> generate 2 -> utility 2
planner -> extract shot N -> generate N -> utility N
all outputs -> assembly
```

Rules:

- Planner output must be structured JSON or clearly delimited text.
- Independent lanes can run in parallel.
- Assembly waits until every required lane is complete.
- Record each lane's request ID and downloaded file.

## Sequential compositing chain

Use when each step must preserve the previous result.

```text
base scene -> add key item -> add character -> add effect -> final image -> video
```

Rules:

- One edit pass changes one thing.
- Every edit prompt states what must be preserved.
- Use the previous result URL as the next input when possible.
- Check identity, key item shape, and lighting before advancing.

## Contact sheet then slice

Use for character poses, key item angles, style variants, and dataset panels.

```text
generate grid -> crop panel 1..N -> upscale panel 1..N -> optional video
```

Rules:

- Generate panels in one image when consistency matters.
- Prompt for exact grid layout and no visible borders or gaps.
- Crop by percentage coordinates if the crop utility expects percentages.
- Upscale after crop when final quality matters.

## Frame bridging

Use for long continuous videos.

```text
start image -> clip 1 -> extract last frame -> clip 2 -> extract last frame -> clip N -> join
```

Rules:

- The last frame of one clip becomes the start image of the next clip:
  `vg asset inspect-video --video-url clip-01.mp4 --json` reports
  `result.frame_count`; run it again with `--frames <frame_count - 1>` to
  export that frame as PNG.
- Motion prompt stays short and physically specific.
- Keep visual anchors stable across clips.
- Join only after all clips pass continuity checks, with
  `vg asset trailer-render --video-urls clip-01.mp4,clip-02.mp4,… --clips '<in/out per clip>'`.

## Start/end frame interpolation

Use for precise key item reveals, character motion, and controlled transitions.

```text
start frame -> edit into end frame -> video from start and end
```

Rules:

- Create the end frame by editing the start frame, not independent generation.
- Motion prompt describes only the transition.
- Use degrees, directions, distances, and speed rather than vague movement.

## Multi-modal assembly

Use for narration, music, subtitles, and visual clips.

```text
scene plan -> narration text -> TTS
scene plan -> image prompt -> image -> video
TTS + video -> vg asset trailer-render (per scene)
scene clips -> vg asset trailer-render (join) -> subtitles -> final assembly
```

Rules:

- Visual and audio lanes can run in parallel.
- Lay each scene's audio on its clip before joining: `trailer-render` takes one
  audio track per pass, and the join pass keeps it with `--keep-clip-audio`.
- Keep voice settings consistent.
- Disable generated video audio if external TTS is used and schema supports it.

## Systematic variation matrix

Use for item sets, style exploration, character sheets, and A/B testing.

```text
base prompt + angle A + light A -> output 1
base prompt + angle B + light A -> output 2
base prompt + angle A + light B -> output 3
```

Rules:

- Vary one controlled axis per node when analyzing results.
- Keep all identity and key item constraints identical.
- Avoid random changes when the user needs comparable outputs.
