import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, test } from "node:test";
import { z } from "zod";
import { imageInput, videoInput } from "@repo/contract/generate/media-schema";

import { mediaFlagArgs, readMediaInput } from "../media-flags.ts";
import { makeCleanups, makeTmpDir } from "../../../test/_helpers.ts";

const { cleanups, drain } = makeCleanups();

afterEach(drain);

const noUpload = async () => await Promise.reject(new Error("nothing here is a local file"));

test("offers one flag per typed field, not the model's catch-all or the wait", () => {
  const args = mediaFlagArgs(imageInput.shape);

  assert.deepEqual(Object.keys(args).toSorted(), [
    "background",
    "image-size",
    "image-urls",
    "num-images",
    "prompt",
    "quality",
  ]);
  assert.equal(args.prompt?.type, "string");
  assert.match(args["image-urls"]?.description ?? "", /comma-separate.*local path is uploaded/u);
});

test("coerces each flag to its field's type", async () => {
  const input = await readMediaInput(
    videoInput.shape,
    [
      "--prompt",
      "42",
      "--duration-seconds",
      "5",
      "--generate-audio",
      "false",
      "--options",
      '{"seed":1}',
    ],
    noUpload,
  );

  assert.deepEqual(input, {
    duration_seconds: 5,
    generate_audio: false,
    options: { seed: 1 },
    prompt: "42",
  });

  const clips = await readMediaInput(
    { frames: z.array(z.number().int()) },
    ["--frames", "0,4"],
    noUpload,
  );

  assert.deepEqual(clips.frames, [0, 4]);
});

test("uploads a local path given to a url field, and only there", async () => {
  const dir = makeTmpDir(cleanups);
  const file = path.join(dir, "ref.png");
  writeFileSync(file, "png");
  const uploaded: string[] = [];

  const input = await readMediaInput(
    imageInput.shape,
    ["--image-urls", file, "--image-urls", "https://media.example/b.png", "--prompt", file],
    async (local) => {
      uploaded.push(local.filename);

      return await Promise.resolve("https://media.example/ref.png");
    },
  );

  assert.deepEqual(uploaded, ["ref.png"]);
  assert.deepEqual(input.image_urls, [
    "https://media.example/ref.png",
    "https://media.example/b.png",
  ]);
  assert.equal(input.prompt, file);
});

test("reads --no-<flag> as false for a boolean field", async () => {
  const input = await readMediaInput(
    videoInput.shape,
    ["--prompt", "a run", "--no-generate-audio"],
    noUpload,
  );

  assert.equal(input.generate_audio, false);
});

test("names a url field's missing file rather than passing it on as a bad URL", async () => {
  await assert.rejects(
    readMediaInput(imageInput.shape, ["--image-urls", "./nope.png", "--prompt", "x"], noUpload),
    /--image-urls: no file at \.\/nope\.png/u,
  );
});
