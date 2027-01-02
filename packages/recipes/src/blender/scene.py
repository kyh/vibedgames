import contextlib
import io
import math
import os

import bpy
from mathutils import Euler, Vector

from materials import bake_materials, unsupported
from prelude import bounds, fail, import_model, reset, write_mp4

# The job being run: its parameters, staged input paths and output folder. run() sets them.
P = {}
IN = {}
OUT = ""

# The recipes that change the scene and save a revision.
EDITS = ("blender-execute-code", "blender-import-asset")


def inspect_scene(scene):
    root = scene.objects.get(P["root"]) if P.get("root") else None
    if P.get("root") and not root:
        fail("Unknown root")
    objects = [root, *root.children_recursive] if root else scene.objects
    matches = [o for o in objects if P["query"].casefold() in o.name.casefold()]
    fields = P.get("fields")
    rows = []
    for obj in matches[: P["limit"]]:
        mesh = obj.data if obj.type == "MESH" else None
        triangles = 0
        if mesh and (not fields or "triangles" in fields):
            mesh.calc_loop_triangles()
            triangles = len(mesh.loop_triangles)
        row = {
            "name": obj.name,
            "type": obj.type,
            "location": list(obj.location),
            "rotation": list(obj.rotation_euler),
            "scale": list(obj.scale),
            "dimensions": list(obj.dimensions),
            "materials": [s.name for s in obj.material_slots][:32],
            "vertices": len(mesh.vertices) if mesh else 0,
            "triangles": triangles,
            "bones": len(obj.data.bones) if obj.type == "ARMATURE" else 0,
        }
        rows.append({k: v for k, v in row.items() if not fields or k in fields})
    return {
        "count": len(matches),
        "objects": rows,
        "animations": list(bpy.data.actions.keys())[:100],
    }


def resolve(scene, names):
    if not names:
        return list(scene.objects)
    unknown = [name for name in names if name not in scene.objects]
    if unknown:
        fail(f"Unknown object: {', '.join(unknown[:10])}. Check blender_get_scene_info.")
    return [scene.objects[name] for name in names]


def export(scene):
    fmt = P["format"]
    dest = os.path.join(OUT, "scene." + fmt)
    if fmt == "blend":
        bpy.ops.wm.save_as_mainfile(filepath=dest, copy=True)
        return {"format": fmt}
    names = P.get("objects")
    selectable = set(bpy.context.selectable_objects)
    objects = resolve(scene, names)
    if names and any(obj not in selectable for obj in objects):
        fail("Requested object is hidden or unselectable. Unhide it before exporting.")
    selected = selectable.intersection(objects)
    if not selected:
        fail("No selectable objects to export.")
    apply = P["apply_modifiers"]
    result = {"format": fmt}
    if P.get("bake_size"):
        if fmt != "glb":
            fail("bake_size needs format glb.")
        selected, result["baked"] = bake_materials(scene, selected, P["bake_size"], apply)
    if fmt == "glb":
        lost = unsupported(selected)
        if lost:
            result["lost_materials"] = lost
    for obj in bpy.context.view_layer.objects:
        if obj in selected:
            obj.select_set(True)
        elif obj.select_get():
            obj.select_set(False)
    anim = P["include_animations"]
    if fmt == "glb":
        bpy.ops.export_scene.gltf(
            filepath=dest,
            use_selection=True,
            export_apply=apply,
            export_animations=anim,
            export_extras=True,
        )
    elif fmt == "fbx":
        bpy.ops.export_scene.fbx(
            filepath=dest,
            use_selection=True,
            use_mesh_modifiers=apply,
            bake_anim=anim,
            path_mode="COPY",
            embed_textures=True,
        )
    elif fmt == "obj":
        bpy.ops.wm.obj_export(
            filepath=dest,
            export_selected_objects=True,
            apply_modifiers=apply,
            export_materials=False,
        )
    else:
        bpy.ops.wm.usd_export(
            filepath=dest, selected_objects_only=True, export_animation=anim, export_textures=False
        )
    return result


VIEWS = {
    "front": (0, -1, 0),
    "right": (1, 0, 0),
    "left": (-1, 0, 0),
    "back": (0, 1, 0),
    "top": (0, 0, 1),
    "three_quarter": (1, -1, 0.7),
}


def render(scene, preview):
    render = scene.render
    size = P.get("max_size", P.get("size"))
    ratio = render.resolution_x / render.resolution_y if P.get("mode", "camera") == "camera" else 1
    render.resolution_x = max(4, int(size * min(1, ratio)))
    render.resolution_y = max(4, int(size / max(1, ratio)))
    render.resolution_percentage = 100
    render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = P.get("samples", 4)
    scene.cycles.use_denoising = False
    render.image_settings.file_format = "PNG"
    if not preview or P["mode"] == "camera":
        if not scene.camera:
            fail("Set scene.camera first or use blender_preview in angles mode.")
        scene.frame_set(P.get("frame", scene.frame_current))
        if not preview and P["frames"] > 1:
            scene.frame_start = P["frame"]
            scene.frame_end = P["frame"] + P["frames"] - 1
            write_mp4(render)
            render.filepath = os.path.join(OUT, "animation.mp4")
            bpy.ops.render.render(animation=True)
        else:
            render.filepath = os.path.join(OUT, "camera.png")
            bpy.ops.render.render(write_still=True)
        return
    objects = resolve(scene, P.get("target"))
    if not P.get("target"):
        # The glTF importer adds a sphere to draw bones with, bigger than most characters.
        rigs = [o for o in objects if o.type == "ARMATURE" and o.pose]
        shapes = {bone.custom_shape for rig in rigs for bone in rig.pose.bones}
        seen = [o for o in objects if o not in shapes and not o.hide_render]
        objects = seen or objects
    camera = bpy.data.objects.new("preview", bpy.data.cameras.new("preview"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    if P["shading"] == "solid":
        bpy.context.view_layer.material_override = bpy.data.materials.new("clay")
    sun = None
    if not any(o.type == "LIGHT" for o in scene.objects):
        light = bpy.data.lights.new("key", "SUN")
        light.energy = 3
        sun = bpy.data.objects.new("key", light)
        scene.collection.objects.link(sun)
        if not scene.world:
            scene.world = bpy.data.worlds.new("fill")
            scene.world.color = (0.4, 0.4, 0.4)
    frames = [scene.frame_current]
    views = P.get("views")
    if P["mode"] == "frames":
        frames = P.get("frames") or [
            round(scene.frame_start + (scene.frame_end - scene.frame_start) * i / 5)
            for i in range(6)
        ]
        views = views or ["front"]
    elif P["mode"] == "viewport":
        views = (views or ["front"])[:1]
    views = views or ["front", "right", "top", "three_quarter"]
    for index, frame in enumerate(frames):
        scene.frame_set(frame)
        lo, hi = bounds(objects)
        center = (lo + hi) / 2
        distance = max((hi - lo).length, 0.01) * 1.7
        camera.data.clip_start = distance / 100
        camera.data.clip_end = distance * 10
        for view in views:
            camera.location = center + Vector(VIEWS[view]).normalized() * distance
            facing = (center - camera.location).to_track_quat("-Z", "Y")
            camera.rotation_euler = facing.to_euler()
            if sun:  # over the camera's shoulder, or every back is black
                over = Euler((math.radians(-35), math.radians(-25), 0)).to_quaternion()
                sun.rotation_euler = (facing @ over).to_euler()
            render.filepath = os.path.join(OUT, f"{index}_{frame}_{view}.png")
            bpy.ops.render.render(write_still=True)


def add_asset():
    path = IN.get("model_url")
    if not path:
        fail("Provide model_url or a Poly Haven id.")
    if path.lower().endswith((".jpg", ".jpeg", ".png", ".hdr", ".exr", ".webp")):
        image = bpy.data.images.load(path)
        image.pack()
        image.use_fake_user = True
        if P["asset_type"] == "hdris":
            world = bpy.data.worlds.new("Environment")
            bpy.context.scene.world = world
            world.use_nodes = True
            tree = world.node_tree
            node = tree.nodes.new("ShaderNodeTexEnvironment")
            node.image = image
            tree.links.new(node.outputs[0], tree.nodes.get("Background").inputs[0])
        return {"image": image.name}
    objects, _ = import_model(path)
    return {"imported": [o.name for o in objects][:100]}


def open_scene(path):
    """Loads a snapshot into this Blender, or an empty scene when there is none."""
    if path:
        bpy.ops.wm.open_mainfile(filepath=path, load_ui=False, use_scripts=False)
    else:
        reset()


def run(recipe, params, files, out):
    """Runs one scene recipe on the scene already open, and returns its result."""
    global P, IN, OUT
    P, IN, OUT = params, files, out
    scene = bpy.context.scene
    if recipe == "blender-get-scene-info":
        return inspect_scene(scene)
    if recipe == "blender-export":
        return export(scene)
    if recipe in ("blender-render", "blender-preview"):
        render(scene, recipe == "blender-preview")
        return {}
    if recipe == "blender-import-asset":
        return add_asset()
    if recipe != "blender-execute-code":
        fail("Unknown scene recipe " + recipe)
    stdout = io.StringIO()
    try:
        with contextlib.redirect_stdout(stdout):
            exec(
                compile(P["code"], "<blender_execute_code>", "exec"),
                {"__name__": "__main__", "bpy": bpy, "inputs": IN.get("input_urls", [])},
            )
    except BaseException as error:
        error.printed = stdout.getvalue()[-2048:]
        raise
    said = stdout.getvalue()
    if len(said) > 8192:
        said = f"[the first {len(said) - 8192} characters are cut]\n{said[-8192:]}"
    return {"stdout": said}


def save(path):
    """Packs every external file into the scene and writes it as one private snapshot."""
    bpy.ops.file.pack_all()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=path, compress=True, copy=True)
