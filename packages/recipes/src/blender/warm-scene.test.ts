import assert from "node:assert/strict";
import { test } from "node:test";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { z } from "zod";

import type { JsonValue } from "../recipe.ts";
import { findTools } from "../tools.ts";
import { WarmScene } from "./warm-scene.ts";

const { blender } = findTools();

const sceneInfo = z.object({ objects: z.array(z.object({ name: z.string() })) });

const names = (result: JsonValue) =>
  sceneInfo
    .parse(result)
    .objects.map((o) => o.name)
    .toSorted();

test(
  "a warm scene keeps edits, undoes previews and failed edits, and survives a lost Blender",
  { skip: blender === undefined },
  async () => {
    const root = mkdtempSync(path.join(tmpdir(), "warm-scene-"));
    const scene = new WarmScene(blender ?? "", root);
    const info = { fields: ["name"], limit: 20, query: "" };

    try {
      await scene.load(0);

      const edit = await scene.run(
        "edit-1",
        "blender-execute-code",
        { code: "bpy.ops.mesh.primitive_cube_add()\nbpy.context.object.name = 'Box'" },
        {},
        60,
      );

      assert.deepEqual(
        edit.outputs.map((o) => o.name),
        ["session.blend"],
      );
      await scene.commit("edit-1", 1);
      const first = path.join(root, "first.blend");
      copyFileSync(path.join(root, "current.blend"), first);
      scene.forget("edit-1");

      const look = await scene.run(
        "look-1",
        "blender-preview",
        { max_size: 64, mode: "angles", shading: "solid", views: ["front"] },
        {},
        60,
      );

      assert.deepEqual(
        look.outputs.map((o) => o.name),
        ["0_1_front.png"],
      );

      const afterLook = await scene.run("info-1", "blender-get-scene-info", info, {}, 60);
      assert.deepEqual(names(afterLook.result), ["Box"]);

      await assert.rejects(
        scene.run(
          "bad-edit",
          "blender-execute-code",
          {
            code: "bpy.ops.mesh.primitive_uv_sphere_add()\nprint('so far')\nraise ValueError('nope')",
          },
          {},
          60,
        ),
        /nope[\s\S]+so far/u,
      );

      const afterFailure = await scene.run("info-2", "blender-get-scene-info", info, {}, 60);
      assert.deepEqual(names(afterFailure.result), ["Box"]);

      await assert.rejects(
        scene.run("hang", "blender-execute-code", { code: "while True:\n    pass" }, {}, 2),
        /cap/u,
      );

      const afterHang = await scene.run("info-3", "blender-get-scene-info", info, {}, 60);
      assert.deepEqual(names(afterHang.result), ["Box"]);

      const second = await scene.run(
        "edit-2",
        "blender-execute-code",
        { code: "bpy.ops.mesh.primitive_monkey_add()\nbpy.context.object.name = 'Head'" },
        {},
        60,
      );

      assert.deepEqual(second.result, { stdout: "" });
      await scene.commit("edit-2", 2);
      const afterEdit = await scene.run("info-4", "blender-get-scene-info", info, {}, 60);
      assert.deepEqual(names(afterEdit.result), ["Box", "Head"]);

      mkdirSync(root, { recursive: true });
      copyFileSync(first, scene.incoming);
      await scene.load(1);
      const restored = await scene.run("info-5", "blender-get-scene-info", info, {}, 60);
      assert.deepEqual(names(restored.result), ["Box"]);
      assert.equal(scene.revision, 1);
    } finally {
      scene.close();
      rmSync(root, { force: true, recursive: true });
    }
  },
);
