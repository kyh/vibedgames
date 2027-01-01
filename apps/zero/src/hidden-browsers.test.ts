import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { inheritedEnv } from "./env.ts";
import { hiddenBrowsers } from "./hidden-browsers.ts";
import { tempDir } from "./steam.test-utils.ts";

const started = (dir: string, browser: string, args: string[]) => {
  const script = path.join(dir, "take.mjs");

  writeFileSync(
    script,
    `import { spawnSync } from "node:child_process";
process.stdout.write(spawnSync(${JSON.stringify(browser)}, ${JSON.stringify(args)}).stdout);`,
  );

  return spawnSync(process.execPath, [script], {
    encoding: "utf-8",
    env: { ...inheritedEnv(), ...hiddenBrowsers(dir) },
  }).stdout.trim();
};

test("a script that asks for a browser window gets a hidden, silent one", (t) => {
  const dir = path.join(tempDir(t), "a game");

  mkdirSync(dir);

  const put = (name: string) => {
    const file = path.join(dir, name);

    writeFileSync(file, '#!/bin/sh\necho "$@"\n');
    chmodSync(file, 0o755);

    return file;
  };

  for (const name of ["Google Chrome", "chrome", "Google Chrome for Testing", "Chromium"]) {
    assert.equal(started(dir, put(name), ["--a=1"]), "--headless=new --mute-audio --a=1");
  }

  assert.equal(
    started(dir, put("chrome"), ["--headless=old", "--mute-audio"]),
    "--headless=old --mute-audio",
  );
  assert.equal(started(dir, put("ffmpeg"), ["-i"]), "-i");
});
