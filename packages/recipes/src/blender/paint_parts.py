import os

import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree
from pictures import (
    View,
    around,
    base_image,
    beside,
    blur,
    extent,
    lay_out,
    moved,
    sample,
    save_picture,
    spread,
    subject,
)

from prelude import (
    ARM_MARK,
    FACE_MARK,
    IN,
    OUT,
    P,
    bounds,
    export_glb,
    fail,
    grab,
    import_model,
    meshes,
    pixels,
    reset,
    slide,
    write_result,
)

SEARCH = 14  # furthest a patch of picture slides to sit on its part, in picture pixels
NEARBY = 40  # and how far a picture may be off before a part takes a neighbour's paint
BINS = 12  # shades per channel when learning which colours a part has
ALIKE = 1.0  # how little two parts differ in colour before sliding takes them for one (nats)
JOIN = 0.14  # how close a second picture must come to the best one to blend with it
FACE_JOIN = 0.5  # the same on a face, where a sharp join shows most
REACH = 0.04  # how far off a neighbouring part still darkens a crease, as a share of the height
MARK = 0.04  # how much darker than around it a side picture may paint what the front shows too
CHECK = 8  # how far apart the spots of a pattern lie at most, in picture pixels
CONTRAST = 0.25  # how much lighter the light checks of a part are than its dark ones
DARKEST = 0.25  # the most that a crease no picture shows takes from a colour
ON_FACE = 0.06  # the same on a face, where it would look like dirt beside the nose
FLAT = 0.93  # the share of an unpainted model that has one of its parts' flat colours
SMALL = 1500  # pixels; an eye, a button
SET_IN = 0.05  # the most that an eye or a brow measures, likewise
TINY = 0.03  # the size of an eye or a button, as a share of the height
EDGE = 6  # how far hair or a hat spills over a face at most, in picture pixels
FINE = 16  # how much longer the fine end of a curl is than what shows clearly, likewise
SHINE = 0.02  # the light a matte surface mirrors in a studio, whatever its colour (linear)
TONE = 1 / 75  # over how much of the height the tone of one picture passes into the next one's
FOLDS = (0.0008, 0.0014)  # from which depth on folds are modelled, as a share of the height
STAIN = 0.15  # how far from the cloth around it paint is more than shading (natural log)
ONE_SHEET = 0.08  # how much the surface turns within a few millimetres when nothing is stacked
CREASE = 0.15  # how dark a modelled crease is painted
BARE = 0.2  # how far skin in light and shade lies from its usual colour
HALO = 5  # how far around a drawn button its shadow darkens the cloth, in picture pixels
CLEARLY = 0.006  # how much better the outlines must agree for a picture to be laid anew
WOVEN = 0.1  # how well a picture has to see cloth to give its weave
FACE_OFF = 20  # how far a face may lie above or below the drawn one, in picture pixels


def palette(own):
    """The flat colours the parts were built in, most used first."""
    codes = np.ravel_multi_index((own * 127.5).round().astype(int).T, (129,) * 3)
    codes, count = np.unique(codes, return_counts=True)
    shades = np.stack(np.unravel_index(codes, (129,) * 3), 1) / 127.5
    found = []
    for i in np.argsort(-count):
        colour = shades[i]
        if count[i] < 0.0004 * len(own):
            break
        for _ in range(4):  # compressing the texture scatters a colour over several shades
            close = np.linalg.norm(shades - colour, axis=1) < 0.02
            colour = np.average(shades[close], 0, count[close])
        if all(np.linalg.norm(colour - other) > 0.02 for other in found):
            found.append(colour)
    return np.array(found, np.float32)


def distances(colours, parts):
    """How far each colour is from each part's own, parts first."""
    flat = colours.reshape(-1, 3)
    squares = (flat**2).sum(1) - 2 * parts @ flat.T + (parts**2).sum(1)[:, None]
    return np.sqrt(np.maximum(squares, 0)).reshape(len(parts), *colours.shape[:-1])


def nearest(colours, parts):
    flat = colours.reshape(-1, 3)
    few = range(0, len(flat), 1_000_000)  # a large texture would fill the memory at once
    rows = [distances(flat[i : i + 1_000_000], parts).argmin(0) for i in few]
    return np.concatenate(rows).reshape(colours.shape[:-1])


def coded(pic):
    bins = np.clip((blur(pic, 1) * BINS).astype(int), 0, BINS - 1)
    return np.ravel_multi_index(bins.transpose(2, 0, 1), (BINS,) * 3)


def missing(code, part, taught, known):
    """Where a picture shows what lies behind a part, since it was drawn without that part: the back
    below a ponytail. The front has taught what the parts look like."""
    likely = taught[:, code]
    likely[~known] = -99
    own = np.take_along_axis(likely, np.maximum(part, 0)[None], 0)[0]
    looks = np.where(likely.max(0) - own > 3, likely.argmax(0), -1)
    looks[(part < 0) | ~known[np.maximum(part, 0)]] = -1
    there = spread(~spread(looks < 0, 4, np.logical_or), 4, np.logical_or)
    # A stain of another part's colour doesn't touch that part.
    out = np.zeros(part.shape, bool)
    for q in np.unique(looks[there]):
        out |= (looks == q) & spread(part == q, 4, np.logical_or)
    out, count = spread(out, 4, np.logical_or) & there, -1
    while count != out.sum():
        count = out.sum()
        for _ in range(SEARCH):
            out = spread(out, 1, np.logical_or) & (looks >= 0)  # thin strands too
    # What shade or a wrinkle left standing in the middle of it is missing too, and so is its rim.
    grown = np.zeros(part.shape, bool)
    for p in np.unique(part[out]):
        box = around(out & (part == p), SEARCH)
        here, gone = part[box] == p, out[box] & (part[box] == p)
        share = blur(gone.astype(np.float32), 6) / np.maximum(
            blur(here.astype(np.float32), 6), 1e-3
        )
        grown[box] |= here & ((share > 0.4) | spread(gone, 5, np.logical_or))
    return grown


def learn(code, part, mask, count):
    """How likely each colour is on each part, from the middle of where the part shows."""
    table = []
    for p in range(count):
        here = part == p
        inner = here & mask & ~spread(~here, 4, np.logical_or)
        if inner.sum() < 60:
            inner = here & mask
        seen = np.bincount(code[inner], minlength=BINS**3).reshape((BINS,) * 3).astype(np.float32)
        for axis in range(3):
            seen = 0.25 * np.roll(seen, 1, axis) + 0.5 * seen + 0.25 * np.roll(seen, -1, axis)
        table.append(seen.ravel() / max(seen.sum(), 1) * 0.985 + 0.015 / BINS**3)
    return np.log(np.array(table))


def astray(pic, part, parts):
    """Where a part shows what is clearly its neighbour's colour, near that neighbour. Learnt from,
    the forehead above a brow would count as a brow's own colour."""
    off = distances(pic, parts)
    own = np.take_along_axis(off, np.maximum(part, 0)[None], 0)[0]
    out = np.zeros(part.shape, bool)
    for p in range(len(parts)):
        box = around(part == p, SEARCH)
        if box:
            near = spread(part[box] == p, SEARCH, np.logical_or)
            out[box] |= (own[box] - off[p][box] > 0.25) & near
    return out & (part >= 0)


def alike(likely, part, mask):
    """Which parts the picture paints in much the same colours, such as a coat and its own flap. It
    has to hold both ways: a brow that sits a little off has learnt some of the skin's colours."""
    gain = np.zeros((len(likely),) * 2, np.float32)
    for p in range(len(likely)):
        here = (part == p) & mask
        if here.any():
            gain[p] = (likely[p][here] - likely[:, here]).mean(1)
    return np.maximum(gain, gain.T) < ALIKE


def flow(likely, part, mask):
    """How far each patch of the picture must slide to put every part under its own paint. Only the
    edges of a part tell: a stain in the middle of a coat is no reason to slide anything. Nor is the
    edge between two parts of one colour: what pulls there is chance, and bends a straight seam."""
    h, w = mask.shape
    same = alike(likely, part, mask)
    likely = np.stack([likely[row].max(0) for row in same])
    likely = np.maximum(likely - likely.max(0), -5)
    likely[:, ~mask] = -6
    edge = np.zeros(part.shape, bool)
    for axis in (0, 1):
        other = np.roll(part, 1, axis)
        edge |= (part != other) & ~((part >= 0) & (other >= 0) & same[part, other])
    edge = spread(edge, 1, np.logical_or)
    edge = spread(edge, SEARCH, np.logical_or)[: h // 2 * 2 : 2, : w // 2 * 2 : 2]
    yy, xx = np.mgrid[: h // 2 * 2 : 2, : w // 2 * 2 : 2]
    mine, have = np.maximum(part[yy, xx], 0), (part[yy, xx] >= 0) & edge
    share = np.maximum(blur(have.astype(np.float32), 5), 1e-3)
    best = np.full(yy.shape, -1e9, np.float32)
    dx, dy = np.zeros_like(best), np.zeros_like(best)
    rim = ((0, 0), (SEARCH, SEARCH), (SEARCH, SEARCH))
    likely = np.pad(likely.astype(np.float32), rim, mode="edge")
    wide = likely.shape[2]
    at = (mine * likely.shape[1] + yy + SEARCH) * wide + xx + SEARCH
    for j in range(-SEARCH, SEARCH + 1, 2):
        for i in range(-SEARCH, SEARCH + 1, 2):
            fit = blur(likely.take(at + j * wide + i) * have, 5) / share
            fit = fit - 0.0016 * (i * i + j * j)
            better = fit > best
            for kept, new in ((best, fit), (dx, i), (dy, j)):
                np.copyto(kept, new, where=better, casting="same_kind")
    slid = carried(np.stack([dx, dy, dx], -1), have)
    dx, dy = (blur(slid[..., i], 4) for i in (0, 1))
    rows, cols = (np.minimum(np.arange(n) // 2, n // 2 - 1) for n in mask.shape)
    return dx[np.ix_(rows, cols)], dy[np.ix_(rows, cols)]


def spilled(likely, part, mine, front, patterned, face, pic, parts):
    """Where a neighbour's paint runs on over a part. An eye's pupil may be as dark as a brow, but
    it doesn't touch it, and brown hair runs on over a brown moustache. The front shows the eyes, so
    in the other pictures a loose spot is the tip of something that sits elsewhere on the model,
    unless such spots are all over the part: dark checks, stripes, studs."""
    top = likely.max(0)
    other = (part >= 0) & (blur(mine - top, 1) < -1.2)
    other[[0, -1]] = other[:, [0, -1]] = False  # or it would run on at the opposite edge
    reached = np.zeros_like(other)
    whole, skin = filled(face), part[face][0] if face.any() else 0
    # Brows and lashes: what is darker than the skin, in the upper half of the face.
    rows = np.nonzero(face.any(1))[0]
    marks = face & (pic.sum(-1) < parts[skin].sum())
    marks[: int(rows.mean()) if len(rows) else 0] = False
    upper = face.copy()
    upper[: int(rows.mean()) if len(rows) else 0] = False
    for p in range(len(likely)):
        here = part == p
        box = around(here, NEARBY)
        if not box:
            continue
        loose = other[box] & ~here[box]
        spots = here[box] & other[box]
        if not front and spread(spots, CHECK, np.logical_or)[here[box]].mean() > 0.6:
            patterned.add(p)
        if not front and p not in patterned:
            reached[box] |= spots
            continue
        ran = spread(here[box], 3, np.logical_or) & loose
        ran &= likely[p][box] > top[box] - 1.5
        # Brows and lashes as dark as the hair are no hair, so hair and a hat clear them only right
        # at the edge of the face. What lies within it, such as a moustache, clears all it spilled,
        # and so does a collar on the chin, where there are no brows. Hair over a cheek stays.
        within = (here & whole).sum() > 0.6 * here.sum()
        below = len(rows) > 0 and np.nonzero(here.any(1))[0].mean() < rows.mean()
        # A dark eye where a white brow should be is no brow either: it must look like its part.
        like = [((pic[box] - parts[q]) ** 2).sum(-1) for q in (p, skin)]
        loose &= ~marks[box] | (like[0] < like[1])
        open_to, ran = loose, ran & loose
        for far in range(2 * NEARBY):
            if far == EDGE and not within:
                open_to = loose & ~(upper if below else face)[box]
            for step in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ran |= slide(ran, *step) & open_to
        # The fine end of a curl is half skin, too pale to count as loose. Its colour lies between
        # the two, where that of a mouth or a nostril is redder.
        if within and p != skin:
            way = parts[p] - parts[skin]
            share = (pic[box] - parts[skin]) @ way / (way @ way + 1e-6)
            beside_it = np.abs(pic[box] - parts[skin] - share[..., None] * way).max(-1)
            fine = ~here[box] & face[box] & (share > 0.5) & (beside_it < 0.06)
            for _ in range(FINE):
                for step in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ran |= slide(ran, *step) & fine
            # Nor is a moustache that reaches up to the nose red there, or black as a nostril.
            rim = here[box] & spread(~here[box], FINE, np.logical_or)
            hues = [
                c / (c.sum(-1, keepdims=True) + 1e-3) for c in (pic[box], parts[skin], parts[p])
            ]
            off = np.minimum(*(np.abs(hues[0] - hue).max(-1) for hue in hues[1:]))
            bright = pic[box].sum(-1)
            red = spread(rim & (off > 0.045) & (bright > 0.5), 4, np.logical_or)
            red = ~spread(~red, 4, np.logical_or) & rim
            deep = rim & (bright < 0.6 * parts[p].sum())
            for _ in range(FINE):
                red |= spread(red, 1, np.logical_or) & deep
            red = spread(spread(red, 1, np.logical_and), 1, np.logical_or)
            reached[box] |= red
        # The sliver of an eyeball that shows between the lids doesn't spill a whole eye.
        if ran.sum() < 4 * here.sum():
            reached[box] |= ran
    return reached


def plain(pic, here):
    """Where a checked part has no light checks, or no dark ones: there, the picture shows something
    else, such as the hem of an apron drawn a little lower than the model's. Also whether the part
    is checked at all: light and dark by turns nearly all over."""
    light = pic @ (0.3, 0.59, 0.11)
    dark, pale = np.percentile(light[here], (20, 80))
    bright, out = light > (dark + pale) / 2, np.zeros_like(here)
    for side in (bright, ~bright):
        lone = here & ~spread(here & ~side, CHECK, np.logical_or)
        out |= here & side & spread(lone, CHECK, np.logical_or)
    return out, pale - dark > CONTRAST and out.sum() < 0.15 * here.sum()


def filled(mask):
    """A mask without the gaps in its rows: a face, and the nose and moustache on it."""
    return np.maximum.accumulate(mask, 1) & (np.maximum.accumulate(mask[:, ::-1], 1)[:, ::-1])


def carried(img, known):
    """The picture where `known`, and its colours carried on from there, near before far."""
    known = known.astype(np.float32)
    layers = [(img * known[..., None], known)]
    while min(layers[-1][1].shape) > 2:
        colour, share = layers[-1]
        h, w = (n % 2 for n in share.shape)
        colour = np.pad(colour, ((0, h), (0, w), (0, 0)))
        share = np.pad(share, ((0, h), (0, w)))
        h, w = (n // 2 for n in share.shape)
        colour = colour.reshape(h, 2, w, 2, 3).sum((1, 3))
        share = share.reshape(h, 2, w, 2).sum((1, 3))
        full = np.maximum(share, 1)
        layers.append((colour / full[..., None], share / full))
    colour, share = layers[-1]
    out = colour / np.maximum(share, 1e-6)[..., None]
    for colour, share in layers[-2::-1]:
        h, w = share.shape
        out = blur(np.repeat(np.repeat(out, 2, 0), 2, 1)[:h, :w], 1)
        out = colour + out * (1 - np.clip(share, 0, 1))[..., None]
    return out


def mirrored_in(img, known):
    """The picture where `known`, and folded back over the edge of that within `NEARBY` pixels, so
    checks go on instead of ending in their average."""
    h, w = known.shape
    here = np.mgrid[:h, :w].astype(np.int32)
    near = np.where(known, here, 10 * (h + w))
    for step in (32, 16, 8, 4, 2, 1, 1):
        for way in ((step, 0), (-step, 0), (0, step), (0, -step)):
            other = np.stack([slide(n, *way) for n in near])
            closer = ((other - here) ** 2).sum(0) < ((near - here) ** 2).sum(0)
            near = np.where(closer, other, near)
    y, x = np.clip(2 * near - here, 0, np.array([h - 1, w - 1])[:, None, None])
    reach = (((near - here) ** 2).sum(0) < NEARBY**2) & known[y, x]
    return np.where(reach[..., None], img[y, x], img), known | reach


def without_shine(colour):
    """A picture's colour includes the faint light that even matte cloth mirrors, and a renderer
    adds that again: black cloth would turn grey. Taken off gently, so dark folds keep their
    detail."""
    light = np.where(colour <= 0.04045, colour / 12.92, ((colour + 0.055) / 1.055) ** 2.4)
    light -= SHINE * (1 - np.exp(-light / SHINE))
    return np.where(light <= 0.0031308, light * 12.92, 1.055 * light ** (1 / 2.4) - 0.055)


class Tone:
    """Colours averaged over the space around a point, by weight. Space that holds no paint takes
    it from ever wider surroundings."""

    def __init__(self, at, colour, k, cell):
        self.low, self.levels = at.min(0), []
        for wider in (1, 3, 9, 27):
            size = cell * wider
            shape = tuple(((at.max(0) - self.low) / size).astype(int) + 4)
            spot = np.ravel_multi_index(((at - self.low) / size + 1.5).astype(int).T, shape)
            sums = [np.bincount(spot, row * k, np.prod(shape)) for row in (*colour.T, 1)]
            sums = np.stack(sums, 1).reshape(*shape, 4)
            for axis in (0, 1, 2) * 2:
                sums = np.pad(sums, [(int(i == axis),) * 2 for i in range(4)])
                a, b, c = (np.take(sums, range(i, shape[axis] + i), axis) for i in range(3))
                sums = (a + 2 * b + c) / 4
            held = sums[..., 3]
            self.levels.append((size, sums, np.median(held[held > 0])))

    def __call__(self, at):
        out, left, bare = np.zeros((len(at), 3)), np.ones((len(at), 1)), np.arange(len(at))
        for size, sums, enough in self.levels:
            spot = (at[bare] - self.low) / size + 1
            spot = np.clip(spot, 0, np.array(sums.shape[:3]) - 1.001)
            base = spot.astype(int)
            part = spot - base
            here, cells = np.zeros((len(bare), 4)), sums.reshape(-1, 4)
            first = np.ravel_multi_index(base.T, sums.shape[:3])
            for step in np.ndindex(2, 2, 2):
                x, y, z = (part[:, i] if on else 1 - part[:, i] for i, on in enumerate(step))
                corner = first + np.ravel_multi_index(step, sums.shape[:3])
                here += cells[corner] * (x * y * z)[:, None]
            sure = np.clip(here[:, 3:] / enough, 0, 1) if size != self.levels[-1][0] else 1
            out[bare] += left * sure * here[:, :3] / np.maximum(here[:, 3:], 1e-9)
            left = left * (1 - sure)
            rest = left[:, 0] > 0
            left, bare = left[rest], bare[rest]
        return out


def weave(shown, colour, bare, tall):
    """The fine detail of painted spots for the bare ones: each takes what lies as far beyond the
    nearest edge of its bare patch as it lies within."""
    fine = colour - Tone(shown, colour, np.ones(len(shown)), 0.004 * tall)(shown)
    usual = 1.5 * np.sqrt(np.median((fine**2).sum(1))) + 1e-6  # a stain is not lent
    fine *= np.minimum(1, usual / np.maximum(np.linalg.norm(fine, axis=1), 1e-9))[:, None]
    cells = np.floor(bare / (0.003 * tall)).astype(int)
    _, one, cell = np.unique(cells, axis=0, return_index=True, return_inverse=True)
    some = shown[:: 1 + len(shown) // 60000]
    tree = KDTree(len(some))
    for i, at in enumerate(some):
        tree.insert(at, i)
    tree.balance()
    there = 2 * np.array([tree.find(at)[0] for at in bare[one]]) - bare[one]
    there = np.array([tree.find(at)[0] for at in there])  # back onto the surface, which curves
    cell = cell.ravel()
    there = there[cell] - (bare - bare[one][cell])
    size = 0.0008 * tall
    low = np.minimum(shown.min(0), there.min(0)) - size
    wide = ((np.maximum(shown.max(0), there.max(0)) - low) / size).astype(int) + 3
    keys = np.ravel_multi_index(((shown - low) / size).astype(int).T, wide)
    order = np.argsort(keys)
    keys, left, lent = keys[order], np.arange(len(bare)), np.zeros((len(bare), 3))
    for near in sorted(np.ndindex(3, 3, 3), key=lambda n: np.abs(np.subtract(n, 1)).sum()):
        spot = ((there[left] - low) / size).astype(int) + near - 1
        ask = np.ravel_multi_index(np.clip(spot, 0, wide - 1).T, wide)
        hit = np.minimum(np.searchsorted(keys, ask), len(keys) - 1)
        found = keys[hit] == ask
        lent[left[found]] = fine[order[hit[found]]]
        left = left[~found]
    return lent


def face_of(objects):
    """The corners of the part named head or face, and the flat colours on it; None without one."""
    places, colours = [np.zeros((0, 3))], []
    for o in objects:
        image = next((base_image(s.material) for s in o.material_slots if s.material), None)
        if FACE_MARK not in o.data.attributes or not image or not o.data.uv_layers:
            continue
        mine = grab(o.data.attributes[FACE_MARK].data, "value", 1).ravel() > 0.5
        world = np.array(o.matrix_world)
        places.append(grab(o.data.vertices, "co", 3)[mine] @ world[:3, :3].T + world[:3, 3])
        uv = grab(o.data.uv_layers.active.data, "uv", 2)
        uv = uv[mine[grab(o.data.loops, "vertex_index", 1, np.int32).ravel()]]
        w, h = image.size
        u, v = (uv * (w, h)).astype(int).T
        colours.append(pixels(image)[v % h, u % w, :3])
    places = np.concatenate(places)
    if len(places):
        return places.min(0) - 1e-3, places.max(0) + 1e-3, np.concatenate(colours)


def bits(place, belongs, tall, size=TINY):
    """The spots on tiny things, such as a pupil or a button, whatever else has their colour."""
    cells = ((place - place.min(0)) / (0.004 * tall)).astype(int)
    keys, which = np.unique(np.c_[belongs, cells], axis=0, return_inverse=True)
    left = {tuple(key): i for i, key in enumerate(keys.tolist())}
    small = np.zeros(len(keys), bool)
    near = [(x, y, z) for x in (-1, 0, 1) for y in (-1, 0, 1) for z in (-1, 0, 1)]
    while left:
        start, i = left.popitem()
        found, edge = [i], [start]
        while edge:
            part, x, y, z = edge.pop()
            for a, b, c in near:
                other = (part, x + a, y + b, z + c)
                if other in left:
                    found.append(left.pop(other))
                    edge.append(other)
        small[found] = np.ptp(keys[found, 1:], axis=0).max() * 0.004 < size
    return small[which.ravel()]


def arms(objects, by):
    """Moves the parts that `blender decimate` marked as arms backwards, out of the body's way."""
    for o in objects:
        if ARM_MARK in o.data.attributes:
            mark = grab(o.data.attributes[ARM_MARK].data, "value", 1)
            way = o.matrix_world.to_3x3().inverted() @ Vector((0, by, 0))
            places = grab(o.data.vertices, "co", 3) + np.round(mark) * np.array(way)
            o.data.vertices.foreach_set("co", places.astype(np.float32).ravel())
            o.data.update()


def creases(objects, image):
    """How much of its surroundings each texel sees, 0 to 1: dark where one part meets the next.
    An arm moves, so it must not leave its shadow on the body: it is baked well away from it."""
    scene = bpy.context.scene
    scene.render.engine, scene.cycles.device, scene.cycles.samples = "CYCLES", "CPU", 16
    scene.world = scene.world or bpy.data.worlds.new("world")
    low, high = bounds(objects)
    scene.world.light_settings.distance = REACH * (high.z - low.z)
    shade = bpy.data.images.new("creases", *((n + 1) // 2 for n in image.size), is_data=True)
    bpy.ops.object.select_all(action="DESELECT")
    arms(objects, 3 * (high.z - low.z))
    for o in objects:
        mine = [slot.material for slot in o.material_slots if slot.material]
        if image not in map(base_image, mine):
            continue
        for material in mine:
            nodes = material.node_tree.nodes
            target = nodes.new("ShaderNodeTexImage")
            target.image, nodes.active = shade, target
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type="AO", margin=4, use_clear=False)
        o.select_set(False)
        for material in mine:
            material.node_tree.nodes.remove(material.node_tree.nodes.active)
    arms(objects, -3 * (high.z - low.z))
    half = blur(pixels(shade)[..., 0], 1)
    bpy.data.images.remove(shade)
    w, h = image.size
    return np.repeat(np.repeat(half, 2, 0), 2, 1)[:h, :w]


reset()
objects, _ = import_model(IN["model_url"])
sheets = lay_out(meshes(objects))
if not sheets:
    fail("the model has no base colour texture; run it through `blender decimate` first")
place = np.concatenate([s["place"][s["used"]] for s in sheets])
normal = np.concatenate([s["normal"][s["used"]] for s in sheets])
normal /= np.linalg.norm(normal, axis=1, keepdims=True) + 1e-9
own = np.concatenate([s["old"][s["used"]][:, :3] for s in sheets])
parts = palette(own)
flat = distances(own[::7], parts).min(0) < 0.05
if len(parts) > 40 or flat.mean() < FLAT:
    fail(
        "by_part tells the parts apart by their flat colours, and these parts are already painted. "
        "Give each part one plain colour and decimate again. To put pictures on a painted model, "
        "leave by_part out"
    )
belongs = nearest(own, parts)
tiny = bits(place, belongs, np.ptp(place[:, 2]))
on_face = np.zeros(len(own), bool)  # the head's own skin, not its hair or what is worn on it
found, skin = face_of(meshes(objects)), None
if found:
    low, high, colours = found
    skin = np.bincount(nearest(colours, parts)).argmax()
    on_face = (belongs == skin) & ((place >= low) & (place <= high)).all(1)
    above = place[:, 2] >= low[2]
    on_head = np.array([above[belongs == p].mean() > 0.6 for p in range(len(parts))])
# The front comes last: the other pictures show best which parts are patterned.
names = [name for name in ("back", "left", "right", "front") if IN.get(name + "_url")]

if not names:
    fail("give at least one picture: front_url, back_url, left_url or right_url")
# Most figures are much the same on both sides, and a side no picture shows would stay bare.
mirrored = {"left": "right", "right": "left"}
mirrored = {b: a for a, b in mirrored.items() if a in names and b not in names}

shots, overlap, tiles = [], {}, {}
patterned = set()  # parts that a picture has shown to be checked, striped or studded
checked = set()  # parts with light and dark by turns all over
best = np.zeros(len(own), np.float32)
largest = np.zeros(len(parts))  # pixels of each part in the picture that shows most of it
faced = np.zeros(len(own), np.float32)  # how squarely any picture shows it
clear = np.zeros(len(own), np.float32)  # where the front picture has good paint
in_front = np.zeros(len(own), bool)  # what the front picture shows, be it at a slant
rounds = [(name, False) for name in [*names, *mirrored]]
at_head, spilt = np.zeros(len(own), bool), np.zeros((1, 1), bool)
if found and "front" in names:
    # A brow is only a few pixels thick, so a large front picture is gone over once more at twice
    # the size, for the head alone: there, a small slip doesn't show as it does on a checked leg.
    ahead = np.array([0, 0.3 * (high[1] - low[1]), 0])  # an eyeball and a brow stand out from it
    at_head = ((place >= low - ahead) & (place <= high)).all(1)
    rounds.append(("front", True))


def taller(pic, mask, view):
    """How much taller the model has to lie on the front picture for its face to lie on the drawn
    one. The two are laid together by their soles and tops, and a hat a little short would pull the
    face down with it: 5 mm is enough to give it two pairs of brows."""
    up, across = view.y[on_face], view.x[on_face]
    low, high, left, right = (int(edge) for n in (up, across) for edge in (n.min(), n.max() + 1))
    # With some of the collar below it and the hair or hat above, since a plain skull has no marks.
    low, high = max(0, low - FACE_OFF), min(len(pic), high + FACE_OFF)
    at, off = np.ix_(range(low, high), range(left, right)), {}
    for by in range(-FACE_OFF, FACE_OFF + 1):
        rows = np.clip(np.arange(low, high) - by, 0, len(pic) - 1)
        here = np.ix_(rows, range(left, right))
        unlike = np.minimum(np.abs(view.paint[here] - pic[at]).sum(-1), 1)
        both, one = view.have[here] & mask[at], view.have[here] | mask[at]
        off[by] = np.where(both, unlike, one).mean()
    by, soles = min(off, key=off.get), view.y.min()
    return 1 + by / ((low + high) / 2 - soles) if abs(by) > 1 else 1


grown_by = None  # as `taller` finds it


def laid(name, closer=False):
    """A picture, and the model as it lies on it: its view, and how many pixels that is off."""
    pic, mask, whole, step = subject(
        IN[mirrored.get(name, name) + "_url"], 2048 if closer else 1200
    )
    if closer and step == max(1, round(len(whole) / 1200)):
        return None  # no larger than it was
    if name in mirrored:
        pic, mask, whole = (a[:, ::-1].copy() for a in (pic, mask, whole))
    rows, cols = extent(mask)
    if not len(rows) or not len(cols):
        fail(f"no subject found in the {name} picture; use a plain or transparent background")
    view = View(sheets, place, name, 0, mask.shape, rows, cols)
    global grown_by
    if grown_by is None:
        grown_by = taller(pic, mask, view) if name == "front" and on_face.any() else 1
    if grown_by != 1:
        ends = rows[0], rows[0] + (rows[-1] - rows[0]) * grown_by
        anew = View(sheets, place, name, 0, mask.shape, ends, cols)
        # The outline has to ask for it too: a face can be unlike the drawn one in other ways.
        was, now = ((seen & mask).sum() / (seen | mask).sum() for seen in (view.have, anew.have))
        if name != "front" or now > was + CLEARLY:
            view = anew
        else:
            grown_by = 1

    def fits(by, seen=view.have):
        slid = moved(seen, by)
        return (slid & mask).sum() / (slid | mask).sum()

    # An arm or a tail drawn a little longer moves the picture's middle.
    aside = max(range(-72, 73, 4), key=fits)
    return pic, mask, whole, step, view, max(range(aside - 3, aside + 4), key=fits)


def set_in(pic, view, aside):
    """The spots on small things with the face's skin all around them: its eyes, and its brows
    unless they already lie where they were drawn."""
    part = np.where(view.have, nearest(view.paint, parts), -1)
    last = np.array(part.shape)[:, None] - 1
    up, across = np.clip(np.round([view.y, view.x]).astype(int), 0, last)
    (under, over), (left, right) = ((n[at_head].min(), n[at_head].max() + 1) for n in (up, across))
    box = np.zeros(part.shape, bool)
    box[under:over, left:right] = True
    bare = box & (part == skin)
    # Measured as the front shows them, since an eyeball and a brow also reach into the head.
    ys, xs = np.nonzero(view.have & (part != skin))
    if not len(ys):
        return np.zeros(len(own), bool)
    scale = np.ptp(view.y) / view.tall
    small = bits(np.c_[xs, 0 * xs, ys] / scale, part[ys, xs], view.tall, SET_IN)
    box[:] = False
    box[ys[small], xs[small]] = True
    box &= filled(bare) & filled(bare.T).T
    hair = set(part[ys[~small], xs[~small]].tolist())
    eye = spread(box & ~np.isin(part, [*hair]), 4, np.logical_or)
    drawn = moved(pic, -aside)
    far = [((drawn - parts[p]) ** 2).sum(-1) for p in range(len(parts))]
    for p in hair:
        brow = box & ~eye & (part == p)
        if brow.any() and (far[p] < far[skin])[brow].mean() > 0.35:
            box &= ~brow
    behind = (view.depth[up, across] - view.near) / view.tall
    near = spread(box, 2, np.logical_or)[up, across] & (behind < TINY)
    return at_head & near & np.isin(belongs, part[box])


studs = [p for p in range(len(parts)) if (belongs == p).any() and tiny[belongs == p].mean() > 0.9]
first, taught, known_front, eyes = None, None, None, np.zeros(1, bool)
if "front" in names:
    first = laid("front")
    if found:
        eyes = set_in(first[0], *first[4:])
    if eyes.any():
        # An eye modelled a little off the drawn one shows beside it, and the face has two. The
        # picture has the better eyes, so what is small and set in the face is painted as its skin.
        belongs[eyes], own[eyes], tiny[eyes], on_face[eyes] = skin, parts[skin], False, True
        start = 0
        for s in sheets:
            end = start + int(s["used"].sum())
            here = np.zeros(s["used"].shape, bool)
            here[s["used"]] = eyes[start:end]
            # Its margin in the texture shows at its edges.
            here |= spread(here, 2, np.logical_or) & ~s["used"]
            s["old"][here, :3] = parts[skin]
            start = end
        first = laid("front")
if first and len(names) > 1:
    pic, mask, _, _, view, aside = first
    part = np.where(moved(view.have, aside), nearest(moved(view.paint, aside), parts), -1)
    taught = learn(coded(pic), part, mask & ~astray(pic, part, parts), len(parts))
    known_front = np.bincount(part[part >= 0], minlength=len(parts)) >= SMALL
for name, closer in rounds:
    lies = first if first and name == "front" and not closer else laid(name, closer)
    if not lies:
        continue
    pic, mask, whole, step, view, aside = lies
    grown = max(1, round(len(whole) / 1200)) / step
    if closer:
        for i, (_, *shot, front) in enumerate(shots):
            if front:
                shots[i] = (shots[i][0], *(a[~at_head[shot[0]]] for a in shot), front)
    margin = 2 if step > 1 or closer else 4  # edges are crisp in a large picture
    have, seen = moved(view.have, aside), moved(view.paint, aside)
    depth = moved(view.depth, aside, -1e9)
    across, up = view.x + aside, view.y
    fit = float((have & mask).sum() / (have | mask).sum())
    if name in mirrored:
        if fit < P["min_overlap"]:
            continue
    else:
        overlap[name] = round(fit, 3)
    if fit < P["min_overlap"]:
        fail(
            f"the {name} picture's outline matches only {fit:.0%} of the model's; "
            "compare them with `blender measure` and correct the parts that are off"
        )
    part = np.where(have, nearest(seen, parts), -1)
    known = mask & ~astray(pic, part, parts)
    dx, dy = flow(learn(coded(pic), part, known, len(parts))[:, coded(pic)], part, mask)
    face = np.zeros(part.shape, bool)
    if name == "front" and on_face.any():
        # Sliding its patches about would squash a face, and its likeness is in its proportions.
        under, over, left, right = (
            int(edge) for at in (up[on_face], across[on_face]) for edge in (at.min(), at.max() + 2)
        )
        face[under:over, left:right] = part[under:over, left:right] == skin
        still = 1 - np.clip(1.5 * blur(filled(face).astype(np.float32), 3), 0, 1)
        still[part != skin] = 1  # an eye or a brow still slides under its own paint
        dx, dy = dx * still, dy * still
    gy, gx = np.mgrid[: mask.shape[0], : mask.shape[1]].astype(np.float32)
    at = (gx + dx).ravel(), (gy + dy).ravel()
    slid = sample(pic, *at).reshape(pic.shape).astype(np.float32)
    inside = sample(mask.astype(np.float32), *at).reshape(mask.shape) > 0.95
    code = coded(slid)
    lacks = np.zeros(part.shape, bool)
    if name != "front" and taught is not None:
        lacks = missing(code, part, taught, known_front)
    table = learn(code, part, inside & ~astray(slid, part, parts) & ~lacks, len(parts))
    likely = table[:, code]
    for p in range(len(parts)):
        box, far = around(part == p, NEARBY), np.ones(part.shape, bool)
        if box:
            far[box] = ~spread(part[box] == p, NEARBY, np.logical_or)
        likely[p][far] = -99
    mine = np.take_along_axis(likely, np.maximum(part, 0)[None], 0)[0]
    alien = spilled(likely, part, mine, name == "front", patterned, face, slid, parts)
    if closer:  # the first round looked twice as far around each part
        rough = spread(spilt, 1, np.logical_and)
        at = (np.arange(n) / grown for n in alien.shape)
        at = (np.minimum(a.astype(int), n - 1) for a, n in zip(at, rough.shape, strict=True))
        rough, rows = rough[np.ix_(*at)], np.nonzero(face.any(1))[0]
        rough[int(rows.mean()) if len(rows) else 0 :] = False  # the eyes and brows are fine
        alien |= rough
    elif name == "front":
        spilt = alien
    alien |= lacks
    if skin is not None and name != "front":
        # Dark hair that a side picture draws a little off its locks has skin between them. White
        # hair has shadows of that colour, but shade makes nothing lighter.
        bare = distances(slid, parts[[skin]])[0]
        unlike = on_head & (parts[skin].mean() - parts.mean(1) > BARE)
        alien |= astray(slid, part, parts) & unlike[part] & (bare < BARE)
    if name == "front" and eyes.any():  # dark as the hair, and still not the hair's
        here = np.zeros(part.shape, bool)
        last = np.array(part.shape)[:, None] - 1
        here[tuple(np.clip([up[eyes], across[eyes]], 0, last).astype(int))] = True
        alien &= ~spread(here, 4, np.logical_or)
    for p in range(len(parts) if not closer else 0):  # a closer look is for the head
        box = around(part == p, 2 * CHECK)
        if box and (part == p).sum() > 4 * SMALL:
            bare, regular = plain(slid[box], part[box] == p)
            if regular:
                checked.add(p)
            if p in checked:
                alien[box] |= bare
    # Where a checked neighbour runs on over a part, its dark checks may look like that part.
    for q in checked:
        over = alien & (part >= 0) & ~np.isin(part, [*checked]) & (likely.argmax(0) == q)
        over = ~spread(~spread(over, CHECK, np.logical_or), CHECK, np.logical_or)
        alien |= over & (part >= 0) & ~np.isin(part, [*checked])
    # A button drawn a little off its own leaves its shadow and its soft rim on the cloth.
    for q in studs:
        drawn = spread(alien & (likely.argmax(0) == q), round(HALO * grown), np.logical_or)
        alien |= drawn & (part >= 0) & (part != q) & ~face
    good = (part >= 0) & ~alien
    # The rim of a picture is tinged by what is behind.
    good &= ~spread(~inside, margin, np.logical_or)
    # Backdrop also shows through loose hair and in the crook of a hand: flat patches of its colour.
    # Where they are all over a part, they are its own pale checks.
    bare = np.median(pic[~mask], axis=0)
    off, unlike = np.abs(slid - bare).max(-1), ((parts - bare) ** 2).sum(-1) > 0.35**2
    through = spread(off < 0.06, 1, np.logical_and) & unlike[part] & ~face
    all_over = spread(through, CHECK, np.logical_or)
    for p in np.nonzero(unlike)[0]:
        if all_over[part == p].sum() > 0.6 * (part == p).sum():
            through[part == p] = False
    for _ in range(3):
        through = spread(through, 1, np.logical_or) & (off < 0.15)
    good &= ~spread(through, 1, np.logical_or)
    for p in range(len(parts)):
        # A sleeve before a coat of the same colour: right behind its outline lies the dark line
        # between the two, drawn a little off.
        box = around(part == p, 10)
        if box:
            here = part[box] == p
            near = spread(np.where(here, depth[box], -1e9), 10, np.maximum) - 0.03 * view.tall
            good[box] &= ~here | (depth[box] > near)
    # What lies well in front may be drawn a little wider: right beside it the paint is its edge.
    before = spread(np.where(have, depth, -1e9), 2 * margin, np.maximum)
    edge = good & (depth < before - 0.03 * view.tall)
    lost, whole_of = (np.bincount(part[at], minlength=len(parts)) for at in (edge, good))
    edge &= (lost < 0.3 * whole_of)[part]  # a thin lock beside a face is all edge
    good &= ~edge
    cell = (
        np.clip(up.round().astype(int), 0, mask.shape[0] - 1),
        np.clip(across.round().astype(int), 0, mask.shape[1] - 1),
    )
    h, w = mask.shape
    inside = (across >= 0) & (across <= w - 1) & (up >= 0) & (up <= h - 1)
    shown = inside & (view.near > depth[cell] - 0.006 * view.tall)
    square = np.clip(normal @ view.toward, 0, 1)
    angle = shown * square**1.5 * (square > 0.12)
    faced = np.maximum(faced, angle)
    if name == "front":
        in_front = shown & (square > 0.02)
    drawn = np.ones_like(pic)
    for p in range(len(parts)):
        here = part == p
        size = here.sum() / grown**2
        largest[p] = max(largest[p], size)
        box = around(here, 8)
        if not box:
            continue
        sure = here & good
        if size >= SMALL:  # an eye is all edge
            # Only what is wrong within the part itself counts: a thin brow lies beside skin that
            # its own paint ran over, and is still right.
            wrong = here[box] & (
                spread(alien[box] & here[box], margin - 1, np.logical_or) | ~good[box]
            )
            wrong |= here[box] & (blur(wrong.astype(np.float32), 1) > 0.25)
            # No stray islands.
            solid = spread(~spread(wrong, margin, np.logical_or), margin, np.logical_or)
            sure[box] = here[box] & solid & ~wrong
        if not sure.any():
            continue
        full = slid[box], sure[box]
        full = carried(*(mirrored_in(*full) if p in patterned else full))
        drawn[box][here[box]] = full[here[box]]
        mine = np.nonzero((belongs == p) & (angle > 0) & (at_head if closer else True))[0]
        if not len(mine):
            continue  # its pixels are all at too steep a slant
        x, y = across[mine], up[mine]
        near = x - box[1].start, y - box[0].start
        sure = sample(blur(sure[box].astype(np.float32), 1), *near)
        # The whole picture has the finest detail; the small copy knows what to carry on.
        aim = ((a + sample(d, x, y)[:, 0]) * step for a, d in ((x, dx), (y, dy)))
        crisp = np.clip(2 * sure - 1, 0, 1)
        colour = sample(full, *near) * (1 - crisp) + sample(whole, *aim) * crisp
        # Side pictures give way to front and back: no two pictures agree exactly at the join.
        k = angle[mine] * (0.25 + 0.75 * sure[:, 0])
        k *= 1 - sample(lacks.astype(np.float32), x, y)[:, 0]
        if p in checked:  # its own checks from elsewhere are better than a guess
            k *= sure[:, 0]
        if name != "front" and "front" in names:
            # Two drawn faces never agree: what the front sees well, it paints alone.
            k *= 1 - on_face[mine] * np.clip(-1.5 * normal[mine, 1] - 0.15, 0, 1)
        mostly = on_face[mine] & ((name != "front") | (-normal[mine, 1] < 0.45))
        if mostly.any():
            # Past the front of the face, what is dark is the tip of a lock, a brow or a moustache
            # that the picture has a little off, and what is pale is a shine or the backdrop.
            light = colour @ (0.3, 0.59, 0.11)
            light = light / (np.median(light[on_face[mine]]) + 1e-6)
            k[mostly & ((light < 0.75) | (light > 1.4))] = 0
        if name == "front":
            clear[mine] = np.maximum(clear[mine], sure[:, 0])
        k *= 0.5 if name in mirrored else 0.9 if name in {"left", "right"} else 1
        shots.append((p, mine, colour.astype(np.float32), k, name == "front"))
    drawn[have & ~mask] = drawn[have & ~mask] * 0.3 + np.array([0.7, 0, 0])
    drawn[mask & ~have] = [0.1, 0.25, 1]
    if name not in mirrored:
        tiles[name] = [pic, drawn]

for _, spots, _, k, front in shots:
    if not front:
        # A stain or a pocket drawn in two pictures never lies in the same place in both.
        ahead = np.clip((-normal[spots, 1] - 0.4) / 0.15, 0, 1)
        k *= 1 - ahead * np.where(on_face[spots], 0, clear[spots])
    best[spots] = np.maximum(best[spots], k)

# The picture that sees a spot best gives its detail. Two pictures never have quite the same light,
# so the tone passes from one to the next over a wider stretch.
done = np.zeros_like(own)
weight = np.zeros(len(own), np.float32)
cell = TONE * np.ptp(place[:, 2])
for p in range(len(parts)):
    mine = np.nonzero(belongs == p)[0]
    some = [shot[1:] for shot in shots if shot[0] == p and len(shot[1])]
    if not some:
        done[mine] = parts[p]
        continue
    spots, colour, k = (np.concatenate(column) for column in [*zip(*some, strict=True)][:3])
    tone = Tone(place[spots], colour, k, cell)
    for spots, colour, k, front in some:
        join = np.where(on_face[spots], FACE_JOIN, JOIN)
        keep = k * np.clip((k / np.maximum(best[spots], 1e-6) - 1 + join) / join, 0, 1)
        detail = colour - Tone(place[spots], colour, k, cell)(place[spots])
        if not front:
            # A dark mark the front doesn't show is the eye or the brow of a side picture that
            # has the face a little further back, and on a face a pale one is the shine beside it.
            light = detail @ (0.3, 0.59, 0.11)
            mark = np.where(on_face[spots], np.abs(light), -light)
            marked = in_front[spots] & (p not in checked)
            fade = np.where(marked, MARK / np.maximum(mark, MARK), 1)
            detail *= np.where(fade < 1, fade**3, 1)[:, None]
        # On skin even the faint marks of a second face show double, and so does what the front
        # draws at the edge of its own. There, the pictures give little more than their tone. The
        # ears, halfway back, are for the side pictures.
        skinned = spots[on_face[spots]]
        if len(skinned):
            ahead = (-normal[skinned, 1] - 0.25) / 0.3
            if not front:
                near, far = np.ptp(place[on_face, 1]) * np.array([0.45, 0.55])
                ahead = (place[skinned, 1] - place[on_face, 1].min() - near) / (far - near)
            detail[on_face[spots]] *= 0.25 + 0.75 * np.clip(ahead, 0, 1)[:, None]
        done[spots] += detail * keep[:, None]
        weight[spots] += keep
    # What only a slanted look shows is off in its light, and would end in a hard edge: the nearer
    # to that end, the less of it. A face keeps its blush, and a check its lines.
    soft = np.clip((weight[mine] - 0.03) / 0.12, 0, 1)
    sure = np.where(on_face[mine] | (p in checked), np.clip(weight[mine] / 0.02, 0, 1), soft)
    sure = sure[:, None]
    # Most of a tiny thing's pixels hold some of its neighbours: an eye's white would take the tint
    # of the lid and the iris. What the pictures show of the rest of its part is the better guess,
    # or the model's own colour where the part has nothing larger.
    rest = ~tiny[spots]
    usual = np.median(colour[rest], axis=0) if rest.sum() > SMALL < largest[p] else parts[p]
    unsure = np.where(tiny[mine] | (largest[p] < SMALL), 0.8, 0)[:, None]
    overall = (1 - unsure) * tone(place[mine]) + unsure * usual
    # On a button, away from any face, its own rim and shine are worth more than that risk.
    faint = tiny[mine] & (at_head[mine] | ~at_head.any())
    sure = sure * np.where(faint, 0.35, 1)[:, None]
    done[mine] = overall + done[mine] / np.maximum(weight[mine], 1e-9)[:, None] * sure
tall = np.ptp(place[:, 2])
for p in range(len(parts)):
    # Cloth that an arm hides in every picture would show as a smooth patch in the shape of that
    # arm as soon as it lifts.
    mine = np.nonzero((belongs == p) & ~on_face & ~tiny)[0]
    bare, shown = mine[weight[mine] < WOVEN], mine[weight[mine] >= WOVEN]
    if p not in checked and p != skin and min(len(bare), len(shown)) >= SMALL:
        lent = weave(place[shown], done[shown], place[bare], tall)
        done[bare] += lent * (1 - weight[bare] / WOVEN)[:, None]
for p in checked:
    # The inside of a checked trouser leg would stay plain: it takes the check of its outside. What
    # an apron hides further up takes the check that shows below it, to and fro.
    low, tall = place[:, 2].min(), np.ptp(place[:, 2])
    for right in (False, True):  # both legs are one part
        mine = np.nonzero((belongs == p) & ((place[:, 0] > 0) == right))[0]
        bare, donors = (mine[side] for side in (weight[mine] <= 0.02, weight[mine] > 0.1))
        donors = donors[:: 1 + len(donors) // 60000]
        if not len(bare) or not len(donors):
            continue
        level = np.clip(((place[mine, 2] - low) / tall * 50).astype(int), 0, 49)
        rows = np.unique(level)
        rings = [place[mine[level == row], :2] for row in rows]
        middles = np.array([(ring.min(0) + ring.max(0)) / 2 for ring in rings])
        at_height = low + (rows + 0.5) * tall / 50

        def round_it(spots, rings=(at_height, middles)):
            """Where spots lie around the leg, and how far out."""
            z = place[spots, 2]
            out = place[spots, :2] - np.stack([np.interp(z, rings[0], m) for m in rings[1].T], 1)
            return np.arctan2(out[:, 1], out[:, 0]), np.hypot(*out.T)

        turn, out = round_it(donors)
        wide = float(np.median(out))
        tree = KDTree(3 * len(donors))
        for i, (angle, z) in enumerate(zip(turn.tolist(), place[donors, 2].tolist(), strict=True)):
            for again in (-1, 0, 1):
                tree.insert(((angle + again * 2 * np.pi) * wide, z, 0), i)
        tree.balance()
        shows = np.bincount(np.clip(((place[donors, 2] - low) / tall * 50).astype(int), 0, 49))
        shows = np.nonzero(shows > 0.3 * shows.max())[0]
        under, over = (low + at * tall / 50 for at in (shows.min(), shows.max() + 1))
        # The spots that lend their colour lie further apart than these cells.
        cells = ((place[bare] - low) / (0.002 * tall)).astype(int)
        _, one, cell = np.unique(cells, axis=0, return_index=True, return_inverse=True)
        lent = np.full(len(one), -1)
        turn, _ = round_it(bare[one])
        for k, (angle, z) in enumerate(
            zip(turn.tolist(), place[bare[one], 2].tolist(), strict=True)
        ):
            far = (z - under) % (2 * (over - under))
            there = under + min(far, 2 * (over - under) - far)
            for height in (z, there):
                # Always the first way that will do: neighbours that differ in it would make noise.
                ways = [(to * wide, height, 0) for to in (angle, -angle, np.pi - angle)]
                found = [tree.find(at) for at in ways]
                near = [hit for hit in found if hit[2] < 0.004 * tall]
                if near:
                    lent[k] = donors[near[0][1]]
                    break
            else:
                hit = min(found, key=lambda hit: hit[2])
                if hit[2] < 0.03 * tall:
                    lent[k] = donors[hit[1]]
        lent = lent[cell.ravel()]
        done[bare[lent >= 0]] = done[lent[lent >= 0]]
# Folds drawn beside the modelled ones show twice. Where a part has its own, the pictures keep their
# colour and their weave, and their shading moves into the creases of the model.
for p in range(len(parts)):
    mine = np.nonzero((belongs == p) & ~on_face & ~tiny)[0]
    if p in checked or p == skin or len(mine) < SMALL:
        continue
    at, tall = place[mine], np.ptp(place[:, 2])

    def smooth(values, cell, to, at=at[::3]):
        """Averaged over the space around each spot; a third of them will do."""
        values = np.broadcast_to(
            values[::3] if values.ndim > 1 else values[::3, None], (len(at), 3)
        )
        return Tone(at, values, np.ones(len(at)), cell)(to)

    sunk = ((at - smooth(at, 0.008 * tall, at)) * normal[mine]).sum(1) / tall
    sunk -= smooth(sunk, 0.016 * tall, at)[:, 0]
    deep = np.sqrt(np.maximum(smooth(sunk**2, 0.016 * tall, at)[:, 0], 0))
    here = np.nonzero(deep > FOLDS[0])[0]
    if not len(here):
        continue
    light = np.log(np.maximum(done[mine] @ (0.3, 0.59, 0.11), 0.02))
    near, wide = (smooth(light, cell * tall, at[here])[:, 0] for cell in (0.003, 0.013))
    sunk, deep, light = sunk[here], deep[here], light[here]
    folded = np.clip((deep - FOLDS[0]) / (FOLDS[1] - FOLDS[0]), 0, 1)
    drawn = 0.9 * (near - wide) - 0.8 * np.maximum(0, near - light - 0.03)
    # Shading is faint: what stands out more is dirt, a scratch or trim, and stays. Where the cloth
    # is one sheet, not stacked panels or locks, the darker marks are deep folds.
    few = at[here[folded > 0.5]][::20]
    if not len(few):
        continue
    bends = 1 - np.linalg.norm(smooth(normal[mine], 0.004 * tall, few), axis=1)
    bends = np.repeat(bends[:, None], 3, 1)
    one_sheet = Tone(few, bends, np.ones(len(few)), 0.02 * tall)(at[here])[:, 0] < ONE_SHEET
    odd = (light - wide) * np.where(one_sheet & (light < wide), 0.3, 1)
    drawn *= np.clip(2 - np.abs(odd) / STAIN, 0, 1)
    sunk = np.clip(sunk / deep, -3, 1.5)
    own_shade = CREASE * np.where(sunk < 0, sunk, 0.3 * sunk)
    done[mine[here]] *= np.exp(folded * (own_shade - drawn))[:, None]
# The pictures have their own shading, but where none of them shows a spot it would look bare. Not
# too dark: a raised arm or chin brings such spots into the light, and a step what an apron hides.
seen = np.clip(faced * (weight > 0) / 0.3, 0, 1)[:, None]
done = without_shine(np.clip(done, 0, 1))

start = 0
for sheet in sheets:
    new, filled = sheet["old"].copy(), sheet["used"].copy()
    count = int(filled.sum())
    here = slice(start, start + count)
    shade = (1 - creases(meshes(objects), sheet["image"])[filled])[:, None]
    most = np.where(on_face[here], ON_FACE, DARKEST)[:, None]
    new[filled, :3] = done[here] * (1 - np.minimum(shade * (0.5 - 0.35 * seen[here]), most))
    start += count
    for _ in range(8):  # past the edge of each island, or its seams show
        for step in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            grow = slide(filled, *step) & ~filled
            new[grow] = slide(new, *step)[grow]
            filled |= grow
    sheet["image"].pixels.foreach_set(new.ravel())
    sheet["image"].update()
    sheet["image"].pack()

export_glb(os.path.join(OUT, "model.glb"))
in_order = [name for name in ("front", "back", "left", "right") if name in tiles]
tiles = [tile for name in in_order for tile in tiles[name]]
save_picture(beside(tiles)[::2, ::2], os.path.join(OUT, "fit.png"))
overlap = {name: overlap[name] for name in in_order}
write_result({"outline_overlap": overlap, "painted": round(float((weight > 0.02).mean()), 3)})
