import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { inheritedEnv } from "./env.ts";
import { hiddenBrowsers } from "./hidden-browsers.ts";
import { tempDir } from "./steam.test-utils.ts";

const started = (dir: string, browser: string, call: string) => {
  const script = path.join(dir, "take.mjs");

  writeFileSync(
    script,
    `import { execFile, execFileSync, spawn, spawnSync } from "node:child_process";
const show = (out) => process.stdout.write(String(out));
const browser = ${JSON.stringify(browser)};
${call}`,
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

  const hidden = "--headless=new --mute-audio";

  for (const name of ["Google Chrome", "chrome", "Google Chrome for Testing", "Chromium"]) {
    assert.equal(
      started(dir, put(name), 'show(spawnSync(browser, ["--a=1"]).stdout)'),
      `${hidden} --a=1`,
    );
  }

  for (const call of [
    'spawn(browser, ["--a=1"]).stdout.on("data", show)',
    'execFile(browser, ["--a=1"], (_error, out) => show(out))',
    'show(execFileSync(browser, ["--a=1"]))',
  ]) {
    assert.equal(started(dir, put("chrome"), call), `${hidden} --a=1`);
  }

  for (const call of [
    "show(spawnSync(browser).stdout)",
    'show(spawnSync(browser, { encoding: "utf-8" }).stdout)',
    'spawn(browser).stdout.on("data", show)',
    "execFile(browser, (_error, out) => show(out))",
    "execFile(browser, {}, (_error, out) => show(out))",
    "show(execFileSync(browser))",
  ]) {
    assert.equal(started(dir, put("chrome"), call), hidden);
  }

  assert.equal(
    started(
      dir,
      put("chrome"),
      'show(spawnSync(browser, ["--headless=old", "--mute-audio"]).stdout)',
    ),
    "--headless=old --mute-audio",
  );
  assert.equal(started(dir, put("ffmpeg"), 'show(spawnSync(browser, ["-i"]).stdout)'), "-i");
});
