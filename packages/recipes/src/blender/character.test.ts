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
    }),
  ),
});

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
        assert.ok(overlap > 0.93, `measured overlap ${overlap}`);
      }

      for (const overlap of Object.values(fits)) {
        assert.ok(overlap > 0.93, `painted overlap ${overlap}`);
      }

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
        { clips: ["idle"], preview: false },
        { model_url: backwards.file("scene.glb") },
      );

      const own = rigResult.parse(unjoined.result);
      const [across, , up] = own.joints.LeftArm ?? [0, 0, 0];
      assert.equal(own.turned, 180);
      assert.ok(Math.abs(across - 0.1) < 0.02 && Math.abs(up - 0.76) < 0.02, `${across} ${up}`);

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
