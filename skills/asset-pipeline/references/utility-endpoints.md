# Utility endpoint reference

## `vg asset` tools first

Video joins, audio on video and loudness run through `vg asset`, on this machine
when ffmpeg is installed, else hosted. Use these before any endpoint below:

- `vg asset trailer-render`: cut clips from one or more videos and join them in
  order (`--clips` in/out points, `--crossfade_seconds`), lay one audio track
  under them (`--music_url`, `--keep_clip_audio` to keep the clips' own sound),
  normalise loudness (`--lufs`, -14 by default) and encode H.264. One clip and
  one track is how audio goes onto a single video
  ([video-with-audio.md](video-with-audio.md)).
- `vg asset frames-to-video`: encode a folder of PNG or JPEG frames as video,
  with an optional `--audio_url` track.
- `vg asset audio-master`: trim, fade and normalise one audio take
  (`--lufs`, -16 by default).
- `vg asset inspect-video`: duration, frame rate, size, scene cuts, silences and
  loudness, and chosen frames exported as PNG by index (the last frame for
  frame bridging).

## Endpoints

These are workflow utility candidates for what the `vg asset` tools don't do.
Verify availability with `vg generate models --endpoint_id <id> --json` or
search, then inspect schema before use.

### Image resize and transform

- `workflowutils/resize-image`: resize to explicit dimensions.
- `workflowutils/resize-to-max-pixels`: resize while preserving aspect ratio.
- `workflowutils/crop-image`: crop with percentage-based coordinates.
- `workflowutils/image-size`: return width and height.
- `fal-ai/workflow-utilities/compress-image`: compress and optionally resize.

### Image compositing and layout

- `workflowutils/composite-image`: layer images together.
- `fal-ai/workflow-utilities/overlay-image`: overlay with position, scale, opacity,
  and stroke.
- `fal-ai/workflow-utilities/concat-image`: concatenate images horizontally or
  vertically.
- `fal-ai/workflow-utilities/image-grid`: create a grid from multiple images.
- `fal-ai/workflow-utilities/add-text-to-image`: add controlled text after generation.

### Image conversion and masks

- `workflowutils/rgba-to-rgb`: convert transparent image to RGB.
- `fal-ai/workflow-utilities/split`: split multiple images into individual outputs.
- `fal-ai/workflow-utilities/merge`: merge multiple images into one output array.
- `workflowutils/sam-hq`: segmentation masks.
- `workflowutils/invert_mask`: invert a mask.
- `workflowutils/blur_mask`: soften mask edges.
- `workflowutils/grow_mask`: expand mask region.
- `workflowutils/shrink_mask`: contract mask region.
- `workflowutils/transparent-image-to_mask`: create a mask from alpha.

### Detection and safety

- `workflowutils/teed`: edge detector.
- `workflowutils/canny`: Canny edge detector.
- `workflowutils/image-preprocessors-canny`: alternate Canny endpoint.
- `workflowutils/face`: face detection or face processing.
- `workflowutils/llm-nsfw-checker`: text safety check.

### Video utilities

- `fal-ai/workflow-utilities/overlay-video`: overlay one video on another.
- `fal-ai/workflow-utilities/setpts-video`: change playback speed. Keep within
  schema bounds.
- `fal-ai/workflow-utilities/add-subtitles-to-video`: add provided subtitles.
- `fal-ai/workflow-utilities/auto-subtitle`: transcribe and add karaoke-style
  subtitles.
- `fal-ai/workflow-utilities/video-to-gif`: convert video segment to GIF.
- `fal-ai/workflow-utilities/gif-to-video`: convert GIF to video.

### Audio utilities

- `fal-ai/workflow-utilities/extract-audio`: extract audio from video.
- `fal-ai/workflow-utilities/split-audio`: split by timestamps.
- `fal-ai/workflow-utilities/merge-audio`: merge files with optional gaps.
- `fal-ai/workflow-utilities/amix-audio`: mix streams with weights and normalization.

### Text utilities

- `fal-ai/workflow-utilities/merge-text`: merge strings with a separator.
- `fal-ai/workflow-utilities/split-text`: split text by delimiter.
- `workflowutils/text-concat`: concatenate text, prompts, or trigger strings.

## Common utility chains

Background replacement:

```text
source image -> sam-hq mask -> invert or refine mask -> new background -> composite-image
```

Social resize:

```text
master asset -> resize 1:1 -> resize 9:16 -> compress-image
```

Subtitled video:

```text
video -> auto-subtitle -> optional setpts-video -> final download
```

Joined cutscene:

```text
clips -> vg asset trailer-render (in/out per clip, music bed) -> auto-subtitle -> final download
```
