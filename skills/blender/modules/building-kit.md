# A street of buildings from one script

Buildings from parameters: bays, storeys, share of windows, damage and a seed. Every building is put together from the same six pieces, so a street of 228 pieces is a 100 KB file, and each piece is its own object that can be shot out and fall. Runs in 0.01 s on this computer or in a cloud scene.

- **One kit per style.** Call `kit` again with other materials for the next district. Change the shapes inside it before you add kinds of buildings: a bay window, an arch, a balcony, a broken panel.
- **Materials** here are plain colours. Bring them up with [`worn.md`](worn.md), or put one tiling texture on each. Few materials means few draw calls.
- `damage` 0.35 has lost a corner and 0.7 is a ruin. What is left always stands on something.
- Vary the roof line, width and what stands in front before you vary details. Look at three neighbours together.
- **Export with the data on each piece**: `blender_export` keeps it. In your own script pass `export_extras=True`. In three.js it is `userData`: `kind`, `building`, `anchored` and `reach`, which is what `SupportGraph` asks for.
- **In the game**, draw them with `KitPieces` and bring them down with `SupportGraph` and `collapse` (`action-3d` → `modules/destruction.md`). `vg asset optimize` keeps the pieces, their names and their data.
- **Rocks, roots and idols** come from [`melt.md`](melt.md), and trees, rocks and scanned surfaces from `blender_search_assets`. Spread them with `threejs` → `modules/scatter.md`.

```python
import random

import bmesh
import bpy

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


def building(name, pieces, at=(0, 0, 0), bays=(3, 2), storeys=3, windows=0.7, damage=0.0, seed=0):
    """
    Places linked copies of the kit's pieces and answers with them. `damage` 0 is whole, 0.5 has lost
    its upper corners, 0.9 is a stump: what is left always stands on something.
    """
    dice = random.Random(f"{name}{seed}")  # its own, so one building never changes another
    nx, ny = bays
    worst = (dice.choice((0, nx)), dice.choice((0, ny)))

    def height(x, y):
        near = 1 - (abs(x - worst[0]) / nx + abs(y - worst[1]) / ny) / 2
        return storeys * (1 - damage * (0.35 + near)) + dice.uniform(-0.5, 0.5) * bool(damage)

    tall = {(x, y): max(0.0, height(x, y)) if damage else storeys for x in range(nx + 1) for y in range(ny + 1)}
    made = []

    def put(kind, x, y, z, turn=0.0, **extra):
        item = bpy.data.objects.new(f"{name}_{kind}_{len(made):03d}", pieces[kind])
        item.location = (at[0] + x, at[1] + y, at[2] + z)
        item.rotation_euler.z = turn
        for key, value in {"kind": kind, "building": name, "reach": 1, **extra}.items():
            item[key] = value  # Reaches the game as `userData` when exported with extras.
        bpy.context.collection.objects.link(item)
        made.append(item)

    right = 1.5707963
    ox, oy = -nx * BAY / 2, -ny * BAY / 2
    for floor in range(storeys):
        z = floor * STOREY
        for (x, y), top in tall.items():
            if top > floor:
                put("column", ox + x * BAY, oy + y * BAY, z, anchored=floor == 0)
        edges = [((x, y), (x + 1, y), 0 if y == 0 else 2 * right) for x in range(nx) for y in (0, ny)]
        edges += [((x, y), (x, y + 1), -right if x == 0 else right) for x in (0, nx) for y in range(ny)]
        for a, b, turn in edges:
            x, y = ox + (a[0] + b[0]) / 2 * BAY, oy + (a[1] + b[1]) / 2 * BAY
            if min(tall[a], tall[b]) > floor:
                entry = floor == 0 and a == (nx // 2, 0) and b[1] == 0
                kind = "door" if entry else "window" if dice.random() < windows else "wall"
                put(kind, x, y, z, turn, anchored=floor == 0)
            if floor == storeys - 1 and min(tall[a], tall[b]) >= storeys:
                put("parapet", x, y, z + STOREY, turn)
        for x in range(nx):
            for y in range(ny):
                if min(tall[c] for c in ((x, y), (x + 1, y), (x, y + 1), (x + 1, y + 1))) > floor:
                    put("slab", ox + (x + 0.5) * BAY, oy + (y + 0.5) * BAY, z + COLUMN)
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
