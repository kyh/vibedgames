# Text-to-Image Endpoints

Curated picks across 8 use cases. The standout families: **OpenAI GPT Image 2.5** (Flare for most work, Sunburst for premium detail; `background: transparent` for sprites; 2.6 listed beside it), **Google Nano Banana** (3 / 2.1 / Pro), **Black Forest Labs FLUX.3**, **ByteDance Seedream v5**, and **ByteDance Dreamina v3.1**. Verify with `vg generate models --endpoint_id <id> --json` before running.

## Premium detail

Key art, splash screens, high-detail concept art.

- `openai/gpt-image-2.5/flare/text-to-image`: OpenAI · GPT Image 2.5 Flare (the default; transparent backgrounds)
- `openai/gpt-image-2.5/sunburst/text-to-image`: OpenAI · GPT Image 2.5 Sunburst (finest detail, slower)
- `openai/gpt-image-2.6/flare/text-to-image`: OpenAI · GPT Image 2.6 Flare (not the default; adds `reasoning_effort`, GIF and SVG output)
- `openai/gpt-image-2.6/sunburst/text-to-image`: OpenAI · GPT Image 2.6 Sunburst (not the default; finest detail, slower)
- `google/nano-banana-3`: Google · Nano Banana 3 (up to 8K; `background: transparent`; `thinking_level high` for dense compositions)
- `google/nano-banana-2.1`: Google · Nano Banana 2.1 (up to 4K)
- `blackforestlabs/flux-3/text-to-image`: Black Forest Labs · FLUX.3
- `bytedance/seedream/v5/pro/text-to-image`: ByteDance · Seedream 5.0 Pro
- `openai/gpt-image-2`: OpenAI · GPT Image 2 (use `quality=high`, expensive)
- `fal-ai/nano-banana-pro`: Google · Nano Banana Pro
- `fal-ai/nano-banana-2`: Google · Nano Banana 2
- `fal-ai/bytedance/seedream/v5/lite/text-to-image`: ByteDance · Seedream v5 lite

## Premium stylized

Illustrated, painterly and stylized output: card art, UI illustration, stylized key art.

- `openai/gpt-image-2`: OpenAI
- `google/nano-banana-3`: Google
- `fal-ai/nano-banana-pro`: Google
- `fal-ai/nano-banana-2`: Google
- `fal-ai/ideogram/v3`: Ideogram
- `fal-ai/bytedance/seedream/v5/lite/text-to-image`: ByteDance · Seedream v5 lite
- `fal-ai/bytedance/dreamina/v3.1/text-to-image`: ByteDance · Dreamina v3.1

## Fast / cheap drafts

Quick iteration, low-cost drafts.

- `blackforestlabs/flux-3/klein/text-to-image`: Black Forest Labs · FLUX.3 Klein
- `bytedance/seedream/v5/flash/text-to-image`: ByteDance · Seedream 5 Flash
- `google/nano-banana-2-lite`: Google · Nano Banana 2 Lite (sub-2s)
- `fal-ai/flux-2/klein/4b`: Black Forest Labs · FLUX.2 klein 4B
- `fal-ai/flux-2/klein/9b`: Black Forest Labs · FLUX.2 klein 9B
- `fal-ai/flux-2/flash`: Black Forest Labs · FLUX.2 flash
- `fal-ai/z-image/turbo`: Alibaba · Z-Image Turbo

## 4K / ultra-res

Models capable of 2K-4K output.

- `openai/gpt-image-2`: OpenAI
- `fal-ai/nano-banana-pro`: Google
- `fal-ai/nano-banana-2`: Google
- `fal-ai/bytedance/seedream/v5/lite/text-to-image`: ByteDance

## Text rendering / typography

Readable text inside the image, posters, UI, packaging.

- `openai/gpt-image-2`: OpenAI · best-in-class typography
- `fal-ai/nano-banana-pro`: Google
- `fal-ai/nano-banana-2`: Google
- `fal-ai/bytedance/seedream/v5/lite/text-to-image`: ByteDance
- `fal-ai/bytedance/dreamina/v3.1/text-to-image`: ByteDance · particularly strong with Asian languages

## Anime / manga / stylized

Anime, manga, game concept-art styles. Modern endpoints with strong style + character handling fit here too.

- `openai/gpt-image-2`: OpenAI
- `fal-ai/nano-banana-pro`: Google
- `fal-ai/nano-banana-2`: Google
- `fal-ai/ideogram/v3`: Ideogram
- `fal-ai/recraft/v4/pro/text-to-image`: Recraft V4 Pro
- `fal-ai/bytedance/seedream/v5/lite/text-to-image`: ByteDance
- `xai/grok-imagine-image`: xAI · Grok Imagine

## Vector / SVG / transparent background

- `openai/gpt-image-2.5/flare/text-to-image` and `google/nano-banana-3` with `background: transparent` (PNG): a cut-out sprite, icon or foliage card with no removal pass
- `google/nano-banana-3/svg-layering`: a raster image split into editable SVG layers
- `openai/gpt-image-2.6/flare/text-to-image` with `output_format: svg` (`num_images` 1): a vector icon or logo straight from the prompt
- `fal-ai/recraft/v4/text-to-vector`: Recraft V4 (Vector)
- `fal-ai/recraft/v4/pro/text-to-vector`: Recraft V4 Pro (Vector)

## Open-weights (commercial-friendly)

Open-weight, fine-tunable models.

- `fal-ai/flux-2/klein/4b`: Black Forest Labs
- `fal-ai/flux-2/klein/9b`: Black Forest Labs
- `fal-ai/qwen-image-2512`: Alibaba · Qwen Image 2512
- `fal-ai/z-image/base`: Alibaba · Z Image Base
- `fal-ai/z-image/turbo`: Alibaba · Z-Image Turbo

## Game textures, skyboxes & UI plates

Prompt patterns for 2D assets consumed by a game engine (Phaser/Three.js):

- **Tileable/seamless textures** (ground, walls, terrain albedo): prompt
  "seamless tileable texture, orthographic top-down view, uniform diffuse
  lighting, no shadows, no perspective, no vignette" + the material ("mossy
  cobblestone", "cracked asphalt"). Baked-in shadows and perspective are the
  two failure modes that break tiling — reject and regenerate. Verify by
  tiling the result 2×2 before shipping.
- **A full PBR material** (3D ground, walls, floors): `fal-ai/patina/material`
  takes the material prompt and returns a tiling basecolor plus normal,
  roughness, height and metalness maps (`tiling_mode` both / horizontal /
  vertical; `upscale_factor` 2 or 4). For a texture you already have, a
  generated albedo or a photo, `fal-ai/patina` predicts the same maps from
  it (`maps` picks which; image-to-image.md, "Normal, depth and PBR
  maps"). In three.js only the basecolor is `SRGBColorSpace`; the
  data maps stay `NoColorSpace`.
- **Trim sheets & decals** (panel lines, hazard stripes, window bands, lane
  glyphs): prompt flat orthographic strips on a plain background; generate
  at the aspect they'll be sliced at (`google/nano-banana-3` takes 4:1, 8:1
  and their portrait twins).
- **Sky / background plates**: prompt "layered depth, readable horizon line,
  no foreground subject" — a centered subject ruins a backdrop. For Three.js
  skydomes ask for wide aspect (2:1 or wider) so the wrap doesn't stretch.
- **HUD icons, logos, badges**: generate on plain/transparent background
  (`fal-ai/recraft/v4/text-to-vector` for crisp scalable marks), strong
  silhouette, no tiny text.

## Family-specific prompting

For prompt-craft details, see the `model-prompting` skill:

- GPT Image 2.5, 2.6 and 2 → [model-prompting/references/gpt-image-2.md](../../model-prompting/references/gpt-image-2.md)
- Kling family → [model-prompting/references/kling.md](../../model-prompting/references/kling.md)

## Discovery

```bash
vg generate models "text to image" --json
vg generate models --category text-to-image --limit 10 --json
vg generate docs "text to image" --json
```
