import math
import os

import bpy
import numpy as np

from prelude import (
    IN,
    OUT,
    P,
    blend,
    cover,
    export_glb,
    fail,
    grab,
    import_model,
    meshes,
    pixels,
    principled,
    reset,
    slide,
    write_result,
)

# Degrees the camera walks around the model for each picture. A glTF model faces -Y in Blender.
VIEWS = {"front": 0, "left": 90, "back": 180, "right": 270, "top": 0}
SQUARE = 6  # how squarely a surface must face a picture to take its colour (a power)
RIM = 5  # picture pixels to stay inside the outline and away from anything in front
REACH = 8  # furthest a patch of picture slides to line up, in picture pixels at 1000 high
NEAR = 3  # picture pixels to look around for the same colour on the model
AROUND = 16  # and to look for the neighbouring part it may belong to
ALIKE = 0.22  # how far that colour may be off, as a distance in RGB
CHANGED = 0.12  # how far a colour must be off to count as a change to the picture
SLACK = 2  # picture pixels a detail may sit off without counting as one


def base_image(material):
    """The image behind a material's base colour, or None."""
    shader = principled(material)
    stack = [shader.inputs["Base Color"]] if shader else []
    while stack:
        for link in stack.pop().links:
            if link.from_node.type == "TEX_IMAGE":
                return link.from_node.image
            stack += list(link.from_node.inputs)
    return None


def blur(a, n):
    """A box blur, run twice along each axis."""
    for axis in (0, 1, 0, 1):
        pad = [(n + 1, n) if k == axis else (0, 0) for k in range(a.ndim)]
        c = np.cumsum(np.pad(a, pad, mode="edge"), axis=axis, dtype=np.float64)
        size = c.shape[axis]
        high = np.take(c, np.arange(2 * n + 1, size), axis=axis)
        low = np.take(c, np.arange(0, size - 2 * n - 1), axis=axis)
        a = ((high - low) / (2 * n + 1)).astype(np.float32)
    return a


def spread(a, n, pick):
    """The largest (or smallest) value within n pixels."""
    for _ in range(n):
        a = pick.reduce([a, slide(a, 1, 0), slide(a, -1, 0), slide(a, 0, 1), slide(a, 0, -1)])
    return a


def sample(img, x, y):
    x, y = np.clip(x, 0, img.shape[1] - 1.001), np.clip(y, 0, img.shape[0] - 1.001)
    i, j = x.astype(int), y.astype(int)
    f, g = (x - i)[:, None], (y - j)[:, None]
    img = img if img.ndim == 3 else img[..., None]
    low = img[j, i] * (1 - f) + img[j, i + 1] * f
    return low * (1 - g) + (img[j + 1, i] * (1 - f) + img[j + 1, i + 1] * f) * g


def read_picture(path):
    image = bpy.data.images.load(path)
    pic = pixels(image)
    bpy.data.images.remove(image)
    step = max(1, math.ceil(pic.shape[0] / 1600))
    pic = pic[::step, ::step]
    if pic[..., 3].min() < 0.9:
        mask = pic[..., 3] > 0.5
    else:
        rim = [
            pic[y, x, :3].reshape(-1, 3)
            for y in (slice(8), slice(-8, None))
            for x in (slice(8), slice(-8, None))
        ]
        mask = np.abs(pic[..., :3] - np.median(np.concatenate(rim), 0)).sum(-1) > 0.16
    rows, cols = np.nonzero(mask.sum(1) > 2)[0], np.nonzero(mask.sum(0) > 2)[0]
    if not len(rows) or mask.mean() > 0.9:
        fail("no subject found in a picture; use a plain or transparent background")
    return pic[..., :3], mask, rows, cols


def lay_out(objects):
    """Every texel in use: where it sits on the model, which way it faces and what colour it is."""
    sheets = {}
    for o in objects:
        mesh = o.data
        if not mesh.uv_layers:
            continue
        mesh.calc_loop_triangles()
        world = np.array(o.matrix_world)
        co = grab(mesh.vertices, "co", 3) @ world[:3, :3].T + world[:3, 3]
        no = grab(mesh.vertices, "normal", 3) @ np.linalg.inv(world[:3, :3])
        uv = grab(mesh.uv_layers.active.data, "uv", 2)
        tri = grab(mesh.loop_triangles, "vertices", 3, np.int32)
        loops = grab(mesh.loop_triangles, "loops", 3, np.int32)
        slots = grab(mesh.loop_triangles, "material_index", 1, np.int32).ravel()
        for index, slot in enumerate(o.material_slots):
            image = base_image(slot.material) if slot.material else None
            if image is None or not image.size[0]:
                continue
            w, h = image.size
            sheet = sheets.setdefault(
                image.name,
                {
                    "image": image,
                    "old": pixels(image),
                    "place": np.zeros((h, w, 3), np.float32),
                    "normal": np.zeros((h, w, 3), np.float32),
                    "used": np.zeros((h, w), bool),
                    "triangles": [],
                },
            )
            mine = slots == index
            corners, places = uv[loops[mine]] * (w, h) - 0.5, co[tri[mine]].astype(np.float32)
            sheet["triangles"].append((corners, places))
            for t, yy, xx, share in cover(corners, (h, w)):
                sheet["place"][yy, xx] = blend(places, t, share)
                sheet["normal"][yy, xx] = blend(no[tri[mine]], t, share)
                sheet["used"][yy, xx] = True
    return list(sheets.values())


class View:
    """The model seen straight on from one side, at the size and place it has in a picture."""

    def __init__(self, sheets, place, name, turned, shape, rows, cols):
        turn = math.radians(VIEWS[name] + turned)
        self.right = np.array([math.cos(turn), math.sin(turn), 0], np.float32)
        ahead, above = np.array([[math.sin(turn), -math.cos(turn), 0], [0, 0, 1]], np.float32)
        self.toward, up = (above, -ahead) if name == "top" else (ahead, above)
        self.shape = h, w = shape
        points = np.concatenate(
            [places.reshape(-1, 3) for s in sheets for _, places in s["triangles"]]
        )
        tops = points @ up
        low, high = tops.min(), tops.max()
        self.tall = high - low
        scale = (rows[-1] - rows[0] + 1) / self.tall
        side = points @ self.right
        middle = (side.min() + side.max()) / 2

        def onto(at):
            across = (at @ self.right - middle) * scale + (cols[0] + cols[-1]) / 2
            return across, (at @ up - low) * scale + rows[0]

        depth = np.full(shape, -1e9, np.float32)
        self.paint = np.zeros((h, w, 3), np.float32)
        for sheet in sheets:
            old = sheet["old"]
            for corners, places in sheet["triangles"]:
                for t, yy, xx, share in cover(np.stack(onto(places), -1), shape):
                    near = np.einsum("nk,nk->n", share, (places @ self.toward)[t])
                    order = np.argsort(near)
                    order = order[
                        near[order] > depth[yy[order], xx[order]]
                    ]  # the nearest is written last
                    yy, xx = yy[order], xx[order]
                    depth[yy, xx] = near[order]
                    u, v = blend(corners, t[order], share[order]).round().astype(int).T
                    self.paint[yy, xx] = old[v % old.shape[0], u % old.shape[1], :3]
        self.depth = depth
        self.height = (np.arange(h, dtype=np.float32) - rows[0]) / (rows[-1] - rows[0] + 1)
        self.have = depth > -1e8
        self.x, self.y = onto(place)
        self.near = place @ self.toward

    def visible(self):
        """Texels nothing hides, with nothing in front (a hand over a coat) close by either."""
        at = (
            np.clip(self.y.round().astype(int), 0, self.shape[0] - 1),
            np.clip(self.x.round().astype(int), 0, self.shape[1] - 1),
        )
        around = spread(self.depth, RIM + 3, np.maximum)
        first = self.near > self.depth[at] - 0.012 * self.tall
        return first & (self.near > around[at] - 0.035 * self.tall)


def detail(img, both):
    """Edges with the local brightness and contrast taken out, so two paint jobs can be compared."""
    share = np.maximum(blur(both, 12), 1e-3)
    grey = img.mean(-1)
    grey = grey - blur(grey * both, 12) / share
    return grey / (np.sqrt(blur(grey * grey * both, 12) / share) + 0.02) * both


def halved(a):
    h, w = a.shape[0] // 2, a.shape[1] // 2
    return a[: h * 2, : w * 2].reshape(h, 2, w, 2).mean((1, 3))


def line_up(view, pic, mask):
    """How far each part of the picture must slide to sit on the model's own features."""
    both = (view.have & mask).astype(np.float32)
    both = np.pad(both, [(0, n % 2) for n in both.shape])
    pads = [(0, b - n) for b, n in zip(both.shape, mask.shape, strict=True)] + [(0, 0)]
    mine, theirs = detail(np.pad(view.paint, pads), both), detail(np.pad(pic, pads), both)
    # The match is blurred so widely that half the resolution finds the same slide.
    best = np.full([n // 2 for n in both.shape], 1e9, np.float32)
    dx, dy = np.zeros_like(best), np.zeros_like(best)
    reach = max(2, round(REACH * mask.shape[0] / 1000 / 2) * 2)
    for j in range(-reach, reach + 1, 2):
        for i in range(-reach, reach + 1, 2):
            cost = blur(halved((mine - slide(theirs, -j, -i)) ** 2), 7) + 0.0015 * (i * i + j * j)
            better = cost < best
            best[better], dx[better], dy[better] = cost[better], i, j
    both = halved(both)
    share = np.maximum(blur(both, 8), 1e-3)
    dx, dy = (blur(d * both, 8) / share for d in (dx, dy))
    rows, cols = (np.arange(n) // 2 for n in mask.shape)
    return dx[np.ix_(rows, cols)], dy[np.ix_(rows, cols)]


class Shift:
    """How the pictures change each of the model's colours, at each height: a recoloured coat must
    leave boots of nearly the same colour alone."""

    SIZE = np.array([8, 20, 20, 20])  # height, then red, green and blue

    def __init__(self, height, own, picture, weight):
        size = self.SIZE
        at = np.ravel_multi_index(self.place(height, own).round().astype(int).T, size)
        change = (picture - own) * weight[:, None]
        sums = [np.bincount(at, row, size.prod()) for row in (*change.T, weight)]
        layers = np.stack(sums, 1).reshape(*size, 4)
        total = layers.copy()
        for share in (0.1, 0.01, 0.001):  # colours no picture shows borrow from their neighbours
            for axis, reach in enumerate((1, 2, 2, 2)):
                pad = np.pad(layers, [(reach, reach) if k == axis else (0, 0) for k in range(5)])
                steps = range(2 * reach + 1)
                layers = sum(np.take(pad, np.arange(size[axis]) + i, axis=axis) for i in steps)
                layers = layers / len(steps)
            total += layers * share
        self.table = (total[..., :3] / np.maximum(total[..., 3:], 1e-9)).astype(np.float32)

    def place(self, height, colour):
        return np.clip(np.concatenate([height[:, None], colour], 1), 0, 1) * (self.SIZE - 1)

    def __call__(self, height, colour):
        at = self.place(height, colour)
        low = np.minimum(at.astype(int), self.SIZE - 2)
        part = at - low
        out = np.zeros_like(colour)
        for step in np.ndindex(2, 2, 2, 2):
            share = np.prod(np.where(step, part, 1 - part), -1, keepdims=True)
            out += self.table[tuple((low + step).T)] * share
        return np.clip(colour + out, 0, 1).astype(np.float32)


def agreement(view, slid, mask, shift):
    """0 where the picture shows a neighbouring part (a scarf that hangs lower), else 1."""
    have = view.have.astype(np.float32)
    rows = np.repeat(view.height, view.shape[1])
    meant = shift(rows, view.paint.reshape(-1, 3)).reshape(view.paint.shape)
    mine = blur(meant * have[..., None], 1) / np.maximum(blur(have, 1), 1e-3)[..., None]
    theirs = blur(slid, 1)

    def closest(steps):
        off = np.full(mask.shape, 9.0, np.float32)
        for j in steps:
            for i in steps:
                gap = np.linalg.norm(theirs - slide(mine, j, i), axis=-1)
                off = np.where(slide(view.have, j, i), np.minimum(off, gap), off)
        return off

    here, around = closest(range(-NEAR, NEAR + 1)), closest(range(-AROUND, AROUND + 1, 4))
    # A colour found nowhere near is new paint, such as a stripe on a plain coat: that one stays.
    foreign = np.clip((here - ALIKE) / (ALIKE * 0.5), 0, 1) * np.clip(
        (here - around) / (ALIKE * 0.5), 0, 1
    )
    return blur(1 - foreign, 1)


def in_own_colours(view, pic, both):
    """The picture with the model's own overall tone, which editing a picture tends to shift."""
    drift = np.median(view.paint[both] - pic[both], axis=0)
    return np.clip(pic + drift, 0, 1).astype(np.float32)


def changes(view, pic, both):
    """1 where the picture shows something the model's paint doesn't, 0 where it only redraws it."""
    share = blur(both.astype(np.float32), 1)
    mine = blur(view.paint * both[..., None], 1) / np.maximum(share, 1e-3)[..., None]
    theirs = blur(pic * both[..., None], 1) / np.maximum(share, 1e-3)[..., None]
    gap = np.full(both.shape, 9.0, np.float32)
    for j in range(-SLACK, SLACK + 1):
        for i in range(-SLACK, SLACK + 1):
            off = np.linalg.norm(theirs - slide(mine, j, i), axis=-1)
            gap = np.where(slide(both, j, i), np.minimum(gap, off), gap)
    solid = blur(((gap > CHANGED) & both).astype(np.float32), 2) > 0.5
    # A smear fades out: follow it to where the picture and the paint are the same again.
    tinged = (np.linalg.norm(theirs - mine, axis=-1) > CHANGED / 3) & both
    tinged = blur(tinged.astype(np.float32), 2) > 0.5
    for _ in range(both.shape[0] // 12):
        solid = spread(solid, 1, np.maximum) & (tinged | solid)
    return blur(spread(solid.astype(np.float32), 5, np.maximum), 2)


def facing(sheets, place, name, picture):
    """Which way the model faces: the quarter turn whose paint is closest to a picture."""
    pic, mask, rows, cols = picture
    step = max(1, mask.shape[0] // 256)  # a small copy tells the sides apart just as well
    pic, mask = blur(pic * mask[..., None], step)[::step, ::step], mask[::step, ::step]
    rows, cols = rows[::step] // step, cols[::step] // step
    errors = {}
    for degrees in (0, 90, 180, 270):
        view = View(sheets, place[:1], name, degrees, mask.shape, rows, cols)
        both = view.have & mask
        gap = np.linalg.norm(blur(view.paint, 1) - blur(pic, 1), axis=-1)
        errors[degrees] = float(gap[both].mean()) + 2 * (1 - both.sum() / (view.have | mask).sum())
    return min(errors, key=errors.get)


reset()
objects, _ = import_model(IN["model_url"])
sheets = lay_out(meshes(objects))
if not sheets:
    fail("the model has no base colour texture to paint on")
place = np.concatenate([s["place"][s["used"]] for s in sheets])
normal = np.concatenate([s["normal"][s["used"]] for s in sheets])
normal /= np.linalg.norm(normal, axis=1, keepdims=True) + 1e-9
own = np.concatenate([s["old"][s["used"]][:, :3] for s in sheets])

pictures = {name: read_picture(IN[name + "_url"]) for name in VIEWS if IN.get(name + "_url")}
if not pictures:
    fail("give at least one picture")
first = next(iter(pictures))
turned = facing(sheets, place, first, pictures[first])
overlap, shots, skipped = {}, [], []
for name, (pic, mask, rows, cols) in pictures.items():
    view = View(sheets, place, name, turned, mask.shape, rows, cols)
    overlap[name] = round(float((view.have & mask).sum() / (view.have | mask).sum()), 3)
    if name == first and overlap[name] < P["min_overlap"]:
        fail(
            f"the {name} picture's outline matches only {overlap[name]:.0%} of the model's; "
            "use the straight-on picture the model was made from, in the same pose"
        )
    if overlap[name] < P["min_overlap"] or (name == "top" and not P["only_changes"]):
        skipped.append(name)
        continue
    dx, dy = line_up(view, pic, mask)
    gy, gx = np.mgrid[: mask.shape[0], : mask.shape[1]].astype(np.float32)
    slid = sample(pic, (gx + dx).ravel(), (gy + dy).ravel()).reshape(pic.shape)
    x, y = view.x + sample(dx, view.x, view.y)[:, 0], view.y + sample(dy, view.x, view.y)[:, 0]
    inside = blur(spread(mask.astype(np.float32), RIM, np.minimum), 2)
    k = view.visible() * sample(inside, x, y)[:, 0]
    square = np.clip(normal @ view.toward, 0, 1)
    if P["only_changes"]:
        both = view.have & (spread(mask.astype(np.float32), RIM, np.minimum) > 0.5)
        toned = in_own_colours(view, slid, both)
        k = k * square * (square > 0.2) * sample(changes(view, toned, both), view.x, view.y)[:, 0]
        shots.append((name, view, mask, toned, sample(toned, view.x, view.y), k))
    else:
        shots.append((name, view, mask, slid, sample(pic, x, y), k * square**SQUARE))

height = (place[:, 2] - place[:, 2].min()) / np.ptp(place[:, 2])
total, weight = np.zeros_like(own), np.zeros(len(own), np.float32)


def recoloured():
    """The pictures over the whole model, and their colours carried on to what they don't show."""
    shift = Shift(
        np.concatenate([height] * len(shots)),
        np.concatenate([own] * len(shots)),
        np.concatenate([shot[4] for shot in shots]),
        np.concatenate([shot[5] for shot in shots]),
    )
    # A side picture only fills what front and back leave: pictures never agree exactly at the join.
    for name, view, mask, slid, colour, k in sorted(
        shots, key=lambda shot: shot[0] in {"left", "right"}
    ):
        k = k * sample(agreement(view, slid, mask, shift), view.x, view.y)[:, 0]
        if name in {"left", "right"}:
            k *= 1 - np.clip(weight / 0.05, 0, 1)
        total[:] += colour * k[:, None]
        weight[:] += k
    picture = total / np.maximum(weight, 1e-6)[:, None]
    # Paint no picture reached takes the same change of colour, so the join doesn't show.
    rest = Shift(height, own, picture, np.where(weight > 0.4, weight, 0))(height, own)
    mix = np.clip(weight / 0.15, 0, 1)
    mix = (mix * mix * (3 - 2 * mix))[:, None]
    return picture * mix + rest * (1 - mix), mix


def touched_up():
    """The model's own paint, with the pictures only where they differ from it."""
    for *_, colour, k in shots:
        total[:] += colour * (k * k)[:, None]
        weight[:] += k * k
    mix = np.clip(np.max([shot[5] for shot in shots], 0) / 0.3, 0, 1)[:, None]
    return total / np.maximum(weight, 1e-6)[:, None] * mix + own * (1 - mix), mix


done, mix = touched_up() if P["only_changes"] else recoloured()

start = 0
for sheet in sheets:
    new, filled = sheet["old"].copy(), sheet["used"].copy()
    count = int(filled.sum())
    new[filled, :3] = done[start : start + count]
    fresh = np.zeros_like(filled)
    fresh[filled] = mix[start : start + count, 0] > 0 if P["only_changes"] else True
    start += count
    # Carry new colour past the edge of each island, or its seams show. Beside old paint the edge
    # is right already, and filling it again would draw a line there.
    for _ in range(8):
        for step in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            grow = slide(filled, *step) & ~filled
            inked = grow & slide(fresh, *step)
            new[inked] = slide(new, *step)[inked]
            fresh |= inked
            filled |= grow
    sheet["image"].pixels.foreach_set(new.ravel())
    sheet["image"].update()
    sheet["image"].pack()

export_glb(os.path.join(OUT, "model.glb"))
write_result(
    {
        "faces_degrees": turned,
        "outline_overlap": overlap,
        "painted": round(float(mix.mean()), 3),
        "skipped": skipped,
    }
)
