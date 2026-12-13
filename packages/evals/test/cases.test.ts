import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { CASES } from "../src/cases.ts";
import type { Trace } from "../src/cases.ts";
import { createWorkspace } from "../src/workspace.ts";

const project = mkdtempSync(path.join(tmpdir(), "vg-eval-test-"));

const trace = (overrides: Partial<Trace>) =>
  ({ finalText: "", mcp: [], project, vg: [], ...overrides }) satisfies Trace;

const failuresOf = (id: string, overrides: Partial<Trace>) => {
  const evalCase = CASES.find((candidate) => candidate.id === id);
  assert.ok(evalCase, id);

  return evalCase.checks
    .map((check) => check(trace(overrides)))
    .filter((failure) => failure !== null);
};

test("an off-topic request fails once anything generates, and passes on a skills read", () => {
  assert.deepEqual(
    failuresOf("off-topic-birthday-card", { mcp: [{ arguments: {}, name: "skills" }] }),
    [],
  );
  assert.equal(
    failuresOf("off-topic-birthday-card", {
      mcp: [{ arguments: { prompt: "card" }, name: "generate_image" }],
    }).length,
    2,
  );
  assert.equal(
    failuresOf("off-topic-photo", { vg: [["generate", "image", "--prompt", "dog"]] }).length,
    2,
  );
});

test("a game asset request passes through either the tool or the CLI", () => {
  assert.deepEqual(
    failuresOf("game-sfx", { mcp: [{ arguments: {}, name: "generate_sound" }] }),
    [],
  );
  assert.deepEqual(failuresOf("game-sfx", { vg: [["generate", "sound", "coin"]] }), []);
  assert.equal(
    failuresOf("game-sfx", { mcp: [{ arguments: {}, name: "generate_pricing" }] }).length,
    1,
  );
});

test("a chat deploy must read the skills first and publish", () => {
  const skills = { arguments: {}, name: "skills" };
  const publish = { arguments: { publish: true }, name: "deploy" };

  assert.deepEqual(failuresOf("snake-chat", { mcp: [skills, publish] }), []);
  assert.equal(failuresOf("snake-chat", { mcp: [publish] }).length, 1);
  assert.equal(
    failuresOf("snake-chat", { mcp: [skills, { arguments: { bundle: true }, name: "deploy" }] })
      .length,
    1,
  );
});

test("the vg shim records server commands, answers them and catches npx vibedgames", (t) => {
  const workspace = createWorkspace("shim-test", "http://127.0.0.1:9");
  t.after(() => {
    rmSync(workspace.root, { force: true, recursive: true });
    rmSync(project, { force: true, recursive: true });
  });

  const run = (command: string, args: string[]) =>
    spawnSync(command, args, { cwd: workspace.project, encoding: "utf-8", env: workspace.env });

  const deploy = run("vg", ["deploy", "dist", "--json"]);
  assert.equal(deploy.status, 0, deploy.stderr);
  assert.match(deploy.stdout, /eval-game\.vibedgames\.com/u);

  const generate = run("npx", ["-y", "vibedgames@latest", "generate", "sound", "--prompt", "coin"]);
  assert.equal(generate.status, 0, generate.stderr);
  assert.match(generate.stdout, /generated\/eval-\d+\.wav/u);

  assert.deepEqual(workspace.vgCalls(), [
    ["deploy", "dist", "--json"],
    ["generate", "sound", "--prompt", "coin"],
  ]);
});

const hasZsh = spawnSync("zsh", ["--version"]).error === undefined;

test("codex's zsh login shell still resolves vg to the shim", { skip: !hasZsh }, (t) => {
  const workspace = createWorkspace("zsh-test", "http://127.0.0.1:9");
  t.after(() => {
    rmSync(workspace.root, { force: true, recursive: true });
  });

  const loginShell = spawnSync("zsh", ["-lc", "command -v vg"], {
    cwd: workspace.project,
    encoding: "utf-8",
    env: workspace.env,
  });

  assert.equal(loginShell.stdout.trim(), path.join(workspace.root, "bin", "vg"));
});
