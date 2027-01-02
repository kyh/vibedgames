import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { projectFiles } from "./render-threejs.ts";

test("packs the factory, the local modules it reaches and the public files they name", (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "vg-render-pack-"));
  t.after(() => {
    rmSync(root, { force: true, recursive: true });
  });

  const write = (file: string, text: string) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  };

  write(
    "src/props/chest.ts",
    [
      'import * as THREE from "three";',
      'import { wood } from "../materials/wood.js";',
      'import { trim } from "./trim";',
      "export const createChestModel = () => [THREE, wood, trim];",
    ].join("\n"),
  );
  write("src/materials/wood.ts", 'export const wood = "/textures/wood.png";\n');
  write("src/props/trim/index.ts", 'export const trim = await import("../../lib/brass.ts");\n');
  write(
    "src/lib/brass.ts",
    'export const missing = "/textures/none.png";\nexport const escape = "/../secret.json";\n',
  );
  write("secret.json", "{}");
  write("src/unused.ts", "export const unused = 1;\n");
  write("public/textures/wood.png", "png");

  assert.deepEqual(projectFiles(root, "src/props/chest.ts").toSorted(), [
    "public/textures/wood.png",
    "src/lib/brass.ts",
    "src/materials/wood.ts",
    "src/props/chest.ts",
    "src/props/trim/index.ts",
  ]);
});
