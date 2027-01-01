# Make a material look used

New, clean and evenly shiny is what makes a model look fake. This builds a painted surface in nodes that has worn through to metal on its edges, holds dirt in its corners and never has one roughness, then bakes it into the three textures that a game loads. It runs free on the local Blender or in a cloud scene.

- `wear` 0.2 is looked after, 0.5 is used daily, 0.8 is a wreck. `edge.inputs["Radius"]` is how wide the worn edge is: 1–3% of the model's size.
- For wood or stone set `metal_under=0` and `under` to the paler inside.
- **A story beats noise**: more wear where hands and feet go, dirt from the ground up, streaks under bolts. Make a second material for those parts instead of raising `wear` everywhere.
- Edges need something to catch: bevel the model first (`art-direction` → `references/rendering-techniques.md`).
- Give everything made of the same material the same call, so a level looks like one place.
- Judge it in the game's own light, at the distance of the camera.

```python
import bpy


def worn(name, base, under, roughness=(0.35, 0.8), metal_under=1.0, wear=0.5, dirt="#1a130d"):
    """Paint over metal: bare on the edges, dirt in the corners, never one roughness."""
    m = bpy.data.materials.new(name)
    t = m.node_tree
    node, link = t.nodes.new, t.links.new
    shader = t.nodes["Principled BSDF"]

    def ramp(value, low, high):
        r = node("ShaderNodeMapRange")
        r.inputs["From Min"].default_value, r.inputs["From Max"].default_value = low, high
        link(value, r.inputs["Value"])
        return r.outputs["Result"]

    def mix(factor, a, b):
        x = node("ShaderNodeMix")
        x.data_type = "RGBA"
        link(factor, x.inputs["Factor"])
        for socket, value in (("A", a), ("B", b)):
            target = next(s for s in x.inputs if s.name == socket and s.type == "RGBA")
            link(value, target) if hasattr(value, "links") else setattr(target, "default_value", value)
        return next(s for s in x.outputs if s.type == "RGBA")

    def rgb(text):
        return (*(((int(text[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5)), 1)

    noise = node("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value, noise.inputs["Detail"].default_value = 6, 10
    edge = node("ShaderNodeBevel")
    edge.inputs["Radius"].default_value = 0.05
    flat = node("ShaderNodeNewGeometry")
    dot = node("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    link(edge.outputs["Normal"], dot.inputs[0])
    link(flat.outputs["Normal"], dot.inputs[1])
    curve = ramp(dot.outputs["Value"], 0.999, 0.97)
    broken = node("ShaderNodeMath")
    broken.operation = "MULTIPLY"
    link(curve, broken.inputs[0])
    link(ramp(noise.outputs[0], 0.7 - wear * 0.4, 0.75 - wear * 0.4), broken.inputs[1])
    ao = node("ShaderNodeAmbientOcclusion")
    ao.inputs["Distance"].default_value = 0.3
    grime = ramp(ao.outputs["AO"], 0.95, 0.35)
    faded = mix(noise.outputs[0], rgb(base), tuple(c * 0.45 for c in rgb(base)[:3]) + (1,))
    painted = mix(broken.outputs["Value"], faded, rgb(under))
    link(mix(grime, painted, rgb(dirt)), shader.inputs["Base Color"])
    rough = node("ShaderNodeMapRange")
    rough.inputs["To Min"].default_value, rough.inputs["To Max"].default_value = roughness
    link(noise.outputs[0], rough.inputs["Value"])
    link(rough.outputs["Result"], shader.inputs["Roughness"])
    metal = node("ShaderNodeMath")
    metal.operation = "MULTIPLY"
    link(broken.outputs["Value"], metal.inputs[0])
    metal.inputs[1].default_value = metal_under
    link(metal.outputs["Value"], shader.inputs["Metallic"])
    return m


def baked(item, size=1024):
    """Turns the material's nodes into textures, which is all that a GLB keeps. The item needs its own UVs."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    bpy.ops.object.select_all(action="DESELECT")
    item.select_set(True)
    bpy.context.view_layer.objects.active = item
    tree = item.active_material.node_tree
    shader = tree.nodes["Principled BSDF"]
    output = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL")
    done = {}
    for name in ("Base Color", "Roughness", "Metallic"):
        glow, picture = tree.nodes.new("ShaderNodeEmission"), tree.nodes.new("ShaderNodeTexImage")
        picture.image = bpy.data.images.new(f"{item.name} {name}", size, size)
        picture.image.colorspace_settings.name = "sRGB" if name == "Base Color" else "Non-Color"
        # Baked as light, not as colour: Blender bakes the colour of metal as black.
        tree.links.new(shader.inputs[name].links[0].from_socket, glow.inputs["Color"])
        tree.links.new(glow.outputs[0], output.inputs["Surface"])
        tree.nodes.active = picture
        bpy.ops.object.bake(type="EMIT", margin=8)
        tree.nodes.remove(glow)
        picture.image.pack()
        done[name] = picture
    tree.links.new(shader.outputs[0], output.inputs["Surface"])
    for name, picture in done.items():
        tree.links.new(picture.outputs["Color"], shader.inputs[name])


crate = bpy.context.object
crate.data.materials.clear()
crate.data.materials.append(worn("Crate", "#a63d2f", "#8d9196"))
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(island_margin=0.02)
bpy.ops.object.mode_set(mode="OBJECT")
baked(crate)
```
