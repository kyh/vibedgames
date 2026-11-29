import os

import bpy

from prelude import IN, OUT, WORK, P, export_glb, fail, import_model, meshes, reset, write_result

reset()
high, _ = import_model(IN["high_url"])
low, _ = import_model(IN["low_url"])
low_meshes = meshes(low)
if not low_meshes:
    fail("low_url has no mesh")
bpy.ops.object.select_all(action="DESELECT")
for o in low_meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = low_meshes[0]
if len(low_meshes) > 1:
    bpy.ops.object.join()
target = bpy.context.view_layer.objects.active
if not target.data.uv_layers:
    fail("low_url has no UVs; unwrap it first")

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
size = P["size"]

if not target.data.materials:
    target.data.materials.append(bpy.data.materials.new("baked"))

images = {}
for kind in P["maps"]:
    img = bpy.data.images.new(target.name + "_" + kind, size, size, alpha=False, float_buffer=False)
    img.colorspace_settings.name = "Non-Color"
    images[kind] = img

for kind, img in images.items():
    for mat in target.data.materials:
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        node = nodes.new("ShaderNodeTexImage")
        node.name = "bake_" + kind
        node.image = img
        nodes.active = node
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes(high):
        o.select_set(True)
    target.select_set(True)
    bpy.context.view_layer.objects.active = target
    scene.cycles.samples = 1 if kind == "normal" else 64
    bpy.ops.object.bake(
        type="NORMAL" if kind == "normal" else "AO",
        use_selected_to_active=True,
        cage_extrusion=P["extrusion"],
        margin=8,
        normal_space="TANGENT",
    )
    path = os.path.join(WORK, img.name + ".png")
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()

for mat in target.data.materials:
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        bsdf = nodes.new("ShaderNodeBsdfPrincipled")
        out = next((n for n in nodes if n.type == "OUTPUT_MATERIAL"), None) or nodes.new(
            "ShaderNodeOutputMaterial"
        )
        links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    if "normal" in images:
        tex = nodes["bake_normal"]
        nmap = nodes.new("ShaderNodeNormalMap")
        links.new(tex.outputs["Color"], nmap.inputs["Color"])
        links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    if "ao" in images:
        group = bpy.data.node_groups.get("glTF Material Output")
        if group is None:
            group = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
            group.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
        gnode = nodes.new("ShaderNodeGroup")
        gnode.node_tree = group
        links.new(nodes["bake_ao"].outputs["Color"], gnode.inputs["Occlusion"])

for o in high:
    bpy.data.objects.remove(o, do_unlink=True)
export_glb(os.path.join(OUT, "model.glb"))
write_result({"maps": list(images), "size": size})
