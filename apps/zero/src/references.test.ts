import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { referencesProblem } from "./references.ts";
import { blackboard } from "./state.ts";
import { tempDir } from "./steam.test-utils.ts";

test("a concept needs six screenshots of shipped games, with their sources", (t) => {
  const bb = blackboard(tempDir(t));
  const refs = path.join(bb.dir, "refs");

  assert.match(referencesProblem(bb) ?? "", /has 0 screenshots/u);
  mkdirSync(refs, { recursive: true });

  for (const number of [1, 2, 3, 4, 5]) {
    writeFileSync(path.join(refs, `ref-0${number}-game.png`), "picture");
  }

  writeFileSync(path.join(refs, "ref-06-empty.png"), "");
  assert.match(referencesProblem(bb) ?? "", /has 5 screenshots/u);
  writeFileSync(path.join(refs, "ref-06-empty.png"), "picture");
  assert.match(referencesProblem(bb) ?? "", /SOURCES\.md is missing/u);
  writeFileSync(path.join(refs, "SOURCES.md"), "Sources");
  assert.equal(referencesProblem(bb), null);
});
