# Image-to-Image Endpoints

Curated picks across 12 use cases (9 editing, 1 derived maps, 2 quality). The dominant pattern: **instruction-based edit endpoints** (`openai/gpt-image-2.5/flare/edit`, `google/nano-banana-2.1/edit`, `blackforestlabs/flux-3/edit-image`, `fal-ai/nano-banana-pro/edit`) handle most needs. Specialist endpoints come in for outpainting, background removal and high-quality upscaling.

Verify with `vg generate models --endpoint_id <id> --json` before running.

## Editing: premium identity-preserving

Instruction-based edits that preserve character / face / item identity.

- `openai/gpt-image-2.5/flare/edit`: OpenAI · GPT Image 2.5 Flare Edit (the default; up to 16 references)
- `openai/gpt-image-2.5/sunburst/edit`: OpenAI · GPT Image 2.5 Sunburst Edit (tightest scoped edits)
- `openai/gpt-image-2.6/flare/edit`: OpenAI · GPT Image 2.6 Flare Edit (not the default; adds `markup_image_url`, `reasoning_effort`, GIF output)
- `openai/gpt-image-2.6/sunburst/edit`: OpenAI · GPT Image 2.6 Sunburst Edit (not the default)
- `google/nano-banana-3/edit`: Google · Nano Banana 3 Edit (`mask_url` limits the edit to the white area; `background: transparent`)
- `google/nano-banana-2.1/edit`: Google · Nano Banana 2.1 Edit
- `blackforestlabs/flux-3/edit-image`: Black Forest Labs · FLUX.3 Edit
- `fal-ai/nano-banana-pro/edit`: Google · Nano Banana Pro Edit
- `fal-ai/nano-banana-2/edit`: Google · Nano Banana 2 Edit
- `openai/gpt-image-2/edit`: OpenAI · GPT Image 2 Edit
- `bytedance/seedream/v5.5/edit`: ByteDance · Seedream 5.5 Edit (up to 10 references; `background: transparent` with `output_format: png`)
- `fal-ai/bytedance/seedream/v5/lite/edit`: ByteDance · Seedream v5 lite Edit

## Editing: multi-image compositing

Combine multiple references, character + scene, character + costume piece.

- `openai/gpt-image-2.5/flare/edit`: OpenAI (up to 16 input images)
- `google/nano-banana-3/edit`: Google
- `bytedance/seedream/v5.5/edit`: ByteDance (up to 10 input images)
- `openai/gpt-image-2/edit`: OpenAI (up to 16 input images)
- `fal-ai/nano-banana-pro/edit`: Google
- `fal-ai/nano-banana-2/edit`: Google
- `fal-ai/qwen-image-edit-plus`: Alibaba · Qwen Image Edit Plus
- `fal-ai/flux-2/klein/9b/edit`: Black Forest Labs · FLUX.2 klein 9B Edit

## Editing: cheap alternatives

Low-cost edits, quick fixes, draft revisions.

- `fal-ai/flux-2/klein/9b/edit`: Black Forest Labs · FLUX.2 klein 9B Edit
- `fal-ai/flux-2/klein/4b/edit`: Black Forest Labs · FLUX.2 klein 4B Edit

## Inpainting (mask-based)

Instruction-based edits usually do this without a mask; use a mask when the edit must stay inside an exact region.

- `openai/gpt-image-2.5/flare/edit`: OpenAI · GPT Image 2.5 Flare Edit (the default; instruction-scoped edits)
- `openai/gpt-image-2.6/flare/edit`: OpenAI · GPT Image 2.6 Flare Edit (`markup_image_url`: a transparent PNG of circles and arrows drawn over the first image marks where to edit; not with `mask_url`)
- `google/nano-banana-3/edit`: Google · Nano Banana 3 Edit (`mask_url` limits the edit to the white area)
- `openai/gpt-image-2/edit`: OpenAI · GPT Image 2 Edit (mask-based and instruction-based)

## Outpainting / expand

Extend the image beyond its borders.

- `fal-ai/bria/expand`: Bria AI · Expand Image
- `fal-ai/image-apps-v2/outpaint`: Image Outpaint

## Background remove + replace

Remove or replace the background.

- `bria/guided-remove-background`: Bria AI · Guided Remove Background (the default; RMBG's cut, steered by an optional `prompt` naming what to keep)
- `fal-ai/bria/background/remove`: Bria AI · RMBG 2.0
- `fal-ai/bria/background/replace`: Bria AI · Background Replace
- `fal-ai/birefnet`: BiRefNet
- `fal-ai/birefnet/v2`: BiRefNet v2
- `pixelcut/background-removal`: Pixelcut

## Object removal / eraser

Erase an object and reconstruct what's behind it.

- `fal-ai/bria/eraser`: Bria AI · Eraser
- `fal-ai/bria/fibo-edit/erase_by_text`: Bria AI · Fibo Edit (erase by text)
- `fal-ai/qwen-image-edit-plus-lora-gallery/remove-element`: Alibaba · Qwen Edit Plus
- `fal-ai/nano-banana-2/edit`: Google
- `fal-ai/nano-banana-pro/edit`: Google
- `openai/gpt-image-2/edit`: OpenAI

## Relight

Re-render the lighting of a scene.

- `fal-ai/bria/fibo-edit/relight`: Bria AI · Fibo Edit Relight
- `fal-ai/qwen-image-edit-2509-lora-gallery/lighting-restoration`: Alibaba
- `fal-ai/qwen-image-edit-2509-lora-gallery/remove-lighting`: Alibaba
- `fal-ai/qwen-image-edit-plus-lora-gallery/lighting-restoration`: Alibaba
- `fal-ai/qwen-image-edit-plus-lora-gallery/remove-lighting`: Alibaba
- `openai/gpt-image-2/edit`: OpenAI
- `fal-ai/nano-banana-pro/edit`: Google
- `fal-ai/nano-banana-2/edit`: Google

## Character consistency

Same character across multiple variations.

- `openai/gpt-image-2/edit`: OpenAI
- `fal-ai/bytedance/seedream/v5/lite/text-to-image`: ByteDance · Seedream v5 lite
- `fal-ai/nano-banana-2/edit`: Google
- `fal-ai/nano-banana-pro/edit`: Google
- `fal-ai/ideogram/character/edit`: Ideogram V3 Character Edit

## Normal, depth and PBR maps

Maps derived from an image you already have. Use these, not an edit model prompted for "the normal map of this": an edit model redraws the image, so the map drifts off it.

- `google/nano-banana-3/dense-perception`: Google · `task: surface_normals` or `metric_depth`, a PNG aligned 1:1 with the input. The pick for a sprite or any non-tiling image (2D lighting in `direct-pixel-look`).
- `fal-ai/patina`: PATINA · basecolor, normal, roughness, height and metalness maps from a texture or photo, seamless (`maps` picks which). The pick for a tiling surface. To generate the texture too, `fal-ai/patina/material` (text-to-image.md, "Game textures").
- `fal-ai/patina/material/extract`: PATINA · a tiling PBR material pulled from a region of an image (`prompt` names it, e.g. the floor in a concept still).

## Quality: Upscale premium

High-quality upscale for final delivery.

- `google/nano-banana-3/upsample`: Google · Nano Banana 3 Upsample (2K, 4K or 8K; 1–14 images per call; 8K needs a 2K input)
- `fal-ai/topaz/upscale/image`: Topaz Labs
- `clarityai/crystal-upscaler`: ClarityAI · Crystal Upscaler
- `fal-ai/seedvr/upscale/image`: SeedVR2

## Quality: Restoration

Fix blurry, noisy, or damaged images. Modern instruction-based edit endpoints have replaced specialist deblur/denoise models; Topaz upscale is a side path for resolution + light cleanup.

- `fal-ai/topaz/upscale/image`: Topaz Labs (resolution + light cleanup)
- `fal-ai/nano-banana-pro/edit`: Google ("clean up artifacts, sharpen edges")
- `fal-ai/nano-banana-2/edit`: Google
- `openai/gpt-image-2/edit`: OpenAI

## Discovery

```bash
vg generate models --category image-to-image --limit 10 --json
vg generate models "image edit" --json
vg generate docs "image editing" --json
```
