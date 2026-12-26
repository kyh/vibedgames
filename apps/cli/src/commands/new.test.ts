import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, test } from "node:test";

import { makeCleanups, makeTmpDir } from "../../test/_helpers.ts";

const { cleanups, drain } = makeCleanups();

afterEach(drain);

test("fresh projects point to a published skill without assuming a local install", () => {
  const cwd = makeTmpDir(cleanups);

  for (const [engine, skill] of Object.entries({
    none: "make-game",
    phaser: "use-phaser",
    "react-r3f": "use-threejs",
    threejs: "use-threejs",
  })) {
    const result = spawnSync(
      process.execPath,
      [path.resolve(import.meta.dirname, "../index.ts"), "new", engine, "--engine", engine],
      { cwd, encoding: "utf-8", env: { CI: "1", HOME: cwd, USERPROFILE: cwd } },
    );

    const output = result.stdout + result.stderr;
    assert.ifError(result.error);
    assert.equal(result.status, 0, output);
    const readme = readFileSync(path.join(cwd, engine, "README.md"), "utf-8");
    const file = path.resolve(import.meta.dirname, "../../../../skills", skill, "SKILL.md");
    assert.ok(readFileSync(file, "utf-8").length);

    for (const text of [output, readme]) {
      assert.match(text, /npm run preview/u);
      assert.ok(text.includes(`vg skills ${skill}`), text);
      assert.doesNotMatch(text, /automatically/iu);
    }
  }
});
