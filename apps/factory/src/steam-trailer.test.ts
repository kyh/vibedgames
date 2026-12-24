import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { frameCount } from "./mp4.ts";
import { saveTrailer } from "./steam-trailer.ts";
import { startServer, tempDir } from "./steam.test-utils.ts";
import type { SteamReply } from "./steam.test-utils.ts";
import { trailerReply } from "./trailer.test-utils.ts";

const save = async (t: TestContext, reply: (url: URL) => SteamReply) => {
  const file = path.join(tempDir(t), "trailer.mp4");
  const origin = await startServer(t, reply);

  return { file, saved: await saveTrailer(`${origin}/7/master.m3u8`, file, {}) };
};

test("a trailer is saved whole, at 720p, with its sound beside each stretch of picture", async (t) => {
  const { file, saved } = await save(t, trailerReply);
  const bytes = readFileSync(file);
  const text = bytes.toString("latin1");

  assert.equal(saved?.seconds, 6);
  assert.deepEqual(saved.frames, [7, 22, 37, 52, 67, 82, 97, 112, 127, 142, 157, 172]);
  assert.deepEqual(text.match(/<[^>]+>/gu), [
    "<720-1.m4s>",
    "<audio-1.m4s>",
    "<720-2.m4s>",
    "<audio-2.m4s>",
  ]);
  assert.equal(text.match(/trak/gu)?.length, 2);

  const trackIds = [...text.matchAll(/tfhd/gu)].map(({ index }) => bytes.readUInt32BE(index + 8));

  assert.deepEqual(trackIds, [1, 2, 1, 2]);
  assert.equal(frameCount(bytes), 360);
});

test("a trailer with no sound is saved without it", async (t) => {
  const { file, saved } = await save(t, (url) =>
    url.pathname.endsWith("master.m3u8")
      ? { text: "#EXTM3U\n#EXT-X-STREAM-INF:RESOLUTION=640x360\n360.m3u8\n" }
      : trailerReply(url),
  );

  assert.equal(saved?.seconds, 6);
  assert.equal(readFileSync(file, "latin1").match(/trak/gu)?.length, 1);
});

test("a trailer that is gone or unreadable is left out, and a refusal is an error", async (t) => {
  const gone = await save(t, (url) =>
    url.pathname.endsWith("720-2.m4s") ? { status: 404, text: "" } : trailerReply(url),
  );

  assert.equal(gone.saved, null);
  assert.equal(existsSync(gone.file), false);

  const garbled = await save(t, (url) =>
    url.pathname.endsWith("720-init.m4s") ? { text: "not a video" } : trailerReply(url),
  );

  assert.equal(garbled.saved, null);
  assert.equal(existsSync(garbled.file), false);
  await assert.rejects(
    save(t, (url) =>
      url.pathname.endsWith("720-1.m4s") ? { status: 503, text: "" } : trailerReply(url),
    ),
    /503/u,
  );
});

test("a piece that fails once is fetched again", async (t) => {
  let failures = 1;

  const { saved } = await save(t, (url) => {
    if (url.pathname.endsWith("720-1.m4s") && failures > 0) {
      failures -= 1;

      return { status: 503, text: "" };
    }

    return trailerReply(url);
  });

  assert.equal(saved?.seconds, 6);
});
