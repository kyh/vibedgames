# Rig and walk an animal or creature

For a generated or hand-built mesh that is not a person: a fox, a horse, a lizard, a beetle, an ostrich. Three scripts, run in order: measure the body, give it bones, make it walk. Each one is a call to `blender_execute_code`. For a person, use `blender_rig`.

Start from a mesh that will rig: all four feet on the ground, legs apart, seen from the side, tail clear of the legs, mouth closed. Stand it on the floor facing −Y.

## 1. Read the joints off numbers

Guessing joint positions from a picture puts bones outside the body. This prints the centre and size of every separate piece of the mesh at 16 heights: four entries near the ground are the four legs, and where they join is the belly.

```python
import bpy
import numpy as np

STEPS = 16  # slices from the ground to the top

graph = bpy.context.evaluated_depsgraph_get()
parts = []
for o in bpy.context.scene.objects:
    if o.type == "MESH" and not o.hide_render:
        mesh = o.evaluated_get(graph).data
        a = np.empty(len(mesh.vertices) * 3, np.float32)
        mesh.vertices.foreach_get("co", a)
        m = np.array(o.matrix_world)
        parts.append(a.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3])
p = np.concatenate(parts)
low, high = p.min(0), p.max(0)
cell = max(high - low) / 60
print("low", np.round(low, 3).tolist(), "high", np.round(high, 3).tolist())
print("z: centre x, centre y (width x, depth y) of each separate piece at that height")
for z in np.linspace(low[2], high[2], STEPS + 1)[:-1] + (high[2] - low[2]) / STEPS / 2:
    s = p[np.abs(p[:, 2] - z) < (high[2] - low[2]) / STEPS / 2]
    cells = {}
    for i, key in enumerate(map(tuple, np.floor((s[:, :2] - low[:2]) / cell).astype(int))):
        cells.setdefault(key, []).append(i)
    found = []
    while cells:
        todo, members = [next(iter(cells))], []
        while todo:
            x, y = todo.pop()
            if (x, y) in cells:
                members += cells.pop((x, y))
                todo += [(x + i, y + j) for i in (-1, 0, 1) for j in (-1, 0, 1)]
        q = s[members]
        if len(q) > 6:
            a, b = q.min(0), q.max(0)
            found.append((b[1], f"{(a[0] + b[0]) / 2:+.2f}, {(a[1] + b[1]) / 2:+.2f} ({b[0] - a[0]:.2f}, {b[1] - a[1]:.2f})"))
    print(f"{z:.2f}:  " + "   ".join(text for _, text in sorted(found)))
```

Then get `blender_preview` angles from the side and the front, and write down where each joint is. Take across and front-to-back from the numbers, and which height is the knee from the picture.

## 2. Add the bones

Fill in `BONES`. This example is a fox about 1.2 m tall at the ears, with its origin at the middle of the body; every number has to change for yours.

- Name legs `Front…_L`, `Back…_R` and so on, and end each leg with a `…Foot_…` bone. The walk script finds them by name.
- An animal's back leg has three segments above the toes (thigh, shin, hock), and the front leg two (upper, lower). The back knee points forward and the hock points back.
- Put a little bend in every leg. A leg drawn dead straight has no direction to fold in.
- Two or more bones in the spine, one or two in the neck, three or more in a long tail.

```python
import bpy
import numpy as np
from mathutils import Vector

# name: (parent, head, tail) in metres. A chain shares points: each head sits on its parent's tail.
BONES = {
    "Hips": ("", (0, 0.10, 0.10), (0, -0.10, 0.10)),
    "Spine": ("Hips", (0, -0.10, 0.10), (0, -0.32, 0.09)),
    "Chest": ("Spine", (0, -0.32, 0.09), (0, -0.52, 0.12)),
    "Neck": ("Chest", (0, -0.52, 0.12), (0, -0.66, 0.30)),
    "Head": ("Neck", (0, -0.66, 0.30), (0, -0.93, 0.24)),
    "Tail1": ("Hips", (0, 0.17, 0.12), (0, 0.38, 0.13)),
    "Tail2": ("Tail1", (0, 0.38, 0.13), (0, 0.58, 0.15)),
    "Tail3": ("Tail2", (0, 0.58, 0.15), (0, 0.92, 0.20)),
    "FrontUpper_L": ("Chest", (0.10, -0.50, 0.02), (0.11, -0.47, -0.17)),
    "FrontLower_L": ("FrontUpper_L", (0.11, -0.47, -0.17), (0.11, -0.52, -0.50)),
    "FrontFoot_L": ("FrontLower_L", (0.11, -0.52, -0.50), (0.12, -0.62, -0.60)),
    "FrontUpper_R": ("Chest", (-0.10, -0.50, 0.02), (-0.12, -0.48, -0.17)),
    "FrontLower_R": ("FrontUpper_R", (-0.12, -0.48, -0.17), (-0.14, -0.54, -0.50)),
    "FrontFoot_R": ("FrontLower_R", (-0.14, -0.54, -0.50), (-0.17, -0.65, -0.60)),
    "BackUpper_L": ("Hips", (0.10, 0.08, 0.06), (0.11, 0.00, -0.14)),
    "BackLower_L": ("BackUpper_L", (0.11, 0.00, -0.14), (0.12, 0.16, -0.33)),
    "BackHock_L": ("BackLower_L", (0.12, 0.16, -0.33), (0.14, 0.14, -0.52)),
    "BackFoot_L": ("BackHock_L", (0.14, 0.14, -0.52), (0.16, 0.05, -0.60)),
    "BackUpper_R": ("Hips", (-0.10, 0.08, 0.06), (-0.10, -0.02, -0.14)),
    "BackLower_R": ("BackUpper_R", (-0.10, -0.02, -0.14), (-0.08, 0.13, -0.33)),
    "BackHock_R": ("BackLower_R", (-0.08, 0.13, -0.33), (-0.09, 0.10, -0.52)),
    "BackFoot_R": ("BackHock_R", (-0.09, 0.10, -0.52), (-0.12, 0.00, -0.60)),
}
RIG = "Creature"
STIFF = {}  # separate objects that ride on one bone and never bend, such as {"Saddlebags": "Hips", "Bell": "Chest"}
SHELL = None  # for a beetle, crab or tortoise: the height of the shell's lower rim. Legs move nothing above it, so it stays stiff

skins = [o for o in bpy.context.scene.objects if o.type == "MESH" and not o.hide_render]
old = bpy.data.objects.get(RIG)
if old:
    bpy.data.objects.remove(old, do_unlink=True)
for o in skins:
    m = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = m
    for mod in [m for m in o.modifiers if m.type == "ARMATURE"]:
        o.modifiers.remove(mod)
    o.vertex_groups.clear()

def alone(*objects):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[-1]

alone(*skins)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
rig = bpy.data.objects.new(RIG, bpy.data.armatures.new(RIG))
bpy.context.scene.collection.objects.link(rig)
alone(rig)
bpy.ops.object.mode_set(mode="EDIT")
for name, (parent, head, tail) in BONES.items():
    b = rig.data.edit_bones.new(name)
    b.head, b.tail = head, tail
    b.align_roll(Vector((1, 0, 0)))  # every bone bends about its own Z, across the body
    if parent:
        b.parent = rig.data.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")

# Bone heat fails on holes, loose shells and split seams, which generated meshes have. Weight a sealed copy instead.
copies = []
for o in [o for o in skins if o.name not in STIFF]:
    c = o.copy()
    c.data = o.data.copy()
    bpy.context.scene.collection.objects.link(c)
    copies.append(c)
alone(*copies)
if len(copies) > 1:
    bpy.ops.object.join()
sealed = bpy.context.view_layer.objects.active
seal = sealed.modifiers.new("seal", "REMESH")
seal.mode, seal.voxel_size = "VOXEL", max(sealed.dimensions) / 160
bpy.ops.object.modifier_apply(modifier=seal.name)
# A crumb that touches nothing leaves bone heat unsolved for the whole body, so weight the body alone. Crumbs follow the nearest skin.
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.mesh.separate(type="LOOSE")
bpy.ops.object.mode_set(mode="OBJECT")
pieces = sorted(bpy.context.selected_objects, key=lambda o: len(o.data.vertices))
sealed = pieces.pop()
for o in pieces:
    bpy.data.objects.remove(o, do_unlink=True)

# Bone heat also gives up on small triangles: weight at 20 m, then shrink back.
def resize(factor):
    for o in (sealed, rig):
        o.scale = (factor, factor, factor)
    alone(sealed, rig)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

grow = 20 / max(sealed.dimensions)
resize(grow)
bpy.ops.object.parent_set(type="ARMATURE_AUTO")
sealed.parent = None
resize(1 / grow)
bare = sum(not v.groups for v in sealed.data.vertices)
print(f"sealed copy: {len(sealed.data.vertices)} vertices, {bare} got no weight")
if bare > len(sealed.data.vertices) / 10:
    raise SystemExit("Weights failed: check that every bone lies inside the body")

legs = {n for n in BONES if n.split("_")[0].endswith(("Upper", "Lower", "Hock", "Foot"))}

def above(o, v):
    return SHELL is not None and (o.matrix_world @ v.co).z > SHELL

for o in skins:
    for name in BONES:
        o.vertex_groups.new(name=name)
    if o.name in STIFF:
        o.vertex_groups[STIFF[o.name]].add(range(len(o.data.vertices)), 1, "REPLACE")
        o.modifiers.new("Armature", "ARMATURE").object = rig
        o.parent = rig
        continue
    copy = o.modifiers.new("copy", "DATA_TRANSFER")
    copy.object, copy.use_vert_data = sealed, True
    copy.data_types_verts = {"VGROUP_WEIGHTS"}
    copy.vert_mapping = "POLYINTERP_NEAREST"
    alone(o)
    bpy.ops.object.modifier_apply(modifier=copy.name)
    for v in o.data.vertices:
        top = sorted(((g.weight, g.group) for g in v.groups if not (above(o, v) and o.vertex_groups[g.group].name in legs)), reverse=True)[:4]
        total = sum(w for w, _ in top)
        for g in [g.group for g in v.groups]:
            o.vertex_groups[g].remove([v.index])
        for w, g in top:
            if total > 0:
                o.vertex_groups[g].add([v.index], w / total, "REPLACE")
    o.modifiers.new("Armature", "ARMATURE").object = rig
    o.parent = rig
bpy.data.objects.remove(sealed, do_unlink=True)

graph = np.concatenate([np.array([o.matrix_world @ v.co for v in o.data.vertices]) for o in skins])
low, high = graph.min(0), graph.max(0)
for name, (_, head, tail) in BONES.items():
    for p in (head, tail):
        if any(p[i] < low[i] - 0.01 or p[i] > high[i] + 0.01 for i in range(3)):
            print(f"{name} pokes out of the body at {p}")
print(f"{RIG}: {len(BONES)} bones on {[o.name for o in skins]}")
```

Look at a shell or a heavy plate while it walks: automatic weights let the legs under it pull its rim about. Set `SHELL` to the height of the lower rim and run it again. Then only the legs below that height bend, and the tops of the legs stretch a little out of sight.

Bags, bells, saddles and armour plates that are separate objects go in `STIFF`: each rides on one bone and keeps its shape. Leave them out of the generator's pictures, so they don't come fused to a leg.

Bones that poke out of the body, or a leg that gets no weight, mean a joint is in the wrong place: fix `BONES` and run it again. It replaces the old rig.

## 3. Make it walk

The script plants each foot, slides it back at one steady speed, lifts it and swings it forward, then solves the legs to reach. It prints the speed to move the body at in the game, which is what stops the feet from skating.

```python
import math
import bpy
from mathutils import Matrix, Vector

RIG = "Creature"
CLIP = "walk"
SECONDS = 0.9   # one full cycle
STRIDE = 0.34   # metres a foot moves back while it is on the ground
DOWN = 0.62     # share of the cycle each foot is down: about 0.62 walk, 0.42 trot; under 0.5 leaves the ground
CROUCH = 0.035  # how far the body sinks from the rest pose, so legs have some bend left to reach with
LIFT = 0.10     # how high a foot is picked up
BOB = 0.012     # how far the hips rise and fall
# foot bone: when its step starts, as a share of the cycle. Other gaits: the table below.
FEET = {"BackFoot_L": 0.0, "FrontFoot_L": 0.25, "BackFoot_R": 0.5, "FrontFoot_R": 0.75}
HIPS = "Hips"
# bone: (degrees, waves per cycle, delay) about the axis across the body (X) or up (Z).
SWAY = {"Head": ("X", 5, 2, 0.1), "Neck": ("X", 4, 2, 0.0), "Tail1": ("Z", 9, 1, 0.0),
        "Tail2": ("Z", 12, 1, 0.12), "Tail3": ("Z", 14, 1, 0.24), "Spine": ("Z", 5, 1, 0.0), "Chest": ("Z", -5, 1, 0.0)}

rig = bpy.data.objects[RIG]
fps = bpy.context.scene.render.fps / bpy.context.scene.render.fps_base
frames = round(SECONDS * fps)
data = rig.animation_data or rig.animation_data_create()
data.action = None
if CLIP in bpy.data.actions:
    bpy.data.actions.remove(bpy.data.actions[CLIP])
for b in rig.pose.bones:
    b.matrix_basis = Matrix()
    b.rotation_mode = "QUATERNION"
bpy.context.view_layer.update()
action = bpy.data.actions.new(CLIP)
data.action = action
rest = {b.name: b.matrix.copy() for b in rig.pose.bones}

def limb(foot):
    chain, b = [], rig.pose.bones[foot].parent
    while b and b.name.split("_")[0].startswith(foot.split("Foot")[0]):
        chain.insert(0, b.name)
        b = b.parent
    return chain

def swing(b, to):
    """Turn a bone about its head until its tail points at a place."""
    turn = (b.tail - b.head).rotation_difference(to - b.head).to_matrix().to_4x4()
    b.matrix = Matrix.Translation(b.head) @ turn @ Matrix.Translation(-b.head) @ b.matrix
    bpy.context.view_layer.update()

def reach(chain, goal):
    """Put the end of a limb on the goal. A third bone (a hock) keeps its rest angle; the first two bend the way they do at rest, forwards or sideways."""
    upper, lower = (rig.pose.bones[n] for n in chain[:2])
    aim = goal.copy()
    if len(chain) > 2:
        hock = rig.data.bones[chain[2]]
        aim -= hock.tail_local - hock.head_local
    first, second = rig.data.bones[chain[0]], rig.data.bones[chain[1]]
    one, two = first.length, second.length
    line, knee = second.tail_local - first.head_local, first.tail_local - first.head_local
    to = aim - upper.head
    far = min(max(to.length, abs(one - two) * 1.01), (one + two) * 0.999)
    out = line.rotation_difference(to) @ (knee - knee.project(line)).normalized()
    along = (one**2 + far**2 - two**2) / (2 * far)
    swing(upper, upper.head + to.normalized() * along + out * math.sqrt(max(one**2 - along**2, 0)))
    swing(lower, aim)
    if len(chain) > 2:
        swing(rig.pose.bones[chain[2]], goal)
    return (rig.pose.bones[chain[-1]].tail - goal).length

missed = {}
for k in range(frames + 1):
    t = (k % frames) / frames
    for b in rig.pose.bones:
        b.matrix_basis = Matrix()
    bpy.context.view_layer.update()
    hips = rig.pose.bones[HIPS]
    hips.matrix = Matrix.Translation((0, 0, BOB * math.cos(4 * math.pi * t) - BOB - CROUCH)) @ rest[HIPS]
    bpy.context.view_layer.update()
    for name, (axis, degrees, waves, delay) in SWAY.items():
        b = rig.pose.bones[name]
        spin = Matrix.Rotation(math.radians(degrees * math.sin(2 * math.pi * (waves * t - delay))), 4, axis)
        b.matrix = Matrix.Translation(b.head) @ spin @ Matrix.Translation(-b.head) @ b.matrix
        bpy.context.view_layer.update()
    for foot, start in FEET.items():
        chain = limb(foot)
        p = (t - start) % 1
        air = 1 - DOWN
        if p < air:  # swing forward
            u = p / air
            ease = u * u * (3 - 2 * u)
            along, up, tip = STRIDE * (0.5 - ease), LIFT * math.sin(math.pi * u), 35 * math.sin(math.pi * min(1, u * 1.4))
        else:  # on the ground, straight back at one speed
            u = (p - air) / DOWN
            along, up, tip = STRIDE * (u - 0.5), 0, 0
        ankle = rest[foot].to_translation() + Vector((0, along, up))
        missed[foot] = max(missed.get(foot, 0), reach(chain, ankle))
        b = rig.pose.bones[foot]
        end = rig.pose.bones[chain[-1]].tail
        b.matrix = Matrix.Translation(end) @ Matrix.Rotation(math.radians(tip), 4, "X") @ rest[foot].to_3x3().to_4x4()
        bpy.context.view_layer.update()
    for b in rig.pose.bones:
        b.keyframe_insert("rotation_quaternion", frame=k + 1)
        if b.name == HIPS or not b.parent:
            b.keyframe_insert("location", frame=k + 1)
print(f"{CLIP}: {frames} frames, loops. Move the body at {STRIDE / (DOWN * SECONDS):.2f} m/s and the feet stay planted.")
for foot, m in missed.items():
    if m > 0.005:
        print(f"{foot} fell {m * 100:.1f} cm short: shorten STRIDE or deepen CROUCH")
```

| Gait         | `SECONDS`   | `DOWN` | `BOB` | `FEET` in the order above |
| ------------ | ----------- | ------ | ----- | ------------------------- |
| Walk         | 0.8 to 1.2  | 0.62   | 0.012 | 0, 0.25, 0.5, 0.75        |
| Trot         | 0.45 to 0.6 | 0.42   | 0.03  | 0, 0.5, 0.5, 0            |
| Pace (camel) | 0.6 to 0.8  | 0.45   | 0.02  | 0, 0, 0.5, 0.5            |

- `STRIDE`, `LIFT`, `CROUCH` and `BOB` are metres on this fox. Scale them with the length of the leg: a stride of half to two thirds of it walks, more than that needs a deeper crouch.
- Two legs (a bird, a raptor): only the `Back…` legs, with `FEET = {"BackFoot_L": 0, "BackFoot_R": 0.5}`. On a bird the thigh hides in the feathers, and the joint you see halfway down is the hock. A bird 2.4 m tall walked well with `SECONDS` 0.9, `STRIDE` 0.55, `DOWN` 0.62, `CROUCH` 0.05, `LIFT` 0.18, and ran with 0.6, 0.8, 0.38, 0.10, 0.25 and `BOB` 0.04. Set `SHELL` to the height of the lower edge of the body feathers, so the legs don't drag the wings and tail about, then even out the thighs with `SMOOTH = 3` in [`rig-check.md`](rig-check.md).
- Six or eight legs: add a `Mid…` leg to `BONES` and its foot to `FEET`. Legs that stick out sideways work the same: draw them that way in `BONES`. Insects move the first and last leg on one side with the middle leg on the other, then swap: `{"FrontFoot_L": 0, "MidFoot_R": 0, "BackFoot_L": 0, "FrontFoot_R": 0.5, "MidFoot_L": 0.5, "BackFoot_R": 0.5}`. Keep `STRIDE` under half a leg, and take the spine, neck and tail lines you have no bones for out of `SWAY`.
- Run it once per clip with another `CLIP` name. `STRIDE = 0` with a slow `SWAY` makes an idle.
- Attacks, falls and gallops need their own keyframes. Start each from the haunches, then the spine, then the head or claw (`game-feel` → `references/body-weight.md`).
- Good for animals in the background or seen from a distance. The walk holds up better than the trot, which stays close to a quick walk and pinches the hock on a high step. An animal the camera follows needs hand-set keyframes on top.

## 4. Check it

Run [`rig-check.md`](rig-check.md) with `CLIPS = True`, then look at four frames from the side and from the front. Check that no foot is under the floor, that both knees and hocks fold the right way, and that the first and last frames match. In the game, move the body at the printed speed.
