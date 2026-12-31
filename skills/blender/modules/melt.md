# Grow organic shapes from simple ones

Bodies, rocks, roots, bones, idols, melted metal: shapes with no hard seams, made from code. Overlapping balls and sticks become one distance field, where cutting is exact and every inner corner fills in smoothly, and that becomes one closed mesh. It uses Blender 5's grid nodes, so there is nothing to sculpt and one number changes the shape.

- `voxel` is the smallest detail that survives, in metres: the model's longest side divided by 60–120. Half the number is about four times the faces.
- `fillet` is how far inner corners fill: 0 leaves a crease, 6 looks like clay, 15 like wax.
- Scale the tools to stretch them. Add detail in passes: large shapes, then a second `melt` with a smaller `voxel` for a face or a hand.
- The result is heavy and even, so finish it with [`clean-mesh.md`](clean-mesh.md).
- For the hero's own body a generated mesh is still better (`model-catalog` → `references/3d.md`). Use this when generation isn't available, and for creatures, scenery and props.

Tested in Blender 5.2 and 5.3.

```python
import bpy  # Before bmesh, which only exists once Blender is loaded.
import bmesh


def swept(data, share=0.01):
    """Removes the crumbs that cutting and filling leave behind: loose parts with under 1% of the points."""
    mesh = bmesh.new()
    mesh.from_mesh(data)
    left = set(mesh.verts)
    crumbs = []
    while left:
        part, edge = [], [left.pop()]
        while edge:
            point = edge.pop()
            part.append(point)
            near = {e.other_vert(point) for e in point.link_edges} & left
            left -= near
            edge.extend(near)
        if len(part) < share * len(mesh.verts):
            crumbs.extend(part)
    bmesh.ops.delete(mesh, geom=crumbs, context="VERTS")
    mesh.to_mesh(data)
    mesh.free()


def melt(name, add, cut=(), voxel=0.03, fillet=6):
    """One smooth mesh from overlapping shapes: `add` united, `cut` taken away, inner corners filled."""
    tree = bpy.data.node_groups.new(name, "GeometryNodeTree")
    tree.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    node, link = tree.nodes.new, tree.links.new

    def united(objects):
        grids = node("GeometryNodeSDFGridBoolean")
        grids.operation = "UNION"
        for item in objects:
            source, grid = node("GeometryNodeObjectInfo"), node("GeometryNodeMeshToSDFGrid")
            source.transform_space = "RELATIVE"
            source.inputs["Object"].default_value = item
            grid.inputs["Voxel Size"].default_value = voxel
            link(source.outputs["Geometry"], grid.inputs["Mesh"])
            link(grid.outputs["SDF Grid"], grids.inputs["Grid 2"])
        return grids.outputs["Grid"]

    shape = united(add)
    if cut:
        less = node("GeometryNodeSDFGridBoolean")
        less.operation = "DIFFERENCE"
        link(shape, less.inputs["Grid 1"])
        link(united(cut), less.inputs["Grid 2"])
        shape = less.outputs["Grid"]
    smooth, mesh, out = node("GeometryNodeSDFGridFillet"), node("GeometryNodeGridToMesh"), node("NodeGroupOutput")
    smooth.inputs["Iterations"].default_value = fillet
    mesh.inputs["Threshold"].default_value = 0  # its default, 0.1, lies outside a fine grid and gives an empty mesh
    link(shape, smooth.inputs["Grid"])
    link(smooth.outputs["Grid"], mesh.inputs["Grid"])
    link(mesh.outputs["Mesh"], out.inputs["Geometry"])
    result = bpy.data.objects.new(name, bpy.data.meshes.new(name))
    bpy.context.collection.objects.link(result)
    result.modifiers.new("Melt", "NODES").node_group = tree
    result.data = bpy.data.meshes.new_from_object(result.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    result.modifiers.clear()
    swept(result.data)
    for tool in (*add, *cut):
        bpy.data.objects.remove(tool)
    for face in result.data.polygons:
        face.use_smooth = True
    return result


def ball(at, radius, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(location=at, radius=radius)
    bpy.context.object.scale = scale
    return bpy.context.object


idol = melt(
    "Idol",
    add=[ball((0, 0, 1), 0.5), ball((0, 0, 0.5), 0.25), ball((0, 0, 0), 0.45, (1, 1, 0.5))],
    cut=[ball((0, -0.5, 1.05), 0.22)],
)
```

## Other things Geometry Nodes are good for

Build the node tree in code, as `melt` does. Worth it for:

- **Scatter**: `GeometryNodeDistributePointsOnFaces` then `GeometryNodeInstanceOnPoints`, with density from a noise or painted mask, for moss, rivets, rubble and grass. Give scale and turn a random value each, and export the points as instances where there are more than a few hundred.
- **Variants**: one tree with inputs for width, floors, damage and seed gives twenty different ruins. Check that no two neighbours in the level share a seed.
- **Along a path**: cables, vines, rails and walls, with a mesh swept along a curve.

A default can hide a mistake: `GeometryNodeGridToMesh` has a threshold of 0.1, which gives an empty mesh for a small model. After every tree, print the vertex count and stop when it is 0.
