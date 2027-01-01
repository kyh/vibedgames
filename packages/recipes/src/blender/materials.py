"""Finds what a GLB cannot carry in a scene's materials, and bakes it into textures."""

import math

import bpy

from prelude import SURFACE_MAPS, bake_input, new_map, principled, surface_of

BAKED = {kind: socket for kind, (socket, _) in SURFACE_MAPS.items()}
BAKED |= {"emission": "Emission Color", "normal": "Normal"}

# The nodes the glTF exporter follows from a shader input to an image or a constant. Anything else
# (noise, ramps, bump, geometry) is dropped without an error.
CARRIED = {
    "MAPPING",
    "NORMAL_MAP",
    "REROUTE",
    "RGB",
    "SEPARATE_COLOR",
    "UVMAP",
    "VALUE",
    "VERTEX_COLOR",
}


def carried(node, socket):
    if node.type == "TEX_IMAGE":
        return node.projection == "FLAT"
    if node.type == "TEX_COORD":
        return socket.name == "UV"
    if node.type in ("MIX", "MIX_RGB"):
        return node.blend_type == "MULTIPLY"
    if node.type == "MATH":
        return node.operation == "MULTIPLY"
    return node.type in CARRIED


def survives(source):
    """Whether everything that feeds a shader input reaches a GLB."""
    seen = set()
    stack = list(source.links)
    while stack:
        link = stack.pop()
        node = link.from_node
        if not carried(node, link.from_socket):
            return False
        if node.name not in seen:
            seen.add(node.name)
            stack += [nested for socket in node.inputs for nested in socket.links]
    return True


def under_cutoff(alpha):
    """What a hard cutoff is made from, or the input itself when it has none. The exporter keeps
    three: a rounded value, one over a number, and one minus a value under a number."""

    def fed(socket, operation):
        node = socket.links[0].from_node if socket.links else None
        return node if node and node.type == "MATH" and node.operation == operation else None

    def over_number(node):
        return node and node.inputs[0].links and not node.inputs[1].links

    if node := fed(alpha, "ROUND"):
        return node.inputs[0]
    if over_number(node := fed(alpha, "GREATER_THAN")):
        return node.inputs[0]
    node = fed(alpha, "SUBTRACT")
    if node and not node.inputs[0].links and node.inputs[0].default_value == 1:
        under = fed(node.inputs[1], "LESS_THAN")
        if over_number(under):
            return under.inputs[0]
    return alpha


def dropped(material):
    """The maps a GLB would lose from this material."""
    shader = principled(material)
    if shader is None:
        return []
    return [kind for kind, socket in BAKED.items() if not survives(shader.inputs[socket])]


def materials_of(objects):
    slots = [slot for o in objects for slot in o.material_slots]
    return sorted({slot.material for slot in slots if slot.material}, key=lambda m: m.name)


def unsupported(objects):
    """What the export loses, by material: maps, or `shader` when it is one no GLB holds."""
    lost = {}
    for material in materials_of(objects):
        if not material.node_tree:
            continue
        shader = principled(material)
        surface = surface_of(material)
        maps = dropped(material)
        if surface and not shader and surface.node.type not in ("EMISSION", "BACKGROUND"):
            maps.append("shader")
        # Reported only: a bake has no alpha.
        if shader and not survives(under_cutoff(shader.inputs["Alpha"])):
            maps.append("alpha")
        if maps:
            lost[material.name] = maps
    return lost


def only(obj):
    for other in bpy.context.selected_objects:
        other.select_set(False)
    obj.hide_render = False
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def as_mesh(obj, apply):
    """Makes the object a mesh of its own, with modifiers applied so mirrored and arrayed copies get
    their own texture space. An armature stays live, and shape keys keep every modifier."""
    only(obj)
    if obj.type != "MESH":
        bpy.ops.object.convert(target="MESH")
        obj = bpy.context.object
    if obj.data.users > 1:
        obj.data = obj.data.copy()
    if apply and not obj.data.shape_keys:
        for modifier in list(obj.modifiers):
            if modifier.type != "ARMATURE" and modifier.show_viewport:
                bpy.ops.object.modifier_apply(modifier=modifier.name)
    return obj


def unwrap(obj):
    """Adds a UV map with no overlaps, which a bake needs and tiled UVs are not."""
    layer = obj.data.uv_layers.new(name="Baked", do_init=False)
    layer_name = layer.name
    obj.data.uv_layers.active = layer
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.01)
    bpy.ops.object.mode_set(mode="OBJECT")
    return layer_name


def bake_object(scene, obj, size):
    """Bakes every map the object's materials would lose into one texture set for the object."""
    slots = [s for s in obj.material_slots if s.material]
    for slot in slots:
        slot.material = slot.material.copy()
    materials = [slot.material for slot in slots]
    kinds = [k for k in BAKED if any(k in dropped(m) for m in materials)]
    uv = unwrap(obj)
    targets = {}
    for kind in kinds:
        image = new_map(obj.name, kind, size)
        nodes = []
        for material in materials:
            node = material.node_tree.nodes.new("ShaderNodeTexImage")
            node.image = image
            material.node_tree.nodes.active = node
            nodes.append(node)
        targets[kind] = nodes
        scene.cycles.samples = 4
        if kind == "normal":
            bpy.ops.object.bake(type="NORMAL", normal_space="TANGENT", margin=8)
        else:
            bake_input(materials, BAKED[kind], lambda: bpy.ops.object.bake(type="EMIT", margin=8))
        image.pack()
    for kind, nodes in targets.items():
        for material, node in zip(materials, nodes, strict=True):
            shader = principled(material)
            if shader is None:
                continue
            tree = material.node_tree
            where = tree.nodes.new("ShaderNodeUVMap")
            where.uv_map = uv
            tree.links.new(where.outputs["UV"], node.inputs["Vector"])
            color = node.outputs["Color"]
            if kind == "normal":
                bump = tree.nodes.new("ShaderNodeNormalMap")
                bump.uv_map = uv
                tree.links.new(color, bump.inputs["Color"])
                color = bump.outputs["Normal"]
            tree.links.new(color, shader.inputs[BAKED[kind]])


def bake_materials(scene, objects, size, apply):
    """Bakes the objects that need it. Returns the objects to export and the names it baked."""
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    done = {}
    result = []
    baked = []
    for obj in sorted(objects, key=lambda o: o.name):
        if not any(dropped(m) for m in materials_of([obj])):
            result.append(obj)
            continue
        source = obj.data
        plain = obj.type == "MESH" and not obj.modifiers
        plain = plain and all(s.link == "DATA" for s in obj.material_slots)
        if plain and source in done:  # an instance shares the first copy's textures
            obj.data = done[source]
            result.append(obj)
            continue
        obj = as_mesh(obj, apply)
        bake_object(scene, obj, size)
        if plain:
            done[source] = obj.data
        result.append(obj)
        baked.append(obj.name)
    return set(result), baked
