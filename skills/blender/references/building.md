# Build a model from measurements

How to build a prop, vehicle, building or simple creature by hand in Blender from a picture or a brief. For a character read [`character.md`](character.md) instead: it builds one from measured parts, and its helpers (`from parts import *`) and `blender_measure` save time here too. For fur, a realistic face or a soft shape with no clear parts, generate the mesh (`ai-models` → `references/3d.md`), or grow it from simple shapes with [`melt.md`](../modules/melt.md). Building by hand pays off where dimensions, moving parts or matching pieces matter.

Work in this order and don't skip ahead: size, big shapes, final shapes, moving parts, materials, export. Detail added to wrong proportions is thrown away.

## Measure before modelling

Write down, from the reference:

- **Real size** of the whole thing and what it was judged from (a door, a wheel, a hand grip).
- **5–10 proportions** to hold to: wheel diameter to length, roof height to wall height, handle to blade.
- **Parts**, and for each: which part it attaches to, does it move, about which point, and what is it made of. Every part but one attaches to another; the list becomes the gap check below.
- **The 3–5 features** that make it recognisable at the size it has on screen in the game.
- **What the picture doesn't show.** Mark those sizes as guesses and tell the person.

Take dimensions from straight-on views only. Perspective concept art gives shapes and surface detail, never sizes. Put every measurement in the script as a named constant in metres, so fixing a proportion is one number and a rerun. Have the script delete the objects it made before building them again.

| Thing                | Usual size                    | Thing            | Usual size         |
| -------------------- | ----------------------------- | ---------------- | ------------------ |
| Adult                | 1.65–1.85 m tall, 7.5–8 heads | Hand grip        | 3–4.5 cm across    |
| Stylised character   | 3–6 heads                     | One-handed sword | 0.7–0.9 m blade    |
| Door                 | 0.9 × 2.1 m                   | Rifle, pistol    | 1 m, 0.2 m         |
| Storey               | 3–3.6 m, grand 4–5 m          | Barrel, crate    | 0.9 m, 0.5–1 m     |
| Stair riser          | 0.17 m                        | Car              | 4.5 × 1.8 × 1.45 m |
| Railing, window sill | 1 m, 0.9 m                    | Car, truck wheel | 0.6–0.75 m, 1 m    |

## Pick the technique for each part

| Part                                     | Build it with                                                                                                                             |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Car body, hull, fuselage, chest plate    | Cross-sections read off the side and top views at 6–12 stations, joined with `bmesh.ops.bridge_loops`                                     |
| Wheel, barrel, column, bottle, bolt      | A half profile spun with `bmesh.ops.spin`                                                                                                 |
| Beam, arch, moulding, blade              | A 2D outline extruded along its length                                                                                                    |
| Horn, tail, cable, pipe, railing, branch | A curve with `bevel_depth`, and a radius per point for the taper                                                                          |
| Simple creature or limb                  | A chain of points with radii: Skin modifier, then Subdivision                                                                             |
| Roof, cloth, cladding, panel             | A flat grid with Solidify, so its edge has thickness                                                                                      |
| Window, wheel arch, vent                 | Boolean with a hidden cutter, then Bevel                                                                                                  |
| Door gap, hatch, hull plates             | Edges cut along the line, sunk into a groove: [`panel-seams.md`](../modules/panel-seams.md)                                               |
| Tank tracks, stairs, rivets, fence       | Array, along a curve when it bends                                                                                                        |
| Sign, fin, blade seen flat               | Its outline traced off the side view: read the subject's edge per row with numpy, as the silhouette script does, thin the points, extrude |
| Rock, rubble                             | A displaced sphere, voxel Remesh, then Decimate                                                                                           |
| Both halves of anything symmetrical      | Mirror about an empty at the world origin, not about the part's own origin                                                                |

Bevel every hard edge the camera gets near: a perfectly sharp edge catches no light and reads as a placeholder. `micro_bevel` in [`panel-seams.md`](../modules/panel-seams.md) does it for the whole object. Wheels need 32–48 segments up close.

**Buildings are kits.** Make floor, wall, window wall, door wall, corner and roof pieces on one grid, with one wall thickness, and each piece's origin at its grid corner on the floor. Assemble a 2 × 2 room from them and look at every seam before making more pieces.

Check the big shapes with [`modules/silhouette.md`](../modules/silhouette.md) before adding any detail, and again before materials.

## Buildings and street props come from code

A generated building has melted windows and walls that meet no grid, and thin things (wires, railings, lamp posts, lettering) come back as lumps. Start from [`building-kit.md`](../modules/building-kit.md), which makes a street from a few numbers, and change its pieces to suit the game. For street props, write one function per kind with its choices as arguments and its own `random.Random(seed)`, so that prop 3 stays the same when prop 2 changes.

- Vary what a passer-by notices: width, storeys, roof line, awning colour, what stands outside. Keep door height, storey height and wall thickness the same everywhere.
- Put lettering and logos on a flat plane as a texture. No generator spells reliably in geometry.
- Look at three neighbours together. If they read as copies, vary the roof line first.

## Origins, moving parts and attachment points

- 1 unit is 1 metre. The model faces −Y in Blender, which a GLB export turns into +Z, the way three.js models face.
- The origin is where the thing touches the ground: between the feet, or on the floor under the middle of the wheelbase. A weapon's origin is the centre of its grip.
- Anything that moves is its own object with its origin on its real pivot: a wheel at its axle, a door on its hinge line, a turret at its ring, a barrel where it tilts. Parent a steered wheel to an empty that turns, so steering and spinning don't fight.
- Attachment points are empties with plain names (`socket_hand_r`, `socket_muzzle`, `socket_seat`) parented to the bone or part they follow. The game finds them by name in the loaded GLB.
- No negative scale anywhere: it flips faces. Apply scale and rotation on meshes before binding them to a rig.
- Collision shapes stay simple and separate from the visible mesh. Name them (`collider_body`), and have the game hide them.

## Check that nothing floats

Fill in what holds each part and run this. Every line has to say touching:

```python
import bpy
from mathutils.bvhtree import BVHTree

ATTACHES = {"Spout": "Body", "Lid": "Body", "Knob": "Lid"}  # part: the part that holds it

graph = bpy.context.evaluated_depsgraph_get()
def shell(name):
    o = bpy.data.objects[name].evaluated_get(graph)
    mesh = o.to_mesh()
    points = [o.matrix_world @ v.co for v in mesh.vertices]
    faces = [tuple(p.vertices) for p in mesh.polygons]
    o.to_mesh_clear()
    return points, BVHTree.FromPolygons(points, faces)

for part, holder in ATTACHES.items():
    (a, tree_a), (b, tree_b) = shell(part), shell(holder)
    gap = 0 if tree_a.overlap(tree_b) else min(
        min(tree_b.find_nearest(p)[3] for p in a), min(tree_a.find_nearest(p)[3] for p in b))
    print(f"{part} on {holder}: " + ("touching" if gap < 1e-4 else f"GAP {gap * 100:.1f} cm"))
loose = [o.name for o in bpy.context.scene.objects if o.type == "MESH" and o.name not in {*ATTACHES, *ATTACHES.values()}]
print("not in the list:", loose or "none")
```

Fix a gap by moving the part or changing the constant that placed it, never by filling it with another piece. A part buried whole inside its holder also reads as a gap: it can't be seen, so bring it to the surface or delete it. A wheel that clears its axle on purpose belongs to the axle, not the body.

## Try it at its limits

Look at the worst poses the game will show, with `blender_preview` in `frames` mode and every separate part visible:

- **Character**: arms overhead, deep crouch, full stride, twist, two-handed grip on its real weapon.
- **Vehicle**: full steering lock, suspension up and down, doors wide open, turret and barrel at both ends.
- **Prop**: each hinge at both ends of its travel.

Nothing should pass through anything else, open a hole or collapse at a joint. When a joint bends badly, fix the bone's position first, then the mesh around it, then the weights. Test an attachment point with the real item on it: an empty in the right place can still hold a sword sideways.

## Check before exporting

Run this in the scene and fix what it prints:

```python
import bpy
for o in bpy.context.scene.objects:
    if o.type != "MESH":
        continue
    bad = []
    if o.matrix_world.determinant() < 0:
        bad.append("negative scale")
    if not any(s.material for s in o.material_slots):
        bad.append("no material")
    flat = sum(p.area < 1e-9 for p in o.data.polygons)
    if flat:
        bad.append(f"{flat} faces with no area")
    rig = next((m.object for m in o.modifiers if m.type == "ARMATURE" and m.object), None)
    if rig:
        bones = {g.index for g in o.vertex_groups if g.name in rig.data.bones}
        loose = sum(not any(g.group in bones and g.weight > 0 for g in v.groups) for v in o.data.vertices)
        if loose:
            bad.append(f"{loose} vertices follow no bone")
    if bad:
        print(o.name, "|", ", ".join(bad))
```

## Blender 5 differences

Scenes run in Blender 5.2, and most scripts and answers online were written for 4.x:

| 4.x                                         | 5.x                                                 |
| ------------------------------------------- | --------------------------------------------------- |
| `action.fcurves`                            | `action.layers[0].strips[0].channelbags[0].fcurves` |
| `modifier["Socket_2"] = 1` (geometry nodes) | `modifier.properties.inputs.Socket_2.value = 1`     |
| `render.engine = "BLENDER_EEVEE_NEXT"`      | `"BLENDER_EEVEE"`                                   |
| `image_settings.file_format = "FFMPEG"`     | set `image_settings.media_type = "VIDEO"` first     |
| `scene.node_tree`                           | gone                                                |
