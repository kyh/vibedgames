"""Bones that open and close a hand: one chain for the four fingers, which generated hands often
have fused together, one for the thumb, and a grip to hang a weapon from."""

import heapq
import math

import bpy
import numpy as np
from mathutils import Quaternion, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

FINGERS = ["Fingers1", "Fingers2", "Fingers3"]
THUMB = ["Thumb1", "Thumb2"]
BENDS = [*FINGERS, *THUMB]
PARENT = {
    "Fingers1": "Hand",
    "Fingers2": "Fingers1",
    "Fingers3": "Fingers2",
    "Thumb1": "Hand",
    "Thumb2": "Thumb1",
    "Grip": "Hand",
}
FIST = {"Fingers1": 78, "Fingers2": 92, "Fingers3": 55, "Thumb1": 50, "Thumb2": 70}  # degrees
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


def find_hand(points, edges, surface, mine, wrist, tip, sign):
    """The joints of one hand, which way each bends, and how far each point follows them.

    A hand that cannot close gets only a grip, and the reason why."""
    way = unit(tip - wrist)
    front = unit(np.array([0, -1, 0]) + way * way[1])
    palm = np.cross(way, front)
    palm *= -1 if palm @ np.array([-sign, 0, -0.5]) < 0 else 1
    found = {"joints": {"Grip": (wrist + tip) / 2}, "bends": {}, "way": way, "front": front}
    index = np.nonzero(mine)[0]
    if len(index) < 40:
        return found | {"why": "has too few triangles to close"}
    here = np.full(len(points), -1)
    here[index] = np.arange(len(index))
    links = [[] for _ in index]
    for a, b in here[edges[(here[edges] >= 0).all(1)]]:
        links[a].append(int(b))
        links[b].append(int(a))
    p = points[index].astype(float)
    bridged(p, links, int(np.linalg.norm(p - tip, axis=1).argmin()))
    along = (p - wrist) @ way
    end = int(along.argmax())
    long = along[end]
    if thickness(surface, wrist, way, front, palm, long) > 0.29:
        grip = wrist + way * 0.72 * long + palm * 0.15 * long
        return found | {
            "joints": {"Grip": grip},
            "why": "is modelled as a fist, so it stays closed",
        }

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
        if good and forward > 0.1 * long and reach[web] + forward > best:
            best, thumb = reach[web] + forward, (t, web, reach)

    follow = np.zeros((len(points), len(BENDS)))
    joints, bends = {}, {}
    apart = np.ones(len(p))
    if thumb:
        t, web, reach = thumb
        size = reach[web]
        apart = ease((reach - 0.8 * size) / (0.35 * size))
        ball = p[(reach > 0.75 * size) & (reach < 1.05 * size)].mean(0)
        nail = p[reach < 0.12 * size].mean(0)
        middle = p[(reach > 0.4 * size) & (reach < 0.6 * size)].mean(0)
        joints |= {"Thumb1": ball, "Thumb2": middle, "ThumbEnd": nail}
        follow[index, 3] = 1 - apart
        follow[index, 4] = 1 - ease((reach - 0.4 * size) / (0.2 * size))
        # A thumb closes over the palm first, then its end folds across the fingers.
        first, first_angle = toward(middle - ball, palm + 0.6 * way - 0.4 * front, FIST["Thumb1"])
        carried = Quaternion(first, first_angle)
        end_way = np.array(carried @ Vector(nail - middle))
        second, second_angle = toward(end_way, 0.5 * way - front, FIST["Thumb2"])
        second = np.array(carried.inverted() @ Vector(second))
        bends |= {"Thumb1": (first, first_angle), "Thumb2": (second, second_angle)}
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
    shares = [knuckle + (1 - knuckle) * x for x in (0, 0.44, 0.75)]
    for i, (n, share) in enumerate(zip(FINGERS, shares, strict=True)):
        joints[n] = middle_at(share)
        soft = 0.07 if i else 0.09
        follow[index, i] = apart * ease((along / long - share + soft) / (2 * soft))
        bends[n] = (unit(np.cross(way, palm)), math.radians(FIST[n]) * supple)
    joints["FingersEnd"] = middle_at(1)
    joints["Grip"] = joints["Fingers1"] - way * 0.06 * long + palm * 0.2 * long
    splayed = {"splayed": True} if supple < 0.8 else {}
    return found | splayed | {"joints": joints, "bends": bends, "follow": follow}


def add_hands(rig, skins, weights, names, wrists):
    """Adds the bones to a rig at rest and shares each hand's weight with them.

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
        found = find_hand(points, edges, surface, mine, wrist, tip, 1 if side == "Left" else -1)
        joints, way, front = found["joints"], found["way"], found["front"]
        chains = [c for c in ([*FINGERS, "FingersEnd"], [*THUMB, "ThumbEnd"]) if c[0] in joints]
        if "why" in found:
            notes.append(f"the {side.lower()} hand {found['why']}")
        if "splayed" in found:
            notes.append(
                f"the {side.lower()} hand's fingers are splayed, so they close only part way"
            )
        if "why" not in found and len(chains) == 1:
            notes.append(f"no thumb was found on the {side.lower()} hand, so only its fingers bend")
        for chain in chains:
            for n, end in zip(chain[:-1], chain[1:], strict=True):
                b = rig.data.edit_bones.new(side + n)
                b.head, b.tail = Vector(joints[n]), Vector(joints[end])
                b.parent = rig.data.edit_bones[side + PARENT[n]]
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

        follow = found["follow"]
        follow[:, 1] = np.minimum(follow[:, 1], follow[:, 0])
        follow[:, 2] = np.minimum(follow[:, 2], follow[:, 1])
        follow[:, 4] = np.minimum(follow[:, 4], follow[:, 3])
        whole = joined[:, hand] + joined[:, arm] * np.maximum(follow[:, 0], follow[:, 3])
        joined[:, arm] -= whole - joined[:, hand]
        parts = np.stack(
            [
                follow[:, 0] - follow[:, 1],
                follow[:, 1] - follow[:, 2],
                follow[:, 2],
                follow[:, 3] - follow[:, 4],
                follow[:, 4],
            ],
            1,
        )
        joined[:, hand] = whole * np.maximum(1 - parts.sum(1), 0)
        joined = np.concatenate([joined, whole[:, None] * parts], 1)
        names += [side + n for n in BENDS]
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
