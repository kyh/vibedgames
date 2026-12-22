import json
import os
import sys

import bpy
from mathutils import Vector


def _load_args():
    # A one-shot script runs with `-- args.json`; the scene host does not, and passes its own.
    if "--" not in sys.argv:
        return {"params": {}, "files": {}, "out": "", "work": "", "result": ""}
    with open(sys.argv[sys.argv.index("--") + 1], encoding="utf-8") as args_file:
        return json.load(args_file)


ARGS = _load_args()
P = ARGS["params"]
IN = ARGS["files"]
OUT = ARGS["out"]
WORK = ARGS["work"]


def fail(message):
    raise SystemExit("recipe error: " + message)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_model(path):
    before = set(bpy.data.objects)
    actions_before = set(bpy.data.actions)
    ext = os.path.splitext(path)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=path)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=path, use_anim=True, automatic_bone_orientation=False)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path)
    else:
        fail("cannot import " + ext + " files; give GLB, FBX or OBJ")
    objects = [o for o in bpy.data.objects if o not in before]
    actions = [a for a in bpy.data.actions if a not in actions_before]
    return objects, actions


def export_glb(path, objects=None):
    bpy.ops.object.select_all(action="DESELECT")
    if objects is not None:
        for o in objects:
            o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=objects is not None,
        export_yup=True,
        export_apply=False,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
        export_image_format="AUTO",
    )


def write_result(value):
    with open(ARGS["result"], "w") as f:
        json.dump(value, f)


def meshes(objects):
    return [o for o in objects if o.type == "MESH"]


def armatures(objects):
    return [o for o in objects if o.type == "ARMATURE"]


def bounds(objects):
    points = []
    for o in meshes(objects):
        points += [o.matrix_world @ Vector(c) for c in o.bound_box]
    if not points:
        return Vector((0, 0, 0)), Vector((0, 0, 0))
    lo = Vector((min(p.x for p in points), min(p.y for p in points), min(p.z for p in points)))
    hi = Vector((max(p.x for p in points), max(p.y for p in points), max(p.z for p in points)))
    return lo, hi
