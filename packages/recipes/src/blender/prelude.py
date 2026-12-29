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


def fcurves(action):
    """An action's curves. Blender 5 keeps them in layers; before 4.4 they sit on the action."""
    if not hasattr(action, "layers"):
        return list(action.fcurves)
    return [
        curve
        for layer in action.layers
        for strip in layer.strips
        for bag in strip.channelbags
        for curve in bag.fcurves
    ]


def write_mp4(render):
    """Makes an animation render write one H.264 MP4."""
    if hasattr(render.image_settings, "media_type"):  # Blender 5 hides FFMPEG until this is set
        render.image_settings.media_type = "VIDEO"
    render.image_settings.file_format = "FFMPEG"
    render.ffmpeg.format = "MPEG4"
    render.ffmpeg.codec = "H264"


# The maps that come from a Principled BSDF input, and whether each holds colour or plain numbers.
SURFACE_MAPS = {
    "base_color": ("Base Color", "sRGB"),
    "roughness": ("Roughness", "Non-Color"),
    "metallic": ("Metallic", "Non-Color"),
}


def new_map(name, kind, size):
    image = bpy.data.images.new(name + "_" + kind, size, size, alpha=False, float_buffer=False)
    color = kind == "emission" or SURFACE_MAPS.get(kind, ("", ""))[1] == "sRGB"
    image.colorspace_settings.name = "sRGB" if color else "Non-Color"
    return image


def surface_of(material):
    """The output socket that shades the material, or None."""
    tree = material.node_tree if material else None
    output = tree.get_output_node("CYCLES") if tree else None
    link = next(iter(output.inputs["Surface"].links), None) if output else None
    return link.from_socket if link else None


def principled(material):
    """The Principled BSDF behind the material's surface, through mixes, as the exporter does."""
    surface = surface_of(material)
    stack = [surface.node] if surface else []
    seen = set()
    while stack:
        node = stack.pop()
        if node.type == "BSDF_PRINCIPLED":
            return node
        if node.name not in seen:
            seen.add(node.name)
            stack += [link.from_node for socket in node.inputs for link in socket.links]
    return None


def bake_input(materials, socket, run):
    """Calls run() while each material glows with one Principled input, so an EMIT bake reads that
    input alone: a DIFFUSE bake would turn metal black."""
    undo = []
    for material in materials:
        shader = principled(material)
        if shader is None:
            continue
        tree = material.node_tree
        source = shader.inputs[socket]
        glow = tree.nodes.new("ShaderNodeEmission")
        if source.links:
            tree.links.new(source.links[0].from_socket, glow.inputs["Color"])
        elif source.type == "RGBA":
            glow.inputs["Color"].default_value = source.default_value
        else:
            glow.inputs["Color"].default_value = (*[source.default_value] * 3, 1)
        before = surface_of(material)
        surface = tree.get_output_node("CYCLES").inputs["Surface"]
        tree.links.new(glow.outputs["Emission"], surface)
        undo.append((tree, glow, before, surface))
    try:
        run()
    finally:
        for tree, glow, before, surface in undo:
            tree.nodes.remove(glow)
            tree.links.new(before, surface)
