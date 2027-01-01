import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { commandGroups } from "#/content/commands.ts";
import { skillGroups } from "#/content/skills.ts";

const ROOT = new URL("../../../../", import.meta.url);

const rowsIn = (markdown: string) =>
  markdown
    .split("\n")
    .filter((line) => line.startsWith("| ") && line.includes("`"))
    .map((line) =>
      line
        .slice(1, -1)
        .split(" | ")
        .map((cell) => cell.trim()),
    );

test("the docs list every command, worded as in the CLI's README", () => {
  const readme = readFileSync(new URL("apps/cli/README.md", ROOT), "utf-8");
  const commands = readme.slice(readme.indexOf("## Commands"), readme.indexOf("### Examples"));

  assert.deepEqual(
    commandGroups,
    commands
      .split("\n### ")
      .slice(1)
      .map((section) => ({
        rows: rowsIn(section).map(([command, , does]) => [command, does]),
        title: section.split("\n", 1)[0],
      })),
  );
});

test("the docs list every skill, grouped as in skills/README.md", () => {
  const listed = skillGroups.map(({ rows, title }) => [
    title,
    rows.map(([name]) => name).join(" · "),
  ]);

  const skills = readdirSync(new URL("skills", ROOT), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => `\`${name}\``);

  const names = skillGroups.flatMap(({ rows }) => rows.map(([name]) => name));

  assert.deepEqual(listed, rowsIn(readFileSync(new URL("skills/README.md", ROOT), "utf-8")));
  assert.deepEqual(new Set(names), new Set(skills));
});
