"""Cuts an arm free that a generator made in one piece with the side of the body.

Raised, such an arm drags the belly and the apron up with it, or stretches a web under itself."""

import math

import bmesh
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

ARM, BODY = 1, 2


def ease(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def fill(rim):
    """Triangles that close a ring of points, each between the nearest points of its two sides."""
    low = min(range(len(rim)), key=lambda i: rim[i].z)
    high = max(range(len(rim)), key=lambda i: rim[i].z)
    a, b, left = (low + 1) % len(rim), (low - 1) % len(rim), []
    if len(rim) > 2:
        left.append((a, low, b))
    while (a + 1) % len(rim) != b and a != b:
        up, down = (a + 1) % len(rim), (b - 1) % len(rim)
        if b == high or (a != high and (rim[up] - rim[b]).length < (rim[a] - rim[down]).length):
            left.append((up, a, b))
            a = up
        else:
            left.append((a, b, down))
            b = down
    return left


def settle(bm, mark, cut):
    """Smooths what the cut left standing out, most at the cut and not five edges away."""
    place = {}
    of = [place.setdefault(tuple(np.round(v.co, 5)) + (v[mark],), len(place)) for v in bm.verts]
    # A point on the cut is there once for each side, and again for each texture border.
    around = [set() for _ in place]
    spot = [None] * len(place)
    bm.verts.index_update()
    for v, i in zip(bm.verts, of, strict=True):
        spot[i] = np.array(v.co)
        around[i] |= {of[e.other_vert(v).index] for e in v.link_edges} - {i}
    level = {i: 0 for i, v in zip(of, bm.verts, strict=True) if v in cut}
    edge = list(level)
    for ring in range(1, 5):
        edge = [n for n in {n for i in edge for n in around[i]} if n not in level]
        level.update(dict.fromkeys(edge, ring))
    moving = [i for i in level if around[i]]
    for _ in range(12):
        mean = {i: np.mean([spot[n] for n in around[i]], axis=0) for i in moving}
        for i in moving:
            spot[i] = spot[i] + (mean[i] - spot[i]) * 0.6 * (1 - level[i] / 5)
    for v, i in zip(bm.verts, of, strict=True):
        if i in level:
            v.co = spot[i]


def across(solid, point, mid, sign):
    """How far out the arm at a point reaches, and how thick it is up to the first air inside it."""
    x, y, z = solid.cellof(point)
    row = solid.full[:, max(y - 1, 0) : y + 2, z].any(1)
    half = int((mid - solid.low[0]) / solid.cell)
    row = row[half:] if sign > 0 else row[half::-1]
    if not row.any():
        return 0, np.inf
    edge = np.nonzero(row)[0].max()
    air = np.nonzero(~row[: edge + 1])[0]
    return edge * solid.cell, (edge - air.max()) * solid.cell if len(air) else np.inf


def waist(solid, points, out, mid, sign, half):
    """How far in from its outer side the arm is thinnest before the body begins."""
    reach, wide = int(1.3 * half / solid.cell) + 1, int(4.5 * half / solid.cell)
    middle = int((mid - solid.low[0]) / solid.cell)
    # Where the arm runs into the body with no dip, its neighbours decide.
    cost = np.full((len(points), wide), 30.0)
    for i, point in enumerate(points):
        _, y, z = solid.cellof(point)
        row = solid.full[:, max(y - reach, 0) : y + reach + 1, z].sum(1)
        row = row[middle:] if sign > 0 else row[middle::-1]
        row = row[: np.nonzero(row)[0].max(initial=0) + 1][::-1][:wide]
        low = max(1.2 * half, out[i] + 0.8 * half) / solid.cell
        for k in range(math.ceil(low), len(row) - 1):
            if row[:k].max() > row[k] < row[k + 1 :].max():
                cost[i, k] = row[k]
    shift = 3.0 * abs(np.subtract.outer(np.arange(wide), np.arange(wide)))
    came = []
    total = cost[0]
    for row in cost[1:]:
        every = total[None] + shift
        came.append(every.argmin(1))
        total = every.min(1) + row
    path = [int(total.argmin())]
    for back in came[::-1]:
        path.append(int(back[path[-1]]))
    return np.array(path[::-1]) * solid.cell


class Seam:
    """Where one arm sticks to the body: a tube around the arm, from the armpit to the first air."""

    @classmethod
    def pair(cls, solid, J, signs):
        """The seams of both arms. Where one is stuck, less is enough for the other."""
        for least in (1, 0.9):
            seams = [cls.find(solid, J, side, sign, least) for side, sign in signs]
            if not any(seams):
                break
        return [seam for seam in seams if seam]

    @classmethod
    def find(cls, solid, J, side, sign, least):
        """The seam, or nothing when there is air beside the upper arm already."""
        self = cls()
        self.side, self.sign, self.mid = side, sign, J["Hips"][0]
        self.points = np.array([J[side + n] for n in ("Arm", "ForeArm", "Hand", "HandEnd")])
        self.ends = np.concatenate(
            [[0], np.cumsum(np.linalg.norm(np.diff(self.points, axis=0), axis=1))]
        )
        self.steps = np.arange(0, self.ends[3], solid.cell)
        out, thick, under, body = [], [], [], []
        for d in self.steps:
            p = self.at(d)
            edge, wide = across(solid, p, self.mid, sign)
            out.append(edge - (p[0] - self.mid) * sign)
            thick.append(wide)
            x, y, z = solid.cellof(p)
            beside = slice(max(x - 12, 0), max(x - 6, 0)) if sign > 0 else slice(x + 7, x + 13)
            body.append(solid.depth[beside, y, z].max(initial=0))
            under.append(np.argmin(np.append(solid.full[x, y, z::-1], False)) * solid.cell)
        free = np.isfinite(thick)
        first = next((i for i in range(len(free) - 2) if free[i : i + 3].all()), None)
        if first is None or self.steps[first] < least * self.ends[1]:
            return None
        # Sleeve and robe are thin where they touch: only a body is thick.
        held = [b for b, d in zip(body, self.steps, strict=True) if 0.55 * self.ends[1] < d]
        half = np.median([t for t in thick[first:] if np.isfinite(t)][:8]) / 2
        if np.median(held[: first // 2]) < 8 or np.median(under[first:]) > 4 * half:
            return None
        upper = self.steps < 0.4 * self.ends[1]
        out = np.array(out)
        neck = waist(
            solid, [self.at(d) for d in self.steps[~upper]], out[~upper], self.mid, sign, half
        )
        neck = np.concatenate([np.full(upper.sum(), neck[0]), neck])
        self.wide = np.clip(neck - out, 0.8 * half, 2.6 * half)
        self.start, self.stop = 0.55 * self.ends[1], self.steps[first] + 0.02
        return self

    def at(self, d):
        return np.array([np.interp(d, self.ends, self.points[:, i]) for i in range(3)])

    def place(self, points):
        """How far along the arm each point is, how far from its middle and how far in."""
        best = np.full(len(points), np.inf)
        along, inward = np.zeros(len(points)), np.zeros(len(points))
        for a, b, start in zip(self.points, self.points[1:], self.ends, strict=False):
            way = b - a
            share = np.clip((points - a) @ way / (way @ way), 0, 1)
            off = points - a - share[:, None] * way
            far = np.linalg.norm(off, axis=1)
            near = far < best
            best = np.where(near, far, best)
            along = np.where(near, start + share * np.linalg.norm(way), along)
            inward = np.where(near, -off[:, 0] * self.sign, inward)
        return along, best, inward

    def past(self, points):
        """How far past the seam each point is, negative on the arm, and if it is beside it."""
        along, far, inward = self.place(points)
        wide = np.interp(along, self.steps, self.wide)
        # A belly in front of the arm is as far out as the arm. A shoulder plate is farther.
        beside = far - 1.9 * wide - 3 * np.maximum(-inward - 0.3 * wide, 0)
        past = np.maximum(inward - wide, beside)
        return past, (along > self.start) & (along < self.stop)

    def open(self, solid):
        """Empties a thin gap in the voxels, so that arm and body are apart for whatever follows."""
        cells = np.argwhere(solid.full)
        along, far, inward = self.place(solid.at(cells))
        past = inward - np.interp(along, self.steps, self.wide)
        gap = (past >= 0) & (past < 1.8 * solid.cell)
        gap &= (along > self.start) & (along < self.stop)
        solid.full[tuple(cells[gap].T)] = False
        solid.measure()

    def part(self, o, weights, names):
        """Takes the body's bones off the arm and the arm's off the body, from the armpit on."""
        points = np.array([v.co for v in o.data.vertices])
        along = self.place(points)[0]
        past, inside = self.past(points)
        # Below the seam the arm has its own bones already, but the body may still follow them.
        side = np.where((past > 0) & (along > self.start), BODY, np.where(inside, ARM, 0))
        marks = o.data.attributes.get(self.side)
        if marks:
            closed = np.empty(len(points), np.int32)
            marks.data.foreach_get("value", closed)
            side = np.where(closed, closed, side)
            o.data.attributes.remove(marks)
        arm = np.array([n.startswith(self.side) and ("Arm" in n or "Hand" in n) for n in names])
        off = ease((along - self.start) / 0.03)[:, None]
        for which, others in ((ARM, ~arm), (BODY, arm)):
            rows = np.nonzero(side == which)[0]
            own = np.where(others, 0, weights[rows])
            total = own.sum(1)
            # A point that only follows the other side takes after its nearest neighbour on its own.
            good = np.nonzero(total > 0.2)[0]
            if not len(good):
                continue
            tree = KDTree(len(good))
            for i in good:
                tree.insert(points[rows[i]], int(i))
            tree.balance()
            for i in np.nonzero(total <= 0.2)[0]:
                own[i] = own[tree.find(points[rows[i]])[1]]
            own /= own.sum(1, keepdims=True)
            weights[rows] = weights[rows] * (1 - off[rows]) + own * off[rows]

    def cut(self, o):
        """Splits the faces along the seam, moves arm and body apart there and closes both."""
        mesh = o.data
        points = np.array([v.co for v in mesh.vertices])
        past, inside = self.past(points)
        normals = np.array([n.vector for n in mesh.corner_normals])
        bm = bmesh.new()
        bm.from_mesh(mesh)
        mark = bm.verts.layers.int.new(self.side)
        facing = bm.loops.layers.float_vector.new("facing")
        k = 0
        for face in bm.faces:
            for loop in face.loops:
                loop[facing] = normals[k]
                k += 1
        bm.verts.ensure_lookup_table()
        of = bm.faces.layers.int.new("of")
        for v in bm.verts:
            v[mark] = (BODY if past[v.index] > 0 else ARM) if inside[v.index] else 0
        cuts, cut = set(), set()
        for edge in list(bm.edges):
            a, b = edge.verts
            i, j = a.index, b.index
            if (past[i] > 0) != (past[j] > 0) and inside[i] and inside[j]:
                share = float(np.clip(past[i] / (past[i] - past[j]), 0.02, 0.98))
                cuts.add(bmesh.utils.edge_split(edge, a, share)[1])
        for face in {f for v in cuts for f in v.link_faces}:
            pair = [v for v in face.verts if v in cuts]
            if len(pair) == 2:
                bmesh.utils.face_split(face, *pair)
                for part in pair[0].link_faces:
                    old = [v.index for v in part.verts if v not in cuts]
                    if old:
                        part[of] = BODY if past[old[0]] > 0 else ARM
        rim = [e for e in bm.edges if e.verts[0] in cuts and e.verts[1] in cuts]
        lines = {frozenset(tuple(np.round(v.co, 5)) for v in e.verts) for e in rim}
        if not rim:
            bm.free()
            return
        bmesh.ops.split_edges(bm, edges=rim)
        uv = bm.loops.layers.uv.active
        chains = {ARM: {}, BODY: {}}
        for edge in [e for e in bm.edges if len(e.link_faces) == 1]:
            loop = edge.link_loops[0]
            ends = [tuple(np.round(v.co, 5)) for v in (loop.vert, loop.link_loop_next.vert)]
            if frozenset(ends) in lines and loop.face[of]:
                chains[loop.face[of]][ends[0]] = (ends[1], loop)
        for which, chain in chains.items():
            while chain:
                ends = {step[0] for step in chain.values()}
                at = next((a for a in chain if a not in ends), next(iter(chain)))
                path = []
                while at in chain:
                    path.append(chain.pop(at))
                    at = path[-1][0]
                for _, loop in path:
                    for v in (loop.vert, loop.link_loop_next.vert):
                        v[mark] = which
                tints = [loop for _, loop in path]
                if path[-1][0] != tuple(np.round(path[0][1].vert.co, 5)):
                    tints.append(path[-1][1].link_loop_next)
                if len(tints) < 3:
                    continue
                ring = [bm.verts.new(loop.vert.co) for loop in tints]
                for v in ring:
                    v[mark] = which
                if which == BODY:
                    cut |= {*ring, *(loop.vert for loop in tints)}
                slot = path[0][1].face.material_index
                for corners in fill([v.co for v in ring]):
                    face = bm.faces.new([ring[k] for k in corners])
                    face.material_index, face.smooth = slot, True
                    face.normal_update()
                    # One end's color for the whole triangle: between two ends lies some other part.
                    if uv:
                        for loop in face.loops:
                            loop[uv].uv = tints[corners[0]][uv].uv
                for v in ring:
                    out = sum(
                        (f.normal * f.calc_area() for f in v.link_faces), Vector()
                    ).normalized()
                    for loop in v.link_loops:
                        loop[facing] = out
        settle(bm, mark, cut)
        bm.to_mesh(mesh)
        bm.free()
        fresh = np.empty(3 * len(mesh.loops))
        mesh.attributes["facing"].data.foreach_get("vector", fresh)
        for extra in ("facing", "of"):
            mesh.attributes.remove(mesh.attributes[extra])
        if mesh.has_custom_normals:
            mesh.normals_split_custom_set(fresh.reshape(-1, 3))
        mesh.update()
