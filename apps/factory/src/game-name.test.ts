import assert from "node:assert/strict";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { defaultWorkspace } from "./config.ts";
import { nameGame, nameProblem, provisionalSlug } from "./game-name.ts";
import { blackboard, initWorkspace, loadState } from "./state.ts";
import type { AgentState } from "./state.ts";
import { newGame } from "./state.test-utils.ts";
import { startServer, tempDir } from "./steam.test-utils.ts";

const start = (root: string, state: AgentState = newGame()) => {
  const bb = blackboard(root);

  return { bb, state: initWorkspace(bb, state) };
};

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

  assert.equal(await nameProblem(bb, state, await site(t)), null);
  nameGame(bb, state);

  assert.equal(bb.root, defaultWorkspace(name));
  assert.equal(existsSync(defaultWorkspace(slug)), false);
  assert.deepEqual([loadState(bb).slug, loadState(bb).named], [name, true]);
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

  assert.match((await nameProblem(bb, state, addressOf)) ?? "", /Expected \.vgfactory\/slug/u);
  writeFileSync(bb.slug, "Not a slug!");
  assert.match((await nameProblem(bb, state, addressOf)) ?? "", /Expected \.vgfactory\/slug/u);
  writeFileSync(bb.slug, "bonk-derby");
  assert.match((await nameProblem(bb, state, addressOf)) ?? "", /is taken/u);

  writeFileSync(path.join(bb.root, "vibedgames.json"), JSON.stringify({ slug: "bonk-derby" }));
  assert.equal(await nameProblem(bb, state, addressOf), null);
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

test("refuses a name it can't check", async (t) => {
  const { bb, state } = start(tempDir(t));
  const down = await startServer(t, () => ({ status: 503, text: "" }));

  writeFileSync(bb.slug, "tide-lantern");

  assert.match((await nameProblem(bb, state, () => down)) ?? "", /Could not check/u);
  assert.match(
    (await nameProblem(bb, state, () => "http://127.0.0.1:1/")) ?? "",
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

  assert.match((await nameProblem(bb, state, await site(t))) ?? "", /on this computer/u);
});
