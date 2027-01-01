import { byteRange } from "@repo/contract/games/byte-range";
import { COVER_PATH, coverKey, OG_IMAGE_CANDIDATES } from "@repo/contract/games/game-origin";
import { createDb } from "@repo/db/drizzle-client";
import type { Db } from "@repo/db/drizzle-client";

import { assetCacheKey } from "./cache-key.ts";

import { contentTypeForPath } from "./content-type.ts";
import { injectFreshness, VERSION_PATH, versionResponse } from "./freshness.ts";
import { missingGame, missingPageResponse, missingPath } from "./missing-page.ts";
import {
  extractDescription,
  extractTitle,
  hasOwnShareMeta,
  injectShareMeta,
} from "./share-meta.ts";

const FRAME_ANCESTORS =
  "frame-ancestors 'self' https://vibedgames.com https://*.vibedgames.com http://localhost:* https://localhost:*";

const COMPRESSIBLE_TYPES = new Set(["model/gltf-binary", "model/gltf+json", "application/wasm"]);

const acceptsHtml = (request: Request) =>
  (request.headers.get("accept") ?? "").toLowerCase().includes("text/html");

const acceptsGzip = (request: Request) =>
  (request.headers.get("accept-encoding") ?? "").toLowerCase().includes("gzip");

const ENCODING_MARKER = "x-vg-encoded";

const toCache = (response: Response, headers: Headers, compressed: boolean) => {
  const stored = new Headers(headers);
  stored.set("x-vg-cache", "hit");

  if (compressed) {
    stored.delete("content-encoding");
    stored.set(ENCODING_MARKER, "gzip");
  }

  return new Response(response.body, { headers: stored });
};

const keepWhole = async (
  bucket: R2Bucket,
  key: string,
  { cacheKey, headers }: { cacheKey: Request; headers: Headers },
) => {
  const whole = await bucket.get(key);

  if (whole !== null) {
    await caches.default.put(cacheKey, toCache(new Response(whole.body), headers, false));
  }
};

const fromCache = (hit: Response) => {
  const encoding = hit.headers.get(ENCODING_MARKER);

  if (encoding === null || encoding === "") {
    return hit;
  }

  const headers = new Headers(hit.headers);
  headers.delete(ENCODING_MARKER);
  headers.set("content-encoding", encoding);

  return new Response(hit.body, { encodeBody: "manual", headers });
};

const extractSlug = (host: string) => {
  const parts = host.split(".");

  if (parts.length < 3) {
    return null;
  }

  if (parts.at(-2) !== "vibedgames") {
    return null;
  }

  const [slug] = parts;

  if (slug === undefined || slug === "" || slug === "www") {
    return null;
  }

  return slug;
};

const normalizePath = (pathname: string) => {
  let p = pathname.replace(/^\/+/u, "");

  if (p === "" || p.endsWith("/")) {
    p += "index.html";
  }

  return p;
};

const notFound = (message: string) =>
  new Response(message, {
    headers: { "content-type": "text/plain" },
    status: 404,
  });

interface HtmlPage {
  db: ReturnType<typeof createDb>;
  deploymentId: string;
  headers: Headers;
  host: string;
  html: string;
  name: string | null;
  pathname: string;
  slug: string;
}

const serveHtml = async (page: HtmlPage) => {
  const { db, deploymentId, headers, host, name, pathname, slug } = page;
  const html = injectFreshness(page.html, deploymentId);

  if (hasOwnShareMeta(html)) {
    return new Response(html, { headers });
  }

  const title = name ?? extractTitle(html) ?? slug;

  const imageRows = await db.query.deploymentFile.findMany({
    columns: { path: true },
    where: { deploymentId, path: { in: OG_IMAGE_CANDIDATES } },
  });

  const image = OG_IMAGE_CANDIDATES.map((p) => imageRows.find((row) => row.path === p)).find(
    (row) => row !== undefined,
  );

  const injected = injectShareMeta(html, {
    description: extractDescription(html) ?? `Play ${title} on Vibedgames.`,
    imageUrl: image ? `https://${host}/${image.path}` : "https://www.vibedgames.com/og.jpg",
    title,
    url: `https://${host}${pathname}`,
  });

  return new Response(injected, { headers });
};

const liveGame = async (db: Db, slug: string) => {
  const g = await db.query.game.findFirst({
    columns: { currentDeploymentId: true, id: true, name: true },
    where: { slug },
  });

  const deploymentId = g?.currentDeploymentId;

  return g === undefined ||
    deploymentId === undefined ||
    deploymentId === null ||
    deploymentId === ""
    ? null
    : { deploymentId, id: g.id, name: g.name };
};

interface AssetPart {
  bucket: R2Bucket;
  header: string;
  headers: Headers;
  key: string;
}

const servePart = async ({ bucket, header, headers, key }: AssetPart) => {
  const found = await bucket.head(key);
  const range = found === null ? null : byteRange(header, found.size);

  if (found === null || range === null) {
    return null;
  }

  if (range === "unsatisfiable") {
    return new Response(null, {
      headers: { "content-range": `bytes */${found.size}` },
      status: 416,
    });
  }

  const part = await bucket.get(key, { range });

  if (part === null) {
    return null;
  }

  const partHeaders = new Headers(headers);
  const last = range.offset + range.length - 1;
  partHeaders.set("content-range", `bytes ${range.offset}-${last}/${found.size}`);

  return new Response(part.body, { headers: partHeaders, status: 206 });
};

const assetHeaders = (contentType: string, requestedPath: string, cacheStatus: string) => {
  const headers = new Headers();
  headers.set("content-type", contentType);

  const stablePath =
    requestedPath.endsWith("index.html") || OG_IMAGE_CANDIDATES.includes(requestedPath);

  headers.set(
    "cache-control",
    stablePath ? "public, max-age=60" : "public, max-age=31536000, immutable",
  );
  headers.set("content-security-policy", FRAME_ANCESTORS);
  headers.set("x-content-type-options", "nosniff");
  headers.set("x-vg-cache", cacheStatus);

  return headers;
};

const locate = (url: URL, g: { deploymentId: string; id: string }) => {
  const requestedPath = normalizePath(url.pathname);

  return url.pathname.startsWith(COVER_PATH)
    ? {
        cacheScope: g.id,
        key: coverKey(g.id, url.pathname.slice(COVER_PATH.length)),
        requestedPath,
      }
    : {
        cacheScope: g.deploymentId,
        key: `games/${g.id}/${g.deploymentId}/${requestedPath}`,
        requestedPath,
      };
};

interface Asset {
  cacheScope: string;
  contentType: string;
  key: string;
  requestedPath: string;
}

const serveAsset = async (
  { cacheScope, contentType, key, requestedPath }: Asset,
  { bucket, ctx, request }: { bucket: R2Bucket; ctx: ExecutionContext; request: Request },
) => {
  const compress = COMPRESSIBLE_TYPES.has(contentType) && acceptsGzip(request);
  const cacheable = request.method === "GET";
  const range = cacheable && !compress ? request.headers.get("range") : null;
  const cacheKey = assetCacheKey(new URL(request.url), cacheScope, requestedPath, compress);

  if (cacheable) {
    const hit = await caches.default.match(
      range === null ? cacheKey : new Request(cacheKey, { headers: { range } }),
    );

    if (hit) {
      return fromCache(hit);
    }
  }

  const headers = assetHeaders(contentType, requestedPath, cacheable ? "miss" : "bypass");
  headers.set("accept-ranges", "bytes");

  const part = range === null ? null : await servePart({ bucket, header: range, headers, key });

  if (part !== null) {
    ctx.waitUntil(keepWhole(bucket, key, { cacheKey, headers }));

    return part;
  }

  const obj = await bucket.get(key);

  if (!obj) {
    return null;
  }

  if (compress) {
    headers.delete("accept-ranges");
    headers.set("content-encoding", "gzip");
    headers.set("vary", "accept-encoding");
  }

  const body = compress ? obj.body.pipeThrough(new CompressionStream("gzip")) : obj.body;

  const response = new Response(body, {
    encodeBody: compress ? "manual" : "automatic",
    headers,
  });

  if (cacheable) {
    ctx.waitUntil(caches.default.put(cacheKey, toCache(response.clone(), headers, compress)));
  }

  return response;
};

/**
 * Static host for user-uploaded games.
 *
 *   {slug}.vibedgames.com/*  → games/{gameId}/{currentDeployId}/{path}
 *
 * - Looks up the game by slug.
 * - Resolves path to its R2 key.
 * - Streams the object back with the stored content-type.
 *
 * Notes:
 * - Games are immutable under a deployment id, so hashed assets get
 *   long-lived cache headers. `index.html` gets a short TTL so updates
 *   propagate within a minute.
 * - Asset responses are held in the colo's edge cache, keyed by deployment, so
 *   a warm PoP answers without touching D1 or R2 at all.
 * - A `Range` request gets that part of the file, which Safari needs to play
 *   video. One for a file sent compressed gets the whole of it.
 * - Cover videos (`/__vg/cover/`) are kept beside the deployments, named by
 *   their contents, so a deploy never removes one.
 * - A page that is not there is a designed 404 for a browser and one line of
 *   text for anything else.
 * - `frame-ancestors` blocks arbitrary sites from embedding games; Vibedgames
 *   itself can still frame them for previews.
 */
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);
    const hostHeader = request.headers.get("host") ?? url.host;
    const host = hostHeader.split(":")[0] ?? "";

    const slug = extractSlug(host);

    if (slug === null || slug === "") {
      return notFound("Invalid host");
    }

    const db = createDb(env.DB);

    const g = await liveGame(db, slug);

    if (g === null) {
      return acceptsHtml(request)
        ? missingPageResponse(missingGame(host), FRAME_ANCESTORS)
        : notFound("Game not found");
    }

    if (url.pathname === VERSION_PATH) {
      return versionResponse(g.deploymentId);
    }

    const { cacheScope, key, requestedPath } = locate(url, g);
    const contentType = contentTypeForPath(requestedPath);

    const missing = () =>
      acceptsHtml(request)
        ? missingPageResponse(missingPath(g.name ?? slug), FRAME_ANCESTORS)
        : notFound("File not found");

    if (!contentType.startsWith("text/html")) {
      const asset = await serveAsset(
        { cacheScope, contentType, key, requestedPath },
        { bucket: env.GAMES_BUCKET, ctx, request },
      );

      return asset ?? missing();
    }

    const page = await env.GAMES_BUCKET.get(key);

    if (!page) {
      return missing();
    }

    return await serveHtml({
      db,
      deploymentId: g.deploymentId,
      headers: assetHeaders(contentType, requestedPath, "bypass"),
      host,
      html: await page.text(),
      name: g.name,
      pathname: url.pathname,
      slug,
    });
  },
};
