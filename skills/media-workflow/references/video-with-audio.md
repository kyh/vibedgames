# Video With Audio Recipe

Use this recipe to add narration, sound effects, music, or environmental ambience to a silent video. Two flows depending on whether the audio already exists or should be AI-generated.

## Inputs to collect

- **Source video**: URL or local path.
- **Audio source**: one of:
- existing audio file (URL or local), straight merge
- text prompt for AI-generated SFX / ambience (e.g., "dungeon ambience, distant dripping water")
- text for narration (TTS first, then merge)
- reference music style for AI music generation
- **Sync mode**: does the audio drive the cut, or just sit under existing video?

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

The output is audio only (`result.audio[]`, one file per sample, 2 by default). Pick a take and merge it with the video as in Flow B.

## Flow B: merge existing audio file

When the audio already exists (recorded VO, music track, separate SFX file), use the merge utility:

```bash
URL_VIDEO=$(vg generate upload ./silent.mp4 --field url)
URL_AUDIO=$(vg generate upload ./voiceover.wav --field url)

vg generate run fal-ai/ffmpeg-api/merge-audio-video \
 --video_url "$URL_VIDEO" \
 --audio_url "$URL_AUDIO" \
 --download "./outputs/with-audio/{request_id}_{index}.{ext}" \
 --json
```

For split, mix, extract and the rest, see [utility-endpoints.md](utility-endpoints.md).

## Flow C: TTS narration + merge (chained)

Three steps: generate speech → merge with video → optionally add subtitles.

```bash
URL_VIDEO=$(vg generate upload ./silent.mp4 --field url)

# Step 1: TTS on the default speech model (check the output path with --json first)
URL_AUDIO=$(vg generate speech \
 --text "The gate won't hold. Get to the tower." \
 --field result.audio.url)

# Step 2: merge audio + video
URL_MERGED=$(vg generate run fal-ai/ffmpeg-api/merge-audio-video \
 --video_url "$URL_VIDEO" \
 --audio_url "$URL_AUDIO" \
 --field result.video.url)

# Step 3 (optional): auto-subtitles
vg generate run fal-ai/workflow-utilities/auto-subtitle \
 --video_url "$URL_MERGED" \
 --download "./outputs/with-audio/{request_id}_{index}.{ext}" \
 --json
```

For TTS endpoint selection, see [model-catalog/text-to-audio.md](../../model-catalog/references/text-to-audio.md).

## Flow D: music generation + merge

```bash
URL_VIDEO=$(vg generate upload ./silent.mp4 --field url)

# Step 1: generate music on the default model (check the output path with --json first)
URL_MUSIC=$(vg generate music \
 --prompt "tense orchestral cue, low strings, slow build" \
 --force_instrumental \
 --field result.audio.url)

# Step 2: merge generated music with video
vg generate run fal-ai/ffmpeg-api/merge-audio-video \
 --video_url "$URL_VIDEO" \
 --audio_url "$URL_MUSIC" \
 --download "./outputs/with-audio/{request_id}_{index}.{ext}" \
 --json
```

For another music endpoint, see [model-catalog/text-to-audio.md](../../model-catalog/references/text-to-audio.md).

## Endpoint reference

| Endpoint                                           | Mode                                  | Use when                                           |
| -------------------------------------------------- | ------------------------------------- | -------------------------------------------------- |
| `mirelo-ai/sfx2.0/video-to-audio`                  | video + prompt → synced audio         | Ambient/foley to match video content from a prompt |
| `fal-ai/ffmpeg-api/merge-audio-video`              | video + audio → merged video          | Existing audio file, deterministic merge           |
| `fal-ai/workflow-utilities/auto-subtitle`          | video → video with karaoke-style subs | Add subtitles after audio is in place              |
| `fal-ai/workflow-utilities/add-subtitles-to-video` | video + subtitle file → subbed video  | Provided subtitle text, no transcription           |

## Quality bar

Before returning:

- Audio sync matches visual cuts (especially for foley generated from prompt).
- Speech is intelligible; SFX volume does not drown narration.
- Output runtime equals source video runtime (no truncation).
- For TTS: voice tone matches content (don't pair an upbeat read with a somber scene).
- Output paths come from `downloaded_files[]`.

## Tips

- **AI foley is non-deterministic.** Take 2-3 samples if the first is mistimed and pick the best.
- **Loudness:** master each layer with `vg asset audio-master --lufs <target>` before mixing (`audio` → `references/generating-sound.md`).
- **Subtitles** add accessibility, auto-subtitle tends to get character names wrong; review before publishing.

## Common parameters

```bash
vg generate schema mirelo-ai/sfx2.0/video-to-audio --json
vg generate schema fal-ai/ffmpeg-api/merge-audio-video --json
vg generate schema fal-ai/workflow-utilities/auto-subtitle --json
```

For multi-track audio (BG music + narration + SFX), do multi-step merges or use `fal-ai/workflow-utilities/amix-audio` to combine audio first, then merge with video.
