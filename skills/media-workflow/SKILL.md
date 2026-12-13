---
name: media-workflow
description: "Chain several `vg generate` steps into one piece of game media — a voiced cutscene, a talking character, a scored or subtitled clip, a batch of store or social art — when no single endpoint does the job."
---

# `vg generate` workflow production

> **Runtime:** a signed-in `vg` (`vg-setup`). Running one endpoint — schema,
> upload, run, poll, download — is the `generate` skill's standard workflow;
> which endpoint is `model-catalog`'s. This skill is only about wiring several
> of them together.

Use this skill when one model call is not enough. Everything here serves a
game: its cutscenes, its characters' voices, its trailer's raw material, its
store and social art. A media request unrelated to a game is out of scope for
Vibedgames.

## Recipes

| Reference                                               | Use for                                                      |
| ------------------------------------------------------- | ------------------------------------------------------------ |
| [character-lipsync.md](references/character-lipsync.md) | A character speaking on screen (TTS → animated portrait)     |
| [video-with-audio.md](references/video-with-audio.md)   | Narration, SFX, music or ambience on a silent clip           |
| [recipes.md](references/recipes.md)                     | Multi-scene cutscene, character sequence, store/social batch |

One-skill jobs are not recipes here: shot language and lighting →
`cinematography`; a consistent character → `character-design`; a multi-shot
sequence or storyboard → `storytelling`; a game trailer → `trailer`; in-game
sound → `audio`; sprites → `pixel-art` / `animated-spritesheets`; 3D →
`model-catalog` → `references/3d.md`. A recipe loads those skills when it
needs them.

## Custom pipelines

No recipe fits? Design one:

- [references/pipeline-patterns.md](references/pipeline-patterns.md): fan-out,
  sequential compositing, contact sheet then slice, frame bridging, start/end
  interpolation, multi-modal assembly, variation matrix.
- [references/node-rules.md](references/node-rules.md): what each kind of node
  (planner, generation, edit, image-to-video, utility, QA) must do.
- [references/utility-endpoints.md](references/utility-endpoints.md): the
  `vg asset` tools for joining clips, audio on video and loudness, then
  deterministic endpoints for crop, resize, composite, subtitles.

1. **Draw the graph first**: `input assets → planner → generation nodes →
   utility nodes → QA → final outputs`, one clear transformation per node.
2. **Fan out what is independent**; chain only where node B needs node A's
   output, passing the URL from A's `result` (`generate` → § Chaining and
   polling).
3. **Consistency comes from references**: reference/edit or image-to-video
   from an approved still beats independent text-only generations.
4. **Deterministic work goes to `vg asset` tools or utility endpoints**, never
   a creative model.
5. **Record every node**: endpoint, the schema fields used, request id,
   output URL and path, in a manifest:

   ```json
   {
     "goal": "short deliverable description",
     "nodes": [
       {
         "id": "shot_01",
         "role": "image_to_video",
         "endpoint_id": "...",
         "request_id": "...",
         "input_urls": ["..."],
         "output_urls": ["..."],
         "downloaded_files": ["..."],
         "notes": "continuity or defect notes"
       }
     ],
     "final_files": ["..."]
   }
   ```

A 422 means a wrong field: read `validation_errors`, inspect the schema again,
fix that field.

## Quality gate

Before returning, verify:

- The graph matches the deliverable, and no endpoint was chosen from memory.
- Every local file was uploaded before use; every output saved with
  `--download`.
- Continuity anchors were repeated wherever identity matters.
- Each node's output is accepted, retried, or marked with its defect.

If the workflow keeps growing, stop and ask the person to choose between
faster iteration, higher fidelity, or broader variation.
