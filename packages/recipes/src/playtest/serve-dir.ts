import { createReadStream, statSync } from "node:fs";
import { once } from "node:events";
import { createServer } from "node:http";
import path from "node:path";

import { z } from "zod";

import { contentTypeOf, insideDir } from "../recipe.ts";

const WEB_TYPES: ReadonlyMap<string, string> = new Map(
  Object.entries({
    ".avif": "image/avif",
    ".css": "text/css; charset=utf-8",
    ".gif": "image/gif",
    ".gltf": "model/gltf+json",
    ".html": "text/html; charset=utf-8",
    ".ico": "image/x-icon",
    ".js": "text/javascript; charset=utf-8",
    ".ktx2": "image/ktx2",
    ".mjs": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".ttf": "font/ttf",
    ".wasm": "application/wasm",
    ".webm": "video/webm",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
  }),
);

const fileFor = (root: string, pathname: string) => {
  try {
    const rel = decodeURIComponent(pathname).replace(/^\/+/u, "");
    const target = rel === "" ? path.join(root, "index.html") : insideDir(root, rel);
    const info = statSync(target, { throwIfNoEntry: false });

    if (info?.isDirectory() === true) {
      const index = path.join(target, "index.html");

      return statSync(index, { throwIfNoEntry: false })?.isFile() === true ? index : null;
    }

    return info?.isFile() === true ? target : null;
  } catch {
    return null;
  }
};

const listening = z.object({ port: z.number() });

/** Serves a built game's folder on a free loopback port, for a browser in the same machine. */
export const serveDir = async (root: string) => {
  const server = createServer((request, response) => {
    const file = fileFor(root, new URL(request.url ?? "/", "http://game").pathname);

    if (file === null) {
      response.writeHead(404, { "content-type": "text/plain" }).end("Not found");

      return;
    }

    const ext = path.extname(file).toLowerCase();

    response.writeHead(200, {
      "cache-control": "no-store",
      "content-type": WEB_TYPES.get(ext) ?? contentTypeOf(file),
    });
    createReadStream(file).pipe(response);
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = listening.parse(server.address());

  return {
    close: () => {
      server.closeAllConnections();
      server.close();
    },
    url: `http://127.0.0.1:${port}/`,
  };
};
