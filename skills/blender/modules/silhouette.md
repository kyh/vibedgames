# Measure a silhouette against a reference

A side-by-side look hides a model that is 5% too short or a little off its axis. This script lays the model over the reference at true scale, prints how much of the two outlines overlap, and says which edge is wrong, by how much, at which height.

It needs a straight-on view (front, back, left or right) with the whole subject on a plain or transparent background, and the subject's real height. A three-quarter or perspective picture cannot be measured: judge that one by eye. Generated "front" views often carry a little perspective, so expect the feet and the head to disagree by a few percent.

Fill in the four values at the top, pass the script as `code` to `blender_execute_code` with the reference as the only entry in `input_urls`, and read `result.stdout`. It renders in a scene of its own and changes nothing in yours, though the call still saves a revision. It takes about a second a view.

```python
import math, os, tempfile
import bpy
import numpy as np
from mathutils import Vector

VIEW = "front"     # front, back, left or right
HEIGHT = 1.8       # metres from the lowest to the highest point of the reference
OBJECTS = []       # names to measure; empty means everything that renders
CENTRE = None      # 0-1 across the picture where the model's origin sits; None: middle of the subject

def pixels(path):
    image = bpy.data.images.load(path)
    w, h = image.size
    out = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(out)
    bpy.data.images.remove(image)
    return out.reshape(h, w, 4)  # row 0 is the bottom

ref = pixels(inputs[0])
step = max(1, math.ceil(max(ref.shape[:2]) / 600))
ref = ref[::step, ::step]
if ref[..., 3].min() < 0.9:
    want = ref[..., 3] > 0.5
else:
    corners = np.concatenate([ref[y, x, :3] for y in (slice(0, 6), slice(-6, None))
                              for x in (slice(0, 6), slice(-6, None))]).reshape(-1, 3)
    want = np.abs(ref[..., :3] - np.median(corners, axis=0)).sum(-1) > 0.16
rows, cols = np.nonzero(want.any(1))[0], np.nonzero(want.any(0))[0]
if not len(rows):
    raise SystemExit("No subject found: use a plain or transparent background.")
h, w = want.shape
metre = HEIGHT / (rows[-1] - rows[0] + 1)  # metres per pixel
centre = CENTRE * w if CENTRE is not None else (cols[0] + cols[-1] + 1) / 2

angle = math.radians({"front": 0, "right": 90, "back": 180, "left": 270}[VIEW])
right = Vector((math.cos(angle), math.sin(angle), 0))
toward = Vector((math.sin(angle), -math.cos(angle), 0))  # from the model to the camera
source = bpy.context.scene
chosen = [source.objects[n] for n in OBJECTS] or [
    o for o in source.objects if o.type in {"MESH", "CURVE", "SURFACE", "FONT", "META"} and not o.hide_render]
scene = bpy.data.scenes.new("silhouette")
data = bpy.data.cameras.new("silhouette")
camera = bpy.data.objects.new("silhouette", data)
target = os.path.join(tempfile.mkdtemp(), "out.png")
try:
    for o in [*chosen, camera]:
        scene.collection.objects.link(o)
    scene.camera = camera
    data.type, data.sensor_fit, data.ortho_scale = "ORTHO", "HORIZONTAL", w * metre
    data.clip_end = 1000
    camera.location = right * ((w / 2 - centre) * metre) + toward * 100
    camera.location.z = (h / 2 - rows[0]) * metre
    camera.rotation_euler = (math.pi / 2, 0, angle)
    r = scene.render
    r.engine, r.film_transparent, r.filepath = "CYCLES", True, target
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
    r.image_settings.file_format, r.image_settings.color_mode = "PNG", "RGBA"
    scene.cycles.device, scene.cycles.samples, scene.cycles.use_denoising = "CPU", 4, False
    scene.frame_set(source.frame_current)
    bpy.ops.render.render(write_still=True, scene=scene.name)
    have = pixels(target)[..., 3] > 0.5
finally:
    bpy.data.scenes.remove(scene)
    bpy.data.objects.remove(camera)
    bpy.data.cameras.remove(data)

print(f"overlap {(want & have).sum() / (want | have).sum():.3f}  (1 is identical)")
seen = np.nonzero(have.any(1))[0]
if not len(seen):
    raise SystemExit("The model is outside the picture: check its origin, scale and height.")
print(f"top {(seen[-1] - rows[-1]) * metre:+.3f} m, bottom {(seen[0] - rows[0]) * metre:+.3f} m from the reference")
print("height   left edge   right edge   (metres; + sticks out past the reference, - falls short)")
for i in range(10):
    y = int(rows[0] + (i + 0.5) * (rows[-1] - rows[0]) / 10)
    a, b = np.nonzero(want[y])[0], np.nonzero(have[y])[0]
    if len(a) and len(b):
        print(f"{(y - rows[0]) * metre:6.2f}   {(a[0] - b[0]) * metre:+9.3f}   {(b[-1] - a[-1]) * metre:+10.3f}")
    else:
        print(f"{(y - rows[0]) * metre:6.2f}   {'nothing here' if len(a) else 'reference is empty here'}")
```

The script stands the reference's lowest point on z = 0 and its middle on the origin, so model with the feet, wheels or base at z = 0 and the origin at the centre. For a subject that is lopsided in the picture (a raised arm, a sword), set `CENTRE`.

## What to aim for

| Stage                          | Overlap | Worst edge   |
| ------------------------------ | ------- | ------------ |
| Blockout, before any detail    | 0.85    | 5% of height |
| Final shapes, before materials | 0.90    | 3% of height |

Thin subjects (a sword, a chair) score lower for the same error, so go by the edges there. Fix the largest edge error first, change the measured constant that causes it, and run it again. Stop at the target: chasing the last few percent copies the picture's own perspective errors into the model. When two views disagree, choose one for the dimension and say which.
