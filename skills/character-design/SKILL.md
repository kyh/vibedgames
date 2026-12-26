---
name: character-design
description: "Create consistent characters with `vg generate`: reference and expression sheets, outfit variants, identity-preserving edits, character-to-video. Use when a character has to look like the same person in more than one image or clip."
---

# Design characters

Use this skill when the user wants to create, refine, or preserve a character.
Load the reference files when needed:

- `references/anchor-system.md`
- `references/prompt-patterns.md`
- `references/examples.md`

Load `model-catalog` alongside this skill for default endpoint choices.

The main objective is consistency. Keep the character anchor stable and change
only the requested scene, expression, outfit, camera, or action.

## Inputs to collect

Only ask for missing inputs that affect identity or model routing.

- Character type: human, stylized, anime, mascot, fantasy, sci-fi.
- Identity anchor: age range, face shape, hair, eyes, build, posture, marks.
- Style: 3D, illustration, manga, comic, pixel art, game concept art.
- Needed outputs: portrait, full body, turnaround, expression sheet, outfit
  set, action still, video shot, edit of an existing character.
- References: source image, approved design, costume, pose, style board.
- Consistency level: exploratory, pitch-ready, production continuity.
- Model preference: `model-catalog` defaults unless the user names one.

## Genmedia workflow

Follow the standard workflow in the [`generate` skill](../generate/SKILL.md): resolve endpoint → inspect schema/pricing → upload references → run (stills inline, video `--async` + `status`) → download to `./outputs/characters/{request_id}_{index}.{ext}`. Endpoints: the Model routing section below.

## Character anchor

Create a short immutable anchor before generating.

```text
CHARACTER ANCHOR:
[name or codename], [age range], [face shape], [eye shape and color],
[nose and lips], [skin tone and distinguishing marks], [hair color, texture,
style], [body build and posture], [signature clothing or silhouette],
[style target]
```

Then add a variable block for the current shot.

```text
SHOT VARIABLE:
[expression], [pose/action], [outfit changes if allowed], [environment],
[camera/framing], [lighting], [mood]
```

Never rewrite the anchor casually. If a result changes identity, strengthen the
anchor or switch to a reference/edit workflow instead of adding more style
words.

## Model routing

Endpoints come from `model-catalog`, the one list kept current; this skill
names the task, the catalog names the model. With no model named:

- Concept, full body, turnaround, expression sheet: the image default
  (`vg generate image`); alternatives by need in `model-catalog` →
  `references/text-to-image.md`.
- Outfit, expression and pose edits that must keep identity: the image-edit
  default with the approved character in `--image_urls`
  (`references/image-to-image.md`).
- Character video: approve a still first, then the image-to-video default
  (`references/image-to-video.md`; its "Fast / cheap" list for drafts).
- Talking head or lip-sync: `asset-pipeline` →
  `references/character-lipsync.md`.
- A game sprite or 3D character: `pixel-art`, `animated-spritesheets` or
  `model-catalog` → `references/3d.md`, which pick their own endpoints.

## Done means

Reject or retry when:

- Face shape, eye spacing, hairstyle, marks, or body build drift.
- Outfit changes when the prompt says only expression or pose should change.
- The sheet mixes styles across panels.
- Hands or props distract from the requested design task.
- Video motion changes age, face, costume, or silhouette.

Return downloaded paths and include the anchor used so future prompts can reuse
the same identity.
