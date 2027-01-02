import json
import math
import os
import sys

import bpy
import numpy as np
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
FACE_MARK = "_FACE"  # the vertices of the part named head or face
ARM_MARK = "_ARM"  # the vertices of parts that only arms move; glTF keeps names that start with _


def fail(message):
    raise SystemExit("recipe error: " + message)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def clip_rate(path):
    """The frame rate a GLB's clips were made at, or None when no usual rate fits them."""
    with open(path, "rb") as file:
        if file.read(4) != b"glTF":
            return None
        file.seek(12)
        size = int.from_bytes(file.read(4), "little")
        file.seek(20)
        document = json.loads(file.read(size))
    times = [
        document["accessors"][sampler["input"]]
        for clip in document.get("animations", [])
        for sampler in clip["samplers"]
    ]
    if not times:
        return None
    spans = [(t["count"] - 1, t["max"][0] - t["min"][0]) for t in times if t["count"] > 1]
    keyed = [round(steps / seconds) for steps, seconds in spans if seconds > 0]
    for rate in (max(keyed, default=24), 24, 30, 25, 60, 50):
        if 12 <= rate <= 120 and all(
            abs(t["max"][0] * rate - round(t["max"][0] * rate)) < 0.02 for t in times
        ):
            return rate
    return None


def import_model(path):
    before = set(bpy.data.objects)
    actions_before = set(bpy.data.actions)
    ext = os.path.splitext(path)[1].lower()
    if ext in (".glb", ".gltf"):
        # Export samples clips once a frame, so at another rate they would change length.
        rate = None if bpy.data.actions else clip_rate(path)
        if rate:
            bpy.context.scene.render.fps = rate
            bpy.context.scene.render.fps_base = 1
        # It would add a sphere to draw bones with, bigger than most characters.
        bpy.ops.import_scene.gltf(filepath=path, disable_bone_shape=True)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=path, use_anim=True, automatic_bone_orientation=False)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path)
    else:
        fail("cannot import " + ext + " files; give GLB, FBX or OBJ")
    objects = [o for o in bpy.data.objects if o not in before]
    actions = [a for a in bpy.data.actions if a not in actions_before]
    return objects, actions


def export_glb(path, objects=None, baked=False, marks=False):
    """Writes a GLB. Freshly baked maps go out as WebP, a fifth of their weight as PNG. `marks`
    keeps the attributes of our own, such as ARM_MARK, for the next step to read."""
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
        export_image_format="WEBP" if baked else "AUTO",
        export_image_quality=95,
        export_attributes=marks,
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


def pixels(image):
    w, h = image.size
    out = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(out)
    return out.reshape(h, w, 4)  # row 0 is the bottom


def grab(owner, name, n, kind=np.float32):
    out = np.empty(len(owner) * n, kind)
    owner.foreach_get(name, out)
    return out.reshape(-1, n)


def slide(a, j, i):
    return np.roll(a, (j, i), (0, 1))


def cover(corners, shape):
    """The pixels each triangle covers, in batches: triangle, row, column, share of each corner."""
    h, w = shape
    low = np.maximum(np.floor(corners.min(1)).astype(int), 0)
    high = np.minimum(np.ceil(corners.max(1)).astype(int), (w - 1, h - 1))
    a, b, c = corners[:, 0], corners[:, 1], corners[:, 2]
    area = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1])
    seen = (np.abs(area) > 1e-9) & (high >= low).all(1)
    # A little past each edge, or pixels between two triangles stay empty. Never more than half a
    # pixel: 2 % of a large triangle would paint what lies beside it in the texture.
    sides = np.stack([b - c, c - a, a - b], 1)
    half = 0.5 * np.linalg.norm(sides, axis=2) / np.maximum(np.abs(area), 1e-9)[:, None]
    slack = np.minimum(0.02, half)
    # Triangles of about one width and height go together: a long, thin one needs few pixels.
    classes = np.ceil(np.log2(np.maximum(high - low + 1, 2))).astype(int)
    for across, along in np.unique(classes[seen], axis=0):
        group = np.nonzero(seen & (classes == (across, along)).all(1))[0]
        rows, cols = (grid.ravel() for grid in np.mgrid[: 2**along, : 2**across])
        for t in np.array_split(group, max(1, math.ceil(len(group) * len(rows) / 4e6))):
            xx, yy = low[t, :1] + cols, low[t, 1:] + rows
            dx, dy = xx - c[t, :1], yy - c[t, 1:]
            u = ((b[t, 1:] - c[t, 1:]) * dx + (c[t, :1] - b[t, :1]) * dy) / area[t, None]
            v = ((c[t, 1:] - a[t, 1:]) * dx + (a[t, :1] - c[t, :1]) * dy) / area[t, None]
            past = slack[t, :, None]
            inside = (u > -past[:, 0]) & (v > -past[:, 1]) & (1 - u - v > -past[:, 2])
            inside &= (xx < w) & (yy < h)
            u, v = u[inside], v[inside]
            share = np.maximum(np.stack([u, v, 1 - u - v], 1), 0)
            share = (share / share.sum(1, keepdims=True)).astype(np.float32)
            yield t[np.nonzero(inside)[0]], yy[inside], xx[inside], share


def blend(values, triangle, share):
    return np.einsum("nk,nkd->nd", share, values[triangle])
