# Make a heavy mesh light and keep its detail

A sculpted, melted or generated mesh has far more faces than a game can draw. This makes a light copy with new UVs and bakes the heavy one's surface into its normal map.

First try `vg blender low-poly` (`model-catalog` → `references/3d.md`): one command, keeps the colour, and is right for props and scenery. Use this script when the mesh **bends** (a creature, a face, cloth), because even quads fold cleanly, or when the heavy mesh came from your own script.

| Model                     | Faces to ask for | Normal map |
| ------------------------- | ---------------- | ---------- |
| Hero, seen close          | 8,000–20,000     | 2048       |
| Enemy, seen often         | 3,000–8,000      | 1024       |
| Boss or giant             | 15,000–40,000    | 2048       |
| Prop in the hand          | 2,000–6,000      | 1024       |
| Prop in the level         | 300–2,000        | 512        |
| Scenery, repeated by code | 50–500           | shared     |

These are quads, so the game draws twice as many triangles. On phones, halve them.

QuadriFlow **gives up without an error** on a mesh with gaps, with parts that touch, or with one edge of no length, and leaves the heavy one. The script tries four ways round that, then falls back to triangles and says so. Triangles are fine for things that don't bend. For a body, close the gaps in the source and run it again. After baking, look at the light copy beside the heavy one: dark smears mean `cage` is too small, and doubled details mean it is too big (it is a share of the model's size: 0.01–0.05).

```python
import math

import bmesh
import bpy


def activate(*items):
    bpy.ops.object.select_all(action="DESELECT")
    for item in items:
        item.select_set(True)
    bpy.context.view_layer.objects.active = items[-1]


def merge(item, distance):
    """Joins points that lie on each other. One edge of no length is enough to stop QuadriFlow."""
    mesh = bmesh.new()
    mesh.from_mesh(item.data)
    bmesh.ops.remove_doubles(mesh, verts=mesh.verts, dist=distance)
    mesh.to_mesh(item.data)
    mesh.free()


def clean(high, faces, size=1024, cage=0.03):
    """A light copy of a heavy mesh, with the heavy one's surface baked into a normal map."""
    low = high.copy()
    low.data = high.data.copy()
    low.name = f"{high.name}_game"
    bpy.context.collection.objects.link(low)
    activate(low)
    for closed, gap in ((False, 0), (False, 0.002), (True, 0), (True, 0.002)):
        low.data = high.data.copy()
        if closed:  # QuadriFlow needs one closed skin: this joins loose parts and closes gaps.
            low.data.remesh_voxel_size = max(high.dimensions) / 200
            bpy.ops.object.voxel_remesh()
        merge(low, gap * max(high.dimensions))
        bpy.ops.object.quadriflow_remesh(mode="FACES", target_faces=faces, seed=1)
        if len(low.data.polygons) <= faces * 1.5:
            break
    else:
        print(f"QuadriFlow gave up on {high.name}, so it is triangles")
        fewer = low.modifiers.new("Fewer", "DECIMATE")
        fewer.ratio = faces * 2 / sum(len(p.vertices) - 2 for p in low.data.polygons)
        bpy.ops.object.modifier_apply(modifier="Fewer")

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.01)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.shade_smooth()

    material = bpy.data.materials.new(low.name)
    nodes, link = material.node_tree.nodes, material.node_tree.links.new
    picture, normal = nodes.new("ShaderNodeTexImage"), nodes.new("ShaderNodeNormalMap")
    picture.image = bpy.data.images.new(f"{low.name} normal", size, size)
    picture.image.colorspace_settings.name = "Non-Color"
    link(picture.outputs["Color"], normal.inputs["Color"])
    low.data.materials.clear()
    low.data.materials.append(material)
    nodes.active = picture

    bpy.context.scene.render.engine = "CYCLES"
    bpy.context.scene.cycles.samples = 8
    activate(high, low)
    bpy.ops.object.bake(
        type="NORMAL",
        use_selected_to_active=True,
        cage_extrusion=cage * max(high.dimensions),
        margin=8,
    )
    link(normal.outputs["Normal"], nodes["Principled BSDF"].inputs["Normal"])
    picture.image.pack()
    print(f"{high.name}: {len(high.data.polygons)} faces down to {len(low.data.polygons)}")
    return low


light = clean(bpy.context.object, faces=4000)
```
