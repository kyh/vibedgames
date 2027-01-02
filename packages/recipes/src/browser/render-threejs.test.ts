import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";

import { exec } from "../exec.ts";
import { findTools, runRecipe } from "../index.ts";
import { resolveViews } from "./render-threejs.ts";

const tools = { ...findTools(), renderModules: path.join(tmpdir(), "no-render-modules") };

const dir = mkdtempSync(path.join(tmpdir(), "render-threejs-test-"));

after(() => {
  rmSync(dir, { force: true, recursive: true });
});

const params = { export_name: "createProp", factory: "src/prop.ts" };

const packed = async (name: string, build: (root: string) => void) => {
  const root = path.join(dir, name);

  mkdirSync(path.join(root, "src"), { recursive: true });
  writeFileSync(path.join(root, "src", "prop.ts"), "export const createProp = () => null;\n");
  build(root);

  const tarball = path.join(dir, `${name}.tar`);

  await exec(tools.tar ?? "tar", ["-cf", tarball, "-C", root, "."]);

  return tarball;
};

describe("render-threejs views", () => {
  test("names map to fixed angles, az<deg> to an azimuth at 12 degrees", () => {
    assert.deepEqual(
      [...resolveViews(["three-quarter", "side", "az45"])],
      [
        ["three-quarter", [35, 22]],
        ["side", [90, 12]],
        ["az45", [45, 12]],
      ],
    );
  });

  test("an elevation overrides every view's pitch", () => {
    assert.deepEqual(
      [...resolveViews(["front", "az-30"], 5).values()],
      [
        [0, 5],
        [-30, 5],
      ],
    );
  });

  test("refuses an unknown view", () => {
    assert.throws(() => resolveViews(["below"]), /unknown view 'below'/u);
  });
});

describe(
  "render-threejs project archive",
  { skip: tools.tar === undefined && "tar is missing" },
  () => {
    test("refuses node_modules", async () => {
      const tarball = await packed("with-modules", (root) => {
        mkdirSync(path.join(root, "node_modules", "three"), { recursive: true });
        writeFileSync(path.join(root, "node_modules", "three", "index.js"), "");
      });

      await assert.rejects(
        runRecipe("render-threejs", { files: { project_url: tarball }, params, tools }),
        /node_modules/u,
      );
    });

    test("refuses a symlink", async () => {
      const tarball = await packed("with-link", (root) => {
        symlinkSync("prop.ts", path.join(root, "src", "secret.txt"));
      });

      await assert.rejects(
        runRecipe("render-threejs", { files: { project_url: tarball }, params, tools }),
        /not a plain file/u,
      );
    });

    test("refuses an archive without the factory", async () => {
      const tarball = await packed("no-factory", (root) => {
        rmSync(path.join(root, "src", "prop.ts"));
      });

      await assert.rejects(
        runRecipe("render-threejs", { files: { project_url: tarball }, params, tools }),
        /has no src\/prop\.ts/u,
      );
    });
  },
);
