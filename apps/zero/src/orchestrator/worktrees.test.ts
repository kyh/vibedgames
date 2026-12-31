import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { commitPhase, git, headCommit } from "../git.ts";
import { land, openWorktree, prepareRepo, removeWorktree } from "./worktrees.ts";

const write = (folder: string, name: string, body: string) => {
  writeFileSync(path.join(folder, name), body);
};

const read = (folder: string, name: string) => readFileSync(path.join(folder, name), "utf-8");

const makeGame = () => {
  const home = mkdtempSync(path.join(tmpdir(), "zero-land-"));
  const root = path.join(home, "game");

  mkdirSync(path.join(root, ".vgzero"), { recursive: true });
  write(root, "game.txt", "one\n");
  assert.ok(prepareRepo(root));

  const open = (id: number) => {
    const folder = path.join(home, `t${id}`);

    const branch = `zero/key/t${id}`;

    assert.equal(openWorktree({ branch, build: headCommit(root) ?? "", folder, root }), null);

    return { branch, folder, root, title: `Work ${id}` };
  };

  return { open, root };
};

const outcome = async (work: Parameters<typeof land>[0]) => {
  const { kind } = await land(work);

  return kind;
};

describe("landing", () => {
  it("brings in work from two threads, and shares the studio's folder but never tracks it", async () => {
    const { open, root } = makeGame();
    const [a, b] = [open(1), open(2)];

    write(a.folder, "a.txt", "a");
    write(b.folder, "b.txt", "b");
    write(b.folder, ".vgzero/concept.md", "shared");

    assert.equal(await outcome(a), "landed");
    assert.equal(await outcome(b), "landed");
    assert.equal(read(root, "a.txt") + read(root, "b.txt"), "ab");
    assert.equal(read(a.folder, ".vgzero/concept.md"), "shared");
    assert.equal(git(root, ["ls-files", ".vgzero"]).out, "");
    assert.equal(await outcome(a), "nothing");
  });

  it("keeps a conflict and a red build out of the game", async () => {
    const { open, root } = makeGame();
    const [a, b, c] = [open(1), open(2), open(3)];

    write(a.folder, "game.txt", "from a\n");
    write(b.folder, "game.txt", "from b\n");
    write(c.folder, "package.json", '{"name":"game","scripts":{"build":"exit 1"}}');

    await land(a);
    assert.deepEqual(await land(b), { files: "game.txt", kind: "conflict" });
    assert.equal(read(b.folder, "game.txt"), "from b\n");
    assert.equal(await outcome(c), "broken");
    assert.equal(read(root, "game.txt"), "from a\n");
    assert.ok(!existsSync(path.join(root, "package.json")));
  });

  it("settles a lockfile that two threads changed, and keeps the user's own edits", async () => {
    const { open, root } = makeGame();
    const [a, b] = [open(1), open(2)];

    write(a.folder, "package-lock.json", '{"a":1}\n');
    write(b.folder, "package-lock.json", '{"b":1}\n');
    write(b.folder, "b.txt", "b");
    await land(a);
    write(root, "mine.txt", "the user's");

    assert.equal(await outcome(b), "landed");
    assert.equal(read(root, "package-lock.json"), '{"a":1}\n');
    assert.equal(read(root, "mine.txt"), "the user's");
  });

  it("keeps work that never landed when a thread is removed, and brings it back", () => {
    const { open, root } = makeGame();
    const a = open(1);

    write(a.folder, "a.txt", "unfinished");
    removeWorktree(root, a.folder, a.branch);
    assert.ok(!existsSync(a.folder));
    assert.equal(read(open(1).folder, "a.txt"), "unfinished");
  });

  it("gives a later turn what landed, and removes a finished thread's copy only", async () => {
    const { open, root } = makeGame();
    const a = open(1);
    const b = open(2);

    write(a.folder, "a.txt", "a");
    await land(a);
    open(2);
    assert.equal(read(b.folder, "a.txt"), "a");

    removeWorktree(root, a.folder, a.branch);
    assert.ok(!existsSync(a.folder));
    assert.ok(existsSync(path.join(root, ".vgzero")));
    assert.equal(commitPhase(root, "clean"), false);
  });
});
