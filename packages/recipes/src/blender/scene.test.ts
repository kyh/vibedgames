import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { findTools, runRecipe } from "../index.ts";

const pixels = (file: string) => {
  const png = readFileSync(file);

  return png.subarray(png.indexOf("IDAT"));
};

test(
  "Blender edits round-trip through private snapshots, PNGs and GLB",
  { skip: findTools().blender === undefined },
  async () => {
    const root = mkdtempSync(path.join(tmpdir(), "scene-test-"));
    const params = { session_id: crypto.randomUUID() };

    try {
      const edit = await runRecipe("blender-execute-code", {
        params: { ...params, code: "bpy.ops.mesh.primitive_cube_add()\nprint('created')" },
        files: {},
        out: path.join(root, "edit"),
      });

      assert.deepEqual(edit.result, { stdout: "created\n" });
      const [snapshot] = edit.outputs;
      assert.ok(snapshot);
      assert.equal(snapshot.name, "session.blend");
      const files = { scene: snapshot.path };

      const info = await runRecipe("blender-get-scene-info", {
        params: { ...params, fields: ["name", "triangles"] },
        files,
        out: path.join(root, "inspect"),
      });

      assert.deepEqual(info.result, {
        count: 1,
        objects: [{ name: "Cube", triangles: 12 }],
        animations: [],
      });

      const look = await runRecipe("blender-preview", {
        params: { ...params, max_size: 64, views: ["front", "right"] },
        files,
        out: path.join(root, "look"),
      });

      const crowded = await runRecipe("blender-execute-code", {
        params: {
          ...params,
          code: "bpy.ops.mesh.primitive_cube_add(location=(60, 0, 0))\nbpy.context.object.hide_render = True",
        },
        files,
        out: path.join(root, "crowded"),
      });

      const [withFarHelper] = crowded.outputs;
      assert.ok(withFarHelper);

      const framed = await runRecipe("blender-preview", {
        params: { ...params, max_size: 64, views: ["front", "right"] },
        files: { scene: withFarHelper.path },
        out: path.join(root, "framed"),
      });

      assert.deepEqual(
        framed.outputs.map((file) => pixels(file.path)),
        look.outputs.map((file) => pixels(file.path)),
      );

      assert.deepEqual(
        look.outputs.map((file) => file.name),
        ["0_1_front.png", "0_1_right.png"],
      );

      const frames = await runRecipe("blender-preview", {
        params: {
          ...params,
          frames: [1, 5],
          max_size: 64,
          mode: "frames",
          views: ["front", "right"],
        },
        files,
        out: path.join(root, "frames"),
      });

      assert.deepEqual(
        frames.outputs.map((file) => file.name),
        ["0_1_front.png", "0_1_right.png", "1_5_front.png", "1_5_right.png"],
      );

      const hidden = await runRecipe("blender-execute-code", {
        params: {
          ...params,
          code: "bpy.ops.mesh.primitive_cube_add()\nbpy.context.object.hide_viewport = True",
        },
        files,
        out: path.join(root, "hidden"),
      });

      const [withHelper] = hidden.outputs;
      assert.ok(withHelper);

      const exported = await runRecipe("blender-export", {
        params,
        files: { scene: withHelper.path },
        out: path.join(root, "export"),
      });

      const [glb] = exported.outputs;
      assert.ok(glb);

      const imported = await runRecipe("blender-import-asset", {
        params,
        files: { model_url: glb.path },
        out: path.join(root, "import"),
      });

      assert.deepEqual(imported.result, { imported: ["Cube"] });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);
