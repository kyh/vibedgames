---
name: pick-model
description: "Pick a `vg generate` endpoint for a task, and the default endpoint IDs the media skills use when none is named. Use when choosing a model, or when cost, speed or quality matters."
---

# Pick a model

For procedural models or further edits to generated assets, use the `use-blender` skill and export a GLB.

Endpoint-first navigation for production work. Each modality reference lists curated picks organized by use case (premium quality / fast & cheap / 4K / specialized). Before reaching for free-text search, consult the modality reference that matches the task.

> **Runtime:** For default models, use the connected tools in the table below when available. For catalog searches, schema inspection and custom endpoints, use `vg generate`. The `set-up-vg` skill covers CLI access and sign-in.

## Endpoint-first rule

1. Pick the endpoint ID from the right modality reference.
2. Verify it: `vg generate models --endpoint_id <endpoint_id> --json`.
3. Inspect it: `vg generate schema <endpoint_id> --json`.
4. Check cost when relevant: `vg generate pricing <endpoint_id> --json`.
5. Use text search only if the routed endpoint is missing, deprecated, rejected, or the role is not covered here:

```bash
vg generate models "<task description>" --json
vg generate docs "<topic>" --json
```

Do not invent endpoint IDs.

## Defaults

The endpoint each task uses when the user names none. The Vibedgames MCP server's dedicated tools (`generate_image`, `generate_video`, …) run exactly these.

| Task                         | Default endpoint                           |
| ---------------------------- | ------------------------------------------ |
| Image from a prompt          | `openai/gpt-image-2.6/flare/text-to-image` |
| Image edit / from references | `openai/gpt-image-2.6/flare/edit`          |
| Video from a prompt          | `bytedance/seedance-2.5/us/text-to-video`  |
| Video from an image          | `bytedance/seedance-2.5/us/image-to-video` |
| Speech                       | `elevenlabs/tts/eleven-v4`                 |
| Music                        | `elevenlabs/music/v2.5`                    |
| Sound effect                 | `elevenlabs/sound-effects/v3`              |
| 3D from a prompt             | `meshy/v7.1/text-to-3d`                    |
| 3D from an image             | `meshy/v7.1/image-to-3d`                   |
| 3D from front, left and back | `tripo3d/h3.5/multiview-to-3d`             |
| 3D from front and back only  | `meshy/v7.1/multi-image-to-3d`             |
| Rig + animate a character    | none: `blender_rig` (`references/3d.md`)   |
| Background removal           | `bria/guided-remove-background`            |

GPT Image 2.6 took over from 2.5 as the default. On sprite pose boards (an edit from a reference; one character, ten boards) it is faster at about the same price, but it draws the body about 15% shorter than the reference, and asking for the height in the prompt did not fix it. Its own boards agree with each other. When a sheet must match an older one or a tall reference, run every board of that character on `openai/gpt-image-2.5/flare/edit`. Transparent sprites and UI text are not compared.

Sprites and props: GPT Image 2.6 and Nano Banana 3 take `background: transparent`, which saves a background-removal pass. Normal, depth and PBR maps come from a map endpoint, not an edit prompt (image-to-image.md, "Normal, depth and PBR maps").

## Modality references

Load the reference matching the user's task:

- [text-to-image.md](references/text-to-image.md), image generation from prompt (text-heavy, premium still, fast draft)
- [image-to-image.md](references/image-to-image.md), image editing, inpainting, background removal, upscaling
- [text-to-video.md](references/text-to-video.md), video generation from prompt (highest quality, fast/economical, multi-shot storytelling)
- [image-to-video.md](references/image-to-video.md), video from a reference frame (including audio-driven and lip-sync variants)
- [video-to-video.md](references/video-to-video.md), video edit, restyle, blockout to look target, upscale, background removal
- [3d.md](references/3d.md), 3D models from text or images, rigging and animation clips: the one 3D path
- [text-to-audio.md](references/text-to-audio.md). TTS, music, SFX generation
- [audio-to-text.md](references/audio-to-text.md), speech-to-text (Whisper, ElevenLabs Scribe with diarization)
- [image-to-text.md](references/image-to-text.md). OCR, captioning, VQA, detection, segmentation

## Utility endpoints

For workflow utility endpoints (resize, composite, mask, audio merge, subtitle, etc.), search the catalog with `vg generate models --category <modality>` and inspect the candidates with `vg generate schema <endpoint_id>`.

Utility endpoints are explicit because they are deterministic tools, not creative model choices. Always inspect schema before use.
