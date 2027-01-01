# Check and repair a rig before the game does

A bad rig looks fine standing still. The coat tears, the armpit pinches or the skirt follows one leg only when the character moves, and by then it is in the game. This script bends the character six ways a game will (arms down, up and forward, head turned, a stride on each leg) or steps through its real clips, and prints which edges of the mesh stretch, by how much, and which bones they sit between. Asked to, it also repairs the weights.

Run it on every rig that comes back from a generator, and again after changing weights. It needs no pictures and takes a few seconds. Pass it as `code` to `blender_execute_code` and read `result.stdout`.

```python
import math
import bpy
import numpy as np
from mathutils import Matrix, Vector

RIG = ""        # armature name; empty means the only one in the scene
CLIPS = False   # True: measure every clip in the scene instead of the test poses
POSES = {}      # own poses for a creature: {"trot": [("FrontLeg_L", "X", 35), ...]}, degrees about a world axis
SMOOTH = 0      # repair: rounds of evening out the weights where the mesh stretches; 3 is a good start

def die(text):
    raise SystemExit(text)

rigs = [o for o in bpy.context.scene.objects if o.type == "ARMATURE" and (not RIG or o.name == RIG)]
if len(rigs) != 1:
    die(f"Set RIG to one of: {[o.name for o in rigs] or 'no armature in this scene'}")
rig = rigs[0]
skins = [o for o in bpy.context.scene.objects if o.type == "MESH" and not o.hide_render
         and any(m.type == "ARMATURE" and m.object == rig for m in o.modifiers)]
if not skins:
    die(f"No mesh follows {rig.name}")
data = rig.animation_data or rig.animation_data_create()
# Clips stacked on the rig and modifiers that add vertices would spoil the measurement: off now, back on at the end.
paused = [(t, "mute", t.mute) for t in data.nla_tracks]
paused += [(m, "show_viewport", m.show_viewport) for o in skins for m in o.modifiers if m.type != "ARMATURE"]
for thing, switch, _ in paused:
    setattr(thing, switch, switch == "mute")
old, was = bpy.data.actions.get("rig_check"), data.action
if old and was == old:
    was = None
data.action = None
if old:
    bpy.data.actions.remove(old)

def rest():
    for b in rig.pose.bones:
        b.matrix_basis = Matrix()
    bpy.context.view_layer.update()

def points():
    graph = bpy.context.evaluated_depsgraph_get()
    out = []
    for o in skins:
        mesh = o.evaluated_get(graph).data
        a = np.empty(len(mesh.vertices) * 3, np.float32)
        mesh.vertices.foreach_get("co", a)
        m = np.array(o.matrix_world)
        out.append(a.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3])
    return np.concatenate(out)

edges, weights, start = [], [], 0
crowded = loose = 0
for o in skins:
    a = np.empty(len(o.data.edges) * 2, np.int32)
    o.data.edges.foreach_get("vertices", a)
    edges.append(a.reshape(-1, 2) + start)
    start += len(o.data.vertices)
    names = {g.index: g.name for g in o.vertex_groups if g.name in rig.data.bones}
    for v in o.data.vertices:
        w = sorted(((g.weight, names[g.group]) for g in v.groups if g.group in names and g.weight > 1e-4), reverse=True)
        crowded += len(w) > 4
        loose += not w
        weights.append(w)
edges = np.concatenate(edges)
rest()
base = points()
low, high = base.min(0), base.max(0)
tall = max(high - low)
length = np.linalg.norm(base[edges[:, 0]] - base[edges[:, 1]], axis=1)
# Vertices split along a UV seam sit on the same spot at rest and must stay together.
_, spot = np.unique(np.round((base - low) / tall * 20000).astype(np.int64), axis=0, return_inverse=True)
spot = spot.ravel()
order = np.argsort(spot, kind="stable")
twins = np.stack([order[:-1], order[1:]], 1)[spot[order[:-1]] == spot[order[1:]]]

def plain(name):
    return name.split(":")[-1].lower().replace("_", "").replace(".", "").replace(" ", "")

def find(*options):
    for b in rig.pose.bones:
        if plain(b.name) in options:
            return b.name

def limb(side, *parts):
    s = side[0]
    return find(*[f"{side}{p}" for p in parts], *[f"{p}{s}" for p in parts], *[f"{p}{side}" for p in parts])

poses = dict(POSES)
if not poses and not CLIPS:
    arm = {s: limb(s, "arm", "upperarm", "uparm") for s in ("left", "right")}
    leg = {s: limb(s, "upleg", "thigh", "upperleg") for s in ("left", "right")}
    shin = {s: limb(s, "leg", "calf", "shin", "lowerleg") for s in ("left", "right")}
    head = find("head")
    if None in [*arm.values(), *leg.values(), *shin.values(), head]:
        die("Not a humanoid rig: set POSES, or CLIPS to measure its clips. Bones: "
            + ", ".join(b.name for b in rig.pose.bones))

    def side(s):
        return 1 if (rig.matrix_world @ rig.pose.bones[arm[s]].head).x > low[0] / 2 + high[0] / 2 else -1

    def slope(s):  # degrees the upper arm hangs below horizontal at rest
        b = rig.pose.bones[arm[s]]
        d = (rig.matrix_world.to_3x3() @ (b.tail - b.head)).normalized()
        return math.degrees(math.asin(max(-1, min(1, -d.z))))

    down = {s: (arm[s], "Y", side(s) * (75 - slope(s))) for s in arm}
    up = {s: (arm[s], "Y", side(s) * (-50 - slope(s))) for s in arm}
    level = {s: (arm[s], "Y", side(s) * -slope(s)) for s in arm}
    poses = {
        "arms down": list(down.values()),
        "arms up": list(up.values()),
        "arms forward": [x for s in arm for x in (level[s], (arm[s], "Z", side(s) * -75))],
        "head turned": [(head, "Z", 60)],
    }
    for a, b in (("left", "right"), ("right", "left")):
        poses[f"stride, {a} leg first"] = [*down.values(), (leg[a], "X", -40), (shin[a], "X", 25),
                                          (leg[b], "X", 30), (shin[b], "X", 30)]

def turn(name, axis, degrees):
    b = rig.pose.bones[name]
    at = rig.matrix_world @ b.head
    spin = Matrix.Translation(at) @ Matrix.Rotation(math.radians(degrees), 4, axis) @ Matrix.Translation(-at)
    b.matrix = rig.matrix_world.inverted() @ spin @ rig.matrix_world @ b.matrix
    bpy.context.view_layer.update()

def owner(i):
    return weights[i][0][1].split(":")[-1] if weights[i] else "no bone"

def report(label):
    now = points()
    grown = (np.linalg.norm(now[edges[:, 0]] - now[edges[:, 1]], axis=1) - length) / tall * 100
    gap = np.linalg.norm(now[twins[:, 0]] - now[twins[:, 1]], axis=1) / tall * 100 if len(twins) else np.zeros(1)
    bad = np.nonzero(grown > 2)[0]
    print(f"{label:24} longest stretch {grown.max():5.1f}%   edges over 2%: {len(bad):5}   seams open: {(gap > 0.2).sum()}")
    spots = {}
    for e in bad:
        i, j = edges[e]
        spots.setdefault(" | ".join(sorted({owner(i), owner(j)})), []).append(e)
    for bones, group in sorted(spots.items(), key=lambda x: -len(x[1]))[:3]:
        mid = (np.median(base[edges[group, 0]], axis=0) - low) / (high - low)
        print(f"    {len(group):5} at {bones}: height {mid[2]:.2f}, across {mid[0]:.2f}, depth {mid[1]:.2f}")

def pose(label):
    rest()
    if CLIPS:
        name, frame = label
        data.action = bpy.data.actions[name]
        if hasattr(data, "action_slot") and not data.action_slot and data.action.slots:
            data.action_slot = data.action.slots[0]
        bpy.context.scene.frame_set(frame)
    else:
        for t in poses[label]:
            turn(*t)

labels = list(poses)
if CLIPS:
    labels = [(a.name, round(f)) for a in bpy.data.actions for f in np.linspace(*a.frame_range, 7)[:-1]]

if SMOOTH:
    names = [b.name for b in rig.data.bones]
    column = {n: i for i, n in enumerate(names)}
    share = np.zeros((spot.max() + 1, len(names)))  # one row per place, so both sides of a seam stay equal
    for i, w in enumerate(weights):
        for value, n in w:
            share[spot[i], column[n]] = value
    joined = spot[edges]
    joined = np.unique(np.sort(joined[joined[:, 0] != joined[:, 1]], 1), axis=0)

    def beside(values):
        total = np.zeros((len(share), values.shape[1]))
        for a, b in (joined.T, joined.T[::-1]):
            for c in range(values.shape[1]):
                total[:, c] += np.bincount(a, values[b, c], len(share))
        return total

    count = np.maximum(beside(np.ones((len(share), 1))), 1)

    def store():
        kept = np.where(share < np.sort(share, 1)[:, [-4]], 0, share)
        kept /= np.maximum(kept.sum(1, keepdims=True), 1e-9)
        first = 0
        for o in skins:
            last = first + len(o.data.vertices)
            for n in names:
                group = o.vertex_groups.get(n) or o.vertex_groups.new(name=n)
                group.remove(range(last - first))
                values = kept[spot[first:last], column[n]]
                for i in np.nonzero(values > 1e-3)[0]:
                    group.add([int(i)], float(values[i]), "REPLACE")
            first = last

    for _ in range(SMOOTH):
        near = np.zeros((len(share), 1))
        for label in labels:
            pose(label)
            now = points()
            grown = np.linalg.norm(now[edges[:, 0]] - now[edges[:, 1]], axis=1) - length
            near[spot[edges[grown > tall / 100].ravel()]] = 1
        for _ in range(4):
            near = np.maximum(near, beside(near) > 0)
        for _ in range(10):
            share += near * 0.5 * (beside(share) / count - share)
        store()
    crowded = 0

print(f"{rig.name}: {len(rig.pose.bones)} bones, {len(base)} vertices, {loose} follow no bone, {crowded} follow more than 4")
print("Stretch is an edge's extra length as a share of the model's largest side. Places run 0-1 from the low corner.")
if CLIPS:
    for label in labels:
        pose(label)
        report(f"{label[0]} @{label[1]}")
    data.action = was
    rest()
else:
    check = bpy.data.actions.new("rig_check")
    for n, label in enumerate(labels, 1):
        pose(label)
        report(label)
        data.action = check
        for b in rig.pose.bones:
            b.rotation_mode = "QUATERNION"
            b.keyframe_insert("rotation_quaternion", frame=n)
            b.keyframe_insert("location", frame=n)
        data.action = None
    rest()
    data.action = check
    print("Look at them: blender_preview with mode frames, frames 1 to", len(poses))
for thing, switch, value in paused:
    setattr(thing, switch, value)
```

## Read the result

| Line                                  | What it means                                                                                                                                         |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `follow no bone` above 0              | Those vertices stay behind when the character walks off. Always fix.                                                                                  |
| `follow more than 4` above 0          | three.js keeps four bones per vertex, so the game shows something else than Blender does. Keep the four strongest.                                    |
| `seams open` above 0                  | The surface splits along a texture seam. Always fix: both sides of a seam need the same weights.                                                      |
| `edges over 2%`                       | Where to look, not a verdict. Tight clothes on a good rig give 0 to 40. Loose trousers and coats give more and can still look right.                  |
| One pair of bones holds all the edges | The mesh there is shared by two parts that should part: two legs under a coat, an arm and a chest. [`clothes.md`](clothes.md) fixes coats and skirts. |

Then look. Without `CLIPS` it leaves an action named `rig_check` with one pose per frame, so `blender_preview` with `mode: "frames"` and `frames: [1, 2, 3, 4, 5, 6]` shows every pose. Fix only what looks wrong there: a rule applied to a part that was fine usually makes it worse. Run the check again after the fix and compare the same poses.

## Repair it

Set `SMOOTH = 3` and run the same script again. It evens out the weights around every place that stretches, leaves the rest alone, then prints the new numbers to compare with the first run.

- It is the first thing to try on a generated rig: on two rigs of a mechanic it took the worst stretch from 3.7% to 1.9% and from 6.5% to 4.1%, and closed a tear in a coil of rope. More rounds give less each time. Too many make an elbow or a knee bend like rubber.
- With `CLIPS = True` it repairs for the clips the game will play instead of the test poses. Import the walk, the run and the attack first.
- A rope, bag or strap that still stretches is fused to two parts that move apart. Leave it out of the pictures, model it on its own and parent it to one bone.

Each run edits the scene, so a repair that made things worse is undone by restoring the revision before it.

Remove the poses before exporting, or the game gets them as a clip:

```python
bpy.data.actions.remove(bpy.data.actions["rig_check"])
```

A creature has no standard bone names, so give it poses in `POSES`, or set `CLIPS = True` once it has a walk.
