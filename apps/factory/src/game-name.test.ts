import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { commandFor, defaultWorkspace } from "./config.ts";
import { nameGame, nameProblem, provisionalSlug } from "./game-name.ts";
import { blackboard, initWorkspace, loadState } from "./state.ts";
import type { AgentState } from "./state.ts";
import { newGame } from "./state.test-utils.ts";
import { startServer, tempDir } from "./steam.test-utils.ts";

const start = (root: string, state: AgentState = newGame()) => {
  const bb = blackboard(root);

  return { bb, state: initWorkspace(bb, state) };
};

const retry = async () => await Promise.resolve(true);
const stop = async () => await Promise.resolve(false);

const site = async (t: TestContext, live: string[] = []) => {
  const origin = await startServer(t, (url) => ({
    status: live.includes(url.pathname.slice(1)) ? 200 : 404,
    text: "",
  }));

  return (slug: string) => `${origin}/${slug}`;
};

test("an untitled folder is renamed to the game's name", async (t) => {
  const slug = provisionalSlug(undefined);
  const name = `${slug}-named`;
  const { bb, state } = start(defaultWorkspace(slug), newGame({ slug }));

  t.after(() => {
    rmSync(defaultWorkspace(slug), { force: true, recursive: true });
    rmSync(defaultWorkspace(name), { force: true, recursive: true });
  });
  writeFileSync(bb.slug, `${name}\n`);

  assert.equal(await nameProblem(bb, state, retry, await site(t)), null);
  nameGame(bb, state);

  assert.equal(bb.root, defaultWorkspace(name));
  assert.equal(existsSync(defaultWorkspace(slug)), false);
  assert.deepEqual([loadState(bb).slug, loadState(bb).named], [name, true]);
});

const onWindows = process.platform === "win32";

test("a command names the folder only when the game's name doesn't lead there", (t) => {
  const root = tempDir(t);
  const quoted = onWindows ? `"${root}"` : `'${root}'`;

  assert.equal(commandFor("approve", "tide", defaultWorkspace("tide")), "vgf approve tide");
  assert.equal(commandFor("approve", "tide", root), `vgf approve tide --dir ${quoted}`);
});

test("a shell reads the folder in a command literally", { skip: onWindows }, () => {
  const folder = "/a/it's $HOME";
  const [, argument] = commandFor("approve", "tide", folder).split("--dir ");

  assert.equal(execFileSync("sh", ["-c", `printf %s ${argument}`], { encoding: "utf-8" }), folder);
});

test("a game in a chosen folder is named in place", (t) => {
  const root = tempDir(t);
  const { bb, state } = start(root);

  writeFileSync(bb.slug, "tide-lantern");
  nameGame(bb, state);

  assert.equal(bb.root, root);
  assert.equal(loadState(bb).slug, "tide-lantern");
});

test("refuses a name that is missing, malformed or taken", async (t) => {
  const { bb, state } = start(tempDir(t));
  const addressOf = await site(t, ["bonk-derby"]);

  assert.match(
    (await nameProblem(bb, state, retry, addressOf)) ?? "",
    /Expected \.vgfactory\/slug/u,
  );
  writeFileSync(bb.slug, "Not a slug!");
  assert.match(
    (await nameProblem(bb, state, retry, addressOf)) ?? "",
    /Expected \.vgfactory\/slug/u,
  );
  writeFileSync(bb.slug, "bonk-derby");
  assert.match((await nameProblem(bb, state, retry, addressOf)) ?? "", /is taken/u);

  writeFileSync(path.join(bb.root, "vibedgames.json"), JSON.stringify({ slug: "bonk-derby" }));
  assert.equal(await nameProblem(bb, state, retry, addressOf), null);
});

test("a chosen folder keeps its place, even next to the untitled ones", (t) => {
  const slug = `${provisionalSlug(undefined)}-chosen`;
  const { bb, state } = start(defaultWorkspace(slug), newGame({ slug }));

  t.after(() => {
    rmSync(defaultWorkspace(slug), { force: true, recursive: true });
  });
  writeFileSync(bb.slug, "tide-lantern");
  nameGame(bb, state);

  assert.equal(bb.root, defaultWorkspace(slug));
  assert.equal(existsSync(bb.root), true);
});

test("asks again when the check fails, and refuses a name it can't check", async (t) => {
  const { bb, state } = start(tempDir(t));
  const statuses = [503, 404, 503, 404];
  const flaky = await startServer(t, () => ({ status: statuses.shift() ?? 503, text: "" }));

  writeFileSync(bb.slug, "tide-lantern");

  assert.equal(await nameProblem(bb, state, retry, () => flaky), null);
  assert.match((await nameProblem(bb, state, stop, () => flaky)) ?? "", /Could not check/u);
  assert.equal(statuses.length, 1);
  assert.match(
    (await nameProblem(bb, state, retry, () => "http://127.0.0.1:1/")) ?? "",
    /Could not check/u,
  );
});

test("refuses the name of another game on this computer", async (t) => {
  const other = `${provisionalSlug(undefined)}-other`;
  const { bb, state } = start(tempDir(t));

  t.after(() => {
    rmSync(defaultWorkspace(other), { force: true, recursive: true });
  });
  mkdirSync(defaultWorkspace(other), { recursive: true });
  writeFileSync(bb.slug, other);

  assert.match((await nameProblem(bb, state, retry, await site(t))) ?? "", /on this computer/u);
});
