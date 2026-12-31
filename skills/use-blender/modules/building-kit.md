# A street of buildings from one script

Buildings from parameters: bays, storeys, share of windows, damage and a seed. Every building is put together from the same six pieces, so a street of 228 pieces is a 100 KB file, and each piece is its own object that can be shot out and fall. Runs in 0.01 s on this computer or in a cloud scene.

- **One kit per style.** Call `kit` again with other materials for the next district. Change the shapes inside it before you add kinds of buildings: a bay window, an arch, a balcony, a broken panel.
- **Materials** here are plain colours. In a realistic game `makeReal` (`make-style` → `modules/realism.md`) gives them grain and wear in the shader, with no textures. Otherwise put one tiling texture on each. [`worn.md`](worn.md) bakes one object at a time, so keep it for props. Few materials means few draw calls: for more colours, use one material with a Color Attribute node wired into Base Color. Colours that aren't wired in arrive white.
- `damage` 0.35 has lost a corner and 0.7 is a ruin. What is left always stands on something: 90 random ruins, no floating piece. These ruins are stairs of whole panels, so add a torn panel, bare brick and roof beams to `kit` before anyone looks closely.
- Vary the roof line, width and what stands in front before you vary details. Look at three neighbours together.
- **Export with the data on each piece**: `blender_export` keeps it. In your own script pass `export_extras=True`. In three.js it is `userData`: `kind`, `building`, `anchored` and `reach`, which is what `SupportGraph` asks for.
- **In the game**, draw them with `KitPieces` and bring them down with `SupportGraph` and `collapse` (`make-3d-action` → `modules/destruction.md`). `vg asset optimize` keeps the pieces, their names and their data.
- **Rocks, roots and idols** come from [`melt.md`](melt.md), and trees, rocks and scanned surfaces from `blender_search_assets`. Spread them with `use-threejs` → `modules/scatter.md`.

```python
import math
import random

import bpy  # Before bmesh, which only exists once Blender is loaded.
import bmesh

BAY, STOREY, WALL, SLAB = 3.0, 3.2, 0.25, 0.3  # metres, the same for every building in the game
COLUMN = STOREY - SLAB


def surface(name, colour, roughness=0.85, metallic=0.0):
    material = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    shader = material.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*colour, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return material


def piece(name, boxes, bevel=0.03):
    """One shared mesh from boxes of (size, centre, material)."""
    mesh = bmesh.new()
    materials = []
    for size, centre, material in boxes:
        if material not in materials:
            materials.append(material)
        verts = bmesh.ops.create_cube(mesh, size=1)["verts"]
        for v in verts:
            v.co = [centre[i] + v.co[i] * size[i] for i in range(3)]
        for face in {f for v in verts for f in v.link_faces}:
            face.material_index = materials.index(material)
    bmesh.ops.bevel(mesh, geom=mesh.edges[:], offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)
    data = bpy.data.meshes.new(name)
    mesh.to_mesh(data)
    mesh.free()
    for material in materials:
        data.materials.append(material)
    return data


def kit(style, wall, trim, glass, wood):
    """Every piece a building of this style can use. Origins: the middle of the piece's foot."""
    w, h, t = BAY - 0.5, COLUMN, WALL
    side, low, top = (w - 1.4) / 2, 0.9, 0.5
    frame = [
        ((side, t, h), (-(w - side) / 2, 0, h / 2), wall),
        ((side, t, h), ((w - side) / 2, 0, h / 2), wall),
        ((1.4, t, top), (0, 0, h - top / 2), wall),
    ]
    pane = h - low - top
    return {
        "column": piece(f"{style}_column", [
            ((0.5, 0.5, h), (0, 0, h / 2), wall),
            ((0.62, 0.62, 0.3), (0, 0, 0.15), trim),
            ((0.62, 0.62, 0.2), (0, 0, h - 0.1), trim),
        ]),
        "wall": piece(f"{style}_wall", [
            ((w, t, h), (0, 0, h / 2), wall), ((w, t + 0.08, 0.25), (0, 0, 0.125), trim),
        ]),
        "window": piece(f"{style}_window", [
            *frame, ((1.4, t, low), (0, 0, low / 2), wall),
            ((1.6, t + 0.24, 0.1), (0, -0.04, low), trim),
            ((1.4, 0.04, pane), (0, 0.04, low + pane / 2), glass),
            ((0.07, 0.1, pane), (0, 0, low + pane / 2), wood), ((1.4, 0.1, 0.07), (0, 0, low + pane * 0.6), wood),
        ], 0.015),
        "door": piece(f"{style}_door", [
            *frame, ((1.3, 0.08, h - top), (0, 0.05, (h - top) / 2), wood),
            ((1.7, t + 0.3, 0.14), (0, -0.05, h - top + 0.05), trim),
        ], 0.015),
        "slab": piece(f"{style}_slab", [((BAY, BAY, SLAB), (0, 0, SLAB / 2), trim)], 0.02),
        "parapet": piece(f"{style}_parapet", [
            ((BAY, t, 0.7), (0, 0, 0.35), wall), ((BAY + 0.06, t + 0.16, 0.14), (0, 0, 0.77), trim),
        ]),
    }


def building(
    name, pieces, at=(0, 0, 0), turn=0.0, bays=(3, 2), storeys=3, windows=0.7, damage=0.0, seed=0
):
    """
    Places linked copies of the kit's pieces and answers with them. `damage` 0 is whole, 0.5 has lost
    its upper corners, 0.9 is a stump: what is left always stands on something. `turn` is in
    radians about the middle of the building; the door faces -Y at 0.
    """
    dice = random.Random(f"{name}{seed}")  # its own, so one building never changes another
    nx, ny = bays
    worst = (dice.choice((0, nx)), dice.choice((0, ny)))

    def height(x, y):
        near = 1 - (abs(x - worst[0]) / nx + abs(y - worst[1]) / ny) / 2
        return storeys * (1 - damage * (0.35 + near)) + dice.uniform(-0.5, 0.5) * bool(damage)

    tall = {(x, y): max(0.0, height(x, y)) if damage else storeys for x in range(nx + 1) for y in range(ny + 1)}
    made = []

    for old in [o for o in bpy.data.objects if o.get("building") == name]:
        bpy.data.objects.remove(old)  # So that a second run replaces the first.

    def put(kind, x, y, z, angle=0.0, **extra):
        item = bpy.data.objects.new(f"{name}_{kind}_{len(made):03d}", pieces[kind])
        cos, sin = math.cos(turn), math.sin(turn)
        x, y = (x - nx / 2) * BAY, (y - ny / 2) * BAY
        item.location = (at[0] + x * cos - y * sin, at[1] + x * sin + y * cos, at[2] + z)
        item.rotation_euler.z = turn + angle
        for key, value in {"kind": kind, "building": name, "reach": 1, **extra}.items():
            item[key] = value  # Reaches the game as `userData` when exported with extras.
        bpy.context.collection.objects.link(item)
        made.append(item)

    def corners(x, y):
        return {(x, y), (x + 1, y), (x, y + 1), (x + 1, y + 1)}

    cells = [(x, y) for x in range(nx) for y in range(ny)]
    edges = [((x, y), (x + 1, y), 0 if y == 0 else math.pi) for x in range(nx) for y in (0, ny)]
    edges += [((x, y), (x, y + 1), math.copysign(math.pi / 2, x - 0.5)) for x in (0, nx) for y in range(ny)]
    floors = set(tall)  # Corners with something under them: the ground, then the slabs.
    for floor in range(storeys):
        z, last = floor * STOREY, floor == storeys - 1
        columns = {c for c in floors if tall[c] > floor}
        slabs = [c for c in cells if corners(*c) <= columns]
        above = set().union(*(corners(*c) for c in slabs))
        for x, y in sorted(columns):
            put("column", x, y, z, anchored=floor == 0)
        for a, b, angle in edges:
            x, y = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
            if {a, b} <= columns:
                entry = floor == 0 and a == (nx // 2, 0) and b[1] == 0
                kind = "door" if entry else "window" if dice.random() < windows else "wall"
                put(kind, x, y, z, angle, anchored=floor == 0)
            if last and {a, b} <= above:
                put("parapet", x, y, z + STOREY, angle)
        for x, y in slabs:
            put("slab", x + 0.5, y + 0.5, z + COLUMN)
        floors = above
    return made


sand = kit(
    "sand",
    wall=surface("plaster", (0.62, 0.5, 0.36)),
    trim=surface("stone", (0.4, 0.36, 0.3)),
    glass=surface("glass", (0.05, 0.08, 0.1), 0.08),
    wood=surface("wood", (0.16, 0.08, 0.04), 0.6),
)
for index, damage in enumerate((0, 0.35, 0.7)):
    building(f"house{index}", sand, at=(index * 14, 0, 0), storeys=3 + index % 2, damage=damage, seed=index)
```
