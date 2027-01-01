"""Straight-on pictures and a model seen from the same side: what `project-texture`, `paint_parts` and
`measure` share."""

import math

import bpy
import numpy as np

from prelude import blend, cover, grab, pixels, principled, slide

# Degrees the camera walks around the model for each picture. A glTF model faces -Y in Blender.
VIEWS = {"front": 0, "left": 90, "back": 180, "right": 270, "top": 0}
RIM = 5  # picture pixels to stay inside the outline and away from anything in front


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
    a = np.pad(a, n, mode="edge")
    for _ in range(n):
        a = pick.reduce([a, slide(a, 1, 0), slide(a, -1, 0), slide(a, 0, 1), slide(a, 0, -1)])
    return a[n:-n, n:-n]


def moved(a, aside, empty=0):
    """A picture moved sideways. What leaves it is gone, and `empty` comes in."""
    out = np.full_like(a, empty)
    w = a.shape[1]
    left, right = min(w, max(0, aside)), max(0, min(w, w + aside))
    out[:, left:right] = a[:, left - aside : right - aside]
    return out


def sample(img, x, y):
    x, y = np.clip(x, 0, img.shape[1] - 1.001), np.clip(y, 0, img.shape[0] - 1.001)
    i, j = x.astype(int), y.astype(int)
    f, g = (x - i)[:, None], (y - j)[:, None]
    img = img if img.ndim == 3 else img[..., None]
    low = img[j, i] * (1 - f) + img[j, i + 1] * f
    return low * (1 - g) + (img[j + 1, i] * (1 - f) + img[j + 1, i + 1] * f) * g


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


def subject(path, tall=1200):
    """A picture's colours and which of its pixels show the subject, not its backdrop or shadow."""
    image = bpy.data.images.load(path)
    pic = pixels(image)
    bpy.data.images.remove(image)
    step = max(1, round(pic.shape[0] / tall))
    pic = pic[::step, ::step]
    if pic[..., 3].min() < 0.9:
        return pic[..., :3], pic[..., 3] > 0.5
    pic = pic[..., :3]
    soft = blur(pic, 1)
    rim = np.median(np.concatenate([soft[0], soft[-1], soft[:, 0], soft[:, -1]]), 0)
    off = soft - rim
    # A shadow keeps the backdrop's hue and fades in; the subject starts at an edge.
    calm = np.maximum(
        np.abs(soft - slide(soft, 2, 0)).max(-1), np.abs(soft - slide(soft, 0, 2)).max(-1)
    )
    plain = (np.ptp(off, axis=-1) < 0.07) & (np.abs(off).max(-1) < 0.45) & (calm < 0.022)
    out = np.zeros_like(plain)
    out[0], out[-1], out[:, 0], out[:, -1] = plain[0], plain[-1], plain[:, 0], plain[:, -1]
    # Backdrop shut in by the subject, such as between the feet: a wide patch of its very colour.
    out |= ~spread(~(plain & (np.abs(off).max(-1) < 0.04)), 8, np.logical_or)
    count = 0
    while count != out.sum():
        count = out.sum()
        for _ in range(40):
            out = spread(out, 1, np.logical_or) & plain
    return pic, ~spread(out, 2, np.logical_or)


def extent(mask):
    """The rows and columns the subject covers, without stray specks."""
    return np.nonzero(mask.sum(1) > 4)[0], np.nonzero(mask.sum(0) > 4)[0]


def save_picture(img, path):
    h, w = img.shape[:2]
    image = bpy.data.images.new("sheet", w, h)
    image.pixels.foreach_set(np.dstack([img, np.ones((h, w))]).astype(np.float32).ravel())
    image.filepath_raw, image.file_format = path, "PNG"
    image.save()
    bpy.data.images.remove(image)


def beside(tiles):
    """Pictures side by side, standing on one line. Row 0 is the bottom."""
    high = max(t.shape[0] for t in tiles)
    pads = [np.ones((high - t.shape[0], t.shape[1], 3), np.float32) for t in tiles]
    return np.concatenate([np.concatenate([t, p]) for t, p in zip(tiles, pads, strict=True)], 1)
