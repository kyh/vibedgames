import math
import os

import _cycles
import bpy
from mathutils import Vector

from prelude import IN, OUT, P, bounds, fail, import_model, meshes, reset, write_result

reset()
objects, _ = import_model(IN["model_url"])
if not meshes(objects):
    fail("model_url has no mesh")
scene = bpy.context.scene
lo, hi = bounds(objects)
center = (lo + hi) / 2
radius = max((hi - lo).length / 2, 1e-3)

VIEWS = {
    "front": (0, 12),
    "three-quarter": (45, 20),
    "side": (90, 8),
    "back": (180, 12),
    "top": (0, 80),
}
azimuth, elevation = VIEWS[P["view"]]

pivot = bpy.data.objects.new("pivot", None)
scene.collection.objects.link(pivot)
pivot.location = center
cam_data = bpy.data.cameras.new("camera")
cam_data.lens = 50
cam = bpy.data.objects.new("camera", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
fov = cam_data.angle
distance = radius / math.sin(fov / 2) * 1.08
a, e = math.radians(azimuth), math.radians(elevation)
cam.location = center + Vector(
    (
        distance * math.cos(e) * math.sin(a),
        -distance * math.cos(e) * math.cos(a),
        distance * math.sin(e),
    )
)
direction = center - cam.location
cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
bpy.context.view_layer.update()
cam.parent = pivot
cam.matrix_parent_inverse = pivot.matrix_world.inverted()
cam_data.clip_start = distance / 100
cam_data.clip_end = distance * 10

sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy = 3.0
sun.rotation_euler = (math.radians(50), 0, math.radians(30))
scene.collection.objects.link(sun)
world = bpy.data.worlds.new("world")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.6, 0.62, 0.66, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.8
scene.world = world

scene.render.resolution_x = P["size"]
scene.render.resolution_y = P["size"]
scene.render.resolution_percentage = 100
if P["engine"] == "workbench":
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
else:
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = P["samples"]
    scene.cycles.use_denoising = getattr(_cycles, "with_openimagedenoise", False)

frames = P["frames"]
if frames == 1:
    scene.render.film_transparent = P["transparent"]
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA" if P["transparent"] else "RGB"
    scene.render.filepath = os.path.join(OUT, "render.png")
    bpy.ops.render.render(write_still=True)
    files = ["render.png"]
else:
    scene.frame_start = 1
    scene.frame_end = frames
    scene.render.fps = 30
    pivot.rotation_euler = (0, 0, 0)
    pivot.keyframe_insert("rotation_euler", frame=1)
    pivot.rotation_euler = (0, 0, math.radians(360 * frames / (frames + 1)))
    pivot.keyframe_insert("rotation_euler", frame=frames)
    for fc in pivot.animation_data.action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "FFMPEG"
    scene.render.ffmpeg.format = "MPEG4"
    scene.render.ffmpeg.codec = "H264"
    scene.render.ffmpeg.constant_rate_factor = "HIGH"
    scene.render.filepath = os.path.join(OUT, "turntable.mp4")
    bpy.ops.render.render(animation=True)
    files = ["turntable.mp4"]
write_result({"bounds": {"max": list(hi), "min": list(lo)}, "files": files, "frames": frames})
