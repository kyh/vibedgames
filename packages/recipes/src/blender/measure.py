import math
import os

import bpy
import numpy as np
from mathutils import Vector
from pictures import VIEWS, beside, extent, moved, sample, save_picture, subject

from prelude import IN, OUT, P, bounds, fail, import_model, meshes, pixels, reset, write_result

WIDE = 1560  # the sheet's width in pixels: about the most a reader sees without it being shrunk
INKS = {"zero": (0.9, 0.05, 0.05), "x": (0.1, 0.35, 1), "z": (0, 0.6, 0.25)}
# A digit is five rows of three bits, top row first.
GLYPHS = {
    **{str(i): rows for i, rows in enumerate(("75557", "26227", "71747", "71717", "55711"))},
    **{str(i + 5): rows for i, rows in enumerate(("74717", "74757", "71222", "75757", "75717"))},
    "-": "00700",
    ".": "00002",
    "x": "05250",
    "y": "05524",
    "z": "07247",
}


def write(img, text, x, top, size=2):
    """Small dark digits on a white plate, from (x, top) down. Row 0 is the bottom."""
    wide = (4 * len(text) + 1) * size
    x, top = min(max(0, x), img.shape[1] - wide), max(7 * size, min(top, img.shape[0]))
    img[top - 7 * size : top, x : x + wide] = 1
    for i, letter in enumerate(text):
        for j, row in enumerate(GLYPHS[letter]):
            for k in range(3):
                if int(row) >> (2 - k) & 1:
                    left, high = x + (4 * i + k + 1) * size, top - (j + 1) * size
                    img[high - size : high, left : left + size] = (0.45, 0, 0.45)


def seen_from(name, shape, metre, foot, middle):
    """Which pixels of a picture the model covers, standing on the picture's own ground."""
    h, w = shape
    turn = math.radians(VIEWS[name])
    right = Vector((math.cos(turn), math.sin(turn), 0))
    toward = Vector((math.sin(turn), -math.cos(turn), 0))
    camera.data.ortho_scale = w * metre
    camera.location = right * ((w / 2 - middle) * metre) + toward * 100
    camera.location.z = low.z + (h / 2 - foot) * metre
    camera.rotation_euler = (math.pi / 2, 0, turn)
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.render.filepath = os.path.join(OUT, "shape.png")
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(scene.render.filepath)
    have = pixels(image)[..., 3] > 0.5
    bpy.data.images.remove(image)
    os.remove(scene.render.filepath)
    return have


reset()
scene = bpy.context.scene
tall = P["height_meters"]
model = None
if IN.get("model_url"):
    objects, _ = import_model(IN["model_url"])
    model = meshes(objects)
    if not model:
        fail("the model has no mesh")
    low, high = bounds(model)
    scene.render.engine = "CYCLES"
    scene.cycles.device, scene.cycles.samples = "CPU", 1
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.type, camera.data.sensor_fit, camera.data.clip_end = "ORTHO", "HORIZONTAL", 1000

names = [name for name in ("front", "left", "back", "right") if IN.get(name + "_url")]
if not names:
    fail("give at least one picture")
tiles, report = [], {}
for name in names:
    pic, mask = subject(IN[name + "_url"], 1600)
    rows, cols = extent(mask)
    if not len(rows) or not len(cols):
        fail(f"no subject found in the {name} picture; use a plain or transparent background")
    metre = tall / (rows[-1] - rows[0] + 1)
    middle = (cols[0] + cols[-1] + 1) / 2
    report[name] = {"wide_meters": round(float((cols[-1] - cols[0] + 1) * metre), 3)}
    if model:
        have = seen_from(name, mask.shape, metre, rows[0], middle)

        def fits(by, seen=have, wanted=mask):
            slid = moved(seen, by)
            return (slid & wanted).sum() / (slid | wanted).sum()

        aside = max(range(-96, 97, 6), key=fits)
        aside = max(range(aside - 5, aside + 6), key=fits)
        have = moved(have, aside)
        middle += aside
        pic = pic.copy()
        pic[have & ~mask] = pic[have & ~mask] * 0.35 + np.array([0.65, 0, 0], np.float32)
        pic[mask & ~have] = pic[mask & ~have] * 0.35 + np.array([0, 0.15, 0.65], np.float32)
        bands = []
        for share in np.linspace(0.975, 0.025, 20):
            row = int(rows[0] + share * (rows[-1] - rows[0]))
            a, b = np.nonzero(mask[row])[0], np.nonzero(have[row])[0]
            if len(a) and len(b):
                off = (a[0] - b[0]) * metre, (b[-1] - a[-1]) * metre
                bands.append([round(float(v), 3) for v in (share * tall, *off)])
        report[name] |= {"overlap": round(float(fits(aside)), 3), "sticks_out": bands}
    # From behind and from the right, x and y run from right to left across the picture.
    way = -1 if name in {"back", "right"} else 1
    if P.get("area"):
        x0, z0, x1, z1 = P["area"]
        x0, x1 = sorted((way * x0, way * x1))
    else:
        x0, x1 = ((cols[i] - middle) * metre + out * tall for i, out in ((0, -0.03), (-1, 0.03)))
        z0, z1 = -0.02 * tall, 1.02 * tall
    tiles.append((name, way, pic, metre, rows[0], middle, x0, z0, x1, z1))

zoom = WIDE / sum(x1 - x0 for *_, x0, _, x1, _ in tiles)
zoom = min(zoom, WIDE / max(z1 - z0 for *_, z0, _, z1 in tiles))  # pixels a metre


def places(step):
    return len(f"{step:.6f}".rstrip("0").partition(".")[2])


def room(step):
    """Pixels the longest number across takes, with a gap."""
    far = (f"{-abs(x):.{places(step)}f}" for *_, x0, _, x1, _ in tiles for x in (x0, x1))
    return 8 * max(map(len, far)) + 4


steps = [s * 10.0**n for n in range(-3, 3) for s in (1, 2, 5)]
step = P.get("step_meters") or next((s for s in steps if s * zoom >= room(s)), steps[-1])
sheet = []
for name, way, pic, metre, foot, middle, x0, z0, x1, z1 in tiles:
    w, h = max(8, int((x1 - x0) * zoom)), max(8, int((z1 - z0) * zoom))
    gy, gx = np.mgrid[:h, :w].astype(np.float32)
    xx, yy = (x0 + gx / zoom) / metre + middle, (z0 + gy / zoom) / metre + foot
    out = sample(pic, xx.ravel(), yy.ravel()).reshape(h, w, 3).astype(np.float32)
    off = (xx < 0) | (yy < 0) | (xx > pic.shape[1] - 1) | (yy > pic.shape[0] - 1)
    out[off] = 0.8
    lines = [(k * step, "x") for k in range(math.ceil(x0 / step), math.floor(x1 / step) + 1)]
    lines += [(k * step, "z") for k in range(math.ceil(z0 / step), math.floor(z1 / step) + 1)]
    for at, axis in lines:
        ink = np.array(INKS["zero" if abs(at) < 1e-9 else axis], np.float32)
        cell = int((at - (x0 if axis == "x" else z0)) * zoom)
        strip = out[:, cell : cell + 1] if axis == "x" else out[cell : cell + 1]
        strip[:] = strip * 0.35 + ink * 0.65
    for at, axis in lines:
        text = f"{at * (way if axis == 'x' else 1) + 0.0:.{places(step)}f}"
        if axis == "x":
            write(out, text, int((at - x0) * zoom) + 2, h)
        else:
            write(out, text, 0, int((at - z0) * zoom) - 1)
    write(out, "x" if name in {"front", "back"} else "y", w - 24, h - 20, 4)
    write(out, "z", 0, 30, 4)
    out[:, -2:] = 0
    sheet.append(out)
save_picture(beside(sheet), os.path.join(OUT, "measure.png"))
stands = {"model_height_meters": round(high.z - low.z, 3)} if model else {}
write_result({"grid_meters": step, **stands, "views": report})
