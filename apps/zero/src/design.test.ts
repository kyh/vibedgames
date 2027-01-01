import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { designProblem, designThread } from "./design.ts";
import { blackboard } from "./state.ts";
import { tempDir } from "./steam.test-utils.ts";

const skills = ["game-feel", "threejs"];

test("a game starts with a thread that writes the design document by our skill", () => {
  const fresh = designThread({ existingProject: false, named: false });

  assert.equal(fresh.role, "designer");
  assert.match(fresh.goal, /^Use the `game-design-doc` skill/u);
  assert.match(fresh.goal, /\.vgzero\/slug/u);
  assert.doesNotMatch(designThread({ existingProject: true, named: true }).goal, /slug|3D world/u);
});

const milestone = (name: string, skill: string) =>
  `### ${name}: Play\n\n- **Build:** it\n- **Skills:** \`${skill}\` → "Impact"\n- **Proof:** it runs\n`;

test("each milestone names skills that exist and a proof", (t) => {
  const bb = blackboard(tempDir(t));

  const problemWith = (text: string) => {
    mkdirSync(bb.dir, { recursive: true });
    writeFileSync(path.join(bb.dir, "spec.md"), text);

    return designProblem(bb, skills) ?? "";
  };

  assert.match(designProblem(bb, skills) ?? "", /no design document/u);
  assert.match(problemWith("# A game\n\nIt is fun."), /needs its milestones/u);
  assert.match(
    problemWith(`${milestone("M1", "threejs")}\n${milestone("M2", "juice")}`),
    /lack .* or a \*\*Proof:\*\* line: M2\./u,
  );
  assert.equal(problemWith(`${milestone("M1", "threejs")}\n${milestone("M2", "game-feel")}`), "");
});

test("the skill's own template has the milestones that Zero looks for", () => {
  const template = readFileSync(
    path.resolve(import.meta.dirname, "../../../skills/game-design-doc/references/template.md"),
    "utf-8",
  );

  for (const part of ["### M1: ", "**Skills:**", "**Proof:**"]) {
    assert.ok(template.includes(part), part);
  }
});
