import base64
import heapq
import itertools
import json
import math
import os
import re
import zlib

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
from rig_hands import add_hands, key_hands
from rig_part import Seam, across

from prelude import (
    IN,
    OUT,
    WORK,
    P,
    armatures,
    export_glb,
    fail,
    import_model,
    meshes,
    pixels,
    reset,
    write_result,
)

SIDES = ("Left", "Right")  # the character's own left is +x: it faces -y
CENTRE = ["Hips", "Spine", "Spine01", "Spine02", "neck", "Head"]
LIMBS = ["Shoulder", "Arm", "ForeArm", "Hand", "UpLeg", "Leg", "Foot", "ToeBase"]
NAMES = CENTRE + [s + p for s in SIDES for p in LIMBS]
PARENT = {
    "Spine": "Hips",
    "Spine01": "Spine",
    "Spine02": "Spine01",
    "neck": "Spine02",
    "Head": "neck",
}
for s in SIDES:
    PARENT |= {
        s + "Shoulder": "Spine02",
        s + "Arm": s + "Shoulder",
        s + "ForeArm": s + "Arm",
        s + "Hand": s + "ForeArm",
        s + "UpLeg": "Hips",
        s + "Leg": s + "UpLeg",
        s + "Foot": s + "Leg",
        s + "ToeBase": s + "Foot",
    }
CLOTH = 4
BODY = ("Hips", "Spine", "Spine01", "Spine02", "LeftUpLeg", "RightUpLeg")
SIGNS = (("Left", 1), ("Right", -1))
# From a joint of the clip library's body down to the floor when that part lies on it.
THICKNESS = {"neck": 0.08, "Spine02": 0.12, "Hips": 0.12} | {
    s + part: thick
    for s in SIDES
    for part, thick in (("Hand", 0.05), ("Leg", 0.06), ("Foot", 0.08))
}
TRUNK = ("Hips", "Spine", "Spine01", "Spine02")
THIGHS = ("LeftUpLeg", "RightUpLeg")
ARM = ("Arm", "ForeArm", "Hand", "HandEnd")
JOINTS = [*NAMES, "HeadEnd"] + [s + end for s in SIDES for end in ("HandEnd", "ToeEnd")]
ON_IT = 0.012  # how far a lighter mesh strays from the part it was made from, of the height
SHARES = (0.55, 0.6, 0.65, 0.7, 0.75, 0.8)  # along the forearm
GRID = 128  # voxels from the soles to the top
SHOT = 300  # pixels across one picture of the preview
PREVIEW_CLIPS = 12


def triangles(objects):
    out = []
    for o in objects:
        o.data.calc_loop_triangles()
        co = np.empty(len(o.data.vertices) * 3, np.float64)
        o.data.vertices.foreach_get("co", co)
        m = np.array(o.matrix_world)
        co = co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3]
        t = np.empty(len(o.data.loop_triangles) * 3, np.int32)
        o.data.loop_triangles.foreach_get("vertices", t)
        out.append(co[t.reshape(-1, 3)])
    return np.concatenate(out)


def grow(a):
    """Adds the voxels that touch a side."""
    b = a.copy()
    for axis in range(3):
        ahead = tuple(slice(1, None) if i == axis else slice(None) for i in range(3))
        behind = tuple(slice(None, -1) if i == axis else slice(None) for i in range(3))
        b[ahead] |= a[behind]
        b[behind] |= a[ahead]
    return b


def outside_of(shell):
    outside = np.zeros(shell.shape, bool)
    outside[0] = True
    while True:
        more = grow(outside) & ~shell
        if (more == outside).all():
            return outside
        outside = more


class Solid:
    """The character as filled voxels, so holes and loose pieces in the surface don't matter."""

    def __init__(self, tri):
        low, high = tri.reshape(-1, 3).min(0), tri.reshape(-1, 3).max(0)
        self.cell = (high[2] - low[2]) / GRID
        self.low = low - 3 * self.cell
        shape = tuple(np.ceil((high - low) / self.cell).astype(int) + 6)
        shell = np.zeros(shape, bool)
        size = np.linalg.norm(tri - np.roll(tri, 1, 1), axis=2).max(1) / self.cell * 2
        steps = np.maximum(1, np.ceil(size)).astype(int)
        for n in np.unique(steps):
            i, j = np.mgrid[: n + 1, : n + 1]
            keep = i + j <= n
            u, v = i[keep] / n, j[keep] / n
            share = np.stack([u, v, 1 - u - v])
            group = tri[steps == n]
            for some in np.array_split(group, max(1, len(group) * len(u) // 2000000)):
                at = np.einsum("kp,tkd->tpd", share, some).reshape(-1, 3)
                shell[tuple(((at - self.low) / self.cell).astype(int).T)] = True
        self.full = ~outside_of(shell)
        # A gap in the surface lets the outside in, and the body reads as hollow: close small gaps.
        sealed = ~grow(grow(outside_of(grow(grow(shell))))) | self.full
        if sealed.sum() > 1.25 * self.full.sum():
            self.full = sealed
        self.measure()

    def measure(self):
        """How deep each voxel lies under the surface."""
        self.depth = np.zeros(self.full.shape, np.float32)
        left = self.full
        while left.any():
            self.depth[left] += 1
            left = ~grow(~left)

    def cellof(self, point):
        cell = ((np.asarray(point) - self.low) / self.cell).astype(int)
        return tuple(np.clip(cell, 0, np.array(self.full.shape) - 1))

    def at(self, cells):
        return (np.asarray(cells) + 0.5) * self.cell + self.low

    def detour(self, start, points):
        """How much longer the way to each point is through the body than through the air."""
        distance = np.full(self.full.shape, np.inf)
        here = np.zeros(self.full.shape, bool)
        here[self.cellof(start)] = True
        gone, straight = 0.0, True
        while here.any():
            distance[here & np.isinf(distance)] = gone * self.cell
            more = grow(here) if straight else grow(grow(here))
            gone += 1 if straight else 1.5
            straight = not straight
            here = more & self.full & np.isinf(distance)
        out = []
        for point in points:
            x, y, z = self.cellof(point)
            around = distance[max(x - 1, 0) : x + 2, max(y - 1, 0) : y + 2, max(z - 1, 0) : z + 2]
            out.append(around.min() - math.dist(start, point))
        return np.array(out)

    def path(self, start, goal):
        """The way from start to goal along the middle of the body."""
        full, depth = self.full, self.depth
        best, back, todo = {start: 0.0}, {}, [(0.0, start)]
        near = [d for d in itertools.product((-1, 0, 1), repeat=3) if any(d)]
        while todo:
            cost, c = heapq.heappop(todo)
            if c == goal:
                break
            if cost > best[c]:
                continue
            for d in near:
                n = (c[0] + d[0], c[1] + d[1], c[2] + d[2])
                if not full[n]:
                    continue
                new = cost + math.sqrt(d[0] ** 2 + d[1] ** 2 + d[2] ** 2) / depth[n] ** 2
                if new < best.get(n, math.inf):
                    best[n], back[n] = new, c
                    heapq.heappush(todo, (new, n))
        if goal not in back:
            return None
        way = [goal]
        while way[-1] != start:
            way.append(back[way[-1]])
        way = self.at(way[::-1])
        for _ in range(4):
            way[1:-1] = (way[:-2] + way[1:-1] + way[2:]) / 3
        return way


def along(way, share):
    step = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(way, axis=0), axis=1))])
    return np.array([np.interp(share * step[-1], step, way[:, i]) for i in range(3)])


def find_joints(solid, given):
    """Every joint as a point, for a character of height 1 that stands at z 0 and faces -y.

    The ones given stay as they are, and the rest follow them: a neck sits above the shoulders."""
    full, cell, low = solid.full, solid.cell, solid.low
    zs = low[2] + (np.arange(full.shape[2]) + 0.5) * cell
    xs = low[0] + (np.arange(full.shape[0]) + 0.5) * cell
    notes = []

    def slab(z0, z1, sign=0):
        """The filled points between two heights, on one side of the body or on both."""
        p = solid.at(np.argwhere(full & ((zs >= z0) & (zs < z1))[None, None]))
        return p[(p[:, 0] - mid) * sign > 0] if sign else p

    feet = slab(0.02, 0.08)
    split = np.median(feet[:, 0])
    mid = sum(np.median(feet[:, 0][half]) for half in (feet[:, 0] > split, feet[:, 0] < split)) / 2
    front = full.any(1)
    centre = np.abs(xs - mid) < 0.012
    closed = front[centre].mean(0) > 0.6
    hollow = np.nonzero(~closed & (zs > 0.08) & (zs < 0.6))[0]
    crotch = zs[hollow.max()] + cell if len(hollow) else 0
    legs_z = crotch

    def width(z):
        """How wide the body is at a height, from its middle out to the first air."""
        row = front[:, int(np.clip((z - low[2]) / cell, 0, len(zs) - 1))]
        sides = [row[xs >= mid], row[xs < mid][::-1]]
        out = 0
        for side in sides:
            start = int(np.argmax(side))
            out += start + int(np.argmin(np.append(side[start:], False)))
        return out

    # Legs widen gently into hips. A hem stands out past them.
    hem = 0 < crotch < 0.56 and width(crotch + 0.02) > 1.25 * width(crotch - 0.05)
    hidden = hem or not 0.33 < crotch < 0.56
    if hidden:
        notes.append("the legs are hidden or stand together, so the hips are a guess")
    J = {n: np.array(at, float) for n, at in given.items()}

    def find_arms():
        """Puts the joints of both arms in J: how high the shoulders are and how far out."""
        ways, pits = {}, {}
        for s, sign in SIGNS:
            side = full & ((xs - mid) * sign > 0)[:, None, None] & (zs > 0.25)[None, None]
            side = np.argwhere(side)
            out = (xs[side[:, 0]] - mid) * sign
            tip = side[out > out.max() - 0.012]
            tip = tip[np.argmax(solid.depth[tuple(tip.T)])]
            chest = full & centre[:, None, None] & ((zs > 0.6) & (zs < 0.75))[None, None]
            chest = np.argwhere(chest)
            chest = chest[np.argmax(solid.depth[tuple(chest.T)])]
            way = solid.path(tuple(int(v) for v in tip), tuple(int(v) for v in chest))
            if way is None:
                fail("an arm is not joined to the body; give a character in one piece")
            ways[s] = way
            # Walking in from the hand, the armpit is the last place with air under the arm.
            pit = None
            for p in way[(way[:, 0] - mid) * sign > 0.045]:
                i, _, k = solid.cellof(p)
                column = front[i, : k + 1][::-1]
                gap = np.nonzero(~column)[0]
                if len(gap) and not column[gap[0] : gap[0] + 3].any() and gap[0] * cell < 0.14:
                    pit = (p[0] - mid) * sign
            pits[s] = pit
        found = [p for p in pits.values() if p]
        if not found:
            fail(
                "the arms touch the body all the way down; stand the character in an A-pose or a "
                "T-pose, or give the arm joints"
            )
        pit = float(np.clip(min(found), 0.05, 0.22))
        arms = []
        for s, sign in SIGNS:
            bare = ways[s][(ways[s][:, 0] - mid) * sign > pit]
            arms.append(np.linalg.norm(bare[0] - bare[-1]) if len(bare) else 0)
        # Under a cape or a wide sleeve the air starts far out, and the arm looks like a stub.
        draped = pit > 0.14 and np.mean(arms) < 0.25
        outer, pit = pit, 0.62 * pit if draped else pit
        for s, sign in SIGNS:
            way = ways[s]
            if draped:
                top = front[np.abs((xs - mid) * sign - pit) < 0.015].any(0) & (zs > 0.6)
                air = np.nonzero(~top & (zs > 0.62))[0]
                J[s + "Arm"] = np.array([mid + sign * pit, way[-1][1], zs[air[0]] - 0.045])
                ways[s] = np.concatenate([way[(way[:, 0] - mid) * sign > outer], [J[s + "Arm"]]])
                continue
            out = (way[:, 0] - mid) * sign
            inner = np.nonzero(out > pit)[0]
            last = inner[-1] if len(inner) else len(way) // 2
            way = way[: last + 1]
            shoulder = way[-1].copy()
            # The way sinks towards the chest near the body: keep the height the upper arm aims at.
            upper = along(way, 0.72)
            lower = along(way, 0.55)
            if abs(upper[0] - lower[0]) > 1e-4:
                slope = (upper - lower) / (upper[0] - lower[0])
                aim = upper + slope * (shoulder[0] - upper[0])
                # A steep arm points far over the shoulder: stop at the first air above it.
                column = front[np.abs((xs - mid) * sign - pit) < 0.015].any(0) & (zs > upper[2])
                air = np.nonzero(~column & (zs > upper[2]))[0]
                shoulder[1:] = aim[1:]
                shoulder[2] = min(aim[2], zs[air[0]] - 0.03) if len(air) else aim[2]
            ways[s] = np.concatenate([way[way[:, 0] * sign > upper[0] * sign], [upper, shoulder]])
            J[s + "Arm"] = shoulder
        # Half an arm under the top of the shoulder, on the barer side: past a rope or a pauldron.
        tops, thick = [], []
        for s, sign in SIGNS:
            i = np.abs((xs - mid) * sign - pit) < 0.015
            k = np.nonzero(front[i].any(0) & (zs < J[s + "Arm"][2] + 0.12))[0]
            # Stop at the first air above the joint: hair and hats hang over the shoulder.
            k = k[k >= solid.cellof(J[s + "Arm"])[2]]
            gap = np.nonzero(np.diff(k) > 1)[0]
            edge = k[gap[:1]] if len(gap) else k[-1:]
            tops.append(zs[edge[0]] if len(edge) else J[s + "Arm"][2])
            thick.append(solid.depth[solid.cellof(along(ways[s], 0.72))] * cell)
        pointed = np.mean([J[s + "Arm"][2] for s in SIDES])
        height = max(pointed, min(tops) - np.clip(min(thick), 0.025, 0.05))
        height = pointed if draped else height
        for s, sign in SIGNS:
            J[s + "Arm"][2] = height
            ways[s][-1] = J[s + "Arm"]
            back = ways[s][::-1]
            J[s + "ForeArm"] = elbow = along(back, 0.42)
            # An arm stuck to a round belly bends near its outer side, not on the way through it.
            edge, stuck = across(solid, elbow, mid, sign)
            thick = min(across(solid, along(back, share), mid, sign)[1] for share in SHARES)
            inside = edge - 0.55 * thick - (elbow[0] - mid) * sign
            if np.isinf(stuck) and 0.02 < inside < 0.06:
                elbow[0] += sign * inside
            J[s + "Hand"] = along(back, 0.75)
            J[s + "HandEnd"] = back[-1]
        return height, pit

    # Arms first: they say where the shoulders are, whatever the hat.
    if not all(s + n in J for s in SIDES for n in ARM):
        height, pit = find_arms()
        J |= {n: np.array(at, float) for n, at in given.items()}
    if any(s + "Arm" in given for s in SIDES):
        height = np.mean([J[s + "Arm"][2] for s in SIDES])
        pit = np.mean([abs(J[s + "Arm"][0] - mid) for s in SIDES])
    hip = 0.61 * height if hidden else max(crotch + 0.05, 0.6 * height)

    def leg(z, sign):
        """The middle of one leg at a height."""
        c = slab(z - 0.012, z + 0.012, sign)
        w = solid.depth[tuple(((c - low) / cell).astype(int).T)] ** 2
        inner = w >= w.max() * 0.3
        return np.average(c[inner], axis=0, weights=w[inner])

    for s, sign in SIGNS:
        ankle = leg(0.085, sign)
        sole = slab(0, 0.045, sign)
        toe, heel = sole[:, 1].min(), sole[:, 1].max()
        foot = sole[sole[:, 1] < toe + 0.35 * (heel - toe)]
        ankle[1] = min(ankle[1], heel - 0.25 * (heel - toe))
        J[s + "Foot"] = np.array([ankle[0], ankle[1], 0.075])
        J[s + "ToeBase"] = np.array([foot[:, 0].mean(), toe + 0.33 * (heel - toe), 0.022])
        J[s + "ToeEnd"] = np.array([foot[:, 0].mean(), toe, 0.022])
        open_z = min(legs_z if legs_z > 0.1 else hip, hip) - 0.05
        top = leg(max(open_z, 0.2), sign)
        rise = (hip - max(open_z, 0.2)) / max(open_z - 0.085, 0.05)
        x = top[0] + (top[0] - ankle[0]) * rise * 0.6
        x = mid + sign * max((x - mid) * sign, 0.45 * pit, 0.42 * (ankle[0] - mid) * sign)
        J[s + "UpLeg"] = np.array([x, top[1], hip])
        knee_z = 0.075 + (hip - 0.075) * 0.5
        knee = leg(knee_z, sign) if knee_z < open_z + 0.04 else (J[s + "UpLeg"] + J[s + "Foot"]) / 2
        J[s + "Leg"] = np.array([knee[0], knee[1], knee_z])
    J |= {n: np.array(at, float) for n, at in given.items()}
    hips = (J["LeftUpLeg"] + J["RightUpLeg"]) / 2
    shoulders = (J["LeftArm"] + J["RightArm"]) / 2
    neck_z = height + 0.035
    base = np.array([mid, hips[1], hips[2] + 0.02])
    up = np.array([0, shoulders[1] - hips[1], neck_z - base[2]])
    for n, share in zip(CENTRE, (0, 0.22, 0.44, 0.7, 1), strict=False):
        J[n] = base + up * share
    top = zs[np.nonzero(front[np.abs(xs - mid) < 0.05].any(0))[0].max()]
    J["Head"] = J["neck"] + [0, -0.008, min(0.05, 0.25 * (top - neck_z))]
    skull = full & (np.abs(xs - mid) < 0.05)[:, None, None] & (zs > neck_z + 0.05)[None, None]
    skull = np.argwhere(skull)
    if len(skull):
        deep = solid.depth[tuple(skull.T)]
        J["Head"][1] = (J["Head"][1] + solid.at(skull[deep >= deep.max() - 1])[:, 1].mean()) / 2
    J["HeadEnd"] = np.array([mid, J["Head"][1], top])
    for s in SIDES:
        J[s + "Shoulder"] = np.array(
            [mid + 0.25 * (J[s + "Arm"][0] - mid), shoulders[1], J[s + "Arm"][2] + 0.005]
        )
    return J | {n: np.array(at, float) for n, at in given.items()}, notes


def facing(tri):
    """Turns about z that make the character face -y: across the arms, then towards the toes.

    A robe or a cape can trail behind the heels like toes, so only clear feet go against the way
    generators deliver models: facing -y, or +x."""
    p = tri.reshape(-1, 3)
    span = p.max(0) - p.min(0)
    turn = 0 if span[0] >= span[1] else 90
    a = math.radians(turn)
    y = p[:, 0] * math.sin(a) + p[:, 1] * math.cos(a)
    z = (p[:, 2] - p[:, 2].min()) / span[2]
    # Where edges cross the shin's height: a boxy leg has no corners there.
    ys, zs = y.reshape(-1, 3), z.reshape(-1, 3) - 0.15
    yn, zn = np.roll(ys, 1, 1), np.roll(zs, 1, 1)
    cut = zs * zn < 0
    shin = np.median((ys[cut] * zn[cut] - yn[cut] * zs[cut]) / (zn[cut] - zs[cut]))
    sole = y[z < 0.04]
    ahead = (shin - sole.min()) / max(np.ptp(sole), 1e-6)
    return turn + 180 * bool(ahead < (0.65 if turn else 0.35))


def skeleton(J):
    data = bpy.data.armatures.new("Armature")
    rig = bpy.data.objects.new("Armature", data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    ends = ["Arm", "ForeArm", "Hand", "HandEnd", "Leg", "Foot", "ToeBase", "ToeEnd"]
    tails = dict(zip(CENTRE, [*CENTRE[1:], "HeadEnd"], strict=True))
    for s in SIDES:
        tails |= {s + a: s + b for a, b in zip(LIMBS, ends, strict=True)}
    for n in NAMES:
        b = data.edit_bones.new(n)
        b.head, b.tail = Vector(J[n]), Vector(J[tails[n]])
        if n in PARENT:
            b.parent = data.edit_bones[PARENT[n]]
            b.use_connect = False
        b.align_roll(
            Vector((0, -1, 0)) if abs(b.vector.normalized().y) < 0.8 else Vector((0, 0, 1))
        )
    bpy.ops.object.mode_set(mode="OBJECT")
    return rig


def proxy_of(solid):
    """A closed skin around the voxels. Bone heat needs one, and generated meshes have holes."""
    full = solid.full
    quads = {
        (0, 1): [(1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)],
        (0, -1): [(0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)],
        (1, 1): [(0, 1, 0), (0, 1, 1), (1, 1, 1), (1, 1, 0)],
        (1, -1): [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)],
        (2, 1): [(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)],
        (2, -1): [(0, 0, 0), (0, 1, 0), (1, 1, 0), (1, 0, 0)],
    }
    all_corners = []
    for (axis, way), corners in quads.items():
        cells = np.argwhere(full & ~np.roll(full, -way, axis))
        all_corners.append(cells[:, None] + np.array(corners)[None])
    corners = np.concatenate(all_corners)
    flat, index = np.unique(corners.reshape(-1, 3), axis=0, return_inverse=True)
    mesh = bpy.data.meshes.new("proxy")
    mesh.from_pydata(flat * solid.cell + solid.low, [], index.reshape(-1, 4).tolist())
    o = bpy.data.objects.new("proxy", mesh)
    bpy.context.scene.collection.objects.link(o)
    smooth = o.modifiers.new("s", "SMOOTH")
    smooth.iterations, smooth.factor = 4, 0.5
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier="s")
    return o


def heat(rig, proxy):
    bpy.ops.object.select_all(action="DESELECT")
    proxy.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    at = {g.index: NAMES.index(g.name) for g in proxy.vertex_groups if g.name in NAMES}
    share = np.zeros((len(proxy.data.vertices), len(NAMES)))
    for v in proxy.data.vertices:
        for g in v.groups:
            if g.group in at:
                share[v.index, at[g.group]] = g.weight
    return share


def cover(surface, tall, point, loose):
    """What lies furthest in front of a point and behind it: a skirt, when one covers the leg."""
    spots = []
    for way in (Vector((0, -1, 0)), Vector((0, 1, 0))):
        spot, left = point, 0.16 * tall
        while left > 0:
            hit, _, _, gone = surface.ray_cast(spot + way * 1e-3 * tall, way, left)
            if hit is None or loose(hit):
                break
            spot = hit
            left -= gone + 1e-3 * tall
        spots.append(spot)
    return spots


def bind(rig, objects, proxy, share, cape, J):
    tree = KDTree(len(proxy.data.vertices))
    good = share.sum(1) > 0.01
    if good.mean() < 0.5:
        fail("could not work out which bone moves which part")
    for v in proxy.data.vertices:
        if good[v.index]:
            tree.insert(v.co, v.index)
    tree.balance()

    out = [v.normal.copy() for v in proxy.data.vertices]

    def nearest(point, normal=None):
        """The weights around a point. What faces it from across a gap is another limb."""
        found = tree.find_n(point, 24 if normal else 6)
        if normal:
            near = [hit for hit in found if hit[2] < found[0][2] + 0.015]
            found = [hit for hit in near if out[hit[1]].dot(normal) > -0.2] or found
        row = np.zeros(len(NAMES))
        for _, i, d in found[:6]:
            row += share[i] / (d + 1e-3)
        return row / max(row.sum(), 1e-9)

    faces = triangles(objects)
    surface = BVHTree.FromPolygons(
        [tuple(p) for p in faces.reshape(-1, 3)],
        [(i, i + 1, i + 2) for i in range(0, 3 * len(faces), 3)],
    )
    tall = J["neck"][2]
    low, high = J["LeftFoot"][2], J["Hips"][2]
    arms = [i for i, n in enumerate(NAMES) if "Arm" in n or "Hand" in n]
    for o in objects:
        w = np.zeros((len(o.data.vertices), len(NAMES)))
        for v in o.data.vertices:
            point = o.matrix_world @ v.co
            w[v.index] = nearest(point, v.normal)
            if low < point.z < high:
                front, back = cover(surface, tall, point, lambda at: cape[tree.find(at)[1]])
                deep = (back - front).length
                if deep > 1e-3 * tall:
                    ahead = (back - point).length / deep
                    row = nearest(front) * ahead + nearest(back) * (1 - ahead)
                    if row[arms].sum() < 0.1:
                        w[v.index] = row
        yield o, w


def store(rig, o, w, names):
    w = np.where(w < np.sort(w, 1)[:, [-4]], 0, w)
    w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    o.vertex_groups.clear()
    for j, n in enumerate(names):
        g = o.vertex_groups.new(name=n)
        for i in np.nonzero(w[:, j] > 0.004)[0]:
            g.add([int(i)], float(w[i, j]), "REPLACE")
    m = o.modifiers.new("Armature", "ARMATURE")
    m.object = rig
    world = o.matrix_world.copy()
    o.parent = rig
    o.matrix_world = world


def backpack(solid, J):
    """The boxes around a pack or tank, if any. Its bottom is a step in the outline of the back."""
    full, cell, low = solid.full, solid.cell, solid.low
    xs, ys, zs = (low[i] + (np.arange(full.shape[i]) + 0.5) * cell for i in range(3))
    mid = J["Hips"][0]
    core = full[np.abs(xs - mid) < 0.04].mean(0) > 0.5
    heights = np.arange(J["Hips"][2], min(J["neck"][2] + 0.12, zs[-1]), 0.015)
    back = []
    for z in heights:
        row = np.nonzero(core[:, int((z - low[2]) / cell)])[0]
        back.append(ys[row[-1]] if len(row) else -1)
    back = np.array(back)
    for i in range(2, len(heights)):
        under, step = back[i - 2], back[i] - back[i - 2]
        if heights[i] > J["Spine01"][2] + 0.02 or step < 0.035 or under < J["Spine"][1]:
            continue
        ends = np.nonzero(back[i:] < under + 0.6 * step)[0]
        top = heights[i + ends[0]] if len(ends) else heights[-1]
        if top - heights[i] >= 0.15:
            bottom = heights[i] - 0.025
            valve = hanging(solid, mid, bottom)
            pack = (mid - 0.3, under + 0.015, bottom), (mid + 0.3, 9, top + 0.01)
            return [pack, *valve]
    return []


def hanging(solid, mid, bottom):
    """The box around a valve or strap end: narrow, under the pack, further out than the body.

    Its soft edge is thin, so the coat right behind it stays with the hips."""
    full, cell, low = solid.full, solid.cell, solid.low
    xs, ys = (low[i] + (np.arange(full.shape[i]) + 0.5) * cell for i in range(2))
    aside = np.abs(xs - mid)

    def furthest(columns, z):
        rows = np.nonzero(full[columns, :, int((z - low[2]) / cell)].any(0))[0]
        return ys[rows[-1]] if len(rows) else -1

    beside, end = [], bottom
    while bottom - end < 0.15:
        body = furthest((aside > 0.04) & (aside < 0.07), end)
        if furthest(aside < 0.02, end) - body < 0.012:
            break
        beside.append(body)
        end -= cell
    if not beside:
        return []
    return [((mid - 0.035, max(beside) + 0.01, end + cell), (mid + 0.035, 9, bottom), 0.008)]


def ease(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def beside(solid, points, shoulder, elbow, wrist):
    """How each point lies from the nearest bone of an arm, how thick the arm is, and whether the
    point is beside the arm rather than in its armpit."""
    girth = []
    for t in (0.5, 0.7, 0.9):
        x, y, z = solid.cellof(shoulder + (elbow - shoulder) * t)
        # A joint placed by hand can sit off the middle of the arm.
        girth.append(solid.depth[x - 3 : x + 4, y - 3 : y + 4, z].max() * solid.cell)
    offs, ways = [], []
    for a, b in ((shoulder, elbow), (elbow, wrist)):
        ways.append((points - a) @ (b - a) / ((b - a) @ (b - a)))
        offs.append(points - a - np.clip(ways[-1], 0, 1)[:, None] * (b - a))
    lower = np.linalg.norm(offs[1], axis=1) < np.linalg.norm(offs[0], axis=1)
    down = np.where(lower, 1, ease((ways[0] - 0.15) / 0.3))
    return np.where(lower[:, None], offs[1], offs[0]), np.clip(np.median(girth), 0.015, 0.05), down


def welded(o):
    """Which spot each vertex sits at, for a seam in the texture splits them, and the edges
    between those spots, each once in either direction."""
    mesh = o.data
    spots = np.round(np.array([v.co for v in mesh.vertices]).reshape(-1, 3), 5)
    _, spot = np.unique(spots, axis=0, return_inverse=True)
    spot = spot.ravel()
    edges = np.array([e.vertices[:] for e in mesh.edges], int).reshape(-1, 2)
    edges = np.unique(np.sort(spot[edges], 1), axis=0)
    edges = np.concatenate([edges, edges[:, ::-1]])
    return spot, edges[edges[:, 0] != edges[:, 1]]


def pieces(o):
    """The vertices of each connected piece of a mesh, the largest first."""
    spot, edges = welded(o)
    label = np.arange(len(spot))
    while True:
        lower = label.copy()
        np.minimum.at(lower, edges[:, 0], label[edges[:, 1]])
        lower = lower[lower]
        if (lower == label).all():
            break
        label = lower
    label = label[spot]
    return sorted((np.nonzero(label == n)[0] for n in np.unique(label)), key=len, reverse=True)


def mend(o, w):
    """Gives points that left their neighbours for an arm beside them, or for the body beside an
    arm, the weights of those neighbours: one such point pulls a spike out of the skin."""
    spot, edges = welded(o)
    count = spot.max() + 1
    here = np.zeros((count, w.shape[1]))
    here[spot] = w
    near = np.maximum(np.bincount(edges[:, 0], minlength=count), 1)[:, None]
    limbs = [
        [i for i, n in enumerate(NAMES) if n.startswith(s) and n[len(s) :] in ARM] for s in SIDES
    ]
    for _ in range(3):
        around = np.zeros_like(here)
        np.add.at(around, edges[:, 0], here[edges[:, 1]])
        around /= near
        for limb in limbs:
            torn = np.abs(here[:, limb].sum(1) - around[:, limb].sum(1)) > 0.3
            here[torn] = around[torn]
    w[:] = here[spot]


def tidy(share, points, J, solid):
    """Takes arms off the belly and legs off the belt, and gives each half of a skirt its leg."""
    share = share / np.maximum(share.sum(1, keepdims=True), 1e-9)
    column = {n: i for i, n in enumerate(NAMES)}
    trunk = [column[n] for n in ("Hips", "Spine", "Spine01", "Spine02")]
    heights = [J["Hips"][2], J["Spine"][2], J["Spine01"][2], J["Spine02"][2]]
    level = np.clip(np.interp(points[:, 2], heights, range(4)), 0, 3)
    stay = np.maximum(1 - np.abs(level[:, None] - np.arange(4)), 0)

    def give_up(names, keep):
        columns = [column[n] for n in names]
        freed = (share[:, columns] * (1 - keep[:, None])).sum(1)
        share[:, columns] *= keep[:, None]
        share[:, trunk] += stay * freed[:, None]

    for s, sign in SIGNS:
        away = solid.detour(J[s + "ForeArm"], points)
        wrist, tip = J[s + "Hand"], J[s + "HandEnd"]
        away[np.isinf(away) | ((points - wrist) @ (tip - J[s + "ForeArm"]) > 0)] = 0
        arm = [s + "Arm", s + "ForeArm", s + "Hand"]
        give_up(arm, 1 - ease((away - 0.05) / 0.07))
        # A robe joins both sleeves behind the back: its middle stays with the back.
        out = (points[:, 0] - J["Hips"][0]) * sign / abs(J[arm[0]][0] - J["Hips"][0])
        under = ease((J[arm[0]][2] - points[:, 2]) / 0.05)
        give_up(arm, 1 - under * (1 - ease((out - 0.6) / 0.7)))
        above = points[:, 2] - J[s + "UpLeg"][2]
        give_up([s + "UpLeg", s + "Leg"], 1 - ease((above + 0.03) / 0.07))
        shin, foot = column[s + "Leg"], column[s + "Foot"]
        flat = share[:, shin] * (1 - ease((points[:, 2] - 0.02) / 0.06))
        share[:, shin] -= flat
        share[:, foot] += flat
    for part in ("UpLeg", "Leg"):
        a, b = column["Left" + part], column["Right" + part]
        both = share[:, a] + share[:, b]
        more = share[:, a] ** 4 / np.maximum(share[:, a] ** 4 + share[:, b] ** 4, 1e-12)
        share[:, a], share[:, b] = both * more, both * (1 - more)
    return share


def drape(share, points, J):
    """Lets a cape bend with the back as it hangs, and its hem trail the legs.

    Bone heat pins all of a cape to the shoulders, where it is sewn on."""
    column = {n: i for i, n in enumerate(NAMES)}
    share = share.copy()
    freed = np.zeros(len(points))
    # No part of the back carries what hangs more than one joint under it.
    under = {"Spine": J["Hips"][2] - 0.05, "Spine01": J["Spine"][2]}
    for n in ("LeftShoulder", "RightShoulder", "neck", "Head", "Spine02", "Spine01", "Spine"):
        low = ease((under.get(n, J["Spine01"][2]) + 0.03 - points[:, 2]) / 0.1)
        freed += share[:, column[n]] * low
        share[:, column[n]] *= 1 - low
    trunk = ("Hips", "Spine", "Spine01")
    level = np.clip(np.interp(points[:, 2], [J[n][2] for n in trunk], range(3)), 0, 2)
    swing = 0.6 * ease((J["Hips"][2] - points[:, 2]) / 0.25)
    left = ease(0.5 + (points[:, 0] - J["Hips"][0]) / 0.24)
    for i, n in enumerate(trunk):
        share[:, column[n]] += freed * np.maximum(1 - np.abs(level - i), 0) * (1 - swing)
    shin = ease((J["LeftLeg"][2] + 0.08 - points[:, 2]) / 0.16)
    for part, along_leg in (("UpLeg", 1 - shin), ("Leg", shin)):
        share[:, column["Left" + part]] += freed * swing * along_leg * left
        share[:, column["Right" + part]] += freed * swing * along_leg * (1 - left)
    return share, freed > 0.5


def loose_cloth(share, points, solid, J):
    """Skirts, coats and loincloths: whatever is thin around the legs. They may sink into the
    ground when the body kneels, so they must not hold it up. Around the seat they do."""
    legs = [NAMES.index(n) for n in ("Hips", *(s + p for s in SIDES for p in ("UpLeg", "Leg")))]
    thick = solid.depth >= CLOTH
    for _ in range(CLOTH + 1):
        thick = grow(thick)
    thin = ~np.array([thick[solid.cellof(p)] for p in points])
    return np.isin(share.argmax(1), legs) & thin & (points[:, 2] < J["LeftUpLeg"][2] - 0.05)


def outer_walls(proxy, share, skin, cape):
    """The body as a hand meets it, clothes included: no lining of a skirt, no leg under it."""
    belongs = share.argmax(1)
    arms = np.isin(belongs, [i for i, n in enumerate(NAMES) if n.endswith(ARM)])
    faces = [tuple(f.vertices) for f in proxy.data.polygons if not arms[list(f.vertices)].any()]
    surface = BVHTree.FromPolygons(skin.tolist(), faces)
    mine = np.nonzero(np.isin(belongs, [NAMES.index(n) for n in BODY]) & ~cape)[0]
    mine = mine[np.linspace(0, len(mine) - 1, min(len(mine), 12000)).astype(int)]
    normals = np.array([v.normal for v in proxy.data.vertices])
    keep = []
    for i in mine:
        way = Vector((normals[i][0], normals[i][1], 0))
        if way.length > 0.3:
            start = Vector(skin[i]) + way.normalized() * 0.006
            if surface.ray_cast(start, way)[0] is None:
                keep.append(i)
    return skin[keep], normals[keep], belongs[keep]


def stiffen(share, points, blocks):
    """Parts that must not bend, such as a backpack or a pouch, follow one bone, or a fixed mix."""
    for bone, a, b, *soft in blocks:
        parts = {bone: 1} if isinstance(bone, str) else bone
        for name in parts:
            if name not in NAMES:
                fail(f"no bone is called {name}; the bones are {', '.join(NAMES)}")
        a, b = np.minimum(a, b), np.maximum(a, b)
        off = np.maximum(np.maximum(a - points, points - b), 0).max(1)
        hold = np.clip(1 - off / (soft[0] if soft else 0.025), 0, 1)[:, None]
        one = np.zeros(len(NAMES))
        for name, part in parts.items():
            one[NAMES.index(name)] = part
        share = share / np.maximum(share.sum(1, keepdims=True), 1e-9) * (1 - hold) + one * hold
    return share


class Parts:
    """The separate parts a model was built from, each named for the bones that may move it:
    `pauldron@LeftArm` is stiff, `sleeve@LeftArm,LeftForeArm` bends between those two."""

    def __init__(self, objects, to):
        self.rules, self.joints = [None], {}
        points, faces, self.owner = [], [], []
        for o in objects:
            name = re.sub(r"\.\d+$", "", o.name)
            place = to @ o.matrix_world
            if o.type == "EMPTY" and name.startswith("joint "):
                self.joints[name[6:]] = list(place.translation)
            if o.type != "MESH":
                continue
            rule = 0
            if "@" in name:
                bones = [bone.strip() for bone in name.split("@", 1)[1].split(",")]
                lost = [bone for bone in bones if bone not in NAMES]
                if lost:
                    fail(f"part {name} follows {lost[0]}, but the bones are {', '.join(NAMES)}")
                self.rules.append([NAMES.index(bone) for bone in bones])
                rule = len(self.rules) - 1
            first = len(points)
            points += [place @ v.co for v in o.data.vertices]
            faces += [[first + i for i in f.vertices] for f in o.data.polygons]
            self.owner += [rule] * len(o.data.polygons)
        self.tree = BVHTree.FromPolygons(points, faces)
        self.low = {}
        for face, rule in zip(faces, self.owner, strict=True):
            self.low[rule] = min([self.low.get(rule, 1), *(points[i].z for i in face)])
        self.trees = {
            rule: BVHTree.FromPolygons(
                points, [f for f, r in zip(faces, self.owner, strict=True) if r == rule]
            )
            for rule in {*self.owner}
        }

    @staticmethod
    def told(objects):
        """Whether any part says which bones move it, or any joint was marked."""
        return any("@" in o.name or o.name.startswith("joint ") for o in objects)

    @staticmethod
    def turn(objects):
        """Turns about z, in quarters, that bring the character's own left to +x, by what the parts
        and the joints call left and right. None when they name no sides."""
        sides = {s: [] for s in SIDES}
        for o in objects:
            name = re.sub(r"\.\d+$", "", o.name)
            if o.type == "EMPTY" and name.startswith("joint "):
                bones, at = [name[6:]], o.matrix_world.translation
            elif o.type == "MESH" and "@" in name and len(o.data.vertices):
                bones = [bone.strip() for bone in name.split("@", 1)[1].split(",")]
                ends = np.array([o.matrix_world @ Vector(corner) for corner in o.bound_box])
                at = Vector(ends.mean(0))
            else:
                continue
            for s in SIDES:
                if all(bone.startswith(s) for bone in bones):
                    sides[s].append(at)
        if not all(sides.values()):
            return None
        left, right = (np.mean([tuple(at) for at in sides[s]], axis=0) for s in SIDES)
        return round(-math.degrees(math.atan2(*(left - right)[1::-1])) / 90) % 4 * 90

    def arms(self):
        """Whether both arms are parts of their own, and not one skin with the body."""
        named = [{NAMES[bone] for bone in rule} for rule in self.rules if rule]
        for s in SIDES:
            limb = {s + n for n in ("Shoulder", *ARM)}
            own = [bones for bones in named if bones & limb]
            if not all(bones <= limb for bones in own):
                return False
            if not {s + "Arm", s + "ForeArm"} <= set().union(*own):
                return False
        return 0 not in self.owner

    def rows(self, points, o=None):
        """Which rule holds for the part nearest to each point. Where a sleeve sinks into a jacket
        the nearest may be the other one, so a piece of `o` that lies on one part all over is
        that part."""
        rows = np.array([self.owner[self.tree.find_nearest(p)[2]] for p in points])
        for piece in pieces(o) if o else ():
            rules, counts = np.unique(rows[piece], return_counts=True)
            rule = rules[counts.argmax()]
            others = piece[rows[piece] != rule]
            if all(self.trees[rule].find_nearest(points[i], ON_IT)[0] for i in others):
                rows[piece] = rule
        return rows

    def hands(self, skins):
        """Which points lie on a hand, where the parts tell it from the sleeve around it."""
        rows = [self.rows(np.array([v.co for v in o.data.vertices]), o) for o in skins]
        rows, out = np.concatenate(rows), {}
        for s in SIDES:
            hand = NAMES.index(s + "Hand")
            own = [i for i, rule in enumerate(self.rules) if rule and hand in rule]
            if own:
                out[s] = np.isin(rows, own)
        return out

    def part_arms(self, o, w, points, J, solid):
        """Parts an arm from the body where one skin covers both and they almost touch.

        What faces away from the bones of the arm is the arm; what faces them is the body."""
        rows = self.rows(points, o)
        trunk = [NAMES.index(n) for n in TRUNK]
        both = [
            i
            for i, rule in enumerate(self.rules)
            if rule and {*rule} & {*trunk} and any("Arm" in NAMES[bone] for bone in rule)
        ]
        mine = np.isin(rows, both)
        if not mine.any():
            return
        normals = np.array([v.normal for v in o.data.vertices])
        level = np.interp(points[:, 2], [J[n][2] for n in TRUNK], range(len(TRUNK)))
        stay = np.maximum(1 - np.abs(level[:, None] - np.arange(len(TRUNK))), 0)
        for s in SIDES:
            arm = [NAMES.index(s + n) for n in ("Shoulder", *ARM[:3])]
            off, girth, along_arm = beside(solid, points, *(J[s + n] for n in ARM[:3]))
            far = np.linalg.norm(off, axis=1)
            out = (off * normals).sum(1) / np.maximum(far, 1e-9)
            low = mine * along_arm
            freed = low * ease((-out - 0.1) / 0.3)
            w[:, trunk] += stay * (w[:, arm].sum(1) * freed)[:, None]
            w[:, arm] *= 1 - freed[:, None]
            kept = low * ease((out - 0.1) / 0.3) * (1 - ease((far / girth - 1.2) / 0.5))
            kept *= w[:, arm].sum(1) > 0.1
            w[:, trunk] *= 1 - kept[:, None]
        w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
        spread_out = w.copy()
        mend(o, spread_out)
        w[mine] = spread_out[mine]

    @staticmethod
    def evenly(points, bones, J):
        """Weights that pass smoothly between bones: by height up the trunk, else by nearness."""
        if set(bones) <= {*TRUNK}:
            order = sorted(bones, key=TRUNK.index)
            level = np.interp(points[:, 2], [J[n][2] for n in order], range(len(order)))
            place = [order.index(n) for n in bones]
            return np.maximum(1 - np.abs(level[:, None] - place), 0)
        gaps = np.linalg.norm(points[:, None] - np.array([J[n] for n in bones]), axis=-1)
        near = 1 / np.maximum(gaps, 1e-3) ** 4
        return near / near.sum(1, keepdims=True)

    def hold(self, w, points, J, o=None):
        """Weights that keep each point on the bones its part names."""
        rows = self.rows(points, o)
        for rule in np.unique(rows):
            if not self.rules[rule]:
                continue
            mine, bones = rows == rule, self.rules[rule]
            kept = np.zeros_like(w[mine])
            kept[:, bones] = w[mine][:, bones]
            left = kept.sum(1, keepdims=True)
            # Where its own bones have next to no say, the weights that are left are noise.
            own = np.zeros_like(kept)
            own[:, bones] = self.evenly(points[mine], [NAMES[bone] for bone in bones], J)
            sure = ease(left / 0.3)
            w[mine] = kept / np.maximum(left, 1e-9) * sure + own * (1 - sure)
        self.hang(w, points, rows, J)
        return w

    def hang(self, w, points, rows, J):
        """A skirt or an apron hangs from the belt. The further it stands off the thigh, the higher
        a raised thigh would throw it, so the hips hold as much of it as keeps it under the belt.
        What it covers of the legs goes the same way, or the thighs would come through."""
        named = [{NAMES[bone] for bone in rule or ()} for rule in self.rules]
        legs = {s + n for s in SIDES for n in ("UpLeg", "Leg")}
        skirts = [i for i, bones in enumerate(named) if {"Hips", *THIGHS} <= bones]
        skirts = [i for i in skirts if i in self.trees]
        under = [i for i, bones in enumerate(named) if bones and bones <= legs]
        hip, knee = Vector(J["LeftUpLeg"]), J["LeftLeg"][2]
        draped = [i for i in skirts if self.drapes(i, J)]
        for i in skirts:
            # A pocket or a trim goes with the cloth it is sewn to.
            own = points[rows == i]
            if i not in draped and draped and len(own):
                ends = [[self.trees[n].find_nearest(p, 0.02)[0] for n in draped] for p in own]
                draped += [i] * all(any(end) for end in ends)
        draped = np.isin(rows, draped)
        w[draped] = self.follow(points[draped], J)
        for i in np.nonzero(np.isin(rows, skirts + under))[0]:
            # Every layer goes by the outermost one in front of it, or they would cross.
            x, y, z = points[i]
            way = 1 if y > hip.y else -1
            hits = [self.trees[n].ray_cast((x, way, z), (0, -way, 0))[0] for n in skirts]
            # A ray at the very edge of the cloth may pass it by, and the belt is such an edge.
            own = y * way if rows[i] in skirts else -1
            outer = max((hit.y * way for hit in hits if hit), default=own)
            if outer < y * way - ON_IT:
                continue  # a leg below the hem or beside an apron
            out, down = max(outer - hip.y * way, 0), hip.z - z
            belt = max(out - 0.04, 0) / (out + max(down, 0) + 1e-6)
            belt += (1 - belt) * ease(-down / 0.03)
            belt *= ease((z - knee) / (hip.z - knee) * 2)
            w[i] *= 1 - belt
            w[i, NAMES.index("Hips")] += belt

    def drapes(self, rule, J):
        """Whether a part closes over the gap between the legs, as a skirt does and trousers
        don't."""
        hip, knee = J["LeftUpLeg"], J["LeftLeg"][2]
        low = self.low[rule] + 0.02
        level = max(low, knee)
        if level > (hip[2] + knee) / 2:
            return False
        middle = (J["Hips"][0], hip[1], level)
        return any(self.trees[rule].ray_cast(middle, (0, way, 0))[0] for way in (1, -1))

    @staticmethod
    def follow(points, J):
        """How a skirt goes with the legs: each side with its own thigh, and the back of it with
        the shin that kicks it. Bone heat can't tell, for the cloth stands off both legs."""
        out = np.zeros((len(points), len(NAMES)))
        x, y, z = points.T
        apart = [J["Left" + n][0] - J["Right" + n][0] for n in ("UpLeg", "Leg")]
        heights = [J["Left" + n][2] for n in ("UpLeg", "Leg")]
        apart = np.interp(z, heights[::-1], apart[::-1])
        left = ease(0.5 + (x - J["Hips"][0]) / np.maximum(1.5 * apart, 0.04))
        behind = ease((y - J["LeftLeg"][1]) / 0.06)
        shin = 0.7 * behind * ease((heights[1] + 0.03 - z) / 0.12)
        for s, side in (("Left", left), ("Right", 1 - left)):
            out[:, NAMES.index(s + "UpLeg")] = 0.7 * side * (1 - shin)
            out[:, NAMES.index(s + "Leg")] = 0.7 * side * shin
        out[:, NAMES.index("Hips")] = 0.3
        return out

    def tuck(self, skins, J):
        """Draws in what a skirt covers on every side, for a thigh as thick as the cloth comes
        through it with each step. What shows under the hem stays as it is."""
        named = [{NAMES[bone] for bone in rule or ()} for rule in self.rules]
        skirts = [i for i, bones in enumerate(named) if {"Hips", *THIGHS} <= bones]
        skirts = [i for i in skirts if i in self.trees]
        legs = {"Hips", *(s + n for s in SIDES for n in ("UpLeg", "Leg"))}
        # A belt goes with the hips alone: no leg comes through it, and half of it is in sight.
        under = [i for i, bones in enumerate(named) if bones <= legs and bones - {"Hips"}]
        under = [i for i in under if i not in skirts or not self.drapes(i, J)]
        around = [Vector((math.cos(a), math.sin(a), 0)) for a in np.arange(8) * math.pi / 4]
        chains = {s: np.array([J[s + n] for n in ("Foot", "Leg", "UpLeg")]) for s in SIDES}
        hip = J["LeftUpLeg"]
        for o in skins if skirts else ():
            points = np.array([v.co for v in o.data.vertices])
            rows = self.rows(points, o)
            for i in np.nonzero(np.isin(rows, under))[0]:
                at = Vector(points[i])
                over = [self.trees[n] for n in skirts if n != rows[i]]
                if not all(any(t.ray_cast(at, way)[0] for t in over) for way in around):
                    continue
                # How far up under the cloth it is: straight down, there is still cloth around it.
                deep = 0
                for step in (0.01, 0.02, 0.03):
                    low = at - Vector((0, 0, step))
                    if not all(any(t.ray_cast(low, way)[0] for t in over) for way in around):
                        break
                    deep = step
                chain = chains["Left" if at.x > J["Hips"][0] else "Right"]
                leg = [np.interp(at.z, chain[:, 2], chain[:, k]) for k in (0, 1)]
                seat = ease((at.z - hip[2] + 0.06) / 0.06)
                middle = np.array(leg) * (1 - seat) + np.array([J["Hips"][0], hip[1]]) * seat
                drawn = 0.5 * deep / 0.03
                points[i, :2] += (middle - points[i, :2]) * drawn
            o.data.vertices.foreach_set("co", points.ravel())
            o.data.update()


def girth(solid, J):
    """How far the hips, with their belts and pouches, reach from the middle to each side."""
    full, cell, low = solid.full, solid.cell, solid.low
    xs = low[0] + (np.arange(full.shape[0]) + 0.5) * cell
    # A cape behind the arms is not in their way.
    front = low[1] + (np.arange(full.shape[1]) + 0.5) * cell < J["Hips"][1] + 0.05
    rows = np.arange(J["Hips"][2] - 0.1, J["Hips"][2] + 0.08, cell)
    out = {}
    for s, sign in SIGNS:
        far = (xs - J["Hips"][0]) * sign
        order = np.argsort(far)[(np.sort(far) > 0)]
        reach = []
        for z in rows:
            line = (full[order, :, int((z - low[2]) / cell)] & front).any(1)
            reach.append(np.argmin(np.append(line, False)) * cell)
        out[s] = float(np.percentile(reach, 80))
    return out


def spun(q, axis):
    """How far a turn goes around an axis."""
    return 2 * math.atan2(Vector((q.x, q.y, q.z)).dot(axis), q.w)


def turnto(a, b):
    return Vector(a).normalized().rotation_difference(Vector(b).normalized())


def library():
    """The clip library: its joints, and each clip as every bone's turn and the hips' move."""
    with open(os.path.join(WORK, "rig_clips.json")) as f:
        packed = json.load(f)
    raw = np.frombuffer(zlib.decompress(base64.b64decode(packed["data"])), np.uint8)
    wide = len(NAMES) * 4 + 3
    clips, at = {}, 0
    for name, clip in packed["clips"].items():
        size = clip["frames"] * wide * 2
        halves = raw[at : at + size].reshape(2, -1).T.copy()
        at += size
        steps = halves.reshape(-1).view("<i2").reshape(wide, -1).T.astype(np.int64)
        rows = np.cumsum(steps, axis=0) / 8192
        turns = rows[:, :-3].reshape(-1, len(NAMES), 4)
        turns = turns / np.linalg.norm(turns, axis=-1, keepdims=True)
        clips[name] = (turns, rows[:, -3:], clip)
    return np.array(packed["heads"]), clips


def places(heads, turned, at):
    """Where every bone starts, for hips at a place and bones turned from rest."""
    out = {"Hips": Vector(at)}
    for n in NAMES[1:]:
        up = PARENT[n]
        out[n] = out[up] + turned[up] @ (Vector(heads[n]) - Vector(heads[up]))
    return out


def lowest(points, joints, at, turned):
    """The height of each foot's lowest point, by side."""
    here = places(joints, turned, at)
    ends = {n: (here[n] + turned[n] @ point).z for n, point in points.items()}
    return {s: min(z for n, z in ends.items() if n.startswith(s)) for s in SIDES}


def plant(turned, heads, at, drops):
    """Bends or straightens each leg so its foot moves down by its drop; the hips sink to reach."""
    here = places(heads, turned, at)
    legs = {}
    for s, drop in drops.items():
        hip, knee, ankle = (here[s + n] for n in ("UpLeg", "Leg", "Foot"))
        a, b = (knee - hip).length, (ankle - knee).length
        to = ankle - hip - Vector((0, 0, drop))
        legs[s] = (hip, knee, ankle, a, b, to)
    sink = max(0, *(to.length - 0.998 * (a + b) for *_, a, b, to in legs.values()))
    for s, (hip, knee, ankle, a, b, to) in legs.items():
        to = to + Vector((0, 0, sink))
        far = min(max(to.length, 0.3 * (a + b)), 0.999 * (a + b))
        way = to.normalized()
        pole = knee - hip + turned[s + "Foot"] @ Vector((0, -0.05 * a, 0))
        pole = (pole - way * pole.dot(way)).normalized()
        along_way = (a * a - b * b + far * far) / (2 * far)
        bent = way * along_way + pole * math.sqrt(max(a * a - along_way**2, 0))
        turned[s + "UpLeg"] = turnto(knee - hip, bent) @ turned[s + "UpLeg"]
        turned[s + "Leg"] = turnto(ankle - knee, way * far - bent) @ turned[s + "Leg"]
    return sink


def reach(turned, heads, side, to):
    """Bends one arm so its wrist gets to a place; the hand keeps its turn."""
    here = places(heads, turned, heads["Hips"])
    shoulder, elbow, wrist = (here[side + n] for n in ("Arm", "ForeArm", "Hand"))
    a, b, way = (elbow - shoulder).length, (wrist - elbow).length, to - shoulder
    far = min(max(way.length, 0.35 * (a + b)), 0.999 * (a + b))
    way.normalize()
    pole = elbow - shoulder
    pole = (pole - way * pole.dot(way)).normalized()
    along_way = (a * a - b * b + far * far) / (2 * far)
    bent = way * along_way + pole * math.sqrt(max(a * a - along_way**2, 0))
    turned[side + "Arm"] = turnto(elbow - shoulder, bent) @ turned[side + "Arm"]
    turned[side + "ForeArm"] = turnto(wrist - elbow, way * far - bent) @ turned[side + "ForeArm"]


def meet(turned, heads, as_made, source, size):
    """Brings two hands that share a handle as close together as the library's are."""
    theirs = places(source, as_made, source["Hips"])
    apart = theirs["LeftHand"] - theirs["RightHand"]
    near = min(max((0.6 - apart.length) / 0.15, 0), 1)
    here = places(heads, turned, heads["Hips"])
    middle = (here["LeftHand"] + here["RightHand"]) / 2
    for s, sign in SIGNS:
        to = middle + apart * size * sign / 2
        reach(turned, heads, s, here[s + "Hand"].lerp(to, near))


def untwist(turned, heads, spin):
    """Shares the hand's turn along the arm: an elbow cannot twist, and the sleeve would wring."""
    for s in SIDES:
        carried = turned[s + "Shoulder"]
        plain = {}
        for n, end in ((s + "Arm", s + "ForeArm"), (s + "ForeArm", s + "Hand")):
            was = heads[end] - heads[n]
            now = turned[n] @ was
            carried = turnto(carried @ was, now) @ carried
            plain[n] = (carried, now.normalized())
        angle = spun(turned[s + "Hand"] @ carried.inverted(), plain[s + "ForeArm"][1])
        angle += round((spin.get(s, 0) - angle) / (2 * math.pi)) * 2 * math.pi
        spin[s] = angle
        for n, part in ((s + "Arm", 1 / 3), (s + "ForeArm", 2 / 3)):
            turn, axis = plain[n]
            turned[n] = Quaternion(axis, angle * part) @ turn


def clear(frames, heads, sides, tall):
    """Holds hanging arms out just far enough that the hands miss wide hips and what hangs there."""
    for s, sign in SIGNS:
        needs, hangs = [], []
        for turned in frames:
            here = places(heads, turned, heads["Hips"])
            arm = here[s + "Hand"] - here[s + "Arm"]
            hang = min(max((-arm.normalized().z - 0.3) / 0.4, 0), 1)
            away = turned["Hips"].inverted() @ (here[s + "Hand"] - here["Hips"])
            beside = min(max(2 - abs(away.y) / (0.06 * tall), 0), 1)
            short = sides[s] + 0.03 * tall - away.x * sign
            needs.append(max(short, 0) * beside if hang > 0.5 else 0)
            hangs.append(hang)
        out = math.asin(min(np.percentile(needs, 90) / arm.length, 0.4))
        for turned, hang in zip(frames, hangs, strict=True):
            swing = Quaternion(turned["Hips"] @ Vector((0, -1, 0)), out * hang * sign)
            for part in ("Arm", "ForeArm", "Hand"):
                turned[s + part] = swing @ turned[s + part]


def spread(pushes, loops):
    """Eases pushes in and out over the frames around them, so nothing jumps."""
    n = len(pushes)
    at = np.arange(n)[:, None] + np.arange(-6, 7)
    at = at % (n - 1) if loops and n > 13 else np.clip(at, 0, n - 1)
    size = np.linalg.norm(pushes, axis=1)
    most = at[:, 3:10][np.arange(n), size[at[:, 3:10]].argmax(1)]
    wide = pushes[most]
    weigh = np.exp(-(np.arange(-6, 7) ** 2) / 8)
    return (wide[at] * weigh[None, :, None]).sum(1) / weigh.sum()


def keep_out(frames, heads, body, outer, clip, tall):
    """Pushes hands and wrists out of the belly and the thighs, where a thick body has them."""
    points, belongs, turns_of = body
    walls, out_of, bones = outer
    if not len(walls):
        return
    probes = {}
    for s in SIDES:
        mine = np.isin(belongs, [NAMES.index(s + n) for n in ("Hand", "ForeArm")])
        way = np.array(heads[s + "Hand"] - heads[s + "ForeArm"])
        mine &= (points - np.array(heads[s + "Hand"])) @ way > -0.4 * (way @ way)
        mine = np.nonzero(mine)[0]
        probes[s] = mine[np.linspace(0, len(mine) - 1, min(len(mine), 24)).astype(int)]
    for _ in range(2):
        pushes = {s: np.zeros((len(frames), 3)) for s in SIDES}
        for f, turned in enumerate(frames):
            here = places(heads, turned, heads["Hips"])
            turns, starts = turns_of(turned), np.array([here[n] for n in NAMES])
            rest = np.array([heads[n] for n in NAMES])

            def moved(at, which, turns=turns, starts=starts, rest=rest):
                return np.einsum("ij,ijk->ik", at - rest[which], turns[which]) + starts[which]

            wall = moved(walls, bones)
            face = np.einsum("ij,ijk->ik", out_of, turns[bones])
            for s in SIDES:
                if not len(probes[s]):
                    continue
                hand = moved(points[probes[s]], belongs[probes[s]])
                # Each probe meets the wall around it, not its one nearest point, or a few
                # points more or less on the body would send the arm another way.
                far = ((hand[:, None] - wall[None]) ** 2).sum(2)
                near = far.min(1)
                count = np.exp((near[:, None] - far) / (2 * (0.02 * tall) ** 2))
                out = count @ face
                out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
                middle = count @ wall / count.sum(1, keepdims=True)
                short = 0.006 * tall - ((hand - middle) * out).sum(1)
                short = np.clip(short, 0, 0.1 * tall) * (near < (0.12 * tall) ** 2)
                if short.any():
                    way = short**2 @ out
                    way /= max(np.linalg.norm(way), 1e-9)
                    pushes[s][f] = way * short.max()
        if not any(p.any() for p in pushes.values()):
            return
        if clip.get("together"):
            both = np.stack([pushes[s] for s in SIDES])
            pick = np.linalg.norm(both, axis=2).argmax(0)
            pushes = dict.fromkeys(SIDES, both[pick, np.arange(len(frames))])
        for s in SIDES:
            for turned, push in zip(frames, spread(pushes[s], clip["loop"]), strict=True):
                if push @ push > (1e-4 * tall) ** 2:
                    wrist = places(heads, turned, heads["Hips"])[s + "Hand"]
                    reach(turned, heads, s, wrist + Vector(push))


def straddle(frames, heads, inner, tall):
    """Opens the legs just far enough that thick ones pass each other."""
    needs = []
    for turned in frames:
        here = places(heads, turned, heads["Hips"])
        gap = turned["Hips"].inverted() @ (here["LeftFoot"] - here["RightFoot"])
        beside = min(max(2 - abs(gap.y) / (0.06 * tall), 0), 1)
        needs.append(max(sum(inner.values()) + 0.01 * tall - gap.x, 0) * beside)
    leg = (heads["LeftUpLeg"] - heads["LeftFoot"]).length
    out = math.asin(min(np.percentile(needs, 90) / 2 / leg, 0.25))
    for turned in frames:
        for s, sign in SIGNS:
            swing = Quaternion(turned["Hips"] @ Vector((0, -1, 0)), out * sign)
            for part in ("UpLeg", "Leg"):
                turned[s + part] = swing @ turned[s + part]


def settle(turned, heads, at, lift, tall):
    """Lets a body that lies on its backpack tip until the heels, head and arms rest too."""
    lift *= lying(turned)
    if lift < 0.01 * tall:
        return
    down = Vector((0, 0, -1))
    here = places(heads, turned, at)
    legs = (here["LeftFoot"] + here["RightFoot"]) / 2 - here["Spine01"]
    legs.z = 0
    tip = Quaternion(legs.cross(down), math.asin(min(lift / legs.length, 0.4)))
    for n in NAMES:
        turned[n] = tip @ turned[n]
    for parts, end, share in (
        (("neck", "Head"), "Head", 0.6),
        *(((s + "Arm", s + "ForeArm", s + "Hand"), s + "Hand", 1) for s in SIDES),
    ):
        limb = heads[end] - heads[parts[0]]
        reach = turned[parts[0]] @ limb
        if reach.z < 0.5 * limb.length:
            drop = Quaternion(reach.cross(down), share * math.asin(min(lift / limb.length, 0.7)))
            for n in parts:
                turned[n] = drop @ turned[n]


def lying(turned):
    """How flat the body is, from 0 upright to 1."""
    return min(max(1.5 - 2 * abs((turned["Spine01"] @ Vector((0, 0, 1))).z), 0), 1)


def animate(rig, clips, wanted, body, bends, holding):
    """Plays library clips on this body: each limb points where the library's does."""
    tall, skin, share, sides, outer = body
    heads_of_library, clips = clips
    pose = rig.pose.bones
    rest = {n: rig.data.bones[n].matrix_local.to_quaternion() for n in NAMES}
    heads = {n: rig.data.bones[n].head_local for n in NAMES}
    source = dict(zip(NAMES, map(Vector, heads_of_library), strict=True))
    fix = {n: Quaternion() for n in NAMES}
    for s in SIDES:
        for a, b in (("Arm", "ForeArm"), ("ForeArm", "Hand"), ("UpLeg", "Leg"), ("Leg", "Foot")):
            a, b = s + a, s + b
            fix[a] = turnto(heads[b] - heads[a], source[b] - source[a])
        fix[s + "Hand"] = fix[s + "ForeArm"]
    soles, soles_of_library = {}, {}
    for s in SIDES:
        foot, toe = s + "Foot", s + "ToeBase"
        soles[foot] = Vector((0, 0.03 * tall, -heads[foot].z))
        soles[toe] = Vector((0, rig.data.bones[toe].tail_local.y - heads[toe].y, -heads[toe].z))
        soles_of_library[foot] = Vector((0, 0.05, -source[foot][2]))
        soles_of_library[toe] = Vector((0, -0.08, -source[toe][2]))
    size = (heads["LeftUpLeg"].z + heads["RightUpLeg"].z) / 2 / source["LeftUpLeg"][2]
    # The library's hand is 0.2 m long; a bigger one needs its twin further away.
    hands = sum(rig.data.bones[s + "Hand"].length for s in SIDES) / 2 / 0.2
    starts = np.array([heads[n] for n in NAMES])
    hold = (share[:, :, None] * (skin[:, None] - starts)).reshape(len(skin), -1)
    done = []

    belongs = share.argmax(1)
    shins = []
    for side in SIDES:
        shin = [side + "Leg", side + "Foot", side + "ToeBase"]
        boot = np.isin(belongs, [NAMES.index(n) for n in shin[1:]])
        knee = np.isin(belongs, [NAMES.index(n) for n in (side + "UpLeg", side + "Leg")])
        if boot.any() and knee.any():
            shins.append((shin, knee, boot))
    limbs = [("neck", "Head")]
    for side in SIDES:
        limbs.append((side + "Arm", side + "ForeArm", side + "Hand"))
        limbs.append((side + "UpLeg", side + "Leg"))
        limbs.append((side + "Leg", side + "Foot", side + "ToeBase"))
    limbs = [(names, np.isin(belongs, [NAMES.index(n) for n in names])) for names in limbs]
    inner = {}
    for s, sign in SIGNS:
        mine = np.isin(belongs, [NAMES.index(s + n) for n in ("Leg", "Foot", "ToeBase")])
        mine &= skin[:, 2] < 0.2 * tall
        reach_in = (heads[s + "Foot"].x - skin[mine, 0]) * sign
        inner[s] = float(np.percentile(reach_in, 95)) if mine.any() else 0
    trunk = ~np.any([mine for _, mine in limbs], axis=0)
    seat = belongs == NAMES.index("Hips")
    chest = np.isin(belongs, [NAMES.index(n) for n in ("Spine01", "Spine02")])
    below = {"Hips", *(s + n for s in SIDES for n in ("UpLeg", "Leg", "Foot", "ToeBase"))}

    def skin_at(turned, moved):
        here = places(heads, turned, heads["Hips"] + Vector(moved))
        turns = np.array([turned[n].to_matrix().transposed() for n in NAMES]).reshape(-1, 3)
        return hold @ turns + share @ np.array([here[n] for n in NAMES])

    def turns_of(turned):
        return np.array([turned[n].to_matrix().transposed() for n in NAMES])

    def kneel(turned, moved, theirs, flat):
        """Tips the shin until the knee gets as low as a big boot, which props it up."""
        for shin, knee, boot in shins:
            down = min(max((0.2 - theirs[shin[0]].z) / 0.08, 0), 1) * (1 - flat)
            if down == 0:
                continue
            for _ in range(2):
                at = skin_at(turned, moved)
                sole = at[boot][at[boot, 2].argmin()]
                joint = places(heads, turned, heads["Hips"] + Vector(moved))[shin[0]]
                reach = Vector(sole) - joint
                gap = at[knee, 2].min() - sole[2]
                if gap <= 0 or reach.length < 0.02 * tall:
                    break
                lift = down * math.asin(min(gap / reach.length, 0.5))
                reach.z = 0
                bend = Quaternion(reach.cross(Vector((0, 0, 1))), lift)
                for n in shin:
                    turned[n] = bend @ turned[n]

    def recline(turned, moved, theirs, flat):
        """Lets a body on its back, held up by a big seat, lean and bend until its shoulders lie
        on the floor too. A big belly does hold up a body that lies on it."""
        ends = [theirs[n].z for n in ("Hips", "Spine02")]
        face_up = (turned["Spine01"] @ Vector((0, -1, 0))).z
        down = flat * ease((0.36 - max(ends)) / 0.2) * ease(face_up)
        if not (down and seat.any() and chest.any()):
            return
        leaning, tip = dict(turned), 0
        for _ in range(3):
            at = skin_at(leaning, moved)
            bottom = at[seat][at[seat, 2].argmin()]
            top = at[chest][at[chest, 2].argmin()]
            way = Vector(top - bottom)
            gap, way.z = way.z, 0
            if gap < 0.005 * tall or way.length < 0.05 * tall:
                break
            tip = min(tip + gap / way.length, 0.4)
            over = way.cross(Vector((0, 0, -1)))
            for n in NAMES:
                lean = tip * (0.5 if n in below else 1)
                leaning[n] = Quaternion(over, lean) @ turned[n]
        for n in NAMES:
            turned[n] = turned[n].slerp(leaning[n], float(down))

    def rest_on_floor(turned, moved, theirs):
        """A body that lies down rests on its trunk; its limbs turn until they touch the floor."""
        flat = lying(turned)
        if flat > 0:
            low = skin_at(turned, moved)[trunk, 2].min()
            if low < -0.01 * tall:
                settle(turned, heads, heads["Hips"] + Vector(moved), -low, tall)
                low = skin_at(turned, moved)[trunk, 2].min()
            recline(turned, moved, theirs, flat)
            low = skin_at(turned, moved)[trunk, 2].min()
            moved[2] -= min(low, 0) * flat
            # A big round head comes to rest on another spot each time it turns.
            for names, mine in [limbs[0], limbs[0], *limbs]:
                joint = places(heads, turned, heads["Hips"] + Vector(moved))[names[0]]
                out = skin_at(turned, moved)[mine] - np.array(joint)
                long = np.linalg.norm(out, axis=1)
                out, long = out[long > 0.06 * tall], long[long > 0.06 * tall]
                if not len(out):
                    continue
                falls = np.arcsin(np.clip(joint.z / long, -1, 1)) + np.arcsin(out[:, 2] / long)
                first = falls.argmin()
                reach = Vector((out[first, 0], out[first, 1], 0))
                fall = min(max(falls[first], -0.7), 0.7) * flat
                if fall > 0:
                    fall *= min(max((0.28 - theirs[names[-1]].z) / 0.12, 0), 1)
                bend = Quaternion(Vector((0, 0, 1)).cross(reach), fall)
                for n in names:
                    turned[n] = bend @ turned[n]
        kneel(turned, moved, theirs, flat)
        low = skin_at(turned, moved)[:, 2].min()
        off = min(theirs[n].z - thick for n, thick in THICKNESS.items())
        moved[2] -= low if low < 0 else low * min(max(1 - off / 0.06, 0), 1)

    rig.animation_data_create()
    for b in pose:
        b.rotation_mode = "QUATERNION"
    for name in wanted:
        q, move, clip = clips[name]
        move = move * size
        frames, spin = [], {}
        for f in range(len(q)):
            turned = {n: Quaternion(q[f, i]) @ fix[n] for i, n in enumerate(NAMES)}
            if clip.get("together"):
                as_made = {n: Quaternion(q[f, i]) for i, n in enumerate(NAMES)}
                meet(turned, heads, as_made, source, hands)
            untwist(turned, heads, spin)
            frames.append(turned)
        clear(frames, heads, sides, tall)
        straddle(frames, heads, inner, tall)
        keep_out(frames, heads, (skin, belongs, turns_of), outer, clip, tall)
        action = bpy.data.actions.new(name)
        rig.animation_data.action = action
        before = {}
        for f, turned in enumerate(frames):
            # Keep the soles as far off the ground as the library's are, and the skin above it.
            as_made = {n: Quaternion(q[f, i]) for i, n in enumerate(NAMES)}
            at = source["Hips"] + Vector(move[f] / size)
            theirs = {s: size * z for s, z in lowest(soles_of_library, source, at, as_made).items()}
            if min(theirs.values()) < 0.25 * tall:
                own = lowest(soles, heads, heads["Hips"] + Vector(move[f]), turned)
                rise = min(theirs.values()) - min(own.values())
                move[f][2] += rise
                drops = {
                    s: (own[s] + rise - theirs[s]) * min(max(1.5 - theirs[s] / (0.03 * tall), 0), 1)
                    for s in SIDES
                }
                move[f][2] -= plant(turned, heads, heads["Hips"] + Vector(move[f]), drops)
            rest_on_floor(turned, move[f], places(source, as_made, at))
            for n in NAMES:
                up = PARENT.get(n)
                held = turned[up] @ rest[n] if up else rest[n]
                local = held.inverted() @ turned[n] @ rest[n]
                if n in before and before[n].dot(local) < 0:
                    local.negate()
                before[n] = local
                pose[n].rotation_quaternion = local
                pose[n].keyframe_insert("rotation_quaternion", frame=f, group=n)
            pose["Hips"].location = rest["Hips"].inverted() @ Vector(move[f])
            pose["Hips"].keyframe_insert("location", frame=f, group="Hips")
        key_hands(rig, bends, clip, holding, len(q))
        track = rig.animation_data.nla_tracks.new()
        track.name = name
        track.strips.new(name, 0, action)
        rig.animation_data.action = None
        done.append(
            {"animation": name, "loop": clip["loop"], "seconds": round((len(q) - 1) / 30, 2)}
        )
    for b in pose:
        b.matrix_basis = Matrix()
    return done


def preview(rig, skins, done, tall):
    """A picture with a row for each clip, at five moments, seen from the front and from behind."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 3
    scene.cycles.max_bounces = 1
    scene.render.use_persistent_data = True
    scene.render.resolution_x = scene.render.resolution_y = SHOT
    scene.view_settings.view_transform = "Standard"
    scene.world = bpy.data.worlds.new("preview")
    scene.world.color = (0.75, 0.75, 0.78)
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 2.5
    floor = bpy.data.meshes.new("floor")
    edge = 20 * tall
    corners = [(-edge, -edge, 0), (edge, -edge, 0), (edge, edge, 0), (-edge, edge, 0)]
    floor.from_pydata(corners, [], [(0, 1, 2, 3)])
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.type = "ORTHO"
    camera.data.clip_end = 100 * tall
    camera.data.ortho_scale = 1.45 * tall
    for o in (sun, camera, bpy.data.objects.new("floor", floor)):
        scene.collection.objects.link(o)
    scene.camera = camera
    path = os.path.join(WORK, "shot.png")
    scene.render.filepath = path
    rows = []
    for clip in done[:PREVIEW_CLIPS]:
        action = bpy.data.actions[clip["animation"]]
        rig.animation_data.action = action
        if hasattr(action, "slots"):
            rig.animation_data.action_slot = action.slots[0]
        row = []
        for share, view in ((0.1, -35), (0.3, -35), (0.5, -35), (0.7, -90), (0.9, 145)):
            scene.frame_set(round(share * action.frame_range[1]))
            across, down = math.radians(view), math.radians(8)
            hips = rig.pose.bones["Hips"].head
            aim = Vector((hips.x, hips.y, 0.5 * tall))
            away = Vector((math.sin(across), -math.cos(across), math.tan(down)))
            camera.location = aim + away * 20 * tall
            camera.rotation_euler = (math.pi / 2 - down, 0, across)
            sun.rotation_euler = (0.8, 0.2, across + 0.5)
            bpy.ops.render.render(write_still=True)
            shot = bpy.data.images.load(path)
            row.append(pixels(shot))
            bpy.data.images.remove(shot)
        rows.insert(0, np.concatenate(row, 1))
    sheet = np.concatenate(rows)
    image = bpy.data.images.new("preview", sheet.shape[1], sheet.shape[0])
    image.pixels.foreach_set(sheet.ravel())
    image.filepath_raw = os.path.join(OUT, "preview.png")
    image.file_format = "PNG"
    image.save()


reset()
objects, _ = import_model(IN["model_url"])
bpy.context.view_layer.update()
if armatures(objects):
    fail("the model already has a skeleton; use blender add-animations to give it clips")
skins = meshes(objects)
if not skins:
    fail("the file holds no mesh")
built = import_model(IN["parts_url"])[0] if IN.get("parts_url") else objects
bpy.context.view_layer.update()
for o in skins:
    o.data = o.data.copy() if o.data.users > 1 else o.data
    m = o.matrix_world.copy()
    o.parent = None
    o.data.transform(m)
    o.matrix_world = Matrix()
tri = triangles(skins)
turn = P.get("turn_degrees")
if turn is None:
    turn = Parts.turn(built)
guessed = turn is None
if guessed:
    turn = facing(tri)
points = tri.reshape(-1, 3)
low, high = points.min(0), points.max(0)
middle = (low + high) / 2
to = Matrix.Translation((-middle[0], -middle[1], -low[2]))
to = Matrix.Scale(1 / (high[2] - low[2]), 4) @ Matrix.Rotation(math.radians(turn), 4, "Z") @ to
parts = Parts(built, to) if built is not objects or Parts.told(built) else None
for o in {*objects, *built} - {*skins}:
    bpy.data.objects.remove(o)
for o in skins:
    o.data.transform(to)
solid = Solid(triangles(skins))
given = {**(parts.joints if parts else {}), **(P.get("joints") or {})}
for n in given:
    if n not in JOINTS:
        fail(f"no joint is called {n}; the joints are {', '.join(JOINTS)}")
J, notes = find_joints(solid, given)
if any("UpLeg" in n for n in given):
    notes = []
if guessed and turn >= 180:
    notes.append(
        f"it seemed to face backwards and was turned around; if not, pass turn_degrees {turn - 180}"
    )
# An arm built as its own part only touches the body, and comes away from it as it is.
seams = [] if parts and parts.arms() else Seam.pair(solid, J, SIGNS)
for seam in seams:
    seam.open(solid)
    for o in skins:
        seam.cut(o)
if seams:
    notes.append("the arms were stuck to the body, so they were cut free of it down to the elbow")
rig = skeleton(J)
proxy = proxy_of(solid)
share = heat(rig, proxy)
skin = np.array([v.co for v in proxy.data.vertices])
share = tidy(share, skin, J, solid)
share, cape = drape(share, skin, J)
blocks = [(b["bone"], b["from"], b["to"]) for b in P.get("stiff") or []]
pack = backpack(solid, J)
if pack:
    # A tank with a valve hangs down to the belt, so it follows the waist more than the chest.
    bone = {"Spine01": 0.7, "Spine02": 0.3} if len(pack) > 1 else "Spine02"
    blocks[:0] = [(bone, *box) for box in pack]
    notes.append("the hard part on the back is held stiff, like a backpack")
share = stiffen(share, skin, blocks)
weights = [w for _, w in bind(rig, skins, proxy, share, cape, J)]
if parts:
    parts.part_arms(proxy, share, skin, J, solid)
    share = parts.hold(share, skin, J)
for seam in seams:
    for o, w in zip(skins, weights, strict=True):
        seam.part(o, w, NAMES)
if parts:
    for o, w in zip(skins, weights, strict=True):
        at = np.array([v.co for v in o.data.vertices])
        parts.part_arms(o, w, at, J, solid)
        w[:] = parts.hold(w, at, J, o)
if parts:
    parts.tuck(skins, J)
wrists = {s: [J[s + n] for n in ("Hand", "HandEnd")] for s in SIDES}
own = parts.hands(skins) if parts else {}
weights, names, bends, told = add_hands(rig, skins, weights, NAMES, wrists, own)
notes += told
for o, w in zip(skins, weights, strict=True):
    store(rig, o, w, names)
walls, facing_out, bones = outer_walls(proxy, share, skin, cape)
bpy.data.objects.remove(proxy)
tall = P.get("height_meters", 1.7)
bpy.ops.object.select_all(action="DESELECT")
for o in [rig, *skins]:
    o.data.transform(Matrix.Scale(tall, 4))
wanted = P.get("clips") or ["idle", "walk", "run"]
# An import takes the rate of its own file, and the library was made at this one.
bpy.context.scene.render.fps = 30
bpy.context.scene.render.fps_base = 1
some = np.nonzero(~(cape | loose_cloth(share, skin, solid, J)))[0]
some = some[np.linspace(0, len(some) - 1, min(len(some), 6000)).astype(int)]
share = share[some] / np.maximum(share[some].sum(1, keepdims=True), 1e-9)
sides = {s: far * tall for s, far in girth(solid, J).items()}
done = animate(
    rig,
    library(),
    wanted,
    (tall, skin[some] * tall, share, sides, (walls * tall, facing_out, bones)),
    bends,
    P.get("hold") or [],
)
export_glb(os.path.join(OUT, "model.glb"), [rig, *skins])
if P.get("preview", True):
    preview(rig, skins, done, tall)
write_result(
    {
        "animations": done,
        "joints": {n: [round(float(v), 3) for v in at] for n, at in J.items()},
        "notes": notes,
        "turned": turn,
    }
)
