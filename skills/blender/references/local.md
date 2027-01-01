# Use the Blender on this computer

When `blender --version` answers, work here: it is free, needs no sign-in and keeps every file in the project. The cloud scenes are for when it doesn't. On a Mac it may be at `/Applications/Blender.app/Contents/MacOS/Blender`.

No `blender`, but Python? `pip install bpy` is all of Blender as a module: run the same scripts with `python gate.py`, and import `bpy` before `bmesh` or `mathutils`.

```sh
blender --background --factory-startup --python-exit-code 1 --python tools/models/gate.py -- assets/gate.glb
```

- One script per model in `tools/models/`, committed with the game. It starts from an empty file, builds, checks, renders and exports. To change the model, change the script and run it again.
- `--python-exit-code 1` makes a failed script fail the command. Your own arguments come after `--`, in `sys.argv`.
- Everything in this skill about `execute-code` works in a script too: the same `bpy`, measuring, silhouettes and modules. `blender_preview` becomes your own render, below.

```python
import math
import sys

import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)

# … build the model here …

def look(path, views=((0, 15), (90, 15), (180, 15), (40, 30)), size=640):
    """Renders the whole model from a few sides, as path_0.png and so on: degrees around it, degrees up."""
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    corners = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    low = Vector(min(c[i] for c in corners) for i in range(3))
    high = Vector(max(c[i] for c in corners) for i in range(3))
    middle, reach = (low + high) / 2, (high - low).length
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.world = bpy.data.worlds.new("Preview")
    scene.world.color = (0.05, 0.05, 0.05)
    eye = bpy.data.objects.new("Eye", bpy.data.cameras.new("Eye"))
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy = 4
    sun.rotation_euler = (0.8, 0.2, 0.6)
    for item in (eye, sun):
        scene.collection.objects.link(item)
    scene.camera = eye
    for index, (around, up) in enumerate(views):
        a, u = math.radians(around - 90), math.radians(up)
        way = Vector((math.cos(a) * math.cos(u), math.sin(a) * math.cos(u), math.sin(u)))
        eye.location = middle + way * reach * 1.6
        eye.rotation_euler = (-way).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = f"{path}_{index}.png"
        bpy.ops.render.render(write_still=True)
    for item in (eye, sun):
        bpy.data.objects.remove(item)

look("/tmp/gate")
bpy.ops.export_scene.gltf(filepath=sys.argv[-1], export_apply=True)
```

Open the pictures and look at them before you go on. Fix, run again, and only then put the model in the game.

Node materials don't survive a GLB: bake them first with [`worn.md`](../modules/worn.md). These also run here without a sign-in, as `vg blender <command>` with a `--model_url` that can be a local file: `measure`, `decimate`, `project-texture`, `rig`, `bake`, `render` and `export`.

The helpers of [`character.md`](character.md) are built into cloud scenes only. Here, write them beside your scripts once with `vg blender parts --out tools/models/parts.py`, and start a script with `import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))`.
