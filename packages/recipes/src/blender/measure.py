import math
import os

import numpy as np
from bend import bend
from pictures import Model, beside, extent, moved, sample, save_picture, subject

from prelude import (
    IN,
    OUT,
    P,
    bounds,
    export_glb,
    fail,
    import_model,
    meshes,
    reset,
    slide,
    write_result,
)

WIDE = 1560  # the sheet's width in pixels: about the most a reader sees without it being shrunk
INKS = {"zero": (0.9, 0.05, 0.05), "x": (0.1, 0.35, 1), "z": (0, 0.6, 0.25)}
EDGE = (0, 1, 1)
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


def patches(wrong, cell):
    """Each connected patch of a mask that is more than a thin line: its box in cells, its size and
    how thick it is at its thickest."""
    wrong = np.pad(wrong, 1)
    thick, left = np.zeros(wrong.shape, int), wrong
    while left.any():
        thick += left
        left = (
            left & slide(left, 1, 0) & slide(left, -1, 0) & slide(left, 0, 1) & slide(left, 0, -1)
        )
    ids = np.where(wrong, np.arange(1, wrong.size + 1).reshape(wrong.shape), 0)
    while True:
        most = ids
        for way in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            most = np.maximum(most, slide(ids, *way))
        most = np.where(wrong, most, 0)
        # Follow the winner's own winner, so a long patch settles in a few rounds.
        most = np.where(wrong, np.maximum(most, most.ravel()[np.maximum(most, 1) - 1]), 0)
        if (most == ids).all():
            break
        ids = most
    out = []
    for n in np.unique(ids[thick > 1]):
        mine = ids == n
        rows, cols = (np.nonzero(mine.any(axis))[0] for axis in (1, 0))
        out.append(
            {
                "size": int(mine.sum()),
                "thick": (2 * int(thick[mine].max()) - 1) * cell,
                "rows": (rows[0] - 1, rows[-1]),
                "cols": (cols[0] - 1, cols[-1]),
            }
        )
    return sorted(out, key=lambda patch: -patch["size"])


def differs(mask, have, name, metre, foot, middle):
    """Where the outlines differ, the largest patch first: what a picture shows and the model lacks,
    or the other way round."""
    way, axis = -1 if name in {"back", "right"} else 1, "x" if name in {"front", "back"} else "y"
    area = P.get("area")
    fine = 0.004 * ((area[3] - area[1]) if area else tall)
    size = max(1, round(fine / metre))
    h, w = (n // size * size for n in mask.shape)
    found = []
    for wrong, is_ in ((mask & ~have, "missing"), (have & ~mask, "extra")):
        small = wrong[:h, :w].reshape(h // size, size, w // size, size).mean((1, 3)) > 0.5
        z = (np.arange(small.shape[0]) * size - foot) * metre
        across = (np.arange(small.shape[1]) * size - middle) * metre * way
        if area:
            small &= (z >= area[1])[:, None] & (z <= area[3])[:, None]
            small &= (across >= area[0]) & (across <= area[2])
        for patch in patches(small, size * metre):
            ends = sorted((way * (c * size - middle) * metre) for c in patch["cols"])
            found.append(
                {
                    "model": is_,
                    axis: [round(float(v), 3) for v in ends],
                    "z": [round(float((r * size - foot) * metre), 3) for r in patch["rows"]],
                    "thick": round(patch["thick"], 3),
                    "size": patch["size"],
                }
            )
    found.sort(key=lambda patch: -patch.pop("size"))
    return found[:8]


reset()
tall = P["height_meters"]
model = None
if IN.get("model_url"):
    objects, _ = import_model(IN["model_url"])
    solid = [o for o in meshes(objects) if len(o.data.polygons)]
    if not solid:
        fail("the model has no mesh")
    low, high = bounds(solid)
if P.get("fit"):
    if not (IN.get("model_url") and IN.get("front_url")):
        fail("fit needs model_url and front_url")
    if any(o.type == "ARMATURE" for o in objects):
        fail("fit bends the parts before they are rigged")
    if abs(high.z - low.z - tall) > 0.05 * tall:
        fail(f"the model is {high.z - low.z:.3f} m tall: give that as height_meters, or scale it")
    views = [name for name in ("front", "left", "right") if IN.get(name + "_url")]
    bend(solid, {name: subject(IN[name + "_url"], 1200)[:2] for name in views}, tall, low.z)
    low, high = bounds(solid)
    export_glb(os.path.join(OUT, "model.glb"))
if IN.get("model_url"):
    model = Model(solid)

names = [name for name in ("front", "left", "back", "right") if IN.get(name + "_url")]
if not names:
    fail("give at least one picture")
tiles, drawings, report = [], [], {}
for name in names:
    pic, mask, *_ = subject(IN[name + "_url"], 1600)
    rows, cols = extent(mask)
    if not len(rows) or not len(cols):
        fail(f"no subject found in the {name} picture; use a plain or transparent background")
    metre = tall / (rows[-1] - rows[0] + 1)
    middle = (cols[0] + cols[-1] + 1) / 2
    report[name] = {"wide_meters": round(float((cols[-1] - cols[0] + 1) * metre), 3)}
    if model:
        shown, have, _ = model.seen(
            name, mask.shape, 1 / metre, -middle * metre, low.z - rows[0] * metre
        )
        have = have > -1e8

        def fits(by, seen=have, wanted=mask):
            slid = moved(seen, by)
            return (slid & wanted).sum() / (slid | wanted).sum()

        aside = max(range(-96, 97, 6), key=fits)
        aside = max(range(aside - 5, aside + 6), key=fits)
        # A model built on this grid is where its numbers put it; one from elsewhere may not be.
        if abs(aside) * metre < 0.02 * tall:
            aside = 0
        have = moved(have, aside)
        drawings.append(moved(shown, aside, 0.7))
        middle += aside
        pic = pic.copy()
        pic[have & ~mask] = pic[have & ~mask] * 0.35 + np.array([0.65, 0, 0], np.float32)
        pic[mask & ~have] = pic[mask & ~have] * 0.35 + np.array([0, 0.15, 0.65], np.float32)
        bands = []
        foot, head = (P["area"][1], P["area"][3]) if P.get("area") else (0, tall)
        for share in np.linspace(0.975, 0.025, 20):
            height = foot + share * (head - foot)
            row = int(rows[0] + height / metre)
            if not rows[0] <= row <= rows[-1]:
                continue
            a, b = np.nonzero(mask[row])[0], np.nonzero(have[row])[0]
            if len(a) and len(b):
                off = (a[0] - b[0]) * metre, (b[-1] - a[-1]) * metre
                bands.append([round(float(v), 3) for v in (height, *off)])
        report[name] |= {
            "overlap": round(float(fits(aside)), 3),
            "differs": differs(mask, have, name, metre, rows[0], middle),
            "sticks_out": bands,
        }
    # From behind and from the right, x and y run from right to left across the picture.
    way = -1 if name in {"back", "right"} else 1
    if P.get("area"):
        x0, z0, x1, z1 = P["area"]
        x0, x1 = sorted((way * x0, way * x1))
    else:
        x0, x1 = ((cols[i] - middle) * metre + out * tall for i, out in ((0, -0.03), (-1, 0.03)))
        z0, z1 = -0.02 * tall, 1.02 * tall
    tiles.append((name, way, pic, metre, rows[0], middle, x0, z0, x1, z1))

wide = sum(x1 - x0 for *_, x0, _, x1, _ in tiles)
top_ = max(z1 - z0 for *_, z0, _, z1 in tiles)
# The model stands under its pictures, or beside a tall one.
under = model and wide >= top_
zoom = min(WIDE / (wide * (2 if model and not under else 1)), WIDE / (top_ * (2 if under else 1)))


def places(step):
    return len(f"{step:.6f}".rstrip("0").partition(".")[2])


def room(step):
    """Pixels the longest number across takes, with a gap."""
    far = (f"{-abs(x):.{places(step)}f}" for *_, x0, _, x1, _ in tiles for x in (x0, x1))
    return 8 * max(map(len, far)) + 4


steps = [s * 10.0**n for n in range(-3, 3) for s in (1, 2, 5)]
step = P.get("step_meters") or next((s for s in steps if s * zoom >= room(s)), steps[-1])


def ruled(out, name, way, x0, z0, x1, z1):
    """Draws the grid and its numbers over a picture."""
    h, w = out.shape[:2]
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


def edges(depth, whose):
    """Where one part ends, or the surface behind it lies well back."""
    out = np.zeros(depth.shape, bool)
    for way in ((1, 0), (0, 1)):
        before, after = slide(depth, *way), slide(depth, -way[0], -way[1])
        jump = np.abs(before + after - 2 * depth) > max(0.0015 * tall, 3 / zoom)
        out |= jump & (depth > np.minimum(before, after)) | (whose != slide(whose, *way))
    out[[0, -1]] = out[:, [0, -1]] = False  # there the other side of the picture is no neighbour
    return out


sheet, drawn = [], []
for i, (name, way, pic, metre, foot, middle, x0, z0, x1, z1) in enumerate(tiles):
    w, h = max(8, int((x1 - x0) * zoom)), max(8, int((z1 - z0) * zoom))
    gy, gx = np.mgrid[:h, :w].astype(np.float32)
    xx, yy = (x0 + gx / zoom) / metre + middle, (z0 + gy / zoom) / metre + foot
    off = (xx < 0) | (yy < 0) | (xx > pic.shape[1] - 1) | (yy > pic.shape[0] - 1)
    out = sample(pic, xx.ravel(), yy.ravel()).reshape(h, w, 3).astype(np.float32)
    out[off] = 0.8
    close = P.get("area") or zoom * metre > 1
    if model and close:
        big, depth, whose = model.seen(name, (h, w), zoom, x0, low.z + z0)
        if P.get("area"):
            out[edges(depth, whose)] = EDGE
    ruled(out, name, way, x0, z0, x1, z1)
    sheet.append(out)
    if model:
        if zoom * metre > 1:
            out = big
        else:
            out = sample(drawings[i], xx.ravel(), yy.ravel()).reshape(h, w, 3).astype(np.float32)
            out[off] = 0.7
        ruled(out, name, way, x0, z0, x1, z1)
        drawn.append(out)
if model:
    sheet = [np.concatenate([beside(drawn), beside(sheet)])] if under else sheet + drawn
save_picture(beside(sheet), os.path.join(OUT, "measure.png"))
stands = {"model_height_meters": round(high.z - low.z, 3)} if model else {}
write_result({"grid_meters": step, **stands, "views": report})
