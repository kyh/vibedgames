import os

import numpy as np
from mathutils.kdtree import KDTree
from pictures import (
    View,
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
    IN,
    OUT,
    P,
    export_glb,
    fail,
    import_model,
    meshes,
    reset,
    slide,
    write_result,
)

SEARCH = 14  # furthest a patch of picture slides to sit on its part, in picture pixels
NEARBY = 40  # and how far a picture may be off before a part takes a neighbour's paint
BINS = 12  # shades per channel when learning which colours a part has
JOIN = 0.14  # how close a second picture must come to the best one to blend with it


def palette(own):
    """The flat colours the parts were built in, most used first."""
    codes = np.ravel_multi_index((own * 63.75).round().astype(int).T, (65,) * 3)
    codes, count = np.unique(codes, return_counts=True)
    shades = np.stack(np.unravel_index(codes, (65,) * 3), 1)
    found = []
    for i in np.argsort(-count):
        colour = shades[i] / 63.75
        apart = all(np.linalg.norm(colour - other) > 0.045 for other in found)
        if count[i] > 0.0004 * len(own) and apart:
            found.append(colour)
    return np.array(found, np.float32)


def nearest(colours, parts):
    flat = colours.reshape(-1, 3)
    rows = [
        np.linalg.norm(flat[i : i + 200_000, None] - parts, axis=-1).argmin(1)
        for i in range(0, len(flat), 200_000)
    ]
    return np.concatenate(rows).reshape(colours.shape[:-1])


def coded(pic):
    bins = np.clip((blur(pic, 1) * BINS).astype(int), 0, BINS - 1)
    return np.ravel_multi_index(bins.transpose(2, 0, 1), (BINS,) * 3)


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


def flow(likely, part, mask):
    """How far each patch of the picture must slide to put every part under its own paint."""
    likely = np.maximum(likely - likely.max(0), -5)
    likely[:, ~mask] = -6
    h, w = mask.shape
    yy, xx = np.mgrid[: h // 2 * 2 : 2, : w // 2 * 2 : 2]
    mine, have = np.maximum(part[yy, xx], 0), part[yy, xx] >= 0
    share = np.maximum(blur(have.astype(np.float32), 5), 1e-3)
    best = np.full(yy.shape, -1e9, np.float32)
    dx, dy = np.zeros_like(best), np.zeros_like(best)
    for j in range(-SEARCH, SEARCH + 1, 2):
        for i in range(-SEARCH, SEARCH + 1, 2):
            at = np.clip(yy + j, 0, h - 1), np.clip(xx + i, 0, w - 1)
            fit = blur(likely[(mine, *at)] * have, 5) / share - 0.0016 * (i * i + j * j)
            better = fit > best
            best[better], dx[better], dy[better] = fit[better], i, j
    share = np.maximum(blur(have.astype(np.float32), 4), 1e-3)
    dx, dy = (blur(d * have, 4) / share for d in (dx, dy))
    rows, cols = (np.minimum(np.arange(n) // 2, n // 2 - 1) for n in mask.shape)
    return dx[np.ix_(rows, cols)], dy[np.ix_(rows, cols)]


def spilled(likely, part, mine):
    """Where a neighbour's paint runs on over a part. An eye's pupil may be as dark as a brow, but
    it doesn't touch it, and brown hair runs on over a brown moustache."""
    other = (part >= 0) & (blur(mine - likely.max(0), 1) < -1.2)
    other[[0, -1]] = other[:, [0, -1]] = False  # or it would run on at the opposite edge
    reached = np.zeros_like(other)
    for p in range(len(likely)):
        beside = spread(part == p, 3, np.logical_or) & (part != p)
        reached |= beside & other & (likely[p] > likely.max(0) - 1.5)
    for _ in range(2 * NEARBY):
        for step in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            reached |= slide(reached, *step) & other
    return reached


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
if len(parts) > 40:
    fail("the model is already painted; `blender project-texture` puts pictures on a painted model")
belongs = nearest(own, parts)
names = [name for name in ("front", "back", "left", "right") if IN.get(name + "_url")]

if not names:
    fail("give at least one picture: front_url, back_url, left_url or right_url")

shots, overlap, tiles = [], {}, []
best = np.zeros(len(own), np.float32)
for name in names:
    pic, mask, whole, step = subject(IN[name + "_url"])
    rows, cols = extent(mask)
    if not len(rows) or not len(cols):
        fail(f"no subject found in the {name} picture; use a plain or transparent background")
    view = View(sheets, place, name, 0, mask.shape, rows, cols)

    def fits(by, seen=view.have, wanted=mask):
        slid = moved(seen, by)
        return (slid & wanted).sum() / (slid | wanted).sum()

    # An arm or a tail drawn a little longer moves the picture's middle.
    aside = max(range(-72, 73, 4), key=fits)
    aside = max(range(aside - 3, aside + 4), key=fits)
    have, seen = moved(view.have, aside), moved(view.paint, aside)
    depth = moved(view.depth, aside, -1e9)
    across, up = view.x + aside, view.y
    overlap[name] = round(float((have & mask).sum() / (have | mask).sum()), 3)
    if overlap[name] < P["min_overlap"]:
        fail(
            f"the {name} picture's outline matches only {overlap[name]:.0%} of the model's; "
            "compare them with `blender measure` and correct the parts that are off"
        )
    part = np.where(have, nearest(seen, parts), -1)
    dx, dy = flow(learn(coded(pic), part, mask, len(parts))[:, coded(pic)], part, mask)
    gy, gx = np.mgrid[: mask.shape[0], : mask.shape[1]].astype(np.float32)
    at = (gx + dx).ravel(), (gy + dy).ravel()
    slid = sample(pic, *at).reshape(pic.shape).astype(np.float32)
    inside = sample(mask.astype(np.float32), *at).reshape(mask.shape) > 0.95
    code = coded(slid)
    likely = learn(code, part, inside, len(parts))[:, code]
    for p in range(len(parts)):
        likely[p][~spread(part == p, NEARBY, np.logical_or)] = -99
    mine = np.take_along_axis(likely, np.maximum(part, 0)[None], 0)[0]
    alien = spilled(likely, part, mine)
    good = (part >= 0) & ~alien
    good &= ~spread(~inside, 2, np.logical_or)
    solid = blur((good & ~spread(alien, 3, np.logical_or)).astype(np.float32), 1) > 0.75
    cell = (
        np.clip(up.round().astype(int), 0, mask.shape[0] - 1),
        np.clip(across.round().astype(int), 0, mask.shape[1] - 1),
    )
    h, w = mask.shape
    inside = (across >= 0) & (across <= w - 1) & (up >= 0) & (up <= h - 1)
    shown = inside & (view.near > depth[cell] - 0.006 * view.tall)
    square = np.clip(normal @ view.toward, 0, 1)
    angle = shown * square * (square > 0.12)
    drawn = np.ones_like(pic)
    for p in range(len(parts)):
        here = part == p
        sure = here & (good if here.sum() < 1500 else solid)  # an eye is all edge
        if not sure.any():
            continue
        rows, cols = np.nonzero(here.any(1))[0], np.nonzero(here.any(0))[0]
        box = tuple(slice(max(0, n[0] - 8), n[-1] + 9) for n in (rows, cols))
        full = carried(slid[box], sure[box])
        drawn[box][here[box]] = full[here[box]]
        mine = np.nonzero((belongs == p) & (angle > 0))[0]
        x, y = across[mine], up[mine]
        near = x - box[1].start, y - box[0].start
        sure = sample(blur(sure[box].astype(np.float32), 1), *near)
        # The whole picture has the finest detail; the small copy knows what to carry on.
        aim = ((a + sample(d, x, y)[:, 0]) * step for a, d in ((x, dx), (y, dy)))
        crisp = np.clip(2 * sure - 1, 0, 1)
        colour = sample(full, *near) * (1 - crisp) + sample(whole, *aim) * crisp
        # Side pictures give way to front and back: no two pictures agree exactly at the join.
        k = angle[mine] * (0.25 + 0.75 * sure[:, 0])
        k *= 0.9 if name in {"left", "right"} else 1
        best[mine] = np.maximum(best[mine], k)
        shots.append((mine, colour.astype(np.float32), k))
    drawn[have & ~mask] = drawn[have & ~mask] * 0.3 + np.array([0.7, 0, 0])
    drawn[mask & ~have] = [0.1, 0.25, 1]
    tiles += [pic, drawn]

# The picture that sees a spot best paints it, and others only blend in where they see it as well.
total, weight = np.zeros_like(own), np.zeros(len(own), np.float32)
for mine, colour, k in shots:
    k = k * np.clip((k / np.maximum(best[mine], 1e-6) - 1 + JOIN) / JOIN, 0, 1)
    total[mine] += colour * k[:, None]
    weight[mine] += k
done = total / np.maximum(weight, 1e-9)[:, None]

# What no picture shows takes the paint of the nearest spots of the same part.
tall = np.ptp(place[:, 2])
for p in range(len(parts)):
    mine = np.nonzero(belongs == p)[0]
    have, need = mine[weight[mine] > 0.02], mine[weight[mine] <= 0.02]
    if not len(have):
        done[need] = parts[p]
    if not len(have) or not len(need):
        continue
    have = have[:: max(1, len(have) // 30_000)]
    tree = KDTree(len(have))
    for i, at in enumerate(place[have]):
        tree.insert(at, i)
    tree.balance()
    cells, which = np.unique(
        (place[need] / (tall / 250)).round().astype(int), axis=0, return_inverse=True
    )
    near = [[have[i] for _, i, _ in tree.find_n(at * (tall / 250), 6)] for at in cells]
    borrowed = np.array([done[row].mean(0) for row in near])[which.ravel()]
    share = (weight[need] / 0.02)[:, None]
    done[need] = done[need] * share + borrowed * (1 - share)

start = 0
for sheet in sheets:
    new, filled = sheet["old"].copy(), sheet["used"].copy()
    count = int(filled.sum())
    new[filled, :3] = done[start : start + count]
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
save_picture(beside(tiles)[::2, ::2], os.path.join(OUT, "fit.png"))
write_result({"outline_overlap": overlap, "painted": round(float((weight > 0.02).mean()), 3)})
