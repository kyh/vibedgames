"""Straight-on pictures and a model seen from the same side: what `project-texture`,
`paint_parts` and `measure` share."""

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
        if n == 1:  # by far the most common
            a = np.moveaxis(a.astype(np.float32), axis, 0)
            a = (np.r_[a[:1], a[:-1]] + a + np.r_[a[1:], a[-1:]]) / 3
            a = np.moveaxis(a, 0, axis)
            continue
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
    size, far = a.shape, 0
    while far < n:  # twice as far with every step
        step = min(max(far, 1), n - far)
        ways = ((step, 0), (-step, 0), (0, step), (0, -step))
        best = a.copy()
        for way in ways:
            pick(best, slide(a, *way), out=best)
        a, far = best, far + step
    return a[n : size[0] - n, n : size[1] - n]


def around(mask, n):
    """The box that holds the mask and n pixels about it, as two slices; None for an empty one."""
    rows, cols = (np.nonzero(mask.any(axis))[0] for axis in (1, 0))
    if len(rows):
        return tuple(slice(max(0, at[0] - n), at[-1] + n + 1) for at in (rows, cols))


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


class Model:
    """A model's surface as plain arrays, to draw it straight on without a renderer: a second a
    picture, where a render of the same parts takes ten."""

    def __init__(self, objects):
        corners, normals, colours, belongs, self.maps, known = [], [], [], [], [], {}
        depsgraph = bpy.context.evaluated_depsgraph_get()
        for number, o in enumerate(objects):
            mesh = o.evaluated_get(depsgraph).to_mesh()
            mesh.calc_loop_triangles()
            world = np.array(o.matrix_world)
            tri = grab(mesh.loop_triangles, "vertices", 3, np.int32)
            loops = grab(mesh.loop_triangles, "loops", 3, np.int32)
            if not len(tri):
                continue
            co = grab(mesh.vertices, "co", 3) @ world[:3, :3].T + world[:3, 3]
            turned = grab(mesh.corner_normals, "vector", 3) @ np.linalg.inv(world[:3, :3])
            turned /= np.maximum(np.linalg.norm(turned, axis=1, keepdims=True), 1e-9)
            corners.append(co[tri].astype(np.float32))
            normals.append(turned[loops].astype(np.float32))
            # u and v into picture number n, or a flat colour and no picture.
            paint = np.full((len(tri), 3, 3), 0.8, np.float32)
            picture = np.full(len(tri), -1)
            slots = grab(mesh.loop_triangles, "material_index", 1, np.int32).ravel()
            for index, slot in enumerate(o.material_slots):
                shader = principled(slot.material) if slot.material else None
                if shader is None:
                    continue
                mine, image = slots == index, base_image(slot.material)
                if image is not None and image.size[0] and mesh.uv_layers:
                    uv = grab(mesh.uv_layers.active.data, "uv", 2)
                    paint[mine, :, :2] = uv[loops[mine]]
                    if image.name not in known:
                        known[image.name] = len(self.maps)
                        self.maps.append(pixels(image)[..., :3])
                    picture[mine] = known[image.name]
                    continue
                light = np.array(shader.inputs["Base Color"].default_value[:3])
                curve = 1.055 * np.maximum(light, 1e-9) ** (1 / 2.4) - 0.055
                paint[mine] = np.where(light <= 0.0031308, 12.92 * light, curve)
            colours.append((paint, picture))
            belongs.append(np.full(len(tri), number))
            o.evaluated_get(depsgraph).to_mesh_clear()
        self.corners, self.normals = np.concatenate(corners), np.concatenate(normals)
        self.paint = np.concatenate([paint for paint, _ in colours])
        self.picture = np.concatenate([picture for _, picture in colours])
        self.belongs = np.concatenate(belongs)

    def seen(self, name, shape, zoom, left, bottom):
        """Its colours, lit from above the camera, how near each pixel is and whose it is, or -1:
        `zoom` pixels a metre, with the picture's corner `left` metres across and `bottom` up."""
        turn = math.radians(VIEWS[name])
        right = np.array([math.cos(turn), math.sin(turn), 0], np.float32)
        toward = np.array([math.sin(turn), -math.cos(turn), 0], np.float32)
        flat = np.stack([self.corners @ right - left, self.corners[..., 2] - bottom], -1)
        away = self.corners @ toward
        light = -0.35 * right + 0.75 * toward + np.array([0, 0, 0.56], np.float32)
        h, w = shape
        depth = np.full(h * w, -1e9, np.float32)
        out, whose = np.full((h * w, 3), 0.7, np.float32), np.full(h * w, -1)
        for t, yy, xx, share in cover(flat * zoom - 0.5, shape):
            near, at = np.einsum("nk,nk->n", share, away[t]), yy * w + xx
            front = near > depth[at]
            order = np.nonzero(front)[0]
            order = order[np.argsort(near[order])]  # the nearest is written last
            t, at, share = t[order], at[order], share[order]
            depth[at], whose[at] = near[order], self.belongs[t]
            colour = blend(self.paint, t, share)
            for n in np.unique(self.picture[t]):
                if n >= 0:
                    mine, img = self.picture[t] == n, self.maps[n]
                    u, v = (colour[mine, :2] * (img.shape[1], img.shape[0])).astype(int).T
                    colour[mine] = img[v % img.shape[0], u % img.shape[1]]
            facing = np.clip(blend(self.normals, t, share) @ light, 0, 1)
            out[at] = colour * (0.45 + 0.6 * facing)[:, None]
        return np.minimum(out, 1).reshape(h, w, 3), depth.reshape(shape), whose.reshape(shape)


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
    """A picture's colours at about a height in pixels, which of them show the subject, not its
    backdrop or shadow, and the whole picture, so many times as large."""
    image = bpy.data.images.load(path)
    pic = pixels(image)
    bpy.data.images.remove(image)
    whole, step = pic[..., :3], max(1, round(pic.shape[0] / tall))
    pic = pic[::step, ::step]
    if pic[..., 3].min() < 0.9:
        return pic[..., :3], pic[..., 3] > 0.5, whole, step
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
    return pic, ~spread(out, 2, np.logical_or), whole, step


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
