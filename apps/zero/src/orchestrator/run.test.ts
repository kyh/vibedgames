import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { describe, it } from "node:test";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import { inheritedEnv } from "../env.ts";
import { blackboard, loadState } from "../state.ts";
import { newGame } from "../state.test-utils.ts";
import { steer } from "./steer.ts";
import { openStore } from "./store.ts";

const CLI = path.resolve(import.meta.dirname, "..", "index.ts");
const AGENT = fileURLToPath(new URL("stand-in-agent.test-utils.ts", import.meta.url));

const program = (file: string, body: string) => {
  writeFileSync(file, `#!/bin/sh\n${body}\n`);
  chmodSync(file, 0o755);
};

const makeStudio = () => {
  const home = mkdtempSync(path.join(tmpdir(), "zero-run-"));
  const bin = path.join(home, "bin");
  const game = path.join(home, "game");

  mkdirSync(bin);
  program(path.join(bin, "codex"), `exec "${process.execPath}" --no-warnings "${AGENT}" "$@"`);
  program(path.join(bin, "vg"), "exit 0");

  const env = {
    ...inheritedEnv(),
    GIT_CONFIG_GLOBAL: path.join(home, "no-git-identity"),
    GIT_CONFIG_NOSYSTEM: "1",
    CODEX_BIN: path.join(bin, "codex"),
    PATH: `${bin}${path.delimiter}${inheritedEnv().PATH}`,
    XDG_CACHE_HOME: path.join(home, "cache"),
    ZERO_NOTIFY: "true",
  };

  const vgz = (...args: string[]) =>
    execFileSync(process.execPath, ["--no-warnings", CLI, ...args, "--dir", game], {
      encoding: "utf-8",
      env,
    });

  const start = (...args: string[]) => {
    const child = spawn(
      process.execPath,
      ["--no-warnings", CLI, "start", "tiny", "--dir", game, "--no-tui", ...args],
      { env, stdio: ["ignore", "pipe", "inherit"] },
    );

    const closed = once(child, "close");
    const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();

    const until: (text: string) => Promise<void> = async (text) => {
      const { done, value } = await lines.next();

      assert.ok(done !== true, `Zero ended before "${text}"`);

      if (!value.includes(text)) {
        await until(text);
      }
    };

    const cut = async () => {
      const timer = setInterval(() => {
        child.kill("SIGTERM");
      }, 200);

      await closed;
      clearInterval(timer);
    };

    return { closed, cut, until };
  };

  return { game, start, vgz };
};

describe("the orchestrator", { concurrency: true }, () => {
  it("runs a game to a release: parallel threads, a conflict, the user's word, an approval", async () => {
    const { game, start, vgz } = makeStudio();
    const run = start("--idea", "a tiny game");

    await run.until("Zero: Building the first playable.");
    await run.until("ready to publish");
    await run.until("Zero: Both landed.");

    steer(blackboard(game), "make it blue");
    await run.until("Zero: Blue it is.");
    await run.until("Finished t12.");
    await run.until("ready to publish");

    vgz("approve", "tiny");
    await run.until("Published. The game is live at https://tiny.vibedgames.com");

    vgz("stop", "tiny");
    await run.closed;

    assert.equal(
      readFileSync(path.join(game, "game.txt"), "utf-8").split("\n").toSorted().join("|"),
      "|a game with enemies|a game with trees",
    );

    const store = openStore(path.join(game, ".vgzero"));
    const threads = store.threads();

    store.close();
    assert.deepEqual(
      threads.map(({ id, role, state }) => `${id} ${role} ${state}`),
      [
        "1 designer idle",
        "2 engineer idle",
        "3 player idle",
        "4 look idle",
        "5 feel idle",
        "6 qa idle",
        "7 engineer idle",
        "8 artist idle",
        "9 player idle",
        "10 look idle",
        "11 feel idle",
        "12 qa idle",
        "13 shipper resolved",
      ],
    );
    assert.ok(threads.slice(6, 8).some(({ turns }) => turns === 2));
    assert.ok(threads.every(({ tokens, turns }) => tokens === 10 * turns));
    assert.ok(existsSync(threads[0]?.folder ?? ""));
    assert.match(threads[1]?.goal ?? "", /Open each in full[^]*vfx\/SKILL\.md$/u);

    assert.match(vgz("status", "tiny"), /t7 idle · engineer · Enemies/u);
  });

  it("lets engineers work at the same time once the first playable has landed", async () => {
    const { game, start, vgz } = makeStudio();
    const run = start("--idea", "a wide game");

    await run.until("Zero: Both landed.");
    vgz("stop", "tiny");
    await run.closed;

    assert.equal(
      readFileSync(path.join(game, "game.txt"), "utf-8").split("\n").toSorted().join("|"),
      "|a game with enemies|a game with trees",
    );
  });

  it("resumes a stopped game, and tells no agent command to a person", async () => {
    const { game, start, vgz } = makeStudio();
    const first = start("--idea", "a tiny game", "--max-cycles", "2");

    await first.until("Zero: This is where it stands.");
    await first.closed;
    assert.match(
      readFileSync(path.join(game, ".vgzero", "wakes.log"), "utf-8"),
      /Agent turns left before this run ends: 1\./u,
    );

    const second = start("--max-cycles", "3");

    await second.until("t3 player");
    await second.closed;

    assert.throws(() => vgz("say", "hello"), /Command failed/u);
  });

  it("resumes the session of an agent whose first turn was cut short", async () => {
    const { game, start, vgz } = makeStudio();
    const first = start("--idea", "a game to cut off");

    await first.until("Halfway there.");
    await first.cut();

    const second = start();

    await second.until("Finished t1.");
    vgz("stop", "tiny");
    await second.closed;
    assert.match(readFileSync(path.join(game, ".vgzero", "prompts.log"), "utf-8"), /^t1 true$/mu);
  });

  it("keeps the session of an agent that Zero stops in its first turn", async () => {
    const { game, start } = makeStudio();
    const run = start("--idea", "a game to cut off");

    await run.until("Halfway there.");

    const store = openStore(path.join(game, ".vgzero"));

    store.updateThread(1, { stop: 1 });

    const stopped: () => Promise<void> = async () => {
      if (store.thread(1)?.state !== "idle") {
        await setTimeout(50);
        await stopped();
      }
    };

    await stopped();

    const session = store.thread(1)?.session;

    store.close();
    await run.cut();
    assert.match(session ?? "", /^session-1-/u);
  });

  it("says where the game stands before it stops", async () => {
    const { start } = makeStudio();
    const run = start("--idea", "a game to stop");

    await run.until("Zero: This is where it stands.");
    await run.closed;
  });

  it("goes on with a game that ran in the phases of earlier versions", async () => {
    const { game, start } = makeStudio();
    const bb = blackboard(game);
    const old = { ...newGame({ idea: "an old game", named: true, slug: "tiny" }), phase: "work" };

    mkdirSync(bb.dir, { recursive: true });
    writeFileSync(bb.state, JSON.stringify({ ...old, built: true, phaseFailures: 2 }));

    const run = start("--max-cycles", "1");

    await run.until("Zero: Building the first playable.");
    await run.closed;
    assert.equal(loadState(bb).phase, "production");
  });
});
