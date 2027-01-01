# Cut panel seams

The gaps between the parts of a car, hull, hatch, robot or appliance, cut as real grooves that hold a shadow and catch light on one side. Run it on the finished shape, before the micro-bevel and the materials.

- **Put seams where the thing opens or was assembled**: doors, hatches, bonnet, service panels, where two plates meet. A random grid reads as noise.
- **The seam needs edges to follow.** Cut them in first with `bmesh.ops.bisect_plane`, or a knife along the outline. A seam may run round a corner, and has to close on itself or end at an open border: a line that stops halfway separates nothing and is left alone.
- `width` is at least 2 pixels at play distance, or it flickers: about 2 mm per metre from the camera at 60° and 1080p. Real gaps are 3–6 mm on a car and 10–30 mm on a ship or heavy machine. `depth` is 1–2 times the width.
- **Farther away than that, don't cut it.** Bake the groove into the normal and ambient occlusion maps of a lighter copy ([`clean-mesh.md`](clean-mesh.md)).
- Apply the object's scale first, so that metres are metres.

```python
import bmesh
import bpy
import math


def seams(item, is_seam, width=0.006, depth=0.008):
    """Cuts a groove along every edge that is_seam(edge) picks. Returns how many panels that makes."""
    bm = bmesh.new()
    bm.from_mesh(item.data)
    cut = {e for e in bm.edges if is_seam(e)}
    left, panels, home = set(bm.faces), [], {}
    while left:
        panel, queue = [], [left.pop()]
        while queue:
            face = queue.pop()
            panel.append(face)
            for other in (f for e in face.edges if e not in cut for f in e.link_faces if f in left):
                left.discard(other)
                queue.append(other)
        home.update(dict.fromkeys(panel, len(panels)))
        panels.append(panel)
    # A line with the same panel on both sides separates nothing.
    real = (e for e in cut if len({home[f] for f in e.link_faces}) > 1)
    line = {v: v.normal.copy() for e in real for v in e.verts}
    # Each panel steps back from the line, then the line itself sinks.
    for panel in panels:
        bmesh.ops.inset_region(bm, faces=panel, thickness=width / 2, use_even_offset=True)
    for v, normal in line.items():
        v.co -= normal * depth
    bm.to_mesh(item.data)
    bm.free()
    return len(panels)


def micro_bevel(item, width=0.004):
    """Rounds every hard edge just enough to catch a highlight."""
    m = item.modifiers.new("Micro bevel", "BEVEL")
    m.width, m.segments = width, 2
    m.limit_method, m.angle_limit = "ANGLE", math.radians(30)
    m.harden_normals = True


# A cabinet with a door line down its front and a drawer line around it.
cabinet = bpy.context.object
bm = bmesh.new()
bm.from_mesh(cabinet.data)
for place, direction in (((0.15, 0, 0), (1, 0, 0)), ((0, 0, 0.12), (0, 0, 1))):
    bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=place, plane_no=direction)
bm.to_mesh(cabinet.data)
bm.free()
print(seams(cabinet, lambda e: all(abs(v.co.x - 0.15) < 1e-4 for v in e.verts) or all(abs(v.co.z - 0.12) < 1e-4 for v in e.verts)), "panels")
micro_bevel(cabinet)
```

If it prints 1 panel, no line closes and nothing was cut. How wide a micro-bevel has to be: `art-direction` → `references/rendering-techniques.md`, "Micro-bevels".
