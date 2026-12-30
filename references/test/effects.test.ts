import assert from "node:assert/strict";
import { existsSync, globSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { effectMeta } from "@repo/contract/references/references-schema";
import { effectFiles } from "@repo/service/references/effect-source";

const EFFECTS = path.join(import.meta.dirname, "../effects");

const ids = readdirSync(EFFECTS, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

const sources = new Map(
  globSync("**/*.ts", { cwd: EFFECTS }).map((file) => [
    file.replaceAll(path.sep, "/"),
    readFileSync(path.join(EFFECTS, file), "utf-8"),
  ]),
);

const RELATIVE_IMPORT = /from "(?<to>\.{1,2}\/[^"]+)"/gu;

for (const id of ids) {
  const folder = path.join(EFFECTS, id);

  const meta = effectMeta.parse(
    JSON.parse(readFileSync(path.join(folder, "effect.json"), "utf-8")),
  );

  test(`${id} is described, pictured and complete`, () => {
    assert.equal(meta.id, id, "the id is the folder's name");
    assert.ok(!id.startsWith("clip-"), "clip- is for recordings");

    for (const picture of ["sheet.jpg", "preview.mp4"]) {
      assert.ok(existsSync(path.join(folder, picture)), `${picture} comes from \`pnpm capture\``);
    }

    const files = effectFiles(meta, sources);
    const given = new Set(files.map((file) => file.path));

    const missing = files.flatMap(({ content, path: from }) =>
      [...content.matchAll(RELATIVE_IMPORT)].flatMap((match) => {
        const to = path.posix.join(path.posix.dirname(from), match.groups?.to ?? "");

        return given.has(to) ? [] : [to];
      }),
    );

    assert.deepEqual(missing, [], "every import comes along when the effect is copied");
  });

  test(`${id} lists the options its code takes`, () => {
    const code = sources.get(`${id}/${id}.ts`) ?? "";
    const options = /export interface \w+Options \{(?<body>[^}]*)\}/u.exec(code)?.groups?.body;

    const names = Array.from(
      (options ?? "").matchAll(/^ {2}(?<name>\w+)\?:/gmu),
      (match) => match.groups?.name ?? "",
    ).toSorted();

    assert.deepEqual(meta.controls.map(({ name }) => name).toSorted(), names);
  });
}
