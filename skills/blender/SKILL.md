---
name: blender
description: "Create, edit, inspect, animate and export game assets in Blender: the one on this computer, free, or persistent cloud scenes through Vibedgames MCP. Use when a game needs custom geometry, organic shapes, worn materials, lighter meshes, rigs, an editable 3D scene, or 2D sprites rendered from a 3D character."
---

# Use Blender for game assets

Use this workflow when the user needs custom geometry, materials, rigs, lighting or an editable scene. If Blender is installed on this computer, use that: [`references/local.md`](references/local.md). Otherwise use a cloud scene, which the rest of this page describes. Each scene gets its own offline Blender 5.2 in the cloud, kept open between calls and put to sleep 3 minutes after the last one; the next call after that wakes it in a few seconds. Calls on one scene run one at a time, in order. Scene data survives in private snapshots. Python variables, temporary files and UI state do not, nor do images and actions that nothing uses, unless you set `use_fake_user = True` on them: write each script as if Blender had just opened the scene.

## CLI and MCP

Use `vg blender <command>` in a shell. The MCP equivalent replaces spaces and hyphens with underscores, so `vg blender execute-code` becomes `blender_execute_code`. Both accept the same scene IDs.

## References

- [`references/building.md`](references/building.md): before modelling anything by hand. What to measure, real sizes, which technique suits which part, pivots and attachment points, pose checks, and what changed in Blender 5.
- [`references/character.md`](references/character.md): **a person, robot or other two-legged character, built in code from pictures**, painted and rigged, without a 3D generator. The `parts` helpers it teaches also suit props and machines.
- [`references/sprites.md`](references/sprites.md): **a 2D sprite sheet from a rigged model**, any clip and any direction in one transparent picture, for the pre-rendered look.
- [`references/local.md`](references/local.md): working with the Blender on this computer, without a sign-in or credits.
- [`modules/melt.md`](modules/melt.md): organic shapes from balls and sticks, and what Geometry Nodes are good for.
- [`modules/building-kit.md`](modules/building-kit.md): a street of buildings from parameters, whole or ruined, in pieces that can collapse.
- [`modules/clean-mesh.md`](modules/clean-mesh.md): a light copy of a heavy mesh with its detail baked in, and how many faces each kind of model gets.
- [`modules/worn.md`](modules/worn.md): materials with worn edges, dirt and uneven roughness, baked for the game.
- [`modules/panel-seams.md`](modules/panel-seams.md): the gaps between doors, hatches and plates, cut as real grooves, and the micro-bevel that makes hard edges catch light.
- [`modules/silhouette.md`](modules/silhouette.md): the script that measures a model's outline against a reference picture.
- [`modules/rig-check.md`](modules/rig-check.md): bends a rigged character into test poses, or steps through its clips, says where the mesh stretches, and repairs the weights there. For a rig from elsewhere, or when the preview of `blender_rig` shows stretching.
- [`modules/clothes.md`](modules/clothes.md): gives a long coat or skirt its own bones and keeps it clear of the legs in every clip. `blender_rig` handles coats, skirts and capes by itself, so look at its preview first.
- [`modules/creature-rig.md`](modules/creature-rig.md): bones, weights and a walk, trot, run or idle for an animal, bird, insect or other creature.
- [`modules/moving-parts.md`](modules/moving-parts.md): wheels, coupling rods, propellers and gears that turn in one looping clip.
- The `ai-models` skill's `references/3d.md`: generating a model, and the file tools that shrink, bake, paint and render one. Read it first when the asset is generated rather than built.
- [`references/character-selector.md`](references/character-selector.md): an assembled Three.js character roster.
- [`references/credits.md`](references/credits.md): sources and licence.

```sh
SCENE=$(vg blender session --action create --name Village --field session_id)
vg blender execute-code --session_id "$SCENE" --revision 0 --code 'bpy.ops.mesh.primitive_cube_add()'
vg blender get-scene-info --session_id "$SCENE"
vg blender preview --session_id "$SCENE" --out previews/
vg blender export --session_id "$SCENE" --format glb --out village.glb
```

Session jobs always run in the cloud. File-only commands can run locally when the required tools are installed. Use `vg blender export --model_url prop.fbx --out prop.glb` for direct conversion or `vg blender render --model_url prop.glb --mode turntable --frames 60 --out spin.mp4` for a preview. Choose exactly one source per render or export.

## Author and verify

1. Call `blender_session` with `{"action":"create","name":"Village"}`, or use `list` and `resume` with a known `session_id`. A new scene is empty. Pass its ID and current `revision` on every scene job.
2. For a hero asset built from a concept (the player's ship, a boat, a mount), first get clean views of the approved concept from several angles (front, side, back, top, plain background) with `generate_image`, call out the parts the person cares about in the prompt, and let them pick a set. Model against those views: measure the front and side outlines with [`modules/silhouette.md`](modules/silhouette.md) before adding detail, and in step 6 compare `blender_preview` angles with the same views side by side. Set the export budget before modelling: a triangle count and a number of material batches (each is a draw call). The editable source can carry far more detail than the export.
3. Start from procedural geometry with `blender_execute_code`, or call `blender_import_asset` with a `model_url` returned by generation, export or upload. For CC0 assets use `blender_search_assets`, then pass the returned `source`, `id` and `asset_type` to import. Poly Haven supplies 1K models, environment HDRIs and diffuse images. Assign imported texture images in your material nodes.
4. Wait for each job. If queued or running, call `job_status` with its `job_id` until done or failed. A call bills its seconds plus the time the scene's Blender stayed warm since the previous call; the first call after a sleep pays for the next 3 warm minutes (under $0.01), so work a scene in one sitting rather than in calls spread over hours. Use the completed job's `result.revision` for the next edit. On a conflict, resume and inspect before editing again.
5. Use `blender_get_scene_info` to check names, dimensions, triangle counts and animation clips. Narrow with `query`, `root`, `fields` or `limit`. Counts describe base geometry. Inspect the final GLB for evaluated geometry.
6. Call `blender_preview` and examine its PNG output URLs before changing the model again. Use `mode: "angles"` and a `target` name list for silhouettes, `mode: "frames"` for animation poses (up to 8 `frames` from each of the `views`), or `camera` for the scene's own camera at the current frame. Viewport mode creates one headless preview. Correct visible errors and repeat.
7. Use `blender_export` with `format: "glb"` for the game. A GLB carries image textures and plain values only: noise, ramps, bump and other node materials are dropped, and the model arrives flat grey. When `result.lost_materials` is there, export again with `bake_size` (512 for a prop, 1024–2048 for a hero), which bakes them into textures. Each object that needs it gets its own set, so join the parts that share a look first. It cannot bake `alpha`, or a material listed as `shader` (built without a Principled BSDF): rebuild those. Then run `asset_inspect_model` and `asset_optimize`. Load the optimized file in the engine and check scale, textures and clips. Use `blender_render` for camera stills or video. Set a scene camera and lighting first.

## Example edit

Replace the session ID and revision with the values returned by the previous step.

```json
{
  "session_id": "b5884981-015d-473a-a504-b73d041b43d7",
  "revision": 0,
  "code": "bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=1.2, depth=0.3, location=(0,0,0.15))\nbase=bpy.context.object\nbase.name='Plinth'\nedge=base.modifiers.new('Soft edges','BEVEL')\nedge.width=0.04\nedge.segments=2"
}
```

Batch related changes. Use stable names and look up objects by name on subsequent calls. The script has `bpy` and a list of staged paths called `inputs` in `input_urls` order. For a long script, or one you run again with other numbers, `generate_upload` it, pass its URL first in `input_urls` and send `exec(open(inputs[0]).read())` as the code. Keep scripts self-contained. Avoid UI operators, network access, secrets and untrusted scripts. Only scene edits persist. Print short diagnostics to `result.stdout`.

## Revisions and files

- Use `blender_session` with `action: "fork"` and an optional revision before experimenting. `restore` copies a chosen revision to a new head. A scene keeps its last 3 revisions, so fork one you may want later. Delete a scene only when requested. A scene whose newest revision you exported whole is deleted 14 days after its last use, and so is the exported file: download exports into the game. Each snapshot must fit 64 MiB: two 300,000 triangle models with their textures don't, so delete a source model once its detail is baked, then run `bpy.ops.outliner.orphans_purge(do_recursive=True)`.
- Exporting creates downloadable files. A `blend` export includes the entire scene. GLB is the default. FBX, geometry-only OBJ and USD are also available.
- For one-off jobs without a session, use `blender_export` with `model_url`, `blender_add_animations`, `blender_bake`, `blender_measure`, `blender_decimate`, `blender_project_texture`, `blender_rig` or `blender_render` with `model_url`. `blender_rig` gives a person a skeleton and walks, jumps, attacks and more in one call: the `ai-models` skill's `references/3d.md` lists its clips. Use `generate_3d` for a mesh from a prompt or pictures when building one would take too long. Follow generation jobs with `job_status` using `endpoint_id` and `request_id`.
