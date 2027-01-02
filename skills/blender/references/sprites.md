# Render a model into a sprite sheet

A rigged model with clips makes a 2D character: every frame is the same character at the same size, and a new action or direction is one more row. Nothing is drawn by a model, and a sheet costs about $0.01 once the character exists.

It gives the pre-rendered look: soft shading, real volume. It suits side-on, three-quarter and top-down games, and crowds of characters that must match. It does not look hand-drawn: for outlines, chosen clusters and squash, draw the frames instead.

Get the model first: build it with [`character.md`](character.md), then `blender_rig` with every clip the sheet needs named in `clips` (the script below uses `idle`, `walk`, `run` and `jump`, and the tool adds only the first three by itself). Build for the size it will be seen at. At 64 px a big head, thick limbs and flat, bright, separate colours read; small features, dark cloth and thin props vanish.

## Make the sheet

Import the rigged GLB into a new scene with `blender_import_asset`, then run this with `blender_execute_code`. It freezes a copy of the character for every frame, stands the copies on a grid in front of one flat camera, and lights them, so a single picture is the whole sheet.

```python
import json
import math

import bpy
from mathutils import Matrix, Vector

# One row each: clip, frames, does it loop, turn. 0 faces the camera, 90 faces right, 180 shows the back.
ROWS = [
    ("idle", 6, True, 90),
    ("walk", 8, True, 90),
    ("run", 8, True, 90),
    ("jump", 8, False, 90),
]
CELL = 128  # pixels. The longer side of the sheet, CELL x rows or columns, can be 2048 at most.
TILT = 10  # how far the camera looks down: 0 side-on, 30 to 50 for top-down games
PIXEL = False  # hard edges, for a cell of 64 or less

scene = bpy.context.scene
if old := bpy.data.collections.get("Sheet"):
    for item in list(old.objects):
        bpy.data.objects.remove(item)
    bpy.data.collections.remove(old)
rig = next(o for o in scene.objects if o.type == "ARMATURE")
parts = [o for o in scene.objects if o.type == "MESH" and rig in (o.parent, o.find_armature())]
motion = rig.animation_data
for track in motion.nla_tracks:
    track.mute = True

tilt = math.radians(TILT)
right = Vector((1, 0, 0))
up = Vector((0, math.sin(tilt), math.cos(tilt)))
away = Vector((0, math.cos(tilt), -math.sin(tilt)))

poses = []
for row, (clip, count, loops, turn) in enumerate(ROWS):
    motion.action = bpy.data.actions[clip]
    motion.action_slot = motion.action.slots[0]
    start, end = motion.action.frame_range
    facing = Matrix.Rotation(math.radians(turn), 4, "Z")
    for column in range(count):
        # A loop's last frame is its first again, so it is left out.
        at = start + (end - start) * column / (count if loops else max(count - 1, 1))
        scene.frame_set(int(at), subframe=at % 1)
        graph = bpy.context.evaluated_depsgraph_get()
        for part in parts:
            posed = part.evaluated_get(graph)
            mesh = bpy.data.meshes.new_from_object(
                posed, preserve_all_data_layers=True, depsgraph=graph
            )
            mesh.transform(facing @ posed.matrix_world)
            poses.append((row, column, bpy.data.objects.new(f"{clip}_{column}", mesh)))

# One cell size for the whole sheet, so the character never changes size or baseline.
spots = [(v.co.dot(right), v.co.dot(up)) for *_, pose in poses for v in pose.data.vertices]
left, low = (min(spot[i] for spot in spots) for i in (0, 1))
wide, tall = max(s[0] for s in spots) - left, max(s[1] for s in spots) - low
side = max(wide, tall) * CELL / (CELL - 4)
middle = right * (left + wide / 2) + up * (low + side / 2 - side * 2 / CELL)
columns, rows = max(count for _, count, *_ in ROWS), len(ROWS)

sheet = bpy.data.collections.new("Sheet")
scene.collection.children.link(sheet)
step = side * (columns + rows) * 2  # each copy stands far behind the last: no shadow reaches another
for row, column, pose in poses:
    x, y = column - (columns - 1) / 2, (rows - 1) / 2 - row
    depth = away * step * (row * columns + column)
    pose.location = right * x * side + up * y * side + depth - middle
    sheet.objects.link(pose)
for item in (rig, *parts):
    item.hide_render = True

eye = bpy.data.objects.new("Eye", bpy.data.cameras.new("Eye"))
eye.data.type = "ORTHO"
eye.data.ortho_scale = side * max(columns, rows)
eye.data.clip_end = step * (columns * rows + 2)
eye.location = away * -step
eye.rotation_euler = away.to_track_quat("-Z", "Y").to_euler()
sheet.objects.link(eye)
# The key light comes over the camera's left shoulder, the rim from behind.
for name, energy, pitch, yaw in (("Key", 4, 50, -35), ("Rim", 3, -60, -25)):
    light = bpy.data.objects.new(name, bpy.data.lights.new(name, "SUN"))
    light.data.energy = energy
    light.rotation_euler = (math.radians(pitch), 0, math.radians(yaw))
    sheet.objects.link(light)
scene.camera = eye
scene.world = bpy.data.worlds.new("Fill")
scene.world.color = (0.8, 0.85, 1.0)
scene.view_settings.view_transform = "Standard"
scene.cycles.pixel_filter_type = "BLACKMAN_HARRIS"
scene.cycles.filter_width = 0.01 if PIXEL else 1.5
scene.render.film_transparent = True
scene.render.resolution_x, scene.render.resolution_y = columns * CELL, rows * CELL
scene.frame_set(1)
print(
    json.dumps(
        {
            "size": max(columns, rows) * CELL,
            "frameWidth": CELL,
            "frameHeight": CELL,
            "columns": columns,
            "rows": [[clip, count, turn] for clip, count, _, turn in ROWS],
            "origin": [
                round(0.5 - middle.dot(right) / side, 3),
                round(0.5 + middle.dot(up) / side, 3),
            ],
        }
    )
)
```

Then `blender_render` with the same `session_id`, `mode: "camera"`, `frames: 1`, `samples: 64` and the `size` it printed. Any other `size` resamples the sheet and the cells stop being whole pixels. The output is a transparent PNG.

Look at it on a mid-grey or coloured background, at the size the game shows it, before building on it. Fix the model, the light or the row, and run the script again: it replaces its own sheet.

- **Frames per clip** come from the `sprite-animation` skill's frame budgets. Play each row at its frame count divided by the clip's length in seconds.
- **Directions are rows.** For four directions give each clip four rows, turned 0, 90, 180 and 270; for eight, every 45. Mirroring the right-facing row in the engine saves one, if nothing on the character is one-sided.
- **Clips that fall or lunge go in a sheet of their own.** Every cell is as big as the widest pose, so one `death` shrinks the character in all the others.
- **Top-down** wants `TILT` at the angle the game's ground is drawn at.
- **Dark clothes go black at sprite size.** Raise the key light or lighten the paint until the limbs separate from the body.
- **Small sheets:** render at the real size with `PIXEL = True`. Don't render big and shrink, and don't run `vg asset pixel-snapper` on the result: it looks for a grid in upscaled art and breaks a sheet that is already one pixel per pixel. Fine texture sparkles from frame to frame at this size, so give the model flat paint.

## Load it

Load it as a spritesheet with the printed `frameWidth` and `frameHeight`. Row `r` starts at frame `r × columns`, and short rows end in empty cells, so name frames by number and not by row length. Set the sprite's origin to the printed `origin`: it is the point between the feet, the same in every cell, so clips change without a jump. For a hard-edged sheet turn on the engine's pixel art filter.
