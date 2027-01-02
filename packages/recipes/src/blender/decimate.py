import math
import os

import bmesh
import bpy
import numpy as np
from bpy_extras.mesh_utils import mesh_linked_uv_islands
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

from prelude import (
    ARM_MARK,
    FACE_MARK,
    IN,
    OUT,
    SURFACE_MAPS,
    P,
    armatures,
    bake_input,
    blend,
    bounds,
    cover,
    export_glb,
    fail,
    grab,
    import_model,
    meshes,
    new_map,
    pixels,
    principled,
    reset,
    slide,
    write_result,
)

HEAD_PART = "vibedgames_head_part"
ARM_PART = "vg_arm"
SKIRT_PART = "vg_skirt"
FACE_PART = "vg_face"
PART = "vg_part"
HEAD_SHARE = 1 / 3  # most of the texture that the front of the head may take


def only(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def triangles(o):
    o.data.calc_loop_triangles()
    return len(o.data.loop_triangles)


def input_varies(materials, socket):
    """Whether a Principled input needs a map: it has a texture, or the materials disagree."""
    inputs = [shader.inputs[socket] for shader in map(principled, materials) if shader]
    values = {
        tuple(i.default_value) if i.type == "RGBA" else round(i.default_value, 4) for i in inputs
    }
    return len(values) > 1 or any(i.is_linked for i in inputs)


def bake(type_, samples):
    bpy.context.scene.cycles.samples = samples
    bpy.ops.object.bake(
        type=type_,
        use_selected_to_active=True,
        cage_extrusion=reach,
        max_ray_distance=2.7 * reach,
        margin=4,
        normal_space="TANGENT",
    )


def apart(objects, way):
    """Moves each named part into empty space of its own, or back with `way` -1. Baked where it
    sits, the side of a coat would take the colour and the folds of the arm in front of it."""
    for o in objects:
        mesh = o.data
        part = np.zeros(len(mesh.vertices), np.int32)
        part[grab(mesh.loops, "vertex_index", 1, np.int32).ravel()] = np.repeat(
            grab(mesh.attributes[PART].data, "value", 1, np.int32).ravel(),
            grab(mesh.polygons, "loop_total", 1, np.int32).ravel(),
        )
        cells = np.stack([part % 8, part // 8 % 8, part // 64], 1)
        places = grab(mesh.vertices, "co", 3) + way * 1.25 * span * cells
        mesh.vertices.foreach_set("co", places.astype(np.float32).ravel())
        mesh.update()


def strays(detailed, light):
    """How far nearly all of the detailed mesh lies from the light one."""
    surface = BVHTree.FromPolygons(
        [v.co for v in light.vertices], [p.vertices for p in light.polygons]
    )
    points = grab(detailed.vertices, "co", 3)
    points = points[:: max(1, len(points) // 40_000)]
    gaps = [surface.find_nearest(p)[3] for p in points]
    return float(np.percentile([g for g in gaps if g is not None], 99.5))


def patches(o, size, white):
    """Pixels whose ray found no surface, and for each the nearest pixel on the model that did."""
    mesh = o.data
    mesh.calc_loop_triangles()
    corners = grab(mesh.uv_layers.active.data, "uv", 2)[
        grab(mesh.loop_triangles, "loops", 3, np.int32)
    ]
    places = grab(mesh.vertices, "co", 3)[grab(mesh.loop_triangles, "vertices", 3, np.int32)]
    place = np.zeros((size, size, 3), np.float32)
    used = np.zeros((size, size), bool)
    for t, yy, xx, share in cover(corners * size - 0.5, (size, size)):
        place[yy, xx] = blend(places, t, share)
        used[yy, xx] = True
    found = white[..., 0] > 0.99
    found &= slide(found, 1, 0) & slide(found, -1, 0) & slide(found, 0, 1) & slide(found, 0, -1)
    good, missed = np.argwhere(used & found), np.argwhere(~found)
    missed = missed[used[tuple(missed.T)]]
    good = good[:: max(1, len(good) // 60_000)]
    if not len(good) or not len(missed):
        return None
    tree = KDTree(len(good))
    for i, at in enumerate(place[tuple(good.T)]):
        tree.insert(at, i)
    tree.balance()
    nearest = [tree.find(at)[1] for at in place[tuple(missed.T)]]
    return tuple(missed.T), tuple(good[nearest].T)


def fewer(o, target):
    only(o)
    for _ in range(3):  # a ratio is a request, not a promise
        count = triangles(o)
        if count <= target:
            break
        cut = o.modifiers.new("fewer", "DECIMATE")
        cut.ratio = target / count
        cut.use_collapse_triangulate = True
        o.modifiers.move(len(o.modifiers) - 1, 0)
        bpy.ops.object.modifier_apply(modifier=cut.name)


def drop_hidden(o):
    """Removes faces no camera outside can see, such as a leg's top deep inside a coat.
    What lies close to a visible face stays, for a moving part uncovers it, and so does what only
    an arm or a skirt covers: the side of a coat shows as soon as the arm lifts, and the legs in an
    apron as soon as someone rolls over."""
    turns = np.arange(40) * math.pi * (3 - math.sqrt(5))
    up = np.linspace(0.97, 0.12, 40)
    rays = np.stack([np.cos(turns), np.sin(turns), up], 1)
    rays[:, :2] *= np.sqrt(1 - up**2)[:, None]
    mesh = bmesh.new()
    mesh.from_mesh(o.data)
    everything = BVHTree.FromBMesh(mesh)
    arm, skirt, part = (mesh.faces.layers.int[name] for name in (ARM_PART, SKIRT_PART, PART))
    corners = [v.co for v in mesh.verts]
    skirts, without = {face[part] for face in mesh.faces if face[skirt]}, {}
    for own in {None, *skirts}:  # a skirt still covers its own lining
        rest = [
            [v.index for v in face.verts]
            for face in mesh.faces
            if not face[arm] and (face[part] not in skirts or face[part] == own)
        ]
        without[own] = BVHTree.FromPolygons(corners, rest) if rest else everything
    seen, hidden = [], []
    for face in mesh.faces:
        own = face[part] if face[skirt] else None
        around_it = everything if face[arm] else without[own]
        around = face.normal.to_track_quat("Z", "Y").to_matrix()
        start = face.calc_center_median() + face.normal * span * 1e-4
        free = any(around_it.ray_cast(start, around @ Vector(ray))[0] is None for ray in rays)
        (seen if free else hidden).append(face)
    if not seen:
        mesh.free()
        return
    near = KDTree(len(seen))
    for i, face in enumerate(seen):
        near.insert(face.calc_center_median(), i)
    near.balance()
    far = [near.find(face.calc_center_median())[2] / span for face in hidden]
    # A raised arm draws the top of its sleeve a long way out of the coat.
    deep = [f for f, by in zip(hidden, far, strict=True) if by > (0.15 if f[arm] else 0.08)]
    bmesh.ops.delete(mesh, geom=deep, context="FACES")
    mesh.to_mesh(o.data)
    mesh.free()


def enlarge(o, source):
    """Gives the front of parts named for the head more of the texture, up to a third of it: a face
    is small, and players look at it most."""
    tree = BVHTree.FromPolygons(
        [v.co for v in source.vertices], [p.vertices for p in source.polygons]
    )
    marks = source.attributes[HEAD_PART].data
    spots = [tree.find_nearest(p.center)[2] for p in o.data.polygons]
    head = np.array([at is not None and marks[at].value > 0 for at in spots])
    area = grab(o.data.polygons, "area", 1).ravel()
    if not head.any():
        return
    depth = grab(o.data.polygons, "center", 3)[:, 1]
    middle = np.average(depth[head], weights=area[head])
    for island in mesh_linked_uv_islands(o.data):
        size = area[island].sum()
        head[island] &= (depth[island] * area[island]).sum() < (middle - 0.01 * span) * size
    share = area[head].sum() / area.sum()
    if not 0 < share < HEAD_SHARE:
        return
    grow = min(2.5, math.sqrt(HEAD_SHARE * (1 - share) / (share * (1 - HEAD_SHARE))))
    uv = o.data.uv_layers.active.data
    at = grab(uv, "uv", 2)
    at[np.repeat(head, 3)] *= grow
    uv.foreach_set("uv", at.ravel())
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(margin=1 / P["size"], margin_method="ADD")
    bpy.ops.object.mode_set(mode="OBJECT")


reset()
objects, _ = import_model(IN["model_url"])
drawn = [o for o in meshes(objects) if o.visible_get()]
rigs = armatures(objects)
if not drawn:
    fail("the model has no mesh")
for rig in rigs:
    rig.data.pose_position = "REST"
only(drawn[0])
named = any("@" in o.name for o in drawn)
for number, o in enumerate(drawn):
    o.select_set(True)
    if o.data.users > 1:
        o.data = o.data.copy()
    bones = {bone.strip() for bone in o.name.split(".")[0].partition("@")[2].split(",")}
    limb = all(bone.endswith(("Arm", "Hand")) for bone in bones)
    face = o.name.split(".")[0].partition("@")[0].strip().lower() in {"head", "face"}
    told = {
        HEAD_PART: bones == {"Head"},
        ARM_PART: limb,
        SKIRT_PART: {"Hips", "LeftUpLeg", "RightUpLeg"} <= bones,
        FACE_PART: face,
        PART: number * named,
    }
    for name, value in told.items():
        mark = o.data.attributes.new(name, "INT", "FACE").data
        mark.foreach_set("value", [int(value)] * len(mark))
if len(drawn) > 1:
    bpy.ops.object.join()
high = bpy.context.view_layer.objects.active
if high.data.shape_keys:
    fail("the model has morph targets, which a new mesh would lose; use asset optimize")
before = triangles(high)
if before <= P["triangles"]:
    fail(f"the model already has {before} triangles")
# Bake distances count in the mesh's own units, so both sit unscaled at the origin until it is done.
stands = high.matrix_world.copy()
high.matrix_world = Matrix()
bpy.context.view_layer.update()
low_corner, high_corner = bounds([high])
span = max(high_corner - low_corner)

low = high.copy()
low.data = high.data.copy()
low.name = low.data.name = high.name + "_low"
bpy.context.scene.collection.objects.link(low)
low.data.materials.clear()
while low.data.uv_layers:
    low.data.uv_layers.remove(low.data.uv_layers[0])

# Seams split a glTF mesh into loose pieces; joined up, it can lose triangles without tearing.
mesh = bmesh.new()
mesh.from_mesh(low.data)
together = max(low.data.vertices[0].co.length, 1) * 1e-6
if named:  # parts that only touch stay apart
    own, groups = mesh.faces.layers.int[PART], {}
    for v in mesh.verts:
        if v.link_faces:
            groups.setdefault(v.link_faces[0][own], []).append(v)
    for group in groups.values():
        bmesh.ops.remove_doubles(mesh, verts=group, dist=together)
else:
    bmesh.ops.remove_doubles(mesh, verts=mesh.verts, dist=together)
bmesh.ops.triangulate(mesh, faces=mesh.faces)
mesh.to_mesh(low.data)
mesh.free()
if low.data.has_custom_normals:
    only(low)
    bpy.ops.mesh.customdata_custom_splitnormals_clear()

if P.get("drop_hidden"):
    fewer(low, max(P["triangles"], min(4 * P["triangles"], 200_000)))
    drop_hidden(low)
fewer(low, P["triangles"])

for polygon in low.data.polygons:
    polygon.use_smooth = True
# A ray that starts further out than the copy strays can begin inside the part next door.
reach = min(max(1.5 * strays(high.data, low.data), 0.0015 * span), 0.015 * span)
low.data.uv_layers.new(name="UVMap")
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(
    angle_limit=math.radians(66), island_margin=1 / P["size"], margin_method="ADD"
)
bpy.ops.object.mode_set(mode="OBJECT")
enlarge(low, high.data)
if named:
    apart([high, low], 1)

material = bpy.data.materials.new("low")
material.use_nodes = True
low.data.materials.append(material)
nodes, links = material.node_tree.nodes, material.node_tree.links
shader = principled(material)
sources = [m for m in high.data.materials if m]
matte = {"roughness": 0.8, "metallic": 0} if P["matte"] else {}
kinds = [
    k for k, (socket, _) in SURFACE_MAPS.items() if k not in matte and input_varies(sources, socket)
]
for kind, (socket, _) in SURFACE_MAPS.items():
    given = next((s for s in map(principled, sources) if s), None)
    if kind in matte:
        shader.inputs[socket].default_value = matte[kind]
    elif kind not in kinds and given:
        shader.inputs[socket].default_value = given.inputs[socket].default_value

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
only(high)
low.select_set(True)
bpy.context.view_layer.objects.active = low

# A bake in plain white is black wherever a later one will find nothing.
probe = nodes.new("ShaderNodeTexImage")
probe.image = new_map(low.name, "probe", P["size"])
nodes.active = probe
white = bpy.data.materials.new("white")
white.use_nodes = True
glow = white.node_tree.nodes.new("ShaderNodeEmission")
glow.inputs["Color"].default_value = (1, 1, 1, 1)
white.node_tree.links.new(
    glow.outputs["Emission"], white.node_tree.get_output_node("CYCLES").inputs["Surface"]
)
painted = [slot.material for slot in high.material_slots]
for slot in high.material_slots:
    slot.material = white
bake("EMIT", 1)
for slot, own in zip(high.material_slots, painted, strict=True):
    slot.material = own
holes = patches(low, P["size"], pixels(probe.image))
nodes.remove(probe)

for kind in ["normal", *kinds]:
    node = nodes.new("ShaderNodeTexImage")
    node.image = new_map(low.name, kind, P["size"])
    nodes.active = node
    if kind == "normal":
        bake("NORMAL", 1)  # more samples take 3 s each and change nothing you can see
        bump = nodes.new("ShaderNodeNormalMap")
        links.new(node.outputs["Color"], bump.inputs["Color"])
        links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    else:
        bake_input(sources, SURFACE_MAPS[kind][0], lambda: bake("EMIT", 4))
        links.new(node.outputs["Color"], shader.inputs[SURFACE_MAPS[kind][0]])
    paint = pixels(node.image)
    if kind == "normal":
        # A ray that met a hidden layer records a normal pointing inwards, which shades black.
        paint[paint[..., 2] < 0.65] = (0.5, 0.5, 1, 1)
    if holes:
        missed, nearest = holes
        paint[missed] = (0.5, 0.5, 1, 1) if kind == "normal" else paint[nearest]
    node.image.pixels.foreach_set(paint.ravel())
    node.image.update()
    node.image.pack()

if named:
    apart([low], -1)
    at = grab(low.data.loops, "vertex_index", 1, np.int32).ravel()
    for name, part in ((ARM_MARK, ARM_PART), (FACE_MARK, FACE_PART)):
        mine = grab(low.data.attributes[part].data, "value", 1, np.int32).ravel()
        mark = np.zeros(len(low.data.vertices), np.float32)
        mark[at] = np.repeat(mine, 3)
        low.data.attributes.new(name, "FLOAT", "POINT").data.foreach_set("value", mark)
name = high.name
after = triangles(low)
bpy.data.objects.remove(high, do_unlink=True)
low.name = name
low.matrix_world = stands
for rig in rigs:
    rig.data.pose_position = "POSE"
export_glb(os.path.join(OUT, "model.glb"), baked=True, marks=named)
write_result({"triangles_before": before, "triangles": after, "maps": ["normal", *kinds]})
