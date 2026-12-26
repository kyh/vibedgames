# Prompting GPT Image 2.x

OpenAI's image models. Excel at detailed images with fine typography. Three modes: text-to-image, edit, and multi-image compositing. One guide covers GPT Image 2.6, 2.5 and 2: OpenAI publishes a single prompting guide for them, and the endpoints share their core parameters, so a prompt written for one runs on the others unchanged. 2.6 adds the controls in "GPT Image 2.6 additions" below.

Endpoints:

- `openai/gpt-image-2.5/flare/text-to-image` and `/flare/edit`: the default (`vg generate image`), faster than GPT Image 2 at comparable or better quality
- `openai/gpt-image-2.5/sunburst/text-to-image` and `/sunburst/edit`: finest detail and the tightest scoped edits, slower
- `openai/gpt-image-2.6/flare/text-to-image`, `/flare/edit`, `/sunburst/text-to-image` and `/sunburst/edit`: the newest, not the default yet. Same quality levels, size limits and per-token rates as 2.5; OpenAI says it generates 50% faster. Switch after a side-by-side on game prompts (sprites with transparent background, UI text, edits)
- `openai/gpt-image-2` and `openai/gpt-image-2/edit`: the previous generation

Edit endpoints take one image to edit or up to 16 to composite.

## Key strengths

- Text rendering and typography
- UI / interface design with proper hierarchy
- Reliable object placement and geometric accuracy in edits
- Up to 16 reference images for compositing tasks
- On 2.5: edits that hold over several rounds, and a style that holds across a run of generations

## Prompt structure: five-section template

GPT Image responds to organized, structured input:

```text
Scene: [environment, lighting, time of day]
Subject: [main focus, who/what]
Important details: [materials, texture, lighting, camera angle, mood]
Use case: [key art, item icon, HUD/UI plate, character sheet, etc.]
Constraints: [no watermark, preserve face, no logos, etc.]
```

The fifth slot is where most mediocre prompts fail silently. Describe the idea without bounding it and the model gets inventive in directions you will regret. Keep exclusions to what would ruin the image: every "no X" removes something from the picture.

## Anti-slop rules

**1. Visual facts beat vague praise.** Replace "stunning, incredible, masterpiece" with "overcast daylight, brushed aluminum, soft bounce light, 50mm feel."

**2. Style tags need visual targets.** Instead of "minimalist brutalist title card," specify "cream background, heavy black sans serif, asymmetrical type block, generous negative space."

**3. Say the real thing.** Use explicit language. "inventory slot", "health bar", "preserve the face", rather than mood language.

**4. In edits, separate change from preserve.** Structure edits with clear "change only X" and "keep everything else the same" sections.

**5. Treat text like typography.** Wrap literal text in quotes or ALL CAPS; specify font style, size, color, placement. Spell difficult words letter-by-letter if needed.

**6. One revision per turn.** Small iterative edits outperform giant rewrites.

## Three operational modes

### Mode 1: Generate from scratch

Endpoint: `openai/gpt-image-2.5/flare/text-to-image` (`vg generate image`)

Use cases: key art, splash screens, item icons, HUD/UI plates, illustrations.

Apply the five-section template above.

### Mode 2: Edit one image

Endpoint: `openai/gpt-image-2.5/flare/edit` (`vg generate image --image_urls …`)

Use cases: object replacement, outfit swaps, background removal, relighting, weather swaps.

```text
Change: [exactly what should change]
Preserve: [face, identity, pose, lighting, framing, background]
Constraints: [no extra objects, no watermark]
```

### Mode 3: Combine multiple images

Label each input by role and reference the labels in the instruction:

```text
Image 1: approved character sheet to preserve.
Image 2: cloak reference.
Instruction: Dress the character from Image 1 in the cloak from Image 2.
Preserve the face, proportions, pose, palette and line style from Image 1.
```

Up to 16 input images supported; always assign a role to each.

## Text-in-image patterns

GPT Image is the strongest family for accurate readable text inside generated images. To get clean typography:

- Wrap exact text in quotes: `the banner reads "LEVEL 3"`
- Or use ALL CAPS for the literal: `text on the shop sign: POTIONS`
- Specify font: `bold serif, condensed sans, hand-lettered`
- Specify placement: `centered upper third`, `bottom-left corner`
- Add `no extra words`, `no duplicate text`
- Spell hard words letter-by-letter if drift occurs: `"X-R-A-Y"`

## Pattern examples

**Item icon:** one object, three-quarter view, centred with margin, flat or simple backdrop, a silhouette that reads at 64 px, no text. Name the material and the one light source.

**UI / Screenshots:** screen type, hierarchy, exact copy, state, layout logic, typography behavior. Include "clean survival HUD along the bottom, believable UI spacing."

**Edits, three-sentence pattern:**

1. What changes.
2. What stays.
3. Physical consistency (lighting match, contact shadow, perspective).

**Style transfer:** name the parts. "Chunky pixel forms, limited arcade palette, bright glow accents, clean silhouette edges, playful 1980s poster energy."

**Character consistency:** first image establishes anchor (clothing, proportions, palette). Second image repeats anchor details with instruction "do not redesign the character."

## Vague vs visual

**Weak:**

```text
A stunning ultra-detailed cinematic masterpiece of a knight in a castle,
beautiful, epic, 8K, award-winning.
```

**Strong:**

```text
Scene: ruined throne hall, late afternoon, shafts of light through broken
windows.
Subject: a lone knight in dented steel plate standing three meters from an
empty throne, helmet under one arm, looking sideways at it.
Important details: painterly key-art style, camera at chest height, cool stone
walls, warm light on the throne, cool ambient on the knight's face, clear
silhouette.
Use case: title-screen key art, empty top third for the logo.
Constraints: no text, no watermark, single subject in focus.
```

## Common parameters

Run `vg generate schema openai/gpt-image-2.5/flare/text-to-image --json` for the authoritative list. Typical:

- `prompt`: the structured prompt above
- `image_size`: `landscape_4_3` (the default), `square`, `portrait_3_4`, or custom width and height (multiples of 16, long edge up to 3840 px)
- `quality`: `low`, `medium`, `high` (the default) or `auto`; 2.5 and 2.6 add `xhigh` and `max` above `high`. `high` for finals, lower tiers for drafts
- `num_images`: quantity per request
- `output_format`: `png`, `jpeg`, `webp`
- `image_urls`: array for edit / compositing modes
- `mask_url`: optional mask for edit mode
- `background`: `transparent` cuts solid sprites and props cleanly but fails
  on glowing/additive art (alpha≈254 with a painted glow). Generate those on
  flat black (energy art, drawn additive) or flat `#00FF00` (`#FF00FF` for
  green subjects) and key locally; lanes in `make-pixel-art` Recipe 5.

## GPT Image 2.6 additions

Use `vg generate run openai/gpt-image-2.6/flare/text-to-image` or `vg generate run openai/gpt-image-2.6/flare/edit` for these fields. The `--options` flag on `vg generate image` keeps the default 2.5 endpoint.

- `reasoning_effort`: `low`, `medium` or `high` (the default). It sets how much the model plans before rendering, separately from `quality`. OpenAI: lower suits focused edits (swap a background, change a sign); higher helps dense text and complex layouts but adds latency and can introduce unwanted changes. It costs nothing extra.
- `markup_image_url` (edit): a transparent PNG holding only annotations (a circle, an arrow) drawn over the first input image, the same size as it. Circle what should change and say the change in the prompt. It can't be combined with `mask_url`; other input images stay references.
- `output_format: gif`: an animated loop, with `frame_count` 2-16 (9 by default) and `frame_duration_ms` 20-2000 (200 by default); `image_size` applies to each frame. OpenAI's loop advice: give the subject a starting pose to return to, and say whether the camera moves. This is for previews and UI flourishes: in-game character animation comes from `make-spritesheets`.
- `output_format: svg` (text-to-image only, `num_images` 1): a vector image built from a generated reference image, for icons and logos. `quality` sets the reference; `svg_model` picks the model that turns it into paths.

## Quick code example

```bash
vg generate image \
 --prompt "<five-section structured prompt>" \
 --image_size landscape_4_3 \
 --quality high \
 --num_images 1 \
 --download "./out/{request_id}_{index}.{ext}" \
 --json
```

For edits, add `--image_urls` (one image, or up to 16 to composite) and, for a mask, `--options '{"mask_url": "<url>"}'`. Another variant runs with `vg generate run <endpoint_id>` and the same fields.
