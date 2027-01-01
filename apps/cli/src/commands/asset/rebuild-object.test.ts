import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { HEADER, normalizeFactory } from "@repo/asset-tools";

import { loadManifest, REBUILD_OBJECT_DIR } from "./rebuild-object.ts";

const cli = path.join(import.meta.dirname, "..", "..", "index.ts");

test("every rebuild-object step points at a vendored script", () => {
  const { steps } = loadManifest();

  assert.ok(steps.length > 0);
  assert.deepEqual(
    steps.filter((step) => !existsSync(path.join(REBUILD_OBJECT_DIR, step.script))),
    [],
  );
});

test("vendored scripts print vg commands, never upstream paths", () => {
  const forge = path.join(REBUILD_OBJECT_DIR, "forge");

  const leftovers = readdirSync(forge, { encoding: "utf-8", recursive: true })
    .filter((file) => file.endsWith(".py"))
    .filter((file) => readFileSync(path.join(forge, file), "utf-8").includes("python3 forge/"));

  assert.deepEqual(leftovers, []);
});

test("vg asset rebuild-object lists its steps, starting from next", () => {
  const help = spawnSync(process.execPath, [cli, "asset", "rebuild-object"], { encoding: "utf-8" });

  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /^ {2}next {2,}/mu);
  assert.match(help.stdout, /^ {2}generate-threejs-factory {2,}/mu);
});

test("an unknown rebuild-object step is a usage error", () => {
  const run = spawnSync(process.execPath, [cli, "asset", "rebuild-object", "nope"], {
    encoding: "utf-8",
  });

  assert.equal(run.status, 2);
});

test("a generated factory loses the spec copied onto its nodes, and only that", () => {
  const raw = [
    "import * as THREE from 'three';",
    '  node_a.userData.sculptComponent = {"id": "a"};',
    '  node_a.userData.actionProfile = {"pivot": {}};',
    "  node_a.name = 'keep me';",
    "",
  ].join("\n");

  const clean = normalizeFactory(raw);

  assert.equal(clean, `${HEADER}import * as THREE from 'three';\n  node_a.name = 'keep me';\n`);
  assert.equal(normalizeFactory(clean), clean);
  assert.match(normalizeFactory(raw, true), /actionProfile/u);
});
