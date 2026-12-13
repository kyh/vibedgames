# Video With Audio Recipe

Use this recipe to add narration, sound effects, music, or ambience to a silent clip. The audio comes from `vg generate` or a file the person already has. Laying it on the picture, stacking layers and setting loudness is `vg asset trailer-render`, which runs on this machine when ffmpeg is installed, else hosted.

## Inputs to collect

- **Source video**: URL or local path.
- **Audio source**: one of:
- existing audio file (URL or local), laid on as is
- text prompt for generated SFX / ambience (e.g., "dungeon ambience, distant dripping water")
- text for narration (TTS first, then lay it on)
- a music brief for generated music
- **Sync mode**: does the audio drive the cut, or just sit under existing video?

## Laying a track on a clip

Every flow below ends with this step. One clip spanning the whole video, one track under it:

```bash
vg asset trailer-render \
 --video_urls ./silent.mp4 \
 --music_url ./line.wav \
 --clips '[{"video":0,"in_seconds":0,"out_seconds":999}]' \
 --width 1280 --height 720 --fps 24 \
 --out ./outputs/with-audio/shot-01.mp4 \
 --json
```

- `--video_urls` and `--music_url` take a local path or a URL `vg generate` returned.
- An `out_seconds` past the end of the video is cut to the video's length.
- The track starts at 0 s, is cut to the clip's length and fades out over the last second (a quarter of the clip if it is under 4 s).
- The mix is normalised to -14 LUFS integrated with a -1 dBTP ceiling (`--lufs`, `--true_peak`); `result.loudness` reports what it measured.
- `--width`, `--height` and `--fps` default to 1920×1080 at 60 fps, so pass the source's own or the clip is letterboxed and resampled. `vg asset video-probe --video_url ./silent.mp4 --json` reports them.
- The clip's own sound is dropped unless you pass `--keep_clip_audio`.

**More than one layer** (narration + music + ambience): lay the most important layer first, then run `trailer-render` again on that output with `--keep_clip_audio` and the next layer as `--music_url`, set under it with `--music_gain_db` (-12 to -18 dB under a voice). One pass per extra layer; each pass re-normalises the whole mix.

## Flow A: generated SFX / ambience (foley synced to the clip)

`mirelo-ai/sfx2.0/video-to-audio` generates sound effects synced to the picture; `text_prompt` names sounds the picture doesn't show (off-screen, ambience bed).

```bash
URL_VIDEO=$(vg generate upload ./silent.mp4 --field url)

vg generate run mirelo-ai/sfx2.0/video-to-audio \
 --video_url "$URL_VIDEO" \
 --text_prompt "dungeon ambience, distant dripping water, low torch crackle" \
 --download "./outputs/with-audio/{request_id}_{index}.{ext}" \
 --async \
 --json
```

The output is audio only (`result.audio[]`, one file per sample, 2 by default). Pick a take and lay it on the clip as above.

## Flow B: existing audio file

When the audio already exists (recorded VO, music track, separate SFX file), lay it on directly with the command in [Laying a track on a clip](#laying-a-track-on-a-clip). Master a raw recording first with `vg asset audio-master` (trims silence, fades, sets loudness).

## Flow C: TTS narration (chained)

Three steps: generate speech, lay it on the clip, optionally add subtitles.

```bash
# Step 1: TTS on the default speech model (check the output path with --json first)
URL_AUDIO=$(vg generate speech \
 --text "The gate won't hold. Get to the tower." \
 --field result.audio.url)

# Step 2: lay the line on the clip
vg asset trailer-render \
 --video_urls ./silent.mp4 \
 --music_url "$URL_AUDIO" \
 --clips '[{"video":0,"in_seconds":0,"out_seconds":999}]' \
 --width 1280 --height 720 --fps 24 \
 --out ./outputs/with-audio/narrated.mp4

# Step 3 (optional): auto-subtitles
URL_NARRATED=$(vg generate upload ./outputs/with-audio/narrated.mp4 --field url)
vg generate run fal-ai/workflow-utilities/auto-subtitle \
 --video_url "$URL_NARRATED" \
 --download "./outputs/with-audio/{request_id}_{index}.{ext}" \
 --json
```

For TTS endpoint selection, see [model-catalog/text-to-audio.md](../../model-catalog/references/text-to-audio.md).

## Flow D: generated music

```bash
# Step 1: generate music on the default model (check the output path with --json first)
URL_MUSIC=$(vg generate music \
 --prompt "tense orchestral cue, low strings, slow build" \
 --force_instrumental \
 --field result.audio.url)

# Step 2: lay the cue on the clip
vg asset trailer-render \
 --video_urls ./silent.mp4 \
 --music_url "$URL_MUSIC" \
 --clips '[{"video":0,"in_seconds":0,"out_seconds":999}]' \
 --width 1280 --height 720 --fps 24 \
 --out ./outputs/with-audio/scored.mp4 \
 --json
```

For another music endpoint, see [model-catalog/text-to-audio.md](../../model-catalog/references/text-to-audio.md).

## Tools and endpoints

| Tool or endpoint                                   | Mode                                  | Use when                                            |
| -------------------------------------------------- | ------------------------------------- | --------------------------------------------------- |
| `mirelo-ai/sfx2.0/video-to-audio`                  | video + prompt → synced audio         | Ambient/foley to match video content from a prompt  |
| `vg asset trailer-render`                          | video + audio → video with audio      | Laying a track on a clip, stacking layers, loudness |
| `vg asset audio-master`                            | audio → mastered audio                | Trimming, fading and levelling one take before use  |
| `fal-ai/workflow-utilities/auto-subtitle`          | video → video with karaoke-style subs | Add subtitles after audio is in place               |
| `fal-ai/workflow-utilities/add-subtitles-to-video` | video + subtitle file → subbed video  | Provided subtitle text, no transcription            |

## Quality bar

Before returning:

- Audio sync matches visual cuts (especially for foley generated from prompt).
- Speech is intelligible; SFX volume does not drown narration.
- Output runtime equals source video runtime (`result.duration_seconds` of the last pass).
- For TTS: voice tone matches content (don't pair an upbeat read with a somber scene).
- Output paths come from `downloaded_files[]` or the `outputs[].path` of each `vg asset` step.

## Tips

- **Generated foley is non-deterministic.** Take 2-3 samples if the first is mistimed and pick the best.
- **Loudness:** master each layer with `vg asset audio-master --lufs <target>` before mixing (`audio` → `references/generating-sound.md`); `trailer-render` sets the final mix level.
- **Subtitles** add accessibility; auto-subtitle tends to get character names wrong, so review before publishing.

## Common parameters

```bash
vg generate schema mirelo-ai/sfx2.0/video-to-audio --json
vg generate schema fal-ai/workflow-utilities/auto-subtitle --json
vg asset trailer-render --help
```
