# Multi-step game media

Use the `generate` skill for individual calls and `pick-model` for endpoint selection. Chain those calls here for dialogue, cutscenes, trailer footage and store art.

## Recipes

| Reference                                    | Use for                                                      |
| -------------------------------------------- | ------------------------------------------------------------ |
| [character-lipsync.md](character-lipsync.md) | A character speaking on screen (TTS → animated portrait)     |
| [video-with-audio.md](video-with-audio.md)   | Narration, SFX, music or ambience on a silent clip           |
| [recipes.md](recipes.md)                     | Multi-scene cutscene, character sequence, store/social batch |

One-skill jobs are not recipes here: shot language and lighting →
`direct-shots`; a consistent character → `design-characters`; a multi-shot
sequence or storyboard → `tell-story`; a game trailer → `make-trailer`; in-game
sound → `make-audio`; sprites → `make-pixel-art` / `make-spritesheets`; 3D →
`pick-model` → `references/3d.md`. A recipe loads those skills when it
needs them.

## Custom pipelines

No recipe fits? Design one:

- [pipeline-patterns.md](pipeline-patterns.md): fan-out,
  sequential compositing, contact sheet then slice, frame bridging, start/end
  interpolation, multi-modal assembly, variation matrix.
- [node-rules.md](node-rules.md): what each kind of node
  (planner, generation, edit, image-to-video, utility, QA) must do.
- [utility-endpoints.md](utility-endpoints.md): the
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
