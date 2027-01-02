import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { z } from "zod";

import { findTools, runRecipe } from "../index.ts";
import type { RecipeFiles } from "../recipe.ts";

const GUIDE = new URL("../../../../skills/blender/references/sprites.md", import.meta.url);

const FIGURE = `
import bpy
from mathutils import Matrix

def block(name, size, at, color):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    item = bpy.context.object
    item.name, item.scale = name, size
    paint = bpy.data.materials.new(name)
    paint.use_nodes = True
    paint.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*color, 1)
    item.data.materials.append(paint)
    return item

items = [block("Body", (0.5, 0.4, 1.6), (0, 0, 0.8), (0.8, 0.8, 0.8)),
         block("Face", (0.4, 0.1, 0.4), (0, -0.25, 1.3), (1, 0, 0))]
bpy.ops.object.armature_add(location=(0, 0, 0))
rig = bpy.context.object
rig.animation_data_create()
for item in items:
    item.parent, item.parent_type, item.parent_bone = rig, "BONE", "Bone"
    item.matrix_parent_inverse = (rig.matrix_world @ rig.pose.bones["Bone"].matrix @ Matrix.Translation((0, 1, 0))).inverted()
bone = rig.pose.bones["Bone"]
for name, rise in (("walk", 0.0), ("jump", 1.0)):
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    rig.animation_data.action = action
    for frame, height in ((1, 0), (11, rise), (21, 0)):
        bone.location = (0, height, 0)
        bone.keyframe_insert("location", frame=frame)
`;

const printed = z.object({ stdout: z.string() });

const sheetSize = z.object({
  columns: z.number(),
  frameHeight: z.number(),
  frameWidth: z.number(),
  origin: z.tuple([z.number(), z.number()]),
  size: z.number(),
});

const cellsSeen = z.object({
  cells: z.array(
    z.array(z.object({ bottom: z.number(), edge: z.number(), red: z.number(), solid: z.number() })),
  ),
  soft: z.number(),
});

const measureCells = (file: string) => `
import json
import bpy
import numpy as np
image = bpy.data.images.load(${JSON.stringify(file)})
wide, tall = image.size
seen = np.array(image.pixels[:]).reshape(tall, wide, 4)[::-1]
def cell(row, column):
    part = seen[row * 64:row * 64 + 64, column * 64:column * 64 + 64]
    solid = part[..., 3] > 0.5
    red = solid & (part[..., 0] > 3 * part[..., 1])
    edge = np.concatenate([part[0], part[-1], part[:, 0], part[:, -1]])[:, 3].max()
    bottom = np.nonzero(solid.any(1))[0].max() + 1 if solid.any() else 0
    return {"bottom": int(bottom), "edge": float(edge), "red": int(red.sum()), "solid": int(solid.sum())}
alpha = seen[..., 3]
print(json.dumps({"cells": [[cell(r, c) for c in range(wide // 64)] for r in range(tall // 64)],
                  "soft": int(((alpha > 0.02) & (alpha < 0.98)).sum())}))
`;

test(
  "the guide's code renders a rigged model's clips as one even, transparent sprite sheet",
  { skip: findTools().blender === undefined },
  async () => {
    const root = mkdtempSync(path.join(tmpdir(), "sprites-test-"));
    const session = { session_id: crypto.randomUUID() };

    const script = async (name: string, code: string, files: RecipeFiles) => {
      const { outputs, result } = await runRecipe("blender-execute-code", {
        files,
        out: path.join(root, name),
        params: { ...session, code },
      });

      return { scene: outputs[0]?.path ?? "", stdout: printed.parse(result).stdout };
    };

    try {
      const guide = /```python\n(?<code>[\s\S]+?)```/u.exec(readFileSync(GUIDE, "utf-8"))?.groups
        ?.code;

      assert.ok(guide !== undefined);

      const code = guide
        .replace(
          /^ROWS = \[[\s\S]+?^\]$/mu,
          'ROWS = [("walk", 2, True, 0), ("walk", 2, True, 180), ("jump", 3, False, 90)]',
        )
        .replace("CELL = 128", "CELL = 64")
        .replace("PIXEL = False", "PIXEL = True");

      const figure = await script("figure", FIGURE, {});
      const first = await script("sheet", code, { scene: figure.scene });
      const again = await script("again", code, { scene: first.scene });
      assert.equal(again.stdout, first.stdout);

      const sheet = sheetSize.parse(JSON.parse(again.stdout));
      assert.deepEqual([sheet.columns, sheet.frameWidth, sheet.frameHeight], [3, 64, 64]);

      const { outputs } = await runRecipe("blender-render", {
        files: { scene: again.scene },
        out: path.join(root, "render"),
        params: { ...session, frame: 1, frames: 1, mode: "camera", samples: 16, size: sheet.size },
      });

      const seen = await script("measure", measureCells(outputs[0]?.path ?? ""), {
        scene: figure.scene,
      });

      const { cells, soft } = cellsSeen.parse(JSON.parse(seen.stdout));
      const [front, back, jump] = cells;
      assert.ok(front !== undefined && back !== undefined && jump !== undefined);

      assert.ok(soft < 20, `a hard-edged sheet has ${soft} half-clear pixels`);

      for (const { edge } of cells.flat()) {
        assert.equal(edge, 0, "a pose reaches the edge of its cell");
      }

      assert.ok((front[0]?.red ?? 0) > 20, "turned 0, the character faces the camera");
      assert.equal(back[0]?.red, 0, "turned 180, it shows its back");
      assert.equal(front[2]?.solid, 0, "a short row ends in empty cells");

      const feet = Math.round(sheet.origin[1] * 64);

      for (const pose of [front[0], back[1], jump[0], jump[2]]) {
        assert.ok(Math.abs((pose?.bottom ?? 0) - feet) <= 2, "feet stand on the printed origin");
      }

      assert.ok((jump[1]?.bottom ?? 64) < feet - 10, "the jump leaves the ground");
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  },
);
