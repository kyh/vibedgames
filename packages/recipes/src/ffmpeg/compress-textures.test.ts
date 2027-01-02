import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { copyFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { Document, NodeIO } from "@gltf-transform/core";

import type { RecipeContext } from "../recipe.ts";
import { compressTextures } from "./compress-textures.ts";

type Params = Parameters<typeof compressTextures>[0]["params"];

const KTX2 =
  "q0tUWCAyMLsNChoKHQAAAAEAAAAEAAAABAAAAAAAAAAAAAAAAQAAAAEAAAAAAAAAaAAAAEwAAAC0AAAAMAAAAAAAAAAAAAAAAAAAAAAAAADkAAAAAAAAADAAAAAAAAAAMAAAAAAAAABMAAAAAAAAAAIASAABAQIAAAAAAAMAAAAAAAAAAAAHAAAAAAAAAAAA/wAAAAgABwEAAAAAAAAAAP8AAAAQAAcCAAAAAAAAAAD/AAAALAAAAEtUWHdyaXRlcgBrdHggY3JlYXRlIHY0LjQuMiAvIGxpYmt0eCB2NC40LjIA/AAA/AAA/AAA/AAA/AAA/AAA/AAA/AAA/AAA/AAA/AAA/AAA/AAA/AAA/AAA/AAA";

const modelWith = async (file: string, mime: string) => {
  const doc = new Document();

  const picture = doc
    .createTexture("paint")
    .setImage(Buffer.from(KTX2, "base64"))
    .setMimeType(mime);

  doc.createMaterial("coat").setBaseColorTexture(picture);
  doc.createBuffer();
  doc.createScene();
  await new NodeIO().write(file, doc);
};

const compress = async (made: string, format: Params["format"]) => {
  const dir = mkdtempSync(path.join(tmpdir(), "compress-textures-"));
  const model = path.join(dir, "in.glb");
  const steps: string[] = [];

  try {
    await modelWith(model, made);

    const leaveAsItWas: RecipeContext<Params>["run"] = async (
      _program,
      [step = "", from = "", to = ""],
    ) => {
      steps.push(step);
      await copyFile(from, to);

      return { code: 0, stderr: "", stdout: "" };
    };

    const { result } = await compressTextures({
      files: { model_url: model },
      name: "compress-textures",
      out: dir,
      params: { format, size: 512, model_url: model, quality: 85, wait_seconds: 0 },
      run: leaveAsItWas,
      tools: { gltfTransform: "gltf-transform", ktx: "ktx" },
      work: dir,
    });

    return { result, steps };
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
};

test("ktx2 fails when a texture was left as it was", async () => {
  await assert.rejects(compress("image/png", "ktx2"), /1 of 1 textures did not become KTX2/u);
});

test("ktx2 goes through PNG, and encodes bumps apart from colour", async () => {
  const { steps } = await compress("image/ktx2", "ktx2");

  assert.deepEqual(steps, ["resize", "png", "etc1s", "uastc"]);
});

test("webp is one step after the resize", async () => {
  const { steps } = await compress("image/webp", "webp");

  assert.deepEqual(steps, ["resize", "webp"]);
});
