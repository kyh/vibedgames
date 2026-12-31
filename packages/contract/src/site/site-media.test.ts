import assert from "node:assert/strict";
import { test } from "node:test";

import { isSiteMediaKey, siteMediaUrl } from "./site-media.ts";

test("a key is a dated media file in a folder", () => {
  for (const key of [
    "covers/pong/clip.20261231.mp4",
    "covers/turbo-tackle/portrait.20261231-2.webp",
  ]) {
    assert.ok(isSiteMediaKey(key), key);
  }

  for (const key of [
    "clip.20261231.mp4",
    "covers/pong/clip.mp4",
    "covers/pong/clip.20261231.html",
    "covers/../clip.20261231.mp4",
    "/covers/clip.20261231.mp4",
    "covers/Pong.20261231.mp4",
  ]) {
    assert.ok(!isSiteMediaKey(key), key);
  }
});

test("a key is served under /media on the site", () => {
  assert.equal(
    siteMediaUrl("https://www.vibedgames.com", "covers/pong/clip.20261231.mp4"),
    "https://www.vibedgames.com/media/covers/pong/clip.20261231.mp4",
  );
});
