import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, test } from "node:test";

import { parseJson } from "@repo/contract/json";

import { extractSource, packSource } from "../archive.ts";
import { isJsonObject } from "../types.ts";
import type { JsonObject } from "../types.ts";
import { makeCleanups, makeTmpDir } from "../../../test/_helpers.ts";

const { cleanups, drain } = makeCleanups();

afterEach(drain);

const writeJson = (file: string, value: JsonObject) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
};

const readJson = (file: string) => {
  const value = parseJson(readFileSync(file, "utf-8"));
  assert.ok(isJsonObject(value));

  return value;
};

const workspacePackage = (repo: string, dir: string, name: string, manifest: JsonObject) => {
  writeJson(path.join(repo, dir, "package.json"), { name, ...manifest });
  writeFileSync(path.join(repo, dir, "index.ts"), "export {};\n");
  mkdirSync(path.dirname(path.join(repo, "node_modules", name)), { recursive: true });
  symlinkSync(path.join(repo, dir), path.join(repo, "node_modules", name));
};

const monorepoGame = (game: JsonObject) => {
  const repo = makeTmpDir(cleanups, "vg-archive-repo-");
  writeJson(path.join(repo, "node_modules", "zod", "package.json"), {
    name: "zod",
    version: "4.6.7",
  });
  workspacePackage(repo, "packages/published", "@vibedgames/published", {
    version: "1.2.3",
  });
  workspacePackage(repo, "packages/embed", "@repo/embed", {
    devDependencies: { typescript: "catalog:" },
    peerDependencies: { zod: "catalog:" },
    private: true,
    scripts: { test: "node --test" },
    version: "0.0.1",
  });
  workspacePackage(repo, "packages/smoke", "@repo/smoke", {
    dependencies: { "@repo/embed": "workspace:*" },
    private: true,
    version: "0.0.0",
  });
  writeJson(path.join(repo, "games/pong/package.json"), game);
  writeFileSync(path.join(repo, "games/pong/index.html"), "<!doctype html>\n");

  return path.join(repo, "games/pong");
};

const packAndExtract = async (root: string) => {
  const tmp = makeTmpDir(cleanups, "vg-archive-tmp-");
  const archive = await packSource(root, tmp);
  const out = path.join(tmp, "out");
  await extractSource(archive.path, out);

  return { files: archive.files, out };
};

test("packSource pins workspace and catalog deps to the installed versions", async () => {
  const { out } = await packAndExtract(
    monorepoGame({
      dependencies: { "@vibedgames/published": "workspace:^", zod: "catalog:" },
      name: "@repo/pong",
    }),
  );

  assert.deepEqual(readJson(path.join(out, "package.json")).dependencies, {
    "@vibedgames/published": "^1.2.3",
    zod: "^4.6.7",
  });
  assert.equal(existsSync(path.join(out, "vendor")), false);
});

test("packSource vendors private workspace packages as file: deps", async () => {
  const { files, out } = await packAndExtract(
    monorepoGame({
      dependencies: { "@repo/embed": "workspace:*" },
      devDependencies: { "@repo/smoke": "workspace:*" },
      name: "@repo/pong",
    }),
  );

  const game = readJson(path.join(out, "package.json"));

  assert.deepEqual(game.dependencies, { "@repo/embed": "file:./vendor/embed" });
  assert.deepEqual(game.devDependencies, { "@repo/smoke": "file:./vendor/smoke" });

  assert.ok(files.includes("vendor/embed/index.ts"));
  assert.deepEqual(readJson(path.join(out, "vendor/embed/package.json")), {
    name: "@repo/embed",
    peerDependencies: { zod: "^4.6.7" },
    private: true,
    version: "0.0.1",
  });
  assert.deepEqual(readJson(path.join(out, "vendor/smoke/package.json")).dependencies, {
    "@repo/embed": "file:../embed",
  });
});

test("packSource refuses to vendor over a vendor/ folder the project already has", async () => {
  const root = monorepoGame({ dependencies: { "@repo/embed": "workspace:*" }, name: "@repo/pong" });
  mkdirSync(path.join(root, "vendor/embed"), { recursive: true });
  writeFileSync(path.join(root, "vendor/embed/index.js"), "\n");

  await assert.rejects(
    packSource(root, makeTmpDir(cleanups, "vg-archive-tmp-")),
    /Cannot vendor @repo\/embed/u,
  );
});

test("packSource names its largest file, so a deploy can check the per-file cap", async () => {
  const root = makeTmpDir(cleanups, "vg-archive-root-");

  writeFileSync(path.join(root, "index.html"), "<!doctype html>\n");
  mkdirSync(path.join(root, "art"));
  writeFileSync(path.join(root, "art/big.png"), new Uint8Array(4096));

  const archive = await packSource(root, makeTmpDir(cleanups, "vg-archive-tmp-"));

  assert.deepEqual(archive.largest, { bytes: 4096, path: "art/big.png" });
});
