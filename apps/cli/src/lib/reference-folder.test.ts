import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";

import { referenceFiles } from "./reference-folder.ts";

const library = mkdtempSync(path.join(tmpdir(), "prefabs-"));

after(() => {
  rmSync(library, { recursive: true });
});

const about = (id: string) => ({
  controls: [],
  cost: { draw_calls: 1, particles: 0 },
  credit: null,
  description: "A spark.",
  duration_ms: 200,
  engine: "three",
  id,
  name: "Spark",
  notes: [],
  tags: ["impact"],
  timings: [],
  usage: "spark",
});

const write = (id: string, code: string, described = id) => {
  const folder = path.join(library, id);
  mkdirSync(folder);
  writeFileSync(path.join(folder, `${id}.ts`), code);
  writeFileSync(path.join(folder, "prefab.json"), JSON.stringify(about(described)));
  writeFileSync(path.join(folder, "preview.mp4"), "video");
  writeFileSync(path.join(folder, "sheet.jpg"), "sheet");

  return folder;
};

writeFileSync(path.join(library, "warm.ts"), "export const warm = 1;");

writeFileSync(path.join(library, "layers.ts"), 'import { mix } from "./maths.ts";');

writeFileSync(path.join(library, "maths.ts"), "export const mix = 1;");

test("a prefab's folder brings every shared file it reaches, and its pictures", () => {
  const upload = referenceFiles(write("spark", 'import { glow } from "../layers.ts";'));

  assert.equal(upload.library, library);
  assert.deepEqual(upload.files.toSorted(), [
    "layers.ts",
    "maths.ts",
    "spark/prefab.json",
    "spark/preview.mp4",
    "spark/sheet.jpg",
    "spark/spark.ts",
    "warm.ts",
  ]);
});

test("a folder that is not finished is refused with what it lacks", () => {
  assert.throws(
    () => referenceFiles(write("lost", 'import { a } from "../gone.ts";')),
    /lost needs gone\.ts/u,
  );
  assert.throws(
    () => referenceFiles(write("escape", 'import { a } from "../../secret.ts";')),
    /which is not there/u,
  );
  assert.throws(() => referenceFiles(write("named", "", "other")), /name the folder after/u);
  assert.throws(() => referenceFiles(library), /has no prefab\.json/u);
});

test("a model's folder brings its file, its text and its pictures", () => {
  const folder = path.join(library, "mannequin");
  mkdirSync(folder);

  const model = {
    credit: null,
    description: "A figure.",
    id: "mannequin",
    name: "Mannequin",
    notes: [],
    tags: ["character"],
    timings: [],
    usage: "load it",
  };

  writeFileSync(path.join(folder, "model.json"), JSON.stringify(model));
  writeFileSync(path.join(folder, "preview.mp4"), "video");
  writeFileSync(path.join(folder, "sheet.jpg"), "sheet");

  assert.throws(() => referenceFiles(folder), /has no model\.glb/u);

  writeFileSync(path.join(folder, "model.glb"), "glb");

  assert.deepEqual(referenceFiles(folder).files.toSorted(), [
    "mannequin/model.glb",
    "mannequin/model.json",
    "mannequin/preview.mp4",
    "mannequin/sheet.jpg",
  ]);
});
