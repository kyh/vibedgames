import assert from "node:assert/strict";
import { after, describe, test } from "node:test";

import { startD1 } from "../d1.test-utils.ts";
import {
  isReadableUrl,
  keyOfStoredUrl,
  newStoredFile,
  openFile,
  storedFileKey,
  storeFile,
} from "./stored-files.ts";

const d1 = await startD1();

after(d1.close);

const context = {
  r2: { bucket: d1.bucket, siteUrl: "https://www.vibedgames.com" },
};

const nameOf = (fileName: string) => newStoredFile(context, fileName).url.split("/").at(-1);

const ID = "0a1b2c3d-0000-4000-8000-000000000000";

describe("stored files", () => {
  test("come back at the URL they were stored under", async () => {
    const bytes = new Uint8Array([1, 2, 3]);

    const url = await storeFile(context, {
      bytes,
      contentType: "model/gltf-binary",
      fileName: "ship.glb",
    });

    assert.ok(url.startsWith("https://www.vibedgames.com/files/"));
    const response = await openFile(context, url);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
    const kept = await d1.bucket.head(keyOfStoredUrl(context, url) ?? "");
    assert.equal(kept?.httpMetadata?.contentType, "model/gltf-binary");
  });

  test("answer 404 once gone", async () => {
    const { url } = newStoredFile(context, "gone.png");
    const response = await openFile(context, url);
    assert.equal(response.status, 404);
  });

  test("get a name that is one safe path segment and keeps its extension", () => {
    assert.equal(nameOf("../../games/a b.png"), "_.._games_a_b.png");
    assert.equal(nameOf(".."), "file");
    assert.equal(nameOf("héro?.glb"), "h_ro_.glb");
    assert.equal(nameOf(`${"a".repeat(300)}.png`), `${"a".repeat(124)}.png`);

    for (const name of ["../../x", "..", "-.a", "é".repeat(255)]) {
      const { key, url } = newStoredFile(context, name);
      assert.equal(keyOfStoredUrl(context, url), key, name);
    }
  });

  test("are read only on this site's own host, at a file's path", () => {
    assert.ok(isReadableUrl(context, `https://www.vibedgames.com/files/${ID}/a.png`));
    assert.ok(isReadableUrl(context, "https://v3.fal.media/files/a.png"));

    for (const url of [
      `https://evil.example/files/${ID}/a.png`,
      `https://www.vibedgames.com.evil.example/files/${ID}/a.png`,
      `https://race.vibedgames.com/files/${ID}/a.png`,
      `http://www.vibedgames.com/files/${ID}/a.png`,
      `https://www.vibedgames.com/files/${ID}/../../games/a.png`,
      `https://www.vibedgames.com/files/${ID}/a%2Fb.png`,
      "https://www.vibedgames.com/files/games/a.png",
      "https://www.vibedgames.com/api/download?key=sources/a.tgz",
      "not a url",
    ]) {
      assert.equal(isReadableUrl(context, url), false, url);
    }
  });

  test("never reach another part of the bucket", () => {
    assert.equal(storedFileKey(`${ID}/a.png`), `files/${ID}/a.png`);
    assert.equal(storedFileKey("../sources/a.tgz"), null);
    assert.equal(storedFileKey(`${ID}/a/b.png`), null);
    assert.equal(storedFileKey(`${ID}/..`), null);
  });
});
