import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { z } from "zod";

import { findTools, runRecipe } from "../index.ts";
import type { JsonValue, RecipeFiles } from "../recipe.ts";

const GUIDE = new URL("../../../../skills/blender/references/character.md", import.meta.url);

const views = ["front", "left", "back", "right"] as const;

const measured = z.object({
  views: z.record(
    z.string(),
    z.object({
      overlap: z.number(),
      sticks_out: z.array(z.tuple([z.number(), z.number(), z.number()])),
      differs: z.array(
        z.object({
          model: z.enum(["extra", "missing"]),
          x: z.tuple([z.number(), z.number()]).optional(),
          z: z.tuple([z.number(), z.number()]),
          thick: z.number(),
        }),
      ),
    }),
  ),
});

const frontOverlap = (found: z.infer<typeof measured>) => found.views.front?.overlap ?? 0;

const gltf = z.object({
  accessors: z.array(
    z.object({ max: z.array(z.number()).optional(), min: z.array(z.number()).optional() }),
  ),
  meshes: z.array(
    z.object({ primitives: z.array(z.object({ attributes: z.record(z.string(), z.number()) })) }),
  ),
  nodes: z.array(z.object({ mesh: z.number().optional(), name: z.string() })),
});

const headWidthForHeight = (file: string) => {
  const bytes = readFileSync(file);
  const text = bytes.toString("utf-8", 20, 20 + bytes.readUInt32LE(12));
  const { accessors, meshes, nodes } = gltf.parse(JSON.parse(text));
  const head = nodes.find(({ name }) => name === "head@Head");
  const position = meshes[head?.mesh ?? -1]?.primitives[0]?.attributes.POSITION;
  const { max = [], min = [] } = accessors[position ?? -1] ?? {};

  const [width = 0, height = 0] = max.map((high, axis) => high - (min[axis] ?? 0));

  return width / height;
};

const assertHeadKept = (drawn: string, bent: string) => {
  const change = headWidthForHeight(bent) / headWidthForHeight(drawn);
  assert.ok(Math.abs(change - 1) < 0.01, `the head's width for its height changed by ${change}`);
};

const rigResult = z.object({
  animations: z.array(z.object({ animation: z.string(), seconds: z.number() })),
  joints: z.record(z.string(), z.tuple([z.number(), z.number(), z.number()])),
  notes: z.array(z.string()),
  turned: z.number(),
});

const painted = z.object({ outline_overlap: z.record(z.string(), z.number()) });

test(
  "the guide's character builds from code, takes paint by part, and moves with rigid armour",
  { skip: findTools().blender === undefined },
  async () => {
    const root = mkdtempSync(path.join(tmpdir(), "character-test-"));

    const run = async (
      recipe: Parameters<typeof runRecipe>[0],
      name: string,
      params: Record<string, JsonValue>,
      files: RecipeFiles,
    ) => {
      const { outputs, result } = await runRecipe(recipe, {
        params,
        files,
        out: path.join(root, name),
      });

      const file = (wanted: string) => {
        const output = outputs.find((item) => item.name === wanted);
        assert.ok(output, `${recipe} wrote ${outputs.map((item) => item.name).join(", ")}`);

        return output.path;
      };

      return { file, result };
    };

    const session = { session_id: crypto.randomUUID() };

    try {
      const code = /```python\n(?<code>[\s\S]+?)```/u.exec(readFileSync(GUIDE, "utf-8"))?.groups
        ?.code;

      assert.ok(code !== undefined);
      const built = await run("blender-execute-code", "build", { ...session, code }, {});

      const exported = await run(
        "blender-export",
        "export",
        { ...session, format: "glb" },
        { scene: built.file("session.blend") },
      );

      const parts = exported.file("scene.glb");

      const light = await run(
        "decimate",
        "light",
        { drop_hidden: true, size: 512, triangles: 12_000 },
        { model_url: parts },
      );

      const model = light.file("model.glb");

      const pictures: RecipeFiles = Object.fromEntries(
        await Promise.all(
          views.map(async (view) => {
            const shot = await run(
              "render",
              view,
              { engine: "paint", size: 512, transparent: false, view },
              { model_url: model },
            );

            return [`${view}_url`, shot.file("render.png")] as const;
          }),
        ),
      );

      const { back_url = "", front_url = "", left_url = "" } = pictures;

      const [measure, head, paint] = await Promise.all([
        run("measure", "measure", { height_meters: 1.8 }, { ...pictures, model_url: model }),
        run(
          "measure",
          "head",
          { height_meters: 1.8, area: [-0.2, 1.4, 0.2, 1.8] },
          { front_url, model_url: model },
        ),
        run(
          "project-texture",
          "paint",
          { by_part: true },
          { back_url, front_url, left_url, model_url: model },
        ),
      ]);

      assert.ok(measure.file("measure.png"));
      assert.ok(paint.file("fit.png"));

      const sizes = measured.parse(measure.result).views;
      const fits = painted.parse(paint.result).outline_overlap;

      assert.deepEqual(Object.keys(sizes).toSorted(), views.toSorted());
      assert.deepEqual(Object.keys(fits).toSorted(), ["back", "front", "left"]);

      const heights = measured.parse(head.result).views.front?.sticks_out.map(([height]) => height);
      assert.ok(heights && heights.length > 15, heights?.join(" "));
      assert.ok(Math.min(...heights) > 1.4 && Math.max(...heights) <= 1.8, heights.join(" "));

      for (const { overlap } of Object.values(sizes)) {
        assert.ok(overlap > 0.92, `measured overlap ${overlap}`);
      }

      for (const overlap of Object.values(fits)) {
        assert.ok(overlap > 0.93, `painted overlap ${overlap}`);
      }

      const added = await run(
        "blender-execute-code",
        "add",
        {
          ...session,
          code: `
from parts import *
ball("lantern", (.6, 0, 1.3), (.05, .05, .05), paint("lantern", "#ffcc44"))
`,
        },
        { scene: built.file("session.blend") },
      );

      const wider = await run(
        "blender-export",
        "export-added",
        { ...session, format: "glb" },
        { scene: added.file("session.blend") },
      );

      const unlike = await run(
        "measure",
        "measure-added",
        { height_meters: 1.8 },
        { front_url, model_url: wider.file("scene.glb") },
      );

      const [lantern] = measured.parse(unlike.result).views.front?.differs ?? [];
      assert.ok(lantern?.x, JSON.stringify(unlike.result));
      assert.equal(lantern.model, "extra");

      for (const [found, wanted] of [
        [lantern.x[0], 0.55],
        [lantern.x[1], 0.65],
        [lantern.z[0], 1.25],
        [lantern.z[1], 1.35],
      ] as const) {
        assert.ok(Math.abs(found - wanted) < 0.02, JSON.stringify(lantern));
      }

      const off = await run(
        "blender-execute-code",
        "off",
        {
          ...session,
          code: `
import bpy
for o in bpy.data.objects:
    if o.name.startswith(("skirt", "leg", "boot")):
        for v in o.data.vertices:
            v.co.x *= 1.15
    if o.name.startswith("hair"):
        for v in o.data.vertices:
            v.co.x *= .88
`,
        },
        { scene: built.file("session.blend") },
      );

      const crooked = await run(
        "blender-export",
        "export-off",
        { ...session, format: "glb" },
        { scene: off.file("session.blend") },
      );

      const against = { front_url, left_url, model_url: crooked.file("scene.glb") };

      const [loose, bent] = await Promise.all([
        run("measure", "measure-off", { height_meters: 1.8 }, against),
        run("measure", "measure-bent", { fit: true, height_meters: 1.8 }, against),
      ]);

      assert.ok(bent.file("model.glb"));

      const worst = frontOverlap(measured.parse(loose.result));
      const best = frontOverlap(measured.parse(bent.result));

      assert.ok(worst < 0.93, `the crooked model overlaps by ${worst}`);
      assert.ok(best > 0.96, `the bent model overlaps by ${best}`);

      assertHeadKept(crooked.file("scene.glb"), bent.file("model.glb"));

      const rigged = await run(
        "rig",
        "rig",
        { clips: ["punch"], preview: false },
        { model_url: paint.file("model.glb"), parts_url: parts },
      );

      const { animations, notes } = rigResult.parse(rigged.result);
      const seconds = animations.find(({ animation }) => animation === "punch")?.seconds;
      assert.ok(seconds !== undefined);
      assert.ok(!notes.some((note) => note.includes("cut free")), notes.join("; "));

      const turned = await run(
        "blender-execute-code",
        "turn",
        {
          ...session,
          code: `
import math
from mathutils import Matrix
for o in bpy.context.scene.objects:
    if o.name.startswith("skirt"):
        for v in o.data.vertices:
            v.co.y += 0.12 * max(0, min(1, v.co.y / 0.05)) * max(0, 1 - abs(v.co.z - 0.95) / 0.3)
    if o.name.startswith("belt"):
        for v in o.data.vertices:
            if v.co.z < 1.0:
                v.co.x, v.co.y, v.co.z = v.co.x * 0.85, v.co.y * 0.85, v.co.z - 0.08
    o.matrix_world = Matrix.Rotation(math.pi, 4, "Z") @ o.matrix_world
`,
        },
        { scene: built.file("session.blend") },
      );

      const backwards = await run(
        "blender-export",
        "export-turned",
        { ...session, format: "glb" },
        { scene: turned.file("session.blend") },
      );

      const unjoined = await run(
        "rig",
        "rig-parts",
        { clips: ["idle", "death_back"], preview: false },
        { model_url: backwards.file("scene.glb") },
      );

      const own = rigResult.parse(unjoined.result);
      const [across, , up] = own.joints.LeftArm ?? [0, 0, 0];
      assert.equal(own.turned, 180);
      assert.ok(Math.abs(across - 0.1) < 0.02 && Math.abs(up - 0.76) < 0.02, `${across} ${up}`);

      await run(
        "blender-execute-code",
        "check-parts",
        {
          ...session,
          code: `
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=${JSON.stringify(unjoined.file("model.glb"))})
def corners(o, face):
    return [o.matrix_world @ o.data.vertices[i].co for i in face.vertices]
deep, tucked, scale = [], [], 1.8 / 1.7
for o in bpy.context.scene.objects:
    if o.type != "MESH":
        continue
    cloth = [i for i, m in enumerate(o.data.materials) if m.name.startswith("trousers")]
    belt = [i for i, m in enumerate(o.data.materials) if m.name.startswith("belt")]
    for face in o.data.polygons:
        x, y, z = (o.matrix_world @ face.center) * scale
        if face.material_index in cloth and 0.82 < z < 0.88:
            deep.append(-y)
        if face.material_index in belt:
            tucked += [abs(at.x) * scale for at in corners(o, face) if at.z * scale < 0.93]
assert tucked and max(tucked) > 0.12, ("a belt keeps its lower edge", max(tucked, default=0))
assert deep and max(deep) < 0.085, ("legs draw in under a skirt", len(deep), max(deep, default=0))
rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
lies = next(t for t in rig.animation_data.nla_tracks if t.name == "death_back")
for track in rig.animation_data.nla_tracks:
    track.mute = track != lies
bpy.context.scene.frame_set(int(lies.strips[0].action_frame_end))
low = []
for o in rig.children:
    groups = [g.name for g in o.vertex_groups]
    seen = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    for v in o.data.vertices:
        held = {groups[g.group]: g.weight for g in v.groups}
        if held.get("Spine01", 0) + held.get("Spine02", 0) > 0.9:
            low.append((seen.matrix_world @ seen.data.vertices[v.index].co).z)
assert min(low) < 0.08, ("the back of a fallen body lies on the floor", min(low))
`,
        },
        {},
      );

      await run(
        "blender-execute-code",
        "check",
        {
          ...session,
          code: `
import bpy
import numpy as np
bpy.ops.import_scene.gltf(filepath=${JSON.stringify(rigged.file("model.glb"))})
rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
assert not [o.name for o in bpy.context.scene.objects if o.name.startswith("joint")]
body = next(o for o in rig.children if o.type == "MESH")
shader = next(n for n in body.active_material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
image = shader.inputs["Base Color"].links[0].from_node.image
w, h = image.size
px = np.array(image.pixels[:], np.float32).reshape(h, w, 4)
arm = body.vertex_groups["LeftArm"].index
scale = 1.8 / 1.7
pads = 0
for face in body.data.polygons:
    u, v = np.mean([body.data.uv_layers.active.data[i].uv for i in face.loop_indices], 0)
    r, g, b = px[int(v * h) % h, int(u * w) % w, :3]
    x, y, z = (body.matrix_world @ face.center) * scale
    grey = abs(r - g) < 0.06 and abs(g - b) < 0.06 and r > 0.5
    if not (grey and x > 0.19 and 1.28 < z < 1.42):
        continue
    pads += 1
    for i in face.vertices:
        held = {item.group: item.weight for item in body.data.vertices[i].groups}
        assert held.get(arm, 0) > 0.99, (tuple(face.center), held)
assert pads > 20, pads
hips, front = body.vertex_groups["Hips"].index, []
for v in body.data.vertices:
    x, y, z = (body.matrix_world @ v.co) * scale
    if y < -0.13 and abs(x) < 0.15 and 0.87 < z < 0.92:
        front.append({item.group: item.weight for item in v.groups}.get(hips, 0))
assert front and min(front) > 0.35, ("a raised thigh throws the skirt over the belt", front)
hem, sides = 0, [body.vertex_groups[n].index for n in ("LeftUpLeg", "RightUpLeg")]
for v in body.data.vertices:
    x, y, z = (body.matrix_world @ v.co) * scale
    if 0.73 < z < 0.76 and 0.17 < abs(x) < 0.26:
        held = {item.group: item.weight for item in v.groups}
        own, other = (held.get(n, 0) for n in (sides if x > 0 else sides[::-1]))
        assert own > 0.5 and other < 0.1, ("the hem follows the thigh on its side", x, own, other)
        hem += 1
assert hem > 8, hem
punch, seconds = rig.animation_data.nla_tracks[0].strips[0].action, ${seconds}
found = (punch.frame_range[1] - punch.frame_range[0]) / bpy.context.scene.render.fps
assert abs(found - seconds) < 0.05, (found, seconds)
face, rest = [], []
for polygon in body.data.polygons:
    x, y, z = (body.matrix_world @ polygon.center) * scale
    a, b, c = (body.data.uv_layers.active.data[i].uv for i in polygon.loop_indices)
    sharp = abs((b - a).cross(c - a)) / max(polygon.area, 1e-9)
    (face if y < -0.1 and abs(x) < 0.06 and 1.55 < z < 1.7 else rest).append(sharp)
assert np.median(face) > 2 * np.median(rest), (np.median(face), np.median(rest))
`,
        },
        {},
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);
