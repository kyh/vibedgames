"""Bones that open and close a hand: one chain for the four fingers, which generated hands often
have fused together, or one each when they are spread like a cartoon glove's; one for the thumb, and
a grip to hang a weapon from."""

import heapq
import math

import bpy
import numpy as np
from mathutils import Quaternion, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

FINGERS = ["Fingers1", "Fingers2", "Fingers3"]
FIST = {"Fingers1": 78, "Fingers2": 92, "Fingers3": 55, "Thumb1": 50, "Thumb2": 70}  # degrees
FAT = {"1": 62, "2": 75, "3": 40}  # a glove's thick fingers meet the palm sooner
HELD = 0.8  # how far a hand closes around a handle


def unit(v):
    return v / max(np.linalg.norm(v), 1e-9)


def ease(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def walk(points, links, starts):
    """How far every point is from the starts along the surface, and the way back."""
    far, back = np.full(len(points), np.inf), np.full(len(points), -1)
    far[starts] = 0
    todo = [(0.0, int(i)) for i in starts]
    while todo:
        gone, i = heapq.heappop(todo)
        if gone > far[i]:
            continue
        for j in links[i]:
            new = gone + math.dist(points[i], points[j])
            if new < far[j]:
                far[j], back[j] = new, i
                heapq.heappush(todo, (new, j))
    return far, back


def linked(count, edges, index):
    """The neighbours of each point of a part of the mesh, numbered within that part."""
    here = np.full(count, -1)
    here[index] = np.arange(len(index))
    links = [[] for _ in index]
    for a, b in here[edges[(here[edges] >= 0).all(1)]]:
        links[a].append(int(b))
        links[b].append(int(a))
    return links


def bare(points, edges, index, wrist, tip):
    """The hand without a wide sleeve that hangs around it or below it."""
    p, long = points[index].astype(float), np.linalg.norm(tip - wrist)
    links = linked(len(points), edges, index)
    start = int(np.linalg.norm(p - tip, axis=1).argmin())
    bridged(p, links, start)
    near = walk(p, links, [start])[0] < 1.4 * long
    off = p[~near] - wrist
    aside = np.linalg.norm(np.cross(off, unit(tip - wrist)), axis=1).max(initial=0)
    return index[near] if near.sum() >= 40 and aside > 2 * long else index


def toward(a, b, most):
    """The axis and angle that turn one direction to another, up to so many degrees."""
    a, b = unit(a), unit(b)
    return unit(np.cross(a, b)), min(math.acos(np.clip(a @ b, -1, 1)), math.radians(most))


def bridged(points, links, start):
    """Joins loose shells, such as fingertips that stick out of a glove, to the piece at start."""
    while True:
        whole = np.isfinite(walk(points, links, [start])[0])
        if whole.all():
            return
        tree = KDTree(int(whole.sum()))
        for i in np.nonzero(whole)[0]:
            tree.insert(points[i], int(i))
        tree.balance()
        loose = np.nonzero(~whole)[0]
        near = [tree.find(points[i]) for i in loose]
        k = int(np.argmin([d for _, _, d in near]))
        links[loose[k]].append(near[k][1])
        links[near[k][1]].append(int(loose[k]))


def thickness(surface, wrist, way, front, palm, long):
    """How thick the finger end is, from the back of the hand to the first air behind it."""
    out = []
    for s in (0.6, 0.7, 0.8):
        for u in (-0.2, -0.1, 0, 0.1, 0.2):
            at = Vector(wrist + way * s * long + front * u * long - palm * long)
            first, _, _, gone = surface.ray_cast(at, Vector(palm), 2 * long)
            if first is None:
                continue
            _, _, _, deep = surface.ray_cast(
                first + Vector(palm) * 0.005 * long, Vector(palm), long
            )
            if deep:
                out.append(deep / long)
    return np.median(out) if out else 0


def fingertips(p, links, far, long):
    """Every finger that stands apart: its tip, its root, and how far each point is from the tip.

    From the far end back to the wrist, each finger starts by itself and later meets another."""
    whose, web = np.full(len(p), -1), {}
    for i in np.argsort(-far):
        met = {whose[j] for j in links[i]} - {-1}
        top = max(met, key=lambda t: far[t], default=i)
        whose[i] = top
        for t in met - {top}:
            whose[whose == t] = top
            if far[t] - far[i] > 0.2 * long:
                web.setdefault(t, i)
                web.setdefault(top, i)
    reach = {t: walk(p, links, [t])[0] for t in web if far[t] > 0.35 * far.max()}
    return [(t, web[t], r) for t, r in reach.items()]


def find_hand(points, edges, surface, mine, wrist, tip, sign, fan=None):
    """The joints of one hand, which way each bends, and how far each point follows them.

    A hand that cannot close gets only a grip, and the reason why. With a fan, the way the palm
    faces and the fingertips, every finger bends by itself: spread ones tear on a shared joint."""
    way = unit(tip - wrist)
    front = unit(np.array([0, -1, 0]) + way * way[1])
    palm = np.cross(way, front)
    if fan is not None:
        palm = unit(fan[0] - way * (fan[0] @ way))
        front = np.cross(palm, way)
        front *= -1 if front[1] > 0 else 1
    inward = np.array([-sign, 0, -0.5])
    palm *= -1 if palm @ inward < 0 else 1
    found = {"joints": {"Grip": (wrist + tip) / 2}, "bends": {}, "way": way, "front": front}
    index = np.nonzero(mine)[0]
    if fan is None and len(index) >= 40:
        index = bare(points, edges, index, wrist, tip)
        mine = np.isin(np.arange(len(points)), index)
    if len(index) < 40:
        return found | {"why": "has too few triangles to close"}
    p, links = points[index].astype(float), linked(len(points), edges, index)
    bridged(p, links, int(np.linalg.norm(p - tip, axis=1).argmin()))
    along = (p - wrist) @ way
    end = int(along.argmax())
    long = along[end]
    from_root, _ = walk(p, links, np.nonzero(along < along.min() + 0.1 * long)[0])
    from_end, back = walk(p, links, [end])
    left = from_root + from_end - from_root[end]
    best, thumb = 0, None
    for _ in range(6):
        t = int(left.argmax())
        if left[t] < 0.3 * long:
            break
        crossing = [t]
        while back[crossing[-1]] >= 0:
            crossing.append(int(back[crossing[-1]]))
        web = crossing[along[crossing].argmin()]
        reach, _ = walk(p, links, [t])
        left[reach < max(1.2 * reach[web], 0.1 * long)] = 0
        forward = (p[t] - wrist) @ front
        good = reach[web] > 0.2 * long and along[t] > 0.1 * long and along[web] < 0.7 * long
        if good and forward > 0.02 * long and reach[web] + forward > best:
            best, thumb = reach[web] + forward, (t, web, reach)
    if fan is not None:
        thumb = fan[1]
    spread = fingertips(p, links, from_root, long) if fan is None else []
    if len(spread) > 2:
        # The thumb is the one that points forward most. An index finger may be longer.
        lean = [math.atan2((p[t] - wrist) @ front, along[t]) for t, _, _ in spread]
        thumb = spread.pop(int(np.argmax(lean)))
    if not thumb:
        spread = []

    if fan is None and thickness(surface, wrist, way, front, palm, long) > 0.29:
        if len(spread) > 1:
            ends = np.array([p[t] for t, _, _ in spread])
            flat = np.linalg.svd(np.array([wrist, *ends]) - np.mean([wrist, *ends], axis=0))[2][2]
            tip, fan = ends.mean(0), (flat, thumb, spread)
            return find_hand(points, edges, surface, mine, wrist, tip, sign, fan)
        grip = wrist + way * 0.72 * long + palm * 0.15 * long
        return found | {
            "joints": {"Grip": grip},
            "why": "is modelled as a fist, so it stays closed",
        }

    follow, joints, bends = {}, {}, {}

    def follows(name, share):
        follow[name] = np.zeros(len(points))
        follow[name][index] = share

    apart = np.ones(len(p))
    if thumb:
        t, web, reach = thumb
        size = reach[web]
        apart = ease((reach - 0.8 * size) / (0.35 * size))
        # A light mesh may have no point in one of these bands: the nearest few stand in.
        ball, middle, nail = (
            p[np.abs(reach / size - at) <= max(half, np.sort(np.abs(reach / size - at))[5])].mean(0)
            for at, half in ((0.9, 0.15), (0.5, 0.1), (0, 0.12))
        )
        joints |= {"Thumb1": ball, "Thumb2": middle, "Thumb2End": nail}
        follows("Thumb1", 1 - apart)
        follows("Thumb2", 1 - ease((reach - 0.4 * size) / (0.2 * size)))
        # A thumb closes over the palm first, then its end folds across the fingers.
        first, first_angle = toward(middle - ball, palm + 0.6 * way - 0.4 * front, FIST["Thumb1"])
        carried = Quaternion(first, first_angle)
        end_way = np.array(carried @ Vector(nail - middle))
        second, second_angle = toward(end_way, 0.5 * way - front, FIST["Thumb2"])
        second = np.array(carried.inverted() @ Vector(second))
        bends |= {"Thumb1": (first, first_angle), "Thumb2": (second, second_angle)}
    if fan is not None:
        fingers = fan[2]
        most = 1.25 * min(r[w] for _, w, r in fingers)
        fingers = [(t, min(r[w], most), r) for t, w, r in fingers]
        roots = []
        for k, (t, size, reach) in enumerate(fingers):
            others = np.min([r for j, (_, _, r) in enumerate(fingers) if j != k], axis=0)
            mine = apart * ease(0.5 + (others - reach) / (0.3 * size))
            chain = [f"Fingers{'BCDEFG'[k - 1] if k else ''}{i}" for i in (1, 2, 3)]
            ends = [mine * (np.abs(reach / size - x) < 0.12) + 1e-9 for x in (1, 0.6, 0.3, 0)]
            ends = [np.average(p, axis=0, weights=w) for w in ends]
            joints |= dict(zip([*chain, chain[-1] + "End"], ends, strict=True))
            roots.append(ends[0])
            axis = unit(np.cross(p[t] - ends[0], palm))
            for n, x, soft in zip(chain, (1, 0.6, 0.3), (0.2, 0.12, 0.1), strict=True):
                share = 1 - ease((reach / size - x + soft) / (2 * soft))
                follows(n, share * mine)
                bends[n] = (axis, math.radians(FAT[n[-1]]))
        joints["Grip"] = np.mean(roots, axis=0) + palm * 0.15 * long
        return found | {"joints": joints, "bends": bends, "follow": follow}

    knuckle = 0.5
    if thumb and 0.3 * long < along[web] < 0.6 * long:
        knuckle = along[web] / long + 0.04
    fingers = apart > 0.5

    def middle_at(share):
        near = fingers & (np.abs(along / long - share) < 0.08)
        return p[near].mean(0) if near.any() else wrist + way * share * long

    # Splayed or half-bent fingers share one joint badly, and tear if they bend all the way.
    ends = np.percentile((p[fingers & (along > 0.75 * long)] - wrist) @ palm / long, [5, 95])
    supple = np.clip(0.3 / max(ends[1] - ends[0], 1e-6), 0.6, 1)
    if supple < 0.8 and len(spread) > 1:
        fan = (palm, thumb, spread)
        return find_hand(points, edges, surface, mine, wrist, tip, sign, fan)
    shares = [knuckle + (1 - knuckle) * x for x in (0, 0.44, 0.75)]
    for i, (n, share) in enumerate(zip(FINGERS, shares, strict=True)):
        joints[n] = middle_at(share)
        soft = 0.07 if i else 0.09
        follows(n, apart * ease((along / long - share + soft) / (2 * soft)))
        bends[n] = (unit(np.cross(way, palm)), math.radians(FIST[n]) * supple)
    joints["Fingers3End"] = middle_at(1)
    joints["Grip"] = joints["Fingers1"] - way * 0.06 * long + palm * 0.2 * long
    splayed = {"splayed": True} if supple < 0.8 else {}
    return found | splayed | {"joints": joints, "bends": bends, "follow": follow}


def add_hands(rig, skins, weights, names, wrists, own):
    """Adds the bones to a rig at rest and shares each hand's weight with them. Where it is known
    which points are a hand's own, a sleeve that hangs around it is not taken for fingers.

    Returns the new weights and names, each bone's bend from open to a fist, and notes."""
    points = np.concatenate([[v.co for v in o.data.vertices] for o in skins])
    joined = np.concatenate(weights)
    edges, faces, at = [], [], 0
    for o in skins:
        edges.append(np.array([e.vertices for e in o.data.edges]).reshape(-1, 2) + at)
        faces += [tuple(at + i for i in f.vertices) for f in o.data.polygons]
        at += len(o.data.vertices)
    edges = np.concatenate(edges)
    # Parts of a generated mesh meet at doubled points along texture borders.
    _, same = np.unique(np.round(points, 5), axis=0, return_inverse=True)
    order = np.argsort(same.ravel(), kind="stable")
    twins = np.stack([order[:-1], order[1:]], 1)
    edges = np.concatenate([edges, twins[same.ravel()[twins[:, 0]] == same.ravel()[twins[:, 1]]]])
    surface = BVHTree.FromPolygons([tuple(x) for x in points], faces)
    names, notes, bends = list(names), [], {}
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for side, (wrist, tip) in wrists.items():
        hand, arm = names.index(side + "Hand"), names.index(side + "ForeArm")
        reach = tip - wrist
        beyond = (points - wrist) @ reach > -0.4 * (reach @ reach)
        mine = (joined[:, [hand, arm]].sum(1) > 0.5) & beyond
        around = surface
        if side in own:
            mine &= own[side]
            bare_hand = [f for f in faces if own[side][list(f)].all()]
            around = BVHTree.FromPolygons([tuple(x) for x in points], bare_hand)
        found = find_hand(points, edges, around, mine, wrist, tip, 1 if side == "Left" else -1)
        joints, way, front = found["joints"], found["way"], found["front"]
        chains = {}
        for n in found["bends"]:
            chains.setdefault(n[:-1], []).append(n)
        if "why" in found:
            notes.append(f"the {side.lower()} hand {found['why']}")
        if "splayed" in found:
            notes.append(
                f"the {side.lower()} hand's fingers are splayed, so they close only part way"
            )
        if "why" not in found and len(chains) == 1:
            notes.append(f"no thumb was found on the {side.lower()} hand, so only its fingers bend")
        for chain in chains.values():
            up = "Hand"
            for n, end in zip(chain, [*chain[1:], chain[-1] + "End"], strict=True):
                b = rig.data.edit_bones.new(side + n)
                b.head, b.tail = Vector(joints[n]), Vector(joints[end])
                b.parent = rig.data.edit_bones[side + up]
                up = n
                axis, angle = found["bends"][n]
                b.align_roll(Vector(np.cross(axis, b.vector)))
                bends[side + n] = (Vector(axis), angle)
        grip = rig.data.edit_bones.new(side + "Grip")
        grip.head = Vector(joints["Grip"])
        grip.tail = grip.head + Vector(front) * 0.05
        grip.align_roll(Vector(way))
        grip.use_deform = False
        grip.parent = rig.data.edit_bones[side + "Hand"]
        if "why" in found:
            continue

        # Each bone keeps what the next one along its finger does not take.
        parts, roots = {}, np.zeros(len(points))
        for chain in chains.values():
            held = found["follow"][chain[0]]
            roots += held
            for n, after in zip(chain, [*chain[1:], None], strict=True):
                rest = np.minimum(found["follow"][after], held) if after else 0
                parts[n] = held - rest
                held = rest
        parts = np.stack(list(parts.values()), 1) / np.maximum(roots, 1)[:, None]
        whole = joined[:, hand] + joined[:, arm] * np.minimum(roots, 1)
        joined[:, arm] -= whole - joined[:, hand]
        joined[:, hand] = whole * np.maximum(1 - parts.sum(1), 0)
        joined = np.concatenate([joined, whole[:, None] * parts], 1)
        names += [side + n for chain in chains.values() for n in chain]
    bpy.ops.object.mode_set(mode="OBJECT")
    cuts = np.cumsum([len(w) for w in weights])[:-1]
    return np.split(joined, cuts), names, bends, notes


def key_hands(rig, bends, clip, holding, frames):
    """Closes the fingers through a clip as its library entry says; a holding hand never opens."""
    for name, (axis, angle) in bends.items():
        rest = rig.data.bones[name].matrix_local.to_quaternion()
        about = rest.inverted() @ axis
        side = 0 if name.startswith("Left") else 1
        shut = np.array(clip["hands"][side], float)
        if "Thumb" in name:
            shut = shut * clip.get("thumb", 1)
        if ("left", "right")[side] in holding:
            shut = np.maximum(shut, HELD)
        moments = range(frames) if len(shut) > 1 else (0, frames - 1)
        bone = rig.pose.bones[name]
        bone.rotation_mode = "QUATERNION"
        for f in moments:
            at = f / max(frames - 1, 1) * (len(shut) - 1)
            i = min(int(at), max(len(shut) - 2, 0))
            now = shut[i] + (shut[min(i + 1, len(shut) - 1)] - shut[i]) * ease(at - i)
            bone.rotation_quaternion = Quaternion(about, angle * now)
            bone.keyframe_insert("rotation_quaternion", frame=f, group=name)
