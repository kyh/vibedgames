import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { gunzipSync } from "node:zlib";
import { repeatWhile } from "@repo/contract/run-in-order";
import { Miniflare, MiniflareWorkerConfigBaseSchema } from "miniflare";
import { z } from "zod";

import { assetCacheKey } from "../src/cache-key.ts";
import { isHashed } from "../src/live-game.ts";

const OUTPUT = path.join(
  import.meta.dirname,
  "..",
  ".cloudflare",
  "output",
  "v1",
  "workers",
  "default",
);

const ORIGIN = "https://verify.vibedgames.com";

const HOST_SHIM = `
import worker from "./index.js";

export default {
  fetch(request, env, ctx) {
    const headers = new Headers(request.headers);
    headers.delete("host");

    return worker.fetch(new Request(request.url, { headers, method: request.method }), env, ctx);
  },
};
`;

const INDEX_HTML =
  "<!doctype html><html><head><title>Verify</title></head><body><h1>hi</h1></body></html>";

const fakeGlb = (bytes: number) => {
  const buf = Buffer.alloc(bytes);
  buf.write("glTF");

  for (let i = 4; i < bytes; i += 1) {
    buf[i] = (i * 7) % 61;
  }

  return buf;
};

const ACCEPT_GZIP = { "accept-encoding": "gzip, br" };
const glb = fakeGlb(512 * 1024);
const clip = Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 31) % 251));
const redeployed = Buffer.concat([glb, Buffer.from("REDEPLOYED")]);

const BuiltWorkerSchema = z.looseObject({
  manifest: z.object({
    mainModule: z.literal("index.js"),
    modules: z.record(z.string(), z.object({ type: z.string() })),
  }),
});

const built = BuiltWorkerSchema.parse(
  JSON.parse(await readFile(path.join(OUTPUT, "worker.config.json"), "utf-8")),
);

const modules = Object.fromEntries(
  await Promise.all(
    Object.entries(built.manifest.modules).map(
      async ([name, { type }]) =>
        [
          name,
          { contents: await readFile(path.join(OUTPUT, "bundle", name), "utf-8"), type },
        ] as const,
    ),
  ),
);

const mf = new Miniflare({
  workers: [
    {
      config: MiniflareWorkerConfigBaseSchema.parse({
        ...built,
        manifest: {
          mainModule: "host-shim.mjs",
          modules: { ...modules, "host-shim.mjs": { contents: HOST_SHIM, type: "esm" } },
        },
      }),
      dev: { cacheAPI: true },
    },
  ],
});

const get = async (pathname: string, headers: Record<string, string> = ACCEPT_GZIP) =>
  await mf.dispatchFetch(`${ORIGIN}${pathname}`, { headers });

const isGzip = (bytes: Buffer) => bytes[0] === 0x1f && bytes[1] === 0x8b;

const bodyOf = async (response: Awaited<ReturnType<typeof get>>) =>
  Buffer.from(await response.arrayBuffer());

const cached = async (deploymentId: string, requestedPath: string) => {
  const caches = await mf.getCaches();
  const url = new URL(`${ORIGIN}/${requestedPath}`);

  const [gzipped, plain] = await Promise.all([
    caches.default.match(assetCacheKey(url, deploymentId, requestedPath, true).url),
    caches.default.match(assetCacheKey(url, deploymentId, requestedPath, false).url),
  ]);

  return gzipped !== undefined || plain !== undefined;
};

const untilCached = async (deploymentId: string, requestedPath: string) => {
  const deadline = Date.now() + 10_000;

  await repeatWhile(async () => {
    if (await cached(deploymentId, requestedPath)) {
      return false;
    }

    if (Date.now() > deadline) {
      throw new Error(`timed out waiting for ${requestedPath} in the edge cache`);
    }

    await delay(25);

    return true;
  });
};

before(async () => {
  const db = await mf.getD1Database("DB");

  await db.exec(
    "CREATE TABLE game (id TEXT PRIMARY KEY, user_id TEXT, slug TEXT, name TEXT, current_deployment_id TEXT, created_at INTEGER, updated_at INTEGER)",
  );
  await db.exec(
    "CREATE TABLE deployment_file (id TEXT PRIMARY KEY, deployment_id TEXT, path TEXT, size INTEGER, sha256 TEXT, content_type TEXT)",
  );
  await db.exec("INSERT INTO game VALUES ('g1','u1','verify','Verify','depA',0,0)");

  const bucket = await mf.getR2Bucket("GAMES_BUCKET");

  await bucket.put("games/g1/depA/models/hero.glb", glb);
  await bucket.put("games/g1/depA/index.html", INDEX_HTML);
  await bucket.put("games/g1/cover/abc.mp4", clip);
  await bucket.put("games/g1/depA/world/rest.bin", Buffer.alloc(4096, 7));
});

after(async () => {
  await mf.dispose();
});

describe("serving a deployed game", () => {
  test("a cold asset is served typed, as itself, and cached", async () => {
    const cold = await get("/models/hero.glb");
    const body = await bodyOf(cold);

    assert.equal(cold.status, 200);
    assert.equal(cold.headers.get("content-type"), "model/gltf-binary");
    assert.ok((cold.headers.get("vary") ?? "").includes("accept-encoding"));
    assert.equal(cold.headers.get("x-vg-cache"), "miss");
    assert.ok(body.equals(glb), `${isGzip(body) ? "double-encoded" : "different"} body`);
    assert.ok((cold.headers.get("content-security-policy") ?? "").includes("frame-ancestors"));
    assert.ok((cold.headers.get("cache-control") ?? "").includes("immutable"));
  });

  test("a warm asset is an edge-cache hit, still as itself", async () => {
    await untilCached("depA", "models/hero.glb");

    const warm = await get("/models/hero.glb");
    const body = await bodyOf(warm);

    assert.equal(warm.headers.get("x-vg-cache"), "hit");
    assert.ok(body.equals(glb), `${isGzip(body) ? "double-encoded" : "different"} body`);
  });

  test("a pre-gzipped .bin world payload is not compressed again", async () => {
    const bin = await bodyOf(await get("/world/rest.bin"));

    assert.ok(!isGzip(bin));
    assert.equal(bin.length, 4096);
  });

  test("a part of a cover video is served, cold and from the cache", async () => {
    const part = async () => await get("/__vg/cover/abc.mp4", { range: "bytes=100-199" });
    const cold = await part();

    assert.equal(cold.status, 206);
    assert.equal(cold.headers.get("content-range"), "bytes 100-199/4096");
    assert.equal(cold.headers.get("x-vg-cache"), "miss");
    const coldBody = await bodyOf(cold);
    assert.ok(coldBody.equals(clip.subarray(100, 200)));

    await untilCached("g1", "__vg/cover/abc.mp4");

    const warm = await part();

    assert.equal(warm.status, 206);
    assert.equal(warm.headers.get("x-vg-cache"), "hit");
    const warmBody = await bodyOf(warm);
    assert.ok(warmBody.equals(clip.subarray(100, 200)));

    const whole = await get("/__vg/cover/abc.mp4");

    assert.equal(whole.status, 200);
    const wholeBody = await bodyOf(whole);
    assert.ok(wholeBody.equals(clip));
  });

  test("a part past the end of a file is refused", async () => {
    const response = await get("/world/rest.bin", { range: "bytes=9999-" });

    await response.arrayBuffer();
    assert.equal(response.status, 416);
  });

  test("html bypasses the cache, keeps its short TTL and gets the probe and share meta", async () => {
    const html = await get("/");
    const text = await html.text();

    assert.equal(html.status, 200);
    assert.ok(text.includes("<h1>hi</h1>"));
    assert.equal(html.headers.get("x-vg-cache"), "bypass");
    assert.ok((html.headers.get("cache-control") ?? "").includes("max-age=60"));
    assert.ok(text.includes("__vg/version") && text.includes("depA"));
    assert.ok(text.includes("og:title"));
  });

  test("a redeploy is a cache miss serving the new bytes", async () => {
    const bucket = await mf.getR2Bucket("GAMES_BUCKET");
    const db = await mf.getD1Database("DB");

    await bucket.put("games/g1/depB/models/hero.glb", redeployed);
    await bucket.put("games/g1/depB/index.html", INDEX_HTML);
    await db.exec("UPDATE game SET current_deployment_id = 'depB' WHERE id = 'g1'");

    const response = await get("/models/hero.glb");
    const body = await bodyOf(response);

    assert.equal(response.headers.get("x-vg-cache"), "miss");
    assert.ok((isGzip(body) ? gunzipSync(body) : body).equals(redeployed));

    const cover = await bodyOf(await get("/__vg/cover/abc.mp4"));
    assert.ok(cover.equals(clip), "the cover is gone");
  });

  test("a file named after its contents is served without D1, and a new build's is found", async () => {
    const bucket = await mf.getR2Bucket("GAMES_BUCKET");
    const db = await mf.getD1Database("DB");
    await bucket.put("games/g1/depB/assets/index-BRclaZHv.js", "old");
    await bucket.put("games/g1/depC/assets/index-DtZAk9zi.js", "new");
    await bucket.put("games/g1/depC/index.html", INDEX_HTML);
    const page = await get("/");
    await page.text();

    await db.exec("ALTER TABLE game RENAME TO game_away");
    const kept = await get("/assets/index-BRclaZHv.js");
    assert.equal(await kept.text(), "old");
    await db.exec("ALTER TABLE game_away RENAME TO game");

    await db.exec("UPDATE game SET current_deployment_id = 'depC' WHERE id = 'g1'");
    const fresh = await get("/assets/index-DtZAk9zi.js");
    assert.equal(await fresh.text(), "new");

    await db.exec("UPDATE game SET current_deployment_id = 'depB' WHERE id = 'g1'");
    const back = await get("/__vg/version");
    await back.text();
  });

  test("only a bundler's hash counts as one", () => {
    assert.ok(isHashed("/assets/index-BRclaZHv.js"));
    assert.ok(isHashed("/assets/baloo-2-latin-700-normal-NOEvWnmm.woff2"));

    for (const plain of [
      "/assets/kickoff-portrait.webp",
      "/assets/walk-frame001.png",
      "/models/hero-BRclaZHv.glb",
      "/index.html",
    ]) {
      assert.ok(!isHashed(plain), plain);
    }
  });

  test("a missing file is a 404", async () => {
    const missing = await get("/nope.glb");

    await missing.text();
    assert.equal(missing.status, 404);
  });

  test("a browser gets a designed 404, and nothing else does", async () => {
    const accept = { accept: "text/html,application/xhtml+xml,*/*;q=0.8" };
    const missing = await get("/nope", accept);
    const missingText = await missing.text();

    assert.equal(missing.status, 404);
    assert.ok((missing.headers.get("content-type") ?? "").startsWith("text/html"));
    assert.ok((missing.headers.get("content-security-policy") ?? "").includes("frame-ancestors"));
    assert.ok(missingText.includes("Play Verify"));

    const game = await mf.dispatchFetch("https://nobody.vibedgames.com/", { headers: accept });
    const gameText = await game.text();

    assert.equal(game.status, 404);
    assert.ok(gameText.includes("nobody.vibedgames.com"));

    const plain = await mf.dispatchFetch("https://nobody.vibedgames.com/");

    assert.equal(await plain.text(), "Game not found");
    assert.equal(plain.status, 404);
  });

  test("the version probe answers the live deployment", async () => {
    const version = await get("/__vg/version");

    assert.equal(await version.text(), "depB");
  });

  test("the apex host is refused", async () => {
    const bad = await mf.dispatchFetch("https://vibedgames.com/", {});

    await bad.text();
    assert.equal(bad.status, 404);
  });
});
