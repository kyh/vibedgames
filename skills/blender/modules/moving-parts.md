# Turn wheels, rods, propellers and gears

For a vehicle or a machine whose parts keep their shape and turn: no skeleton, one named clip, a loop with no jump. A part that opens once (a door, a hatch, a lid) needs only its origin on the hinge and two keys of its own.

Build it so it can move before adding detail:

- Every part that turns is its own object, and its origin is on the axle. A wheelset that turns as one (two wheels and their axle) is one object.
- A coupling rod pins to the wheel off its centre, on a crank pin. Pictures often draw the rod through the hubs, where it could never move: put the pin at about 40% of the wheel's radius. On a real engine the right side sits a quarter turn behind the left, so model the two pins 90° apart.
- Copy one wheel mesh to every place that uses it (`other.data = wheel.data`): the file stores it once.
- Join everything that stays still into one body. Each object that is left is a draw call and, with `bake_size`, a texture set of its own.
- A generated model comes as one fused lump. Leave the wheels out of its pictures, or cut them off, and build them as separate parts.

```python
import math
import bpy
from mathutils import Matrix, Vector

CLIP = "drive"
SECONDS = 2.0  # one turn of a part with ratio 1
# part: (axle it turns about, in world space, turns per clip). A minus turns it the other way.
# Whole numbers only, or the loop jumps. Meshed gears: the inverse of their tooth counts.
SPIN = {"Wheels_Front": ("X", 1), "Wheels_Middle": ("X", 1), "Wheels_Rear": ("X", 1)}
# rod: (wheel it is pinned to, the world place of that pin now). It is carried round without tilting.
RODS = {"Rod_L": ("Wheels_Middle", (0.62, 0.17, 0.40)), "Rod_R": ("Wheels_Middle", (-0.62, 0.0, 0.57))}

scene = bpy.context.scene
fps = scene.render.fps / scene.render.fps_base
frames = round(SECONDS * fps)
steps = 24 * max(abs(turns) for _, turns in SPIN.values())  # enough keys that a rod follows the pin
old = bpy.data.actions.get(CLIP)
if old:
    bpy.data.actions.remove(old)
action = bpy.data.actions.new(CLIP)  # one action for every part, so the GLB gets one clip
rest = {n: bpy.data.objects[n].matrix_world.copy() for n in [*SPIN, *RODS]}

def turn(name, share):
    axis, turns = SPIN[name]
    hub = rest[name].to_translation()
    return Matrix.Translation(hub) @ Matrix.Rotation(2 * math.pi * turns * share, 4, axis) @ Matrix.Translation(-hub)

for name in rest:
    o = bpy.data.objects[name]
    o.rotation_mode = "QUATERNION"
    data = o.animation_data or o.animation_data_create()
    data.action = action
    data.action_slot = action.slots.new("OBJECT", name)
    last = None
    for k in range(steps + 1):
        share = k / steps
        if name in SPIN:
            place = turn(name, share) @ rest[name]
        else:
            wheel, pin = RODS[name]
            place = Matrix.Translation(turn(wheel, share) @ Vector(pin) - Vector(pin)) @ rest[name]
        o.matrix_world = place
        if last:
            o.rotation_quaternion.make_compatible(last)
        last = o.rotation_quaternion.copy()
        o.keyframe_insert("location", frame=share * frames)
        o.keyframe_insert("rotation_quaternion", frame=share * frames)

for bag in action.layers[0].strips[0].channelbags:
    for curve in bag.fcurves:
        for key in curve.keyframe_points:
            key.interpolation = "LINEAR"
scene.frame_start, scene.frame_end = 0, frames
for name, (_, turns) in SPIN.items():
    corners = [(rest[name] @ Vector(c)).z for c in bpy.data.objects[name].bound_box]
    radius = (max(corners) - min(corners)) / 2
    print(f"{name}: radius {radius:.2f} m, so as a wheel it rolls at {2 * math.pi * radius * abs(turns) / SECONDS:.2f} m/s")
```

Move the vehicle at the printed speed, and scale the clip's playback rate with its speed: `action.timeScale = speed / printed`. A negative rate drives it backwards. A game that already knows the distance travelled can skip the clip and turn the wheels itself.

Check it with `blender_preview` in `frames` mode at four frames from the left and the right: every pin sits in its rod's eye, no spoke passes through the frame, and frame 0 matches the last. After export, `asset_inspect_model` should list one clip.
