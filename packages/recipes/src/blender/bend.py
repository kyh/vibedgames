"""Bends a model made of parts until it lies where straight-on pictures of it show it: `measure`
with `fit`. Each part keeps its own shape and only swells, tapers, leans or shifts as a whole."""

import re

import bpy
import numpy as np
from pictures import Model, base_image, blur, extent, sample, spread

from prelude import fail

# From coarse to fine: pixels a cell, cells searched, half a patch, and how far the field is
# smoothed as a share of the height. From the third step on only the outline pulls.
STEPS = ((6, 7, 4, 0.008), (4, 6, 5, 0.006), (4, 7, 2, 0.006), (3, 7, 3, 0.005), (2, 6, 4, 0.004))
OUTLINE_FROM = 2
SHADES = 10
FADE = 4
HOLD = 0.5
STRETCH = 0.05  # the most anything may stretch or shrink in one step


def shrink(a, n):
    h, w = (size // n * n for size in a.shape[:2])
    a = a[:h, :w].astype(np.float32)
    return a.reshape(h // n, n, w // n, n, *a.shape[2:]).mean((1, 3))


def gathered(values, weight, n):
    """Weighted values spread over the gaps between them, from ever further away."""
    out, left = np.zeros_like(values), np.ones((*weight.shape, 1), np.float32)
    for wider in (1, 2, 4, 8):
        near = blur(weight, n * wider)[..., None]
        mean = blur(values * weight[..., None], n * wider) / np.maximum(near, 1e-4)
        share = np.clip(near / 0.15, 0, 1)
        out += left * share * mean
        left = left * (1 - share)
    return blur(out, n)


def curve(x, y):
    """The terms of a cubic in two directions: no dents, but room for a flare or a curl."""
    return np.stack(
        [np.ones_like(x), x, y, x * x, x * y, y * y, x**3, x * x * y, x * y * y, y**3], -1
    )


class Picture:
    def __init__(self, name, pic, mask, tall, base):
        self.name, self.pic, self.mask, self.tall, self.base = name, pic, mask, tall, base
        self.rows, self.cols = extent(mask)
        self.aside = None  # metres from the picture's middle to where the model overlaps it most

    def look(self, parts, cell):
        """The model on the picture's cells: which kind of colour and which part is where."""
        rows, cols = self.rows, self.cols
        self.metre = self.tall / (rows[-1] - rows[0] + 1) * cell
        self.middle = (cols[0] + cols[-1] + 1) / 2 / cell - (self.aside or 0) / self.metre
        self.foot = rows[0] / cell
        self.inside = shrink(self.mask, cell) > 0.5
        model = Model(parts)
        # Parts of one colour are one kind. A part with a picture on it counts as its mean colour.
        colour = model.paint.mean(1)
        for n, image in enumerate(model.maps):
            for part in np.unique(model.belongs[model.picture == n]):
                mine = (model.picture == n) & (model.belongs == part)
                size = image.shape[1], image.shape[0]
                u, v = (colour[mine, :2] * size).astype(int).T
                colour[mine] = image[v % size[1], u % size[0]].mean(0)
        shade = (colour * 6).round().astype(int) @ np.array([1, 8, 64])
        known, kind = np.unique(shade, return_inverse=True)
        model.belongs = model.belongs * len(known) + kind.ravel()
        _, depth, which = model.seen(
            self.name,
            self.inside.shape,
            1 / self.metre,
            -self.middle * self.metre,
            self.base - self.foot * self.metre,
        )
        self.have = depth > -1e8
        self.kinds = len(known)
        self.kind = np.where(self.have, which % self.kinds, self.kinds)
        self.whose = np.where(self.have, which // self.kinds, -1)
        if self.aside is None:
            reach = round(0.12 * self.tall / self.metre)
            fits = [
                ((self.have & np.roll(self.inside, by, 1)).sum(), -abs(by), by)
                for by in range(-reach, reach + 1)
            ]
            self.aside = max(fits)[2] * self.metre
            self.look(parts, cell)

    def overlap(self):
        return (self.have & self.inside).sum() / (self.have | self.inside).sum()

    def likely(self, cell):
        """How well every cell of the picture suits each kind of colour, learnt from where the model
        has it now, and how well it suits the backdrop."""
        small = np.clip((shrink(self.pic, cell) * SHADES).astype(int), 0, SHADES - 1)
        code = np.ravel_multi_index(small.transpose(2, 0, 1), (SHADES,) * 3)
        out = np.empty((self.kinds + 1, *code.shape), np.float32)
        for kind in range(self.kinds):
            mine = self.kind == kind
            core = mine & self.inside & ~spread(~mine, 2, np.logical_or)
            if core.sum() < 40:
                core = mine & self.inside
            seen = np.bincount(code[core], minlength=SHADES**3).reshape((SHADES,) * 3)
            seen = seen.astype(np.float32)
            for axis in range(3):
                seen = (np.roll(seen, 1, axis) + 2 * seen + np.roll(seen, -1, axis)) / 4
            seen = seen.ravel() / max(seen.sum(), 1)
            out[kind] = np.log(0.97 * seen + 0.03 / SHADES**3)[code]
        out[:-1] = np.maximum(out[:-1] - out[:-1].max(0), -4)
        out[:-1, ~self.inside] = -5
        out[-1] = np.where(self.inside, -5, 0)
        return out

    def pull(self, cell, search, patch, outline):
        """For every cell near an edge, where the picture has that edge, and how sure that is."""
        if outline:
            kind = np.where(self.have, 0, 1)
            like = np.where(self.inside, 0, -5), np.where(self.inside, -5, 0)
            like = np.stack(like).astype(np.float32)
        else:
            kind, like = self.kind, self.likely(cell)
        h, w = kind.shape
        yy, xx = np.mgrid[:h, :w]
        near = spread(kind, 1, np.maximum) != spread(kind, 1, np.minimum)
        near = spread(near, patch, np.logical_or)
        weight = blur(near.astype(np.float32), patch) + 1e-3
        best, still = np.full((h, w), -1e9, np.float32), None
        go = np.zeros((h, w, 2), np.float32)
        ways = [
            (i, j)
            for j in range(-search, search + 1)
            for i in range(-search, search + 1)
            if i * i + j * j <= search * search
        ]
        for i, j in ways:
            at = np.clip(yy + j, 0, h - 1), np.clip(xx + i, 0, w - 1)
            score = blur(like[(kind, *at)] * near, patch) / weight - 0.02 * np.hypot(i, j)
            if i == j == 0:
                still = score
            better = score > best
            best[better], go[better] = score[better], (i, j)
        sure = np.where(go.any(-1), np.clip((best - still) / 0.3, 0, 1), 1) * near
        # An outline only moves onto one that faces the same way, not across a gap that isn't drawn.
        mine, drawn = (
            np.stack(np.gradient(blur(a.astype(np.float32), 2)), -1)
            for a in (self.have, self.inside)
        )
        to = go.astype(int)
        drawn = drawn[np.clip(yy + to[..., 1], 0, h - 1), np.clip(xx + to[..., 0], 0, w - 1)]
        steep, other = np.linalg.norm(mine, axis=-1), np.linalg.norm(drawn, axis=-1)
        same = (mine * drawn).sum(-1) / np.maximum(steep * other, 1e-6)
        same = np.clip(2.5 * (same - 0.5), 0, 1) * (other > 0.04)
        sure = sure * np.where(steep > 0.04, same, 0 if outline else 1)
        if outline:
            # Nor onto one around something else, such as from a cheek to the hair beside it.
            sure = sure * self.suits(self.likely(cell), to, patch)
            # The edges inside it hold their place meanwhile: a brow, a hat's band, a belt.
            held = spread(self.kind, 1, np.maximum) != spread(self.kind, 1, np.minimum)
            held = spread(held, patch, np.logical_or) & (steep <= 0.04) & self.have
            go[held], sure[held] = 0, HOLD
        return go, sure.astype(np.float32)

    def suits(self, like, to, n):
        """How much of what the picture shows where a cell would go is what the model has here."""
        h, w = self.have.shape
        yy, xx = np.mgrid[:h, :w]
        there = np.clip(yy + to[..., 1], 0, h - 1), np.clip(xx + to[..., 0], 0, w - 1)
        within = blur(self.inside.astype(np.float32), n) + 1e-3
        out, all_ = np.zeros((h, w), np.float32), np.full((h, w), 1e-3, np.float32)
        for kind in range(self.kinds):
            mine = blur((self.kind == kind).astype(np.float32), n)
            drawn = ((like[kind] > -1.5) & self.inside).astype(np.float32)
            out += mine * (blur(drawn, n) / within)[there]
            all_ += mine
        return np.clip((out / all_ - 0.35) / 0.3, 0, 1)

    def field(self, parts, step):
        """How far each cell's part of the model has to move, in metres across and up."""
        cell, search, patch, soft = STEPS[step]
        self.look(parts, cell)
        go, sure = self.pull(cell, search, patch, step >= OUTLINE_FROM)
        front = self.name == "front"
        h, w = sure.shape
        yy, xx = np.mgrid[:h, :w]
        wide = gathered(go, sure, max(1, round(0.03 * self.tall / self.metre)))
        bent, known = wide.copy(), np.zeros((h, w), np.float32)
        stiff = np.repeat([0.01, 0.02, 0.03, 0.05 if front else 0.3], [1, 2, 3, 4])
        for part in range(len(parts)):
            mine = self.whose == part
            if mine.sum() < (0.0015 if front else 0.01) * self.have.sum():
                continue
            at = mine & (sure > 0.02)
            if at.sum() < 30:
                continue
            spots = np.argwhere(mine)
            y0, x0 = spots.mean(0)
            size = max(1, np.ptp(spots, axis=0).max() / 2)
            terms = curve((xx[mine] - x0) / size, (yy[mine] - y0) / size)
            given = at[mine]
            pulls = terms[given] * sure[at][:, None]
            rest = pulls.T @ (go - wide)[at]
            held = np.diag(stiff * sure[at].sum())
            bent[mine] += terms @ np.linalg.solve(pulls.T @ terms[given] + held, rest)
            known[mine] = 1
        # Neighbours agree along their seam, or they would come apart.
        near = max(1, round(soft * (2 if front else 2.5) * self.tall / self.metre))
        share = blur(known, near)[..., None]
        out = blur((bent - wide) * known[..., None], near) / np.maximum(share, 1e-3)
        out = out * np.clip(share / 0.1, 0, 1) + wide
        if front:
            # A model that is the same on both sides stays so.
            twin = np.clip(np.round(2 * self.middle - 1 - xx).astype(int), 0, w - 1)
            if (self.kind[yy, twin] == self.kind)[self.have].mean() > 0.85:
                out = (out + out[yy, twin] * (-1, 1)) / 2
        return self.eased(out) * self.metre

    def eased(self, field):
        """The field smoothed wherever it would stretch the model too much: loose hair beside a face
        must not pull the face wide."""
        weight = self.have.astype(np.float32) + 1e-3
        for wider in (0.008, 0.016, 0.032, 0.064):
            steep = np.zeros(self.have.shape, np.float32)
            for axis in (0, 1):
                up, across = np.gradient(field[..., axis])
                along, lean = (up, across) if axis else (across, up)
                steep = np.maximum(steep, np.maximum(np.abs(along), np.abs(lean) / 2))
            much = np.clip(steep / STRETCH - 1, 0, 1) * self.have
            if not much.any():
                break
            n = max(1, round(wider * self.tall / self.metre))
            share = np.minimum(1, 2 * blur(spread(much, n, np.maximum).astype(np.float32), n))
            calm = blur((field * weight[..., None]).astype(np.float32), n)
            field = field + (calm / blur(weight, n)[..., None] - field) * share[..., None]
        return field

    def at(self, field, points):
        """The field where the points are: across the picture as metres along x or y, and up."""
        way = -1 if self.name in {"back", "right"} else 1
        across = points[:, 0 if self.name in {"front", "back"} else 1] * way
        up = (points[:, 2] - self.base) / self.metre + self.foot - 0.5
        return sample(field, across / self.metre + self.middle - 0.5, up) * (way, 1)


def whole(group, move):
    """`move` as one shift and one growth of the whole group."""
    places = np.concatenate([corners(o) for o in group])
    centre = places.mean(0)
    by, off = move(places), (places - centre)[:, [0, 2]]
    # The front sets the size, and the sides leave it alone.
    grow = (by[:, [0, 2]] * off).sum() / (off**2).sum()
    return lambda places: by.mean(0) + grow * (places - centre)


def steady(head, move):
    """`move`, but the head only shifts and grows as a whole, and what is on it goes along: a face
    pulled wide no longer looks like the person, however well its outline fits."""
    places = np.concatenate([corners(o) for o in head])
    low, high = places.min(0), places.max(0)
    middle, half = (low + high) / 2, (high - low) / 2
    as_one = whole(head, move)

    def steadied(places):
        away = np.maximum(np.abs(places - middle) / half - 1, 0).max(1)
        share = np.clip(1 - FADE * away, 0, 1)[:, None]
        return move(places) * (1 - share) + as_one(places) * share

    return steadied


def hat_of(parts, head):
    """What is worn on top of the head. Bent to an outline, its rim would turn round."""
    if not head:
        return []
    top = max(corners(o)[:, 2].max() for o in head)
    worn = [o for o in parts if o not in head and re.search(r"@Head(\.\d+)?$", o.name)]
    return [o for o in worn if corners(o)[:, 2].mean() > top]


def corners(o):
    co = np.empty(3 * len(o.data.vertices), np.float32)
    o.data.vertices.foreach_get("co", co)
    world = np.array(o.matrix_world)
    return co.reshape(-1, 3) @ world[:3, :3].T + world[:3, 3]


def shift(parts, tall, head, hat, move):
    """Moves every vertex and joint by what `move` gives for where it is, a head and a hat each as
    a whole."""
    as_one = whole(hat, move) if hat else None
    move = steady(head, move) if head else move
    for o in bpy.context.scene.objects:
        world = np.array(o.matrix_world)
        if o.type == "EMPTY" and not o.children:
            o.matrix_world.translation = world[:3, 3] + move(world[None, :3, 3])[0]
        if o not in parts:
            continue
        places = corners(o)
        by = as_one(places) if o in hat else move(places)
        if np.ptp(places, axis=0).max() < 0.05 * tall:
            by[:] = by.mean(0)  # eyes and buttons keep their shape
        co = (places + by - world[:3, 3]) @ np.linalg.inv(world[:3, :3]).T
        o.data.vertices.foreach_set("co", co.astype(np.float32).ravel())
        o.data.update()
    bpy.context.view_layer.update()


def bend(parts, pictures, tall, base):
    """`pictures` holds a picture and its mask by view: the front sets heights and widths, the sides
    only how far things reach forward and back."""
    for o in parts:
        if o.data.users > 1:
            o.data = o.data.copy()
    views = {name: Picture(name, *pictures[name], tall, base) for name in pictures}
    front = views.pop("front")
    head = [o for o in parts if re.match(r"(head|face)(@|\.|$)", o.name, re.I)]
    # A helmet built of pieces has no part of that name.
    head = head or [o for o in parts if re.search(r"@Head(\.\d+)?$", o.name)]
    hat = hat_of(parts, head)
    if not head and any(base_image(s.material) for o in parts for s in o.material_slots):
        fail("fit bends the parts before they are joined and painted: pass the scene's export")

    def from_front(field, places):
        by = np.zeros_like(places)
        by[:, [0, 2]] = front.at(field, places)
        up = np.clip((places[:, 2] - base) / (0.1 * tall), 0, 1)
        by[:, 2] *= up * up * (3 - 2 * up)  # the soles stay on the ground
        return by

    def from_sides(fields, places):
        by = np.zeros_like(places)
        by[:, 1] = np.mean([view.at(field, places)[:, 0] for view, field in fields], axis=0)
        return by

    for step in range(len(STEPS)):
        field = front.field(parts, step)
        if step == 0 and front.overlap() < 0.8:
            fail(
                f"the outlines overlap by only {front.overlap():.2f} from the front: correct the "
                "parts by `differs` until they overlap by 0.8, then use `fit`"
            )

        def move(places, field=field):
            return from_front(field, places)

        shift(parts, tall, head, hat, move)
        if step == 0:
            # A side drawn in another pose, such as with an arm held out, would only mislead.
            for view in views.values():
                view.look(parts, STEPS[0][0])
            views = {name: view for name, view in views.items() if view.overlap() > 0.8}
        if views:
            fields = [(view, view.field(parts, step)) for view in views.values()]

            def reach(places, fields=fields):
                return from_sides(fields, places)

            shift(parts, tall, head, hat, reach)
