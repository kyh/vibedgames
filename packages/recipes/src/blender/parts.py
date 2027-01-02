"""Builds a model from parts whose sizes are read off straight-on pictures, as `blender measure`
shows them with a grid. Metres; the model faces -Y, its own left is +X, its soles stand on z = 0.

A part is a skin through cuts (`loft`, `block`), a strand (`limb`), a `ball`, a `box`, or a `plate`
laid on another part. A name says which bones may move the part, for `blender rig`:
`loft("sleeve@LeftArm,LeftForeArm", ...)` bends between two, `block("pad@LeftArm", ...)` is stiff.
"""

import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def clear():
    """Empties the scene, so a script can run again from the start."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    bpy.data.orphans_purge(do_recursive=True)


def paint(name, colour, rough=0.8, metal=0.0):
    """A flat colour, "#rrggbb". `blender paint-parts` tells parts apart by it."""
    material = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    material.use_nodes = True
    shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shades = [int(colour[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    shades = [((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in shades]
    shader.inputs["Base Color"].default_value = (*shades, 1)
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metal
    return material


def joint(name, at):
    """Tells `blender rig` where a joint is: joint("LeftArm", (0.19, 0.05, 1.47))."""
    o = bpy.data.objects.new("joint " + name, None)
    o.location = at
    bpy.context.collection.objects.link(o)
    return o


# A cut is one cross-section: its centre and its two half axes.


def level(z, left, right, front, back):
    """A flat cut at height z: x of its edges in the front picture, y of them in the side one."""
    left, right = sorted((left, right))  # a mirrored limb has them the other way round
    centre = ((left + right) / 2, (front + back) / 2, z)
    return centre, ((right - left) / 2, 0, 0), (0, (back - front) / 2, 0)


def slant(left, right, front, back):
    """A tilted cut, such as a collar: (x, z) of its left and right edge in the front picture,
    (y, z) of its front and back edge in the side one."""
    left, right = sorted((left, right))  # a mirrored limb has them the other way round
    middle = (left[1] + right[1] + front[1] + back[1]) / 4
    return (
        ((left[0] + right[0]) / 2, (front[0] + back[0]) / 2, middle),
        ((right[0] - left[0]) / 2, 0, (right[1] - left[1]) / 2),
        (0, (back[0] - front[0]) / 2, (back[1] - front[1]) / 2),
    )


def across(a, b, front, back):
    """A cut through an arm or another limb: its two edges (x, z) in the front picture, and how far
    it reaches in y, front to back, in the side one."""
    return (
        ((a[0] + b[0]) / 2, (front + back) / 2, (a[1] + b[1]) / 2),
        ((b[0] - a[0]) / 2, 0, (b[1] - a[1]) / 2),
        (0, (back - front) / 2, 0),
    )


def upright(y, left, right, low, high):
    """A cut standing across the body at depth y: feet, snouts, anything built front to back."""
    centre = ((left + right) / 2, y, (low + high) / 2)
    return centre, ((right - left) / 2, 0, 0), (0, 0, (high - low) / 2)


def turned(at, toward, wide, low, high):
    """An upright cut that faces another way: its middle (x, y), the (x, y) direction the part runs
    in, its half width, and the heights of its lower and upper edge. For feet that point outward."""
    size = math.hypot(*toward)
    side = (-toward[1] / size * wide, toward[0] / size * wide, 0)
    return (*at, (low + high) / 2), side, (0, 0, (high - low) / 2)


def _activate(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def _add(name, points, faces, material):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(
        [tuple(map(float, p)) for p in points], [], [tuple(map(int, f)) for f in faces]
    )
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    if material:
        mesh.materials.append(material)
    shape = bmesh.new()
    shape.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(shape, faces=shape.faces)
    shape.to_mesh(mesh)
    shape.free()
    return o


def _curve(along, rows, at):
    """A curve through every row that never swings past them (Fritsch and Carlson)."""
    gap = np.diff(along)
    slope = np.diff(rows, axis=0) / gap[:, None]
    lean = np.zeros_like(rows)
    lean[0], lean[-1] = slope[0], slope[-1]
    if len(along) > 2:
        before, after = slope[:-1], slope[1:]
        a, b = (2 * gap[1:] + gap[:-1])[:, None], (gap[1:] + 2 * gap[:-1])[:, None]
        with np.errstate(divide="ignore", invalid="ignore"):
            lean[1:-1] = np.where(before * after > 0, (a + b) / (a / before + b / after), 0)
    i = np.clip(np.searchsorted(along, at) - 1, 0, len(gap) - 1)
    t, size = ((at - along[i]) / gap[i])[:, None], gap[i][:, None]
    return (
        (2 * t**3 - 3 * t**2 + 1) * rows[i]
        + (t**3 - 2 * t**2 + t) * size * lean[i]
        + (3 * t**2 - 2 * t**3) * rows[i + 1]
        + (t**3 - t**2) * size * lean[i + 1]
    )


def _lengths(points):
    steps = np.linalg.norm(np.diff(points, axis=0), axis=1)
    return np.r_[0, np.cumsum(np.maximum(steps, 1e-4))]


def pleats(count, depth=0.2, grow=0.7, at=None, flat=4.0):
    """A `wave` of folds with a sharp crease between them: gathered or pleated cloth, a puffed hat,
    a cushion, a pumpkin. depth: how far a crease cuts in, as a share of the radius. flat: 4 makes
    broad panels that turn in at a narrow crease, as sewn cloth does; 2 makes round rolls, a half
    round at a depth of about 3 / count. grow: how much of that is missing at the first cut;
    it comes in over the first half of the part, as cloth opens out from a band.
    at: where the pictures show creases, {"front": (-.6, -.2, .3), "left": (...), "back": (...)},
    from -1 at the picture's left edge of the part to 1 at its right edge. The pictures are painted
    on, so a crease anywhere else shows twice. What they leave open is shared out evenly."""
    usual, creases = 360 / count, []
    middle = {"front": 90, "left": 0, "back": 270, "right": 180}
    drawn = [
        (abs(x), middle[view] - math.degrees(math.asin(x))) for view in at or () for x in at[view]
    ]
    for _, angle in sorted(drawn):  # the picture that sees a crease most squarely places it
        if all(abs((angle - other + 180) % 360 - 180) > usual / 2 for other in creases):
            creases.append(angle % 360)
    creases = sorted(creases) or [0.0]
    for start, end in zip(creases[:], [*creases[1:], creases[0] + 360], strict=True):
        more = round((end - start) / usual)
        creases += [start + (end - start) * k / more for k in range(1, more)]
    creases = np.array(sorted(creases))
    creases = np.r_[creases, creases[0] + 360]

    def wave(degrees, along):
        place = (degrees - creases[0]) % 360 + creases[0]
        k = min(np.searchsorted(creases, place, "right"), len(creases) - 1)
        wide = creases[k] - creases[k - 1]
        across = 2 * (place - creases[k - 1]) / wide - 1
        deep = depth * min(1.5, wide / usual) * (1 - grow + grow * min(1, 2 * along))
        return 1 - deep * (1 - (1 - min(1, abs(across)) ** flat * 0.99) ** (1 / flat))

    return wave


def rolls(at, depth=0.07, lean=0.0):
    """A `wave` of rounded bands one after the other along a part: a rolled-up sleeve, a slouched
    boot. One loft with this beats a loft for each band: the pictures then leave their own drawn
    folds out, and the two don't clash.

    at: where the creases between the bands are, as shares of the part's length from its first cut
    to its last, as the pictures draw them: (.35, .65) makes three bands. depth: how far a crease
    cuts in, as a share of the radius. lean: how far a crease slants down the part in front and up
    it behind, as a share of the length."""
    creases = np.array(sorted(at), float)
    bands = np.diff(np.r_[0, creases, 1])

    def wave(degrees, along):
        off = along - lean * math.sin(math.radians(degrees)) - creases
        k = int(np.abs(off).argmin())
        reach = 0.5 * bands[k + (off[k] > 0)]
        return 1 - depth * max(0.0, 1 - abs(off[k]) / reach) ** 2.5

    return wave


def loft(
    name,
    cuts,
    material=None,
    square=2.0,
    ends=(0.5, 0.5),
    around=48,
    step=0.012,
    thick=0.0,
    gap=None,
    wave=None,
):
    """A smooth skin through two or more cuts: a body, a head, a sleeve, a hat.

    square: 2 is an ellipse, 2.5 a body, 4 a rounded box; one number, or one per cut.
    ends: how round each end is, from 0 flat to 1 a half ball.
    thick: makes an open tube with walls this thick: a collar, a skirt, a cuff.
    gap: leaves out these degrees, 0 at +x, 90 in front, 180 at -x, 270 behind.
    wave: wave(degrees, share along the part) returns a factor on the radius: pleats, folds.
    """
    centre, u, v = (np.array([cut[i] for cut in cuts], float) for i in range(3))
    power = np.broadcast_to(np.asarray(square, float), (len(cuts),))
    along = _lengths(centre)
    at = np.unique(np.r_[np.linspace(0, along[-1], max(3, int(along[-1] / step) + 1)), along])
    if wave:  # two rows all but in one place would cross in a crease
        at = at[np.r_[True, np.diff(at) > step / 3]]
    rows = _curve(along, np.c_[centre, u, v, power], at)
    size = np.ones(len(rows))
    if not thick:
        for end, inner, how_round in ((0, 1, ends[0]), (-1, -2, ends[1])):
            out = rows[end, :3] - rows[inner, :3]
            rise = np.linalg.norm(out)
            wide, before = (
                min(np.linalg.norm(rows[i, k : k + 3]) for k in (3, 6)) for i in (end, inner)
            )
            reach, start = how_round * wide, 0
            if before > wide:
                # A part that is closing already goes on as it was, or its crown ends in a knob.
                slope = rise / (before - wide)
                reach = min(reach, 0.45 * slope * wide)
                start = math.asin(reach / wide / (slope - reach / wide))
            turns = np.linspace(start, math.radians(88), 8)[1:]
            less = np.cos(turns) / math.cos(start)
            lift = (np.sin(turns) - math.sin(start)) / (1 - math.sin(start)) * reach
            cap = np.repeat(rows[[end]], len(turns), 0)
            cap[:, :3] += lift[:, None] * out / rise
            first = end == 0
            rows = np.r_[cap[::-1], rows] if first else np.r_[rows, cap]
            size = np.r_[less[::-1], size] if first else np.r_[size, less]
    if gap:
        angles = np.radians(np.linspace(gap[1], gap[0] + 360, around + 1))
    else:
        angles = np.linspace(0, 2 * np.pi, around, endpoint=False)
    cos, sin = np.cos(angles), -np.sin(angles)

    gone = _lengths(np.c_[rows[:, :3], size * np.linalg.norm(rows[:, 3:6], axis=1)])
    folds = np.ones((len(rows), len(angles)))
    if wave:
        share = _lengths(rows[:, :3]) / max(_lengths(rows[:, :3])[-1], 1e-6)
        folds = np.array([[wave(math.degrees(t), k) for t in angles] for k in share])

    def rings(less):
        points = []
        for i, row in enumerate(rows):
            a, b, bend = row[3:6], row[6:9], 2 / row[9]
            x, y = np.sign(cos) * np.abs(cos) ** bend, np.sign(sin) * np.abs(sin) ** bend
            x = x * (1 - less / max(np.linalg.norm(a), 1e-6))
            y = y * (1 - less / max(np.linalg.norm(b), 1e-6))
            points.append(size[i] * (np.outer(x, a) + np.outer(y, b)))
        out = np.array(points)
        points = rows[:, None, :3] + out
        if wave:
            # A crease sinks into the surface: on the crown of a hat that is down, not inward.
            ahead = np.gradient(points, axis=0)
            turned = (np.roll(points, way, 1) for way in (-1, 1))
            round_it = np.gradient(points, axis=1) if gap else np.subtract(*turned)
            into = np.cross(ahead, round_it)
            into /= np.maximum(np.linalg.norm(into, axis=2, keepdims=True), 1e-12)
            into *= -np.sign((into * out).sum(2).mean())
            far = np.linalg.norm(out, axis=2)
            # Folds run out before the middle of a closed crown, or they meet there in a star.
            sink = (1 - folds) * far * np.clip(2 * far / far.max(), 0, 1)
            # It turns slowly: round a tight bend, rows that sink straight in run into each other.
            reach = 2 * sink.max()
            near = np.maximum(0, 1 - np.abs(gone[:, None] - gone) / max(reach, 1e-6))
            into = np.einsum("ij,jkl->ikl", near, into)
            into /= np.maximum(np.linalg.norm(into, axis=2, keepdims=True), 1e-12)
            points += into * sink[..., None]
        return points.reshape(-1, 3)

    n, count = len(angles), len(rows)
    spans = [(j, (j + 1) % n) for j in range(n - 1 if gap else n)]

    def skin(base):
        return [
            (base + i * n + j, base + i * n + k, base + (i + 1) * n + k, base + (i + 1) * n + j)
            for i in range(count - 1)
            for j, k in spans
        ]

    points, faces, last = rings(0), skin(0), (count - 1) * n
    if thick:
        base = len(points)
        points, faces = np.r_[points, rings(thick)], faces + skin(base)
        faces += [(i + j, i + k, base + i + k, base + i + j) for i in (0, last) for j, k in spans]
        if gap:
            for j in (0, n - 1):
                edge = [i * n + j for i in range(count)]
                faces += [
                    (a, b, base + b, base + a) for a, b in zip(edge[:-1], edge[1:], strict=True)
                ]
    else:
        faces += [tuple(range(n)), tuple(last + j for j in range(n))]
    return _add(name, points, faces, material)


SHOULDER = 0.25  # how high a flare's top rises above its rim at most, as a share of its radius


def flare(name, neck, rim, top, material=None, swell=0.5, **more):
    """Cloth that opens out from a band in nearly straight sides to a shoulder, and turns over it to
    a nearly flat top: a chef's hat, a beret. Folds run up to the shoulder and notch the outline,
    where a dome would pull them together in the middle.

    neck: the cut along the band's top edge, a few millimetres wider than the band. The cloth tucks
    in under it, so the edge is clean all round. rim: the cut at the shoulder, where the sides turn
    in over the top, as wide as the widest points in the pictures. A hat that leans back has its
    front shoulder close to the top and its back one well below: read both in the side picture. top:
    the height of the highest point. Where that leaves a dome above the rim, the rim moves up.
    swell: how the sides open, from 0 a straight cone to 1 a ball.
    The rest as in `loft`.
    """
    neck, rim = (np.array(cut, float) for cut in (neck, rim))
    up = np.cross(rim[1], rim[2])
    up *= math.copysign(1 / np.linalg.norm(up), up @ (rim[0] - neck[0]))
    wide = np.linalg.norm(rim[1:], axis=1)
    over = top - rim[0, 2] - np.linalg.norm(rim[1:, 2])
    if over > SHOULDER * wide.min():  # the widest point was given: the sides go on above it
        rim[0] += up * (over - SHOULDER * wide.min())
        over = SHOULDER * wide.min()
    tucked = neck.copy()
    tucked[1:] *= 0.88
    tucked[0] -= up * 0.06 * np.linalg.norm(neck[1:], axis=1).min()
    sides = [tucked]
    for share in (0, 0.15, 0.35, 0.6, 0.85, 1):
        out = (1 - swell) * share + swell * math.sin(share * math.pi / 2)
        cut = neck + (rim - neck) * share
        cut[1:] = neck[1:] + (rim[1:] - neck[1:]) * out
        sides.append(cut)
    for attempt in range(3):  # folds and a leaning rim take some of the height
        over = float(np.clip(over, 0.1 * wide.min(), 0.6 * wide.min()))
        cuts = sides[:]
        for turn in np.radians((30, 55, 75)):
            cut = rim.copy()
            cut[0] += up * over * math.sin(turn)
            cut[1:] *= (1 - over * (1 - math.cos(turn)) / wide)[:, None]
            cuts.append(cut)
        end = len(sides) - 1
        given = {"ends": (0, 0.12), **more}
        if more.get("wave"):
            # Creases start above the band, or its edge looks torn, and end past the shoulder, since
            # meeting in the middle they make a pumpkin. No two are as deep, or it is a fluted cup.
            heights = _lengths(np.array([cut[0] for cut in cuts]))
            stops = heights[1] / heights[-1], heights[end] / heights[-1]

            def gathered(degrees, along, stops=stops, full=more["wave"]):
                band, shoulder = stops
                deep = np.interp(along, [band, band + 0.2 * (shoulder - band)], [0, 1])
                over = min(1, max(0, (along - shoulder) / (1 - shoulder) - 0.35) / 0.6)
                turn = math.radians(degrees)
                deep *= 1 + 0.25 * math.sin(3 * turn + 1) + 0.25 * math.sin(5 * turn + 2)
                return 1 - (1 - full(degrees, along)) * deep * (1 - over * over * (3 - 2 * over))

            given["wave"] = gathered
        o = loft(name, cuts, material, **given)
        short = top - max(v.co.z for v in o.data.vertices)
        if abs(short) < 0.001 or attempt == 2:
            return o
        over += short
        bpy.data.meshes.remove(o.data)


def _strands(name, rows, sides, outs, material, count, flat):
    """A lock of hair as `count` thin strands: gathered at the root, then spread, each with its own
    bend, its own length and a pointed end. Few triangles, so the hair leaves them to the face."""
    chance = np.random.RandomState(abs(int(rows[:, :3].sum() * 1e5)) % 2**31)
    along, points, faces, around = np.linspace(0, 1, len(rows)), [], [], 5
    turns = np.linspace(0, 2 * np.pi, around, endpoint=False)
    for k in range(count):
        place = (2 * k + 1 + chance.uniform(-0.3, 0.3)) / count - 1
        height, start, sway = (
            chance.uniform(-0.35, 0.35),
            chance.uniform(0, 6.3),
            chance.uniform(0.08, 0.24),
        )
        reach = 1 - 0.3 * chance.rand() * (0.4 + abs(place))
        share = np.linspace(0, 1, max(5, min(9, len(rows))))
        row, side, out = (
            np.stack([np.interp(share * reach, along, v) for v in part.T], 1)
            for part in (rows, sides, outs)
        )
        spread = place * np.interp(share, [0, 0.25, 1], [0.6, 1, 0.7])
        spread = (spread + sway * np.sin(start + 5 * share)) * row[:, 3]
        middle = row[:, :3] + side * spread[:, None] + out * (height * flat * row[:, 3])[:, None]
        size = row[:, 3] * 2.2 / count * np.interp(share, [0, 0.6, 1], [1, 0.85, 0.05])
        base = len(points)
        for at, across, up, radius in zip(middle, side, out, size, strict=True):
            points += [at + radius * (math.cos(t) * across + 0.6 * math.sin(t) * up) for t in turns]
        for i in range(len(share) - 1):
            for j in range(around):
                here, turn = base + i * around, (j + 1) % around
                faces.append((here + j, here + turn, here + around + turn, here + around + j))
        last = base + (len(share) - 1) * around
        faces += [tuple(range(base, base + around)), tuple(range(last, last + around))]
    return _add(name, points, faces, material)


def limb(name, points, material=None, flat=1.0, wide=(1, 0, 0), step=0.006, strands=1, **more):
    """A strand along (x, y, z, radius) points: a finger, a strap, a lock of hair, a moustache.

    flat: squeezes it, 0.3 for a ribbon; `wide` is the direction it stays broad in.
    strands: 4 to 6 splits it into thin strands across `wide`, for fine, realistic hair.
    """
    rows = np.array(points, float)
    along = _lengths(rows[:, :3])
    if strands > 1:
        step = along[-1] / 8
    rows = _curve(along, rows, np.linspace(0, along[-1], max(4, int(along[-1] / step) + 1)))
    ways = np.gradient(rows[:, :3], axis=0)
    ways /= np.linalg.norm(ways, axis=1, keepdims=True)
    side, sides = np.array(wide, float), []
    for way in ways:
        side = side - way * (side @ way)
        if np.linalg.norm(side) < 1e-6:
            side = np.cross(way, (0.3, 0.5, 0.8))
        side = side / np.linalg.norm(side)
        sides.append(side)
    sides = np.array(sides)
    outs = np.cross(ways, sides)
    if strands > 1:
        return _strands(name, rows, sides, outs, material, strands, flat)
    cuts = [
        (row[:3], side * row[3], out * row[3] * flat)
        for row, side, out in zip(rows, sides, outs, strict=True)
    ]
    return loft(name, cuts, material, step=step, **{"ends": (1, 1), "around": 16, **more})


def locks(
    name, root, edge, count, material=None, curl=0.02, between=(190, 350), on=None, thick=0.012
):
    """Smooth hair all around a head: one sheet from under the hat or the parting down to where the
    hair ends, its edge in `count` tips that turn up and out. The pictures paint its strands.

    root, edge: the cuts where the hair starts and where it ends, as in `loft`, with the hair's own
    outline at the edge as read off the front and side pictures. between: from which angle to which,
    0 their left, 90 the front, 180 their right, 270 the back; the back of a head is (190, 350).
    on: cuts between the two that the hair bulges out to. curl: how far the tips turn out, 0 for
    none. thick: how thick the sheet is.
    """
    cuts = np.array([root, *(on or []), edge], float)
    chance = np.random.RandomState(count)
    start, stop = between
    along = _lengths(cuts[:, 0])
    down = np.linspace(0, 1, max(8, int(along[-1] / 0.005)))
    rows = _curve(along, cuts.reshape(len(cuts), -1), down * along[-1]).reshape(-1, 3, 3)
    fine = 10
    angles = np.radians(np.linspace(start, stop, count * fine + 1))
    way = np.cos(angles)[:, None] * rows[:, None, 1] - np.sin(angles)[:, None] * rows[:, None, 2]
    # Its two side edges turn in to lie on the head: left standing off, they read as a hood.
    edge_in = np.minimum(np.arange(len(angles)), np.arange(len(angles))[::-1]) / fine
    far = np.linalg.norm(way, axis=2, keepdims=True)
    tuck = np.minimum(0.1 + 1.6 * thick / np.maximum(far, 1e-6), 0.6)
    sheet = rows[:, None, 0] + way * (1 - tuck * (1 - edge_in.clip(0, 1))[None, :, None] ** 2)
    out = np.cross(np.gradient(sheet, axis=1), np.gradient(sheet, axis=0))
    out /= np.linalg.norm(out, axis=2, keepdims=True)
    out *= np.sign((out * way).sum())
    # Each tip reaches down by its own length, with a shallow notch to the next.
    reach = 1 - 0.6 * curl / along[-1] - chance.uniform(0, 0.14, count)
    share = (np.arange(count * fine + 1) + 0.5) / fine - 0.5
    lobe = 1 - np.abs(share - np.round(share).clip(0, count - 1)) * 2
    long = np.interp(share, np.arange(count), reach) - 0.1 * (1 - lobe.clip(0, 1)) ** 2

    def at(i, height):
        """On the sheet at the angle with index i, this far down it."""
        near = np.clip(height * (len(down) - 1), 0, len(down) - 1)
        k = np.minimum(near.astype(int), len(down) - 2)
        t = (near - k)[..., None]
        return [v[k, i] * (1 - t) + v[k + 1, i] * t for v in (sheet, out)]

    n, m = len(angles), len(down)
    outer, outward = at(np.arange(n)[None], down[:, None] * long[None])
    # It thins out towards its edge, and its tips stand a little proud of the notches.
    proud = 0.35 * thick * (down[:, None] * (lobe[None] - 0.5))[..., None]
    outer = outer + outward * proud
    inner = outer - outward * thick * (1 - 0.75 * down[:, None, None] ** 3)
    points = np.r_[outer.reshape(-1, 3), inner.reshape(-1, 3)]
    faces = []
    for base in (0, n * m):
        corner = base + np.arange(m - 1)[:, None] * n + np.arange(n - 1)
        faces += (
            np.stack([corner, corner + 1, corner + n + 1, corner + n], -1).reshape(-1, 4).tolist()
        )
    rim = [*range(n), *(i * n + n - 1 for i in range(1, m))]
    rim += [*((m - 1) * n + i for i in range(n - 2, -1, -1)), *(i * n for i in range(m - 2, 0, -1))]
    faces += [(a, b, b + n * m, a + n * m) for a, b in zip(rim, [*rim[1:], rim[0]], strict=True)]
    made = [_add(name, points, faces, material)]
    wide = np.linalg.norm(sheet[-1, fine] - sheet[-1, 0]) * 0.5
    for i in range(count if curl else 0):
        k = i * fine + fine // 2
        spots = np.array([0.55, 0.75, 0.92, 1.0]) * long[k]
        line, up = at(np.full(4, k), spots)
        side = sheet[-1, k + 1] - sheet[-1, k]
        side = side / np.linalg.norm(side)
        under = np.array([0.6, 0.45, 0.3, 0.2])[:, None] * wide
        line = line - up * under
        ahead = (line[-1] - line[-2]) / np.linalg.norm(line[-1] - line[-2])
        outward_, big = up[-1], curl * chance.uniform(0.7, 1.25)
        # They sweep to one side as they turn up: end on, a curl is a finger.
        sway = side * big * (1 if i % 3 else -1)
        ends = [
            line[-1] + big * (0.15 * outward_ + 0.45 * ahead + 0.25 * sway / big),
            line[-1] + big * (0.4 * outward_ + 0.6 * ahead + 0.7 * sway / big),
            line[-1] + big * (0.65 * outward_ + 0.45 * ahead + 1.15 * sway / big),
            line[-1] + big * (0.75 * outward_ + 0.1 * ahead + 1.4 * sway / big),
        ]
        sizes = wide * np.array([0.5, 0.85, 1.0, 1.0, 0.85, 0.6, 0.33, 0.08])
        strip = np.c_[np.r_[line, ends], sizes]
        made.append(limb(name, strip, material, flat=0.4, wide=tuple(side)))
    return made


def ball(name, at, radii, material=None, turn=(0, 0, 0)):
    """An ellipsoid: one radius or three, turned by degrees around x, y and z."""
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=32, ring_count=20, location=at, rotation=[math.radians(a) for a in turn]
    )
    o = bpy.context.object
    o.name = name
    o.scale = radii if hasattr(radii, "__len__") else (radii,) * 3
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.shade_smooth()
    if material:
        o.data.materials.append(material)
    return o


def ear(name, at, height, material=None, out=30, back=10, point=0.0):
    """A whole ear, with its rolled rim, hollow and lobe: `fuse` it with the skull.

    at: where its front edge meets the head, half way up; x above 0 is their left ear.
    height: from its top to its lobe. out: degrees it stands off the head. back: degrees its top
    leans back. point: how far its top runs out into a tip, as a share of the height, for an elf.
    """
    turn = np.linspace(0, 2 * np.pi, 64, endpoint=False)  # 0 is the top, a quarter the back edge
    up, behind = np.cos(turn), np.sin(turn)
    lobe, cheek = np.clip(-2.5 * up - 1.5, 0, 1), np.clip(-behind, 0, 1)
    outline = np.c_[
        behind * (0.29 + 0.05 * (behind > 0) * behind - 0.08 * lobe) - 0.04 * lobe,
        up * (0.5 + point * np.clip(up, 0, 1) ** 12),
    ]

    def ridge(r, middle, wide):
        return math.exp(-(((r - middle) / wide) ** 2))

    rings = []
    for r in np.linspace(0.05, 1, 22):
        rim = 0.09 * ridge(r, 0.86, 0.1) * (1 - 0.7 * cheek) * (1 - 0.6 * lobe)
        fold = 0.06 * ridge(r, 0.56, 0.1) * np.clip(behind + 0.2, 0, 1) * (1 - lobe)
        flap = 0.1 * ridge(r, 0.66, 0.14) * np.clip(-behind, 0, 1) ** 8
        lift = 0.1 + rim + fold + flap + 0.05 * lobe * r - 0.1 * ridge(r, 0, 0.42)
        rings.append(np.c_[outline * r, lift * (1 - 5 * max(0, r - 0.9))])
    for r, lift in ((0.97, -0.01), (0.8, -0.06), (0.6, -0.18), (0.5, -0.35)):  # its back
        rings.append(np.c_[outline * r - [0.1 * (1 - r), 0], np.full(len(turn), lift)])
    n, last = len(turn), (len(rings) - 1) * len(turn)
    faces = [tuple(range(n)), tuple(last + j for j in range(n))]
    for i in range(0, last, n):
        faces += [(i + j, i + (j + 1) % n, i + n + (j + 1) % n, i + n + j) for j in range(n)]

    side, lean, off = 1 if at[0] >= 0 else -1, math.radians(back), math.radians(out)
    along = np.array([side * math.sin(off), math.cos(off), 0])
    outward = np.array([side * math.cos(off), -math.sin(off), 0])
    rise = along * math.sin(lean) + np.array([0, 0, math.cos(lean)])
    along = along * math.cos(lean) - np.array([0, 0, math.sin(lean)])
    spots = np.concatenate(rings) + [0.27, 0, -0.1]
    return _add(name, at + height * spots @ np.array([along, rise, outward]), faces, material)


def _crisp(o, degrees):
    _activate(o)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(degrees))


def block(name, cuts, material=None, corner=0.3, bevel=0.003):
    """Hard-edged armour or machinery through two or more cuts, straight between them.

    corner: how much of each corner is cut off, from 0 a plain box to 1 a diamond.
    bevel: metres its edges are rounded by, so they catch the light.
    """
    keep = 1 - np.broadcast_to(np.asarray(corner, float), (len(cuts),))
    points = []
    for cut, k in zip(cuts, keep, strict=True):
        centre, u, v = (np.array(row, float) for row in cut)
        ring = ((1, -k), (1, k), (k, 1), (-k, 1), (-1, k), (-1, -k), (-k, -1), (k, -1))
        points += [centre + u * a + v * b for a, b in ring]
    last = 8 * (len(cuts) - 1)
    faces = [
        (i + j, i + (j + 1) % 8, i + 8 + (j + 1) % 8, i + 8 + j)
        for i in range(0, last, 8)
        for j in range(8)
    ]
    o = _add(name, points, [*faces, tuple(range(8)), tuple(last + j for j in range(8))], material)
    shape = bmesh.new()  # a corner of 0 or 1 puts two points in one place
    shape.from_mesh(o.data)
    bmesh.ops.remove_doubles(shape, verts=shape.verts, dist=1e-6)
    bmesh.ops.dissolve_degenerate(shape, edges=shape.edges, dist=1e-6)
    shape.to_mesh(o.data)
    shape.free()
    if bevel:
        soft = o.modifiers.new("soft", "BEVEL")
        soft.width, soft.segments = bevel, 2
        soft.limit_method, soft.angle_limit = "ANGLE", math.radians(12)
        _activate(o)
        bpy.ops.object.modifier_apply(modifier=soft.name)
    _crisp(o, 25)
    return o


def box(name, x, y, z, material=None, corner=0.15, bevel=0.003):
    """A box from (low, high) pairs in x, y and z, its upright corners cut off."""
    x, y = sorted(x), sorted(y)
    return block(name, [level(at, *x, *y) for at in sorted(z)], material, corner, bevel)


def circle(x, z, radius, count=32):
    """A round outline for `plate`: a button, a lamp."""
    turns = np.linspace(0, 2 * math.pi, count, endpoint=False)
    return [(x + radius * math.cos(t), z + radius * math.sin(t)) for t in turns]


# A button from its foot to its middle: how far out, and how high.
RIMMED = (
    (0.9, -0.5),
    (1, 0.3),
    (1, 0.7),
    (0.93, 0.95),
    (0.84, 1),
    (0.75, 0.9),
    (0.66, 0.6),
    (0.3, 0.5),
)


def _under(onto, view):
    """What a panel is laid on, seen from `view`: the way towards the viewer, whether that is the
    front or back, a tree to cast rays at, and the points."""
    ways = {"front": (0, -1, 0), "back": (0, 1, 0), "left": (1, 0, 0), "right": (-1, 0, 0)}
    points, faces = [], []
    for o in onto if isinstance(onto, (list, tuple)) else [onto]:
        base = len(points)
        points += [o.matrix_world @ v.co for v in o.data.vertices]
        faces += [[base + i for i in f.vertices] for f in o.data.polygons]
    tree = BVHTree.FromPolygons(points, faces)
    return np.array(ways[view], float), view in {"front", "back"}, tree, points


def plate(name, outline, onto, lift, material=None, view="front", bevel=0.0, dome=0.0, sink=0.004):
    """A panel cut to an outline drawn in one picture and laid on other parts: a pocket, a
    chest plate, a stripe that stands off.

    outline: corner points as read off the picture: (x, z) in front or back, (y, z) at a side.
    onto: the part, or parts, it lies on.
    lift: how far it stands off them; `dome` adds that much more in its middle.
    bevel: how wide the slope at its rim is.
    """
    away, flat, tree, points = _under(onto, view)
    outer = np.array(points)[:, (0, 2) if flat else (1, 2)]
    line = np.array(outline, float)
    low, high = line.min(0), line.max(0)
    cell = max(0.004, min(0.008, float((high - low).min()) / 3))
    shape = bmesh.new()
    shape.faces.new([shape.verts.new((*p, 0)) for p in line])
    for k in (0, 1):
        for at in np.arange(low[k] + cell, high[k] - cell / 4, cell):
            normal, place = [0, 0, 0], [0, 0, 0]
            normal[k], place[k] = 1, at
            everything = [*shape.verts, *shape.edges, *shape.faces]
            bmesh.ops.bisect_plane(
                shape, geom=everything, plane_co=place, plane_no=normal, dist=1e-6
            )
    bmesh.ops.remove_doubles(shape, verts=shape.verts, dist=cell * 0.12)
    shape.verts.index_update()
    spots = np.array([v.co[:2] for v in shape.verts])
    side = np.roll(line, -1, 0) - line
    share = ((spots[:, None] - line) * side).sum(-1) / np.maximum((side**2).sum(-1), 1e-12)
    rim = line + np.clip(share, 0, 1)[..., None] * side
    rim = np.linalg.norm(spots[:, None] - rim, axis=-1).min(1)
    hits, outs, missed = [], [], 0
    for p, q in spots:
        start = np.array((p, 0, q) if flat else (0, p, q)) + away * 5
        hit, normal, *_ = tree.ray_cast(Vector(start), Vector(-away))
        if hit is None:
            missed += 1
            beside = np.linalg.norm(outer - (p, q), axis=1).argmin()
            hit, normal, *_ = tree.find_nearest(Vector(points[beside]))
        normal = np.array(normal)
        normal = 0.6 * (normal if normal @ away > 0 else -normal) + 0.4 * away
        hits.append(hit)
        outs.append(normal)
    hits, outs, n = np.array(hits), np.array(outs), len(spots)
    # The facets underneath would each lean the panel their own way, and its edge would come out
    # as a saw.
    ends = np.array([[v.index for v in edge.verts] for edge in shape.edges])
    for _ in range(6):
        around = outs.copy()
        np.add.at(around, ends[:, 0], outs[ends[:, 1]])
        np.add.at(around, ends[:, 1], outs[ends[:, 0]])
        outs = around / np.linalg.norm(around, axis=1, keepdims=True)
    rise = lift * (np.minimum(1, 0.35 + 0.65 * rim / bevel) if bevel else np.ones(n))
    rise += dome * np.sqrt(rim / max(rim.max(), 1e-9))
    top, foot = hits + outs * rise[:, None], hits - outs * sink
    faces = [[v.index for v in f.verts] for f in shape.faces]
    faces += [[i + n for i in reversed(face)] for face in faces]
    for edge in shape.edges:
        if edge.is_boundary:
            a, b = (v.index for v in edge.verts)
            faces.append([a, b, b + n, a + n])
    shape.free()
    if missed > 0.15 * n:
        print(f"{name}: {missed / n:.0%} of it lies past the edge of what it sits on")
    o = _add(name, [*top, *foot], faces, material)
    _crisp(o, 40)
    return o


def collar(name, low, high, notch, material=None, over=None, thick=0.008, corner=0.01):
    """A standing collar, open in front: a band around the neck whose two ends stand clear of the
    throat with rounded corners. A `loft` with a `gap` sinks its ends into the chin.

    low, high: the cuts along its lower and its upper edge, as `slant`s. notch: the opening as read
    off the front picture, ((x, x) at the lower edge, (x, x) at the upper one). over: the head and
    the neck. Where they stick out through the band it leans out a little, and says by how much they
    do, since the throat should be cut back instead. corner: how
    round the upper corners of the two ends are.
    """
    cuts = np.array([low, high], float)
    tall = np.linalg.norm(cuts[1, 0] - cuts[0, 0])
    share = np.linspace(0, 1, 9)
    rows = cuts[0] + share[:, None, None] * (cuts[1] - cuts[0])
    sides = []
    for side in zip(*(sorted(pair, reverse=True) for pair in notch), strict=True):
        wide = [(x - cut[0, 0]) / cut[1, 0] for x, cut in zip(side, cuts, strict=True)]
        if max(map(abs, wide)) > 0.95:
            raise ValueError(f"{name}: the notch is as wide as the collar")
        sides.append(np.degrees(np.arccos(wide)))
    # From their right end around the back to their left one, as degrees with 90 in front.
    start, stop = sides[1], sides[0] + 360
    across = np.linspace(0, 1, 97)
    angles = np.radians(start + across[:, None] * (stop - start))
    around = np.linalg.norm(cuts[:, 1:], axis=2).mean() * np.abs(angles[-1, 0] - angles[0, 0])
    off = np.minimum(across, 1 - across) * around
    corner = min(corner, 0.5 * tall)
    drop = corner - np.sqrt(np.maximum(corner**2 - np.maximum(corner - off, 0) ** 2, 0))
    height = share * (1 - drop / tall)[:, None]
    spread = np.array([np.interp(h, (0, 1), a) for h, a in zip(height, angles, strict=True)])
    rows = cuts[0] + height[..., None, None] * (cuts[1] - cuts[0])
    way = np.cos(spread)[..., None] * rows[:, :, 1] - np.sin(spread)[..., None] * rows[:, :, 2]
    outer, flat = rows[:, :, 0] + way, way * (1, 1, 0)
    flat /= np.linalg.norm(flat, axis=2, keepdims=True)
    if over:
        tree = _under(over, "front")[2]
        push = np.zeros(height.shape)
        for spot in np.ndindex(height.shape):
            hit = tree.ray_cast(Vector(outer[spot] + flat[spot] * 0.5), Vector(-flat[spot]), 0.5)
            if hit[0] is not None:
                push[spot] = max(0, 0.5 - hit[3] + thick + 0.002)
        front = push[:, 3:].max(1)
        front = np.where(front < 0.5 * np.linalg.norm(cuts[0, 1]), front, 0)
        # A chin may hang over the upper edge. Lower down, it buries the ends.
        through = push[np.r_[:8, -8:0], 2:6].max() - thick - 0.002
        if through > 0.005:
            print(
                f"{name}: the throat sticks out {through * 100:.0f} cm through its ends. Take that "
                "off the front of the lowest cuts of the head and the neck"
            )
        # It leans out as a whole, not in dents, and its lower edge stays on the coat.
        front = np.minimum(front, 0.01)
        for _ in range(12):
            soft = np.convolve(np.pad(front, 1, "edge"), (0.25, 0.5, 0.25), "valid")
            front = np.maximum(front, soft)
        outer = outer + flat * (front[:, None] * np.minimum(1, 2 * height))[..., None]
    n, m = height.shape
    # Its edges are rounded, as cloth folded over is.
    soft = thick * 0.3 * (share[None] > 0.99)
    points = np.r_[
        (outer - flat * soft[..., None]).reshape(-1, 3),
        (outer - flat * (thick - soft)[..., None]).reshape(-1, 3),
    ]
    faces = []
    for base in (0, n * m):
        at = base + np.arange(n - 1)[:, None] * m + np.arange(m - 1)
        faces += np.stack([at, at + 1, at + m + 1, at + m], -1).reshape(-1, 4).tolist()
    rim = [*range(m), *(i * m + m - 1 for i in range(1, n))]
    rim += [*((n - 1) * m + j for j in range(m - 2, -1, -1)), *(i * m for i in range(n - 2, 0, -1))]
    faces += [(a, b, b + n * m, a + n * m) for a, b in zip(rim, [*rim[1:], rim[0]], strict=True)]
    o = _add(name, points, faces, material)
    _crisp(o, 50)
    return o


def button(name, at, radius, onto, material=None, view="front", high=0.45):
    """A round button with a raised rim and a dip in its middle, flat on the cloth wherever that
    leans. A `plate` this small comes out as a bare disc.

    at: its middle as read off the picture, (x, z) in front or back, (y, z) at a side. onto: the
    part, or parts, it lies on. high: how far it stands off them, as a share of its radius.
    """
    away, flat, tree, _ = _under(onto, view)
    start = np.array((at[0], 0, at[1]) if flat else (0, *at)) + away * 5
    hit, normal, *_ = tree.ray_cast(Vector(start), Vector(-away))
    if hit is None:
        raise ValueError(f"{name}: {tuple(at)} lies past the edge of what it sits on")
    normal = np.array(normal) * (1 if np.array(normal) @ away > 0 else -1)
    up = np.array((0, 0, 1.0))
    u = np.cross(normal, up) / np.linalg.norm(np.cross(normal, up))
    v = np.cross(normal, u)
    turn = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    round_ = np.cos(turn)[:, None] * u + np.sin(turn)[:, None] * v
    rows = np.array(RIMMED) * radius
    points = [np.array(hit) + round_ * out + normal * lift * high for out, lift in rows]
    points = [*np.concatenate(points), np.array(hit) + normal * rows[-1][1] * high]
    n, faces = len(turn), []
    for row in range(len(rows) - 1):
        for i in range(n):
            a, b = row * n + i, row * n + (i + 1) % n
            faces.append([a, b, b + n, a + n])
    last = (len(rows) - 1) * n
    faces += [[last + i, last + (i + 1) % n, len(points) - 1] for i in range(n)]
    faces.append([*range(n)][::-1])
    return _add(name, points, faces, material)


def fuse(name, parts, material=None, voxel=0.004, soften=5):
    """One closed skin from overlapping parts of the same stuff, its joins softened: a head with its
    nose and ears, a hand with its fingers. `voxel` is the smallest detail kept, in metres."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    o = bpy.context.object
    o.name, o.data.remesh_voxel_size = name, voxel
    bpy.ops.object.voxel_remesh()
    if soften:
        soft = o.modifiers.new("soft", "SMOOTH")
        soft.factor, soft.iterations = 0.5, soften
        bpy.ops.object.modifier_apply(modifier=soft.name)
    bpy.ops.object.shade_smooth()
    o.data.materials.clear()
    if material:
        o.data.materials.append(material)
    return o
