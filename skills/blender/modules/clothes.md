# Make a coat or skirt move like cloth

An auto-rigger ties each point of the mesh to the nearest bones. A long coat is nearest to the legs, so it wraps round them like trousers: the hem stretches between the knees and a heel comes through the back. This script finds the cloth by its colour, gives it four bones of its own (front and back, left and right) that hang from the hips, and leans them clear of the legs in every clip. The result is ordinary bones and keyframes: nothing to simulate in the game.

Use it when [`rig-check.md`](rig-check.md) and your own eyes both say a coat, skirt, robe or tabard is wrong. Leave clothes that already move well alone.

1. Import the rigged character with all its clips (`blender_add_animations` first), so every clip gets the new motion.
2. Set `PARTS`. Read the cloth's colour off the texture, not off a lit render. The `z` box runs 0 to 1 from the feet to the top of the head: start it above the boots and end it at the waist.
3. Run it. It prints how many vertices it found and how far each panel leans.
4. Look at four frames of the run from the back and from three-quarters. Patches of coat still stuck to a leg: raise `NEAR` or add a second colour. Boots or trousers swinging with the coat: narrow the box or lower `NEAR`.
5. A foot still comes through on the highest kick: raise `LEAN`. The cloth folds in a hard ridge between the legs: raise `SHARE`.
6. To try again, restore the revision from before the script. Running it twice on one mesh weights the cloth twice.

```python
import math
import bpy
import numpy as np
from mathutils import Matrix, Vector

# Each part: colours to match on the texture (hex), a box (0-1 from the model's low corner), and what moves it.
# "only": the bones it may follow. "skirt": True gives long cloth below the hips bones of its own.
PARTS = {
    "coat": {"colours": ["#1d3a3d"], "z": (0.24, 0.55), "skirt": True},
}
NEAR = 0.16       # how far a texture colour may be from the listed one (0-1)
CLEAR = 6         # degrees the cloth stays ahead of the leg
LEAN = 75         # the furthest it may lean
SHARE = 0.5       # how much of one side's lean the other side follows, so the cloth lifts as one sheet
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
    front, back = co[cloth][:, 1].min(), co[cloth][:, 1].max()
    names = {}
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    into = rig.matrix_world.inverted()
    for s in LEGS:
        for f, y in (("front", front), ("back", back)):
            e = rig.data.edit_bones.get(f"skirt_{f}_{s}") or rig.data.edit_bones.new(f"skirt_{f}_{s}")
            e.head = into @ Vector((hips[s].x, middle.y, top))
            e.tail = into @ Vector((hips[s].x, middle.y, hem))
            e.parent = rig.data.edit_bones[HIPS]
            e.use_deform = True
            names[f, s] = e.name
    bpy.ops.object.mode_set(mode="OBJECT")
    smooth = lambda t: t * t * (3 - 2 * t)
    wide = abs(hips["l"].x - hips["r"].x) / 2 + 1e-6
    deep = max(back - middle.y, middle.y - front)
    for i in np.nonzero(cloth)[0].tolist():
        x, y, z = co[i]
        drop = smooth(min(1, (top - z) / (0.25 * (top - hem))))
        left = smooth(min(1, max(0, ((x - middle.x) * side / wide + 1) / 2)))
        rear = smooth(min(1, max(0, ((y - middle.y) / (0.5 * deep) + 1) / 2)))
        w = {b: v * (1 - drop) for b, v in read(i).items()}
        for (f, s), n in names.items():
            w[n] = w.get(n, 0) + drop * (left if s == "l" else 1 - left) * (rear if f == "back" else 1 - rear)
        write(i, {b: v for b, v in w.items() if v > 0.002})

    # Lean each panel far enough to stay outside the leg, in every clip.
    data = rig.animation_data
    reach = {}
    for (f, s), n in names.items():
        q = co[cloth & ((co[:, 1] > middle.y) == (f == "back")) & (((co[:, 0] - middle.x) * side > 0) == (s == "l"))]
        lowest = q[q[:, 2] < hem + 0.15 * (top - hem)]
        reach[f, s] = math.degrees(math.atan2(abs(np.median(lowest[:, 1]) - middle.y), top - hem)) if len(lowest) else 0
    actions = list(bpy.data.actions) if data else []
    for strip_track in (data.nla_tracks if data else []):
        strip_track.mute = True
    for action in actions:
        data.action = action
        if hasattr(data, "action_slot") and not data.action_slot and action.slots:
            data.action_slot = action.slots[0]
        first, last = (round(v) for v in action.frame_range)
        lean = {k: [] for k in names}
        for frame in range(first, last + 1):
            bpy.context.scene.frame_set(frame)
            hipbone = rig.pose.bones[HIPS]
            still = (rig.matrix_world @ hipbone.matrix @ hipbone.bone.matrix_local.inverted() @ rig.matrix_world.inverted()).to_3x3().normalized()
            for (f, s), n in names.items():
                upper, lower, foot = (rig.pose.bones[b] for b in LEGS[s])
                at = rig.matrix_world @ upper.head
                need = 0
                for point, thick in ((rig.matrix_world @ lower.head, 0.05), (rig.matrix_world @ foot.head, 0.06), (rig.matrix_world @ foot.tail, 0.05)):
                    d = still.inverted() @ (point - at)
                    fall = -d.z
                    if math.hypot(d.y, fall) > (top - hem) * 1.25 and fall > (top - hem):
                        continue  # below the hem, so it cannot touch the cloth
                    out = (d.y if f == "back" else -d.y) + thick * (high[2] - low[2])
                    need = max(need, math.degrees(math.atan2(out, max(fall, 0.05))) + CLEAR)
                lean[f, s].append(min(LEAN, max(0, need - reach[f, s])))
        for (f, s), n in names.items():
            raw = np.maximum(lean[f, s], SHARE * np.array(lean[f, "r" if s == "l" else "l"]))
            wrap = "wrap" if len(raw) > 6 and abs(raw[0] - raw[-1]) < 3 else "edge"
            wide_raw = np.pad(raw[:-1] if wrap == "wrap" else raw, 3, mode=wrap)
            held = np.max([wide_raw[k:len(wide_raw) - 2 + k] for k in range(3)], axis=0)
            eased = np.convolve(held, np.array([1, 3, 4, 3, 1]) / 12, mode="valid")
            eased = np.append(eased, eased[0]) if wrap == "wrap" else eased
            pb = rig.pose.bones[n]
            pb.rotation_mode = "QUATERNION"
            frame_axes = (rig.matrix_world @ pb.bone.matrix_local).to_3x3().normalized()
            for k, angle in enumerate(eased):
                turn = Matrix.Rotation(math.radians(angle if f == "back" else -angle), 3, "X")
                pb.rotation_quaternion = (frame_axes.inverted() @ turn @ frame_axes).to_quaternion()
                pb.keyframe_insert("rotation_quaternion", frame=first + k)
            print(f"{action.name} {n}: leans up to {eased.max():.0f} degrees")
    if data and actions:
        data.action = actions[0]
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

Each panel is one stiff bone, so a full run lifts the coat in an arch rather than a ripple. That reads well from a game camera; for a close-up, simulate the cloth and bake it.

Expect the hem's own stretch to go up after the fix: the cloth now opens between the legs. Judge that by looking.
