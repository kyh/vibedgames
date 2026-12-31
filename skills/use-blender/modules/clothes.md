# Make a coat or skirt move like cloth

`blender_rig` already lets a coat, skirt or cape follow the legs without tearing. This is for a rig from elsewhere, or for cloth that still looks wrong in its preview.

Most auto-riggers tie each point of the mesh to the nearest bones. A long coat is nearest to the legs, so it wraps round them like trousers: the hem stretches between the knees and a heel comes through the back. This script finds the cloth by its colour, gives it four panels of its own (front and back, left and right) that hang from the hips and bend once half way down, and leans each one only as far as its own cloth would touch the leg, in every clip. Last, it takes away the back of the legs that the cloth always hides. The result is ordinary bones and keyframes: nothing to simulate in the game.

Use it when [`rig-check.md`](rig-check.md) and your own eyes both say a coat, skirt, robe or tabard is wrong. Leave clothes that already move well alone, and look at the idle and the walk afterwards as well as the run: the new bones move the cloth in all of them.

1. Import the rigged character with all its clips (`blender_add_animations` first), so every clip gets the new motion.
2. Set `PARTS`. Read the cloth's colour off the texture, not off a lit render. The `z` box runs 0 to 1 from the feet to the top of the head: start it above the boots and end it at the waist.
3. Run it. It prints how many vertices it found and how far each panel leans.
4. Look at four frames of the run from the back and from three-quarters. Patches of coat still stuck to a leg: raise `NEAR` or add a second colour. Boots or trousers swinging with the coat: narrow the box or lower `NEAR`.
5. A foot still comes through on the highest kick: raise the last number of `THICK`, then `LEAN`. The cloth folds in a hard ridge between the legs: raise `SHARE`. The character must face -Y, as an imported GLB does. In a roll, a fall or a deep lunge the panels can go through the floor or a leg: look at those clips too, and take the panels' keys out where they do.
6. To try again, restore the revision from before the script. Running it twice on one mesh weights the cloth twice.

```python
import math
import bpy  # Before bmesh, which only exists once Blender is loaded.
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

# Each part: colours to match on the texture (hex), a box (0-1 from the model's low corner), and what moves it.
# "only": the bones it may follow. "skirt": True gives long cloth below the hips bones of its own.
PARTS = {
    "coat": {"colours": ["#1d3a3d"], "z": (0.24, 0.55), "skirt": True},
}
NEAR = 0.16       # how far a texture colour may be from the listed one (0-1)
THICK = (0.035, 0.04, 0.06)  # how thick the thigh, shin and foot are, as a share of the height
LEAN = 75         # the furthest it may lean
SHARE = {"front": 0.5, "back": 0.9}  # how much of one side's lean the other side follows; the back lifts as one sheet
LEGS = {"l": ("LeftUpLeg", "LeftLeg", "LeftFoot"), "r": ("RightUpLeg", "RightLeg", "RightFoot")}
HIPS = "Hips"

rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
skin = max((o for o in bpy.context.scene.objects if o.type == "MESH" and any(
    m.type == "ARMATURE" and m.object == rig for m in o.modifiers)), key=lambda o: len(o.data.vertices))
mesh = skin.data

def bone(name):
    found = [b.name for b in rig.data.bones if b.name.split(":")[-1] == name]
    if not found:
        raise SystemExit(f"No bone {name}. Bones: {[b.name for b in rig.data.bones]}")
    return found[0]

LEGS = {s: [bone(n) for n in names] for s, names in LEGS.items()}
HIPS = bone(HIPS)

for b in rig.pose.bones:
    b.matrix_basis = Matrix()
world = np.array(skin.matrix_world)
co = np.empty(len(mesh.vertices) * 3, np.float32)
mesh.vertices.foreach_get("co", co)
co = co.reshape(-1, 3) @ world[:3, :3].T + world[:3, 3]
low, high = co.min(0), co.max(0)
place = (co - low) / (high - low)

def texture():
    for slot in skin.material_slots:
        for node in slot.material.node_tree.nodes:
            if node.type == "BSDF_PRINCIPLED" and node.inputs["Base Color"].is_linked:
                source = node.inputs["Base Color"].links[0].from_node
                while source.type != "TEX_IMAGE":
                    linked = [i for i in source.inputs if i.is_linked]
                    if not linked:
                        break
                    source = linked[0].links[0].from_node
                if source.type == "TEX_IMAGE":
                    return source.image
    raise SystemExit("No base colour texture: give the parts boxes only")

def tint():
    image = texture()
    w, h = image.size
    px = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)[..., :3]
    uv = np.empty(len(mesh.loops) * 2, np.float32)
    mesh.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2) % 1
    at = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get("vertex_index", at)
    seen = px[(uv[:, 1] * (h - 1)).astype(int), (uv[:, 0] * (w - 1)).astype(int)]
    total, count = np.zeros((len(co), 3)), np.bincount(at, minlength=len(co))[:, None]
    np.add.at(total, at, seen)
    return total / np.maximum(count, 1)

edges = np.empty(len(mesh.edges) * 2, np.int32)
mesh.edges.foreach_get("vertices", edges)
edges = edges.reshape(-1, 2)
_, spot = np.unique(np.round((co - low) / max(high - low) * 20000).astype(np.int64), axis=0, return_inverse=True)
spot = spot.ravel()  # vertices on the same place, split only by a UV seam

def settle(mask, rounds=3):
    """Give each vertex the answer most of its neighbours have, so one odd texel doesn't tag a stray patch."""
    value = mask.astype(float)
    for _ in range(rounds):
        near, n = value.copy() * 2, np.full(len(value), 2.0)
        for a, b in ((0, 1), (1, 0)):
            np.add.at(near, edges[:, a], value[edges[:, b]])
            np.add.at(n, edges[:, a], 1)
        value = near / n
        value = (np.bincount(spot, value) / np.bincount(spot))[spot]
    answer = value > 0.5
    small = max(20, answer.sum() // 50)
    for side_of in (True, False):  # drop stray patches, then fill holes
        same = answer == side_of
        links = spot[edges[same[edges[:, 0]] & same[edges[:, 1]]]]
        label = np.arange(spot.max() + 1)
        while True:
            lowest = label.copy()
            np.minimum.at(lowest, links[:, 0], label[links[:, 1]])
            np.minimum.at(lowest, links[:, 1], label[links[:, 0]])
            lowest = lowest[lowest]
            if (lowest == label).all():
                break
            label = lowest
        size = np.bincount(label[spot][same], minlength=len(label))
        answer[same & (size[label[spot]] < small)] ^= True
    return answer

colour = tint() if any(p.get("colours") for p in PARTS.values()) else None
tags = {}
for name, part in PARTS.items():
    mask = np.ones(len(co), bool)
    for axis, key in enumerate("xyz"):
        a, b = part.get(key, (0, 1))
        mask &= (place[:, axis] >= a) & (place[:, axis] <= b)
    if part.get("colours"):
        hexes = [[int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)] for c in part["colours"]]
        mask &= np.min([np.linalg.norm(colour - np.array(c), axis=1) for c in hexes], axis=0) < NEAR
    tags[name] = settle(mask)
    print(f"{name}: {tags[name].sum()} vertices, colour there {np.round(np.median(colour[tags[name]], axis=0) * 255).tolist() if colour is not None and tags[name].any() else '-'}")

groups = {g.index: g.name for g in skin.vertex_groups}
def read(i):
    return {groups[g.group]: g.weight for g in mesh.vertices[i].groups if g.weight > 1e-4 and groups[g.group] in rig.data.bones}

def write(i, w):
    top = sorted(w.items(), key=lambda x: -x[1])[:4]
    total = sum(v for _, v in top)
    for g in list(mesh.vertices[i].groups):
        skin.vertex_groups[g.group].remove([i])
    for name, v in top:
        (skin.vertex_groups.get(name) or skin.vertex_groups.new(name=name)).add([i], v / total, "REPLACE")

for name, part in PARTS.items():
    if "only" in part:
        allowed = [bone(n) for n in part["only"]]
        for i in np.nonzero(tags[name])[0].tolist():
            kept = {b: v for b, v in read(i).items() if b in allowed}
            write(i, kept or {min(allowed, key=lambda b: (rig.matrix_world @ rig.data.bones[b].head_local - Vector(co[i])).length): 1})

skirts = [n for n, p in PARTS.items() if p.get("skirt")]
if skirts:
    cloth = np.any([tags[n] for n in skirts], axis=0)
    top = max((rig.matrix_world @ rig.data.bones[LEGS[s][0]].head_local).z for s in LEGS)
    cloth &= co[:, 2] < top
    if not cloth.any():
        raise SystemExit("No cloth below the hips matched: widen the box or NEAR")
    hem = co[cloth][:, 2].min()
    hips = {s: rig.matrix_world @ rig.data.bones[LEGS[s][0]].head_local for s in LEGS}
    middle = (hips["l"] + hips["r"]) / 2
    side = 1 if hips["l"].x > hips["r"].x else -1
    middle_y, bend = middle.y, (top + hem) / 2  # each panel bends once, half way down
    names = {}
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    into = rig.matrix_world.inverted()
    for s in LEGS:
        for f in ("front", "back"):
            above = rig.data.edit_bones[HIPS]
            for part, z, end in (("upper", top, bend), ("lower", bend, hem)):
                e = rig.data.edit_bones.new(f"skirt_{f}_{s}_{part}")
                e.head = into @ Vector((hips[s].x, middle_y, z))
                e.tail = into @ Vector((hips[s].x, middle_y, end))
                e.parent = above
                e.use_deform = True
                names[f, s, part] = e.name
                above = e
    bpy.ops.object.mode_set(mode="OBJECT")
    smooth = lambda t: t * t * (3 - 2 * t)
    wide = abs(hips["l"].x - hips["r"].x) / 2 + 1e-6
    deep = np.abs(co[cloth][:, 1] - middle_y).max()
    for i in np.nonzero(cloth)[0].tolist():
        x, y, z = co[i]
        drop = smooth(min(1, (top - z) / (0.25 * (top - hem))))
        left = smooth(min(1, max(0, ((x - middle.x) * side / wide + 1) / 2)))
        rear = smooth(min(1, max(0, ((y - middle_y) / (0.5 * deep) + 1) / 2)))
        under = smooth(min(1, max(0, (bend - z) / (0.3 * (top - hem)) + 0.5)))
        w = {b: v * (1 - drop) for b, v in read(i).items()}
        for (f, s, part), n in names.items():
            share = (left if s == "l" else 1 - left) * (rear if f == "back" else 1 - rear)
            w[n] = w.get(n, 0) + drop * share * (under if part == "lower" else 1 - under)
        write(i, {b: v for b, v in w.items() if v > 0.002})

    # Lean each panel only as far as its own cloth would touch the leg, in every clip.
    tall = high[2] - low[2]
    panel = {}
    for f in ("front", "back"):
        for s in LEGS:
            q = co[cloth & ((co[:, 1] > middle_y) == (f == "back")) & (((co[:, 0] - middle.x) * side > 0) == (s == "l"))]
            panel[f, s] = q[:: max(1, len(q) // 400)] - np.array([0, middle_y, top])

    def swung(points, angle):
        """Turn points about the panel's top edge: a positive angle moves the hem away from the body."""
        c, s = math.cos(angle), math.sin(angle)
        return np.stack([points[:, 0], points[:, 1] * c - points[:, 2] * s, points[:, 1] * s + points[:, 2] * c], 1)

    def touches(points, leg, sign):
        """Is any of the cloth inside the leg, or on the wrong side of it?"""
        dx = points[:, None, 0] - leg[None, :, 0]
        dz = points[:, None, 2] - leg[None, :, 2]
        room = (leg[None, :, 3] ** 2) - dx ** 2 - dz ** 2
        return bool(((room > 0) & (points[:, None, 1] * sign < leg[None, :, 1] * sign + np.sqrt(np.maximum(room, 0)))).any())

    def least(points, leg, sign, start=np.zeros(3)):
        for degrees in range(0, LEAN + 1, 3):
            if not touches(swung(points, math.radians(degrees) * sign) + start, leg, sign):
                return degrees
        return LEAN

    data = rig.animation_data
    actions = list(bpy.data.actions) if data else []
    for strip_track in (data.nla_tracks if data else []):
        strip_track.mute = True
    pivot = np.array([0, 0, bend - top])
    for action in actions:
        data.action = action
        if hasattr(data, "action_slot") and not data.action_slot and action.slots:
            data.action_slot = action.slots[0]
        first, last = (round(v) for v in action.frame_range)
        lean = {k: [] for k in names}
        for frame in range(first, last + 1):
            bpy.context.scene.frame_set(frame)
            hipbone = rig.pose.bones[HIPS]
            still = (rig.matrix_world @ hipbone.matrix @ hipbone.bone.matrix_local.inverted() @ rig.matrix_world.inverted()).inverted()
            for s in LEGS:
                upper, lower, foot = (rig.pose.bones[b] for b in LEGS[s])
                joints = [still @ rig.matrix_world @ p for p in (upper.head, lower.head, foot.head, foot.tail)]
                leg = []
                for a, b, thick in zip(joints, joints[1:], THICK):
                    leg += [[*(a.lerp(b, k / 8) - Vector((0, middle_y, top))), thick * tall] for k in range(9)]
                leg = np.array(leg[3:])  # the cloth hangs from the hip itself, so skip the joint
                for f, sign in (("front", -1), ("back", 1)):
                    q = panel[f, s]
                    high_part = q[(q[:, 2] >= pivot[2]) & (q[:, 2] < 0.6 * pivot[2])]
                    low_part = q[q[:, 2] < pivot[2]] - pivot
                    one = least(high_part, leg, sign) if len(high_part) else 0
                    at = swung(pivot[None], math.radians(one) * sign)[0]
                    two = least(low_part, leg, sign, at) if len(low_part) else 0
                    lean[f, s, "upper"].append(one)
                    lean[f, s, "lower"].append(two)
        eased = {}
        for (f, s, part), n in names.items():
            raw = np.maximum(lean[f, s, part], SHARE[f] * np.array(lean[f, "r" if s == "l" else "l", part]))
            wrap = "wrap" if len(raw) > 6 and abs(raw[0] - raw[-1]) < 6 else "edge"
            padded = np.pad(raw[:-1] if wrap == "wrap" else raw, 3, mode=wrap)
            held = np.max([padded[k:len(padded) - 2 + k] for k in range(3)], axis=0)
            line = np.convolve(held, np.array([1, 3, 4, 3, 1]) / 12, mode="valid")
            eased[f, s, part] = np.append(line, line[0]) if wrap == "wrap" else line
        for (f, s, part), n in names.items():
            pb = rig.pose.bones[n]
            pb.rotation_mode = "QUATERNION"
            axes = (rig.matrix_world @ pb.bone.matrix_local).to_3x3().normalized()
            line = eased[f, s, part] - (eased[f, s, "upper"] if part == "lower" else 0)
            for k, angle in enumerate(line):
                turn = Matrix.Rotation(math.radians(angle if f == "back" else -angle), 3, "X")
                pb.rotation_quaternion = (axes.inverted() @ turn @ axes).to_quaternion()
                pb.keyframe_insert("rotation_quaternion", frame=first + k)
            print(f"{action.name} {n}: leans up to {eased[f, s, part].max():.0f} degrees")
    if data and actions:
        data.action = actions[0]

    # The coat always hides the back of the thighs, so that skin can only ever poke through: take it away.
    weight = np.zeros(len(co))
    panels = {skin.vertex_groups[n].index for n in names.values()}
    for v in mesh.vertices:
        weight[v.index] = sum(g.weight for g in v.groups if g.group in panels)
    spots = [Vector(p) for p in co]
    sheet = [tuple(p.vertices) for p in mesh.polygons if weight[list(p.vertices)].mean() > 0.3]
    tree = BVHTree.FromPolygons(spots, sheet)
    turned = skin.matrix_world.to_3x3()
    hidden = []
    for p in mesh.polygons:
        corners = list(p.vertices)
        at = Vector(co[corners].mean(0))
        if weight[corners].max() > 0.02 or at.z < hem + 0.02 * tall or (turned @ p.normal).normalized().y < 0.1:
            continue
        ways = [Vector(w).normalized() for w in ((0, 1, 0), (0.3, 1, 0), (-0.3, 1, 0), (0, 1, -0.2))]
        if all(tree.ray_cast(at + Vector((0, 1e-4, 0)), w, 0.2 * tall)[0] for w in ways):
            hidden.append(p.index)
    cut = bmesh.new()
    cut.from_mesh(mesh)
    cut.faces.ensure_lookup_table()
    bmesh.ops.delete(cut, geom=[cut.faces[i] for i in hidden], context="FACES")
    cut.to_mesh(mesh)
    cut.free()
    print(f"took away {len(hidden)} leg faces the cloth always hides")
```

## Other parts that move wrong

The same `PARTS` list can pin a part to the bones it may follow. It keeps the weights it had on those bones and drops the rest:

```python
PARTS = {
    "satchel": {"colours": ["#6b4423"], "x": (0.6, 1.0), "z": (0.35, 0.5), "only": ["Hips"]},
    "helmet": {"z": (0.88, 1.0), "only": ["Head"]},
    "trousers left": {"colours": ["#2b2b33"], "x": (0.5, 1.0), "z": (0.1, 0.45), "only": ["Hips", "LeftUpLeg", "LeftLeg"]},
}
```

- **Hard things follow one bone**: helmets, pauldrons, belts with pouches, holsters. A hard part shared by two bones bends like rubber.
- **Loose trousers**: one entry per leg, so neither leg pulls the other's cloth.
- **Scarves, tails of hair and capes** need a chain of bones and a spring in the game rather than this script.

Each panel is two stiff bones, so a full run lifts the coat in an arch rather than a ripple. That reads well from a game camera; for a close-up, simulate the cloth and bake it.

Expect the hem's own stretch to go up after the fix: the cloth now opens between the legs. Judge that by looking.
