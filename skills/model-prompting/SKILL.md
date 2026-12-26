---
name: model-prompting
description: "Prompt a specific model family well (Seedance, Kling, GPT Image, Happy Horse) once the endpoint is chosen. Use when writing a prompt for one of them, or when its outputs keep coming back generic."
---

# Prompt a model

> **Runtime:** All endpoint calls use the `vg generate` CLI. The model API keys live on the Vibedgames server, so the only setup is a signed-in `vg`. If `vg` isn't on PATH or says you're not logged in, follow the `vg-setup` skill (no global install needed: `npx -y vibedgames@latest` stands in for `vg`). See the `generate` skill for the command reference.

Model families have meaningful prompting nuances. A prompt that works on GPT Image (long, structured, exact text in quotes) will fail on Happy Horse (which wants ~20 plain-English words). This skill collects family-specific guides.

## References

| Reference                                   | Load when                                                                                                                                              |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [seedance.md](references/seedance.md)       | Working with Seedance 2.5 (the default video model) or 2.0: text-, image- or reference-to-video, timestamped beats, `@Image1` references, native audio |
| [kling.md](references/kling.md)             | Working with Kling video models (4.0, O3, v3), multi-prompt, element controls, Standard vs Pro tier                                                    |
| [gpt-image-2.md](references/gpt-image-2.md) | Working with GPT Image 2.5 (the default image model), 2.6 or 2, generate or edit, structured prompts, exact text, multi-image compositing              |
| [happy-horse.md](references/happy-horse.md) | Working with `alibaba/happy-horse/text-to-video` or `image-to-video`, brevity-first, camera language                                                   |

Shot language that holds across families (framing, moves, lenses, light) lives in `cinematography`; these guides cover what each family does differently.

## Universal principles (all families)

1. **Visual facts beat prestige adjectives.** Replace "stunning, cinematic, masterpiece" with "overcast daylight, brushed aluminum, 50mm feel."
2. **Style tags need visual targets.** "Minimalist brutalist" → "cream background, heavy black sans serif, asymmetrical type block, generous negative space."
3. **One controlled variable per iteration.** Comparison only works when one axis changes at a time.
4. **Inspect schema before assuming a control exists.** `vg generate schema <endpoint_id> --json`. Negative prompt, seed, multi-prompt, and reference-image fields differ across families.
5. **Per-family rules override universal advice.** Happy Horse rejects what GPT Image rewards.

## Related skills

For "which model do I use" questions, see `model-catalog`:

- Text-to-image endpoint selection → [model-catalog/references/text-to-image.md](../model-catalog/references/text-to-image.md)
- Text-to-video endpoint selection → [model-catalog/references/text-to-video.md](../model-catalog/references/text-to-video.md)
- Image-to-video endpoint selection → [model-catalog/references/image-to-video.md](../model-catalog/references/image-to-video.md)
