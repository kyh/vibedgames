import { once } from "node:events";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";

import type { JsonValue } from "@repo/contract/json";

/** Where the fake listens: `.env.example`'s ARTIFACTS_API_BASE_URL. */
export const ARTIFACTS_FAKE_PORT = 8798;

const SEEDED_SOURCE_COMMIT = "e2e0000000000000000000000000000000000000";

/** The files the fake serves at that commit, by path. */
export const SEEDED_SOURCE_FILES = new Map([
  ["README.md", "# Remix Demo\n\nA seeded game for the source page flow.\n"],
  ["index.html", '<!doctype html>\n<script type="module" src="./src/main.ts"></script>\n'],
  ["src/main.ts", 'export const greeting = "hello from remix-demo";\n'],
]);

const REPO = "/repos/game-seed-game-remix";

const hashOf = (index: number) => String(index + 1).padStart(40, "0");

const sendJson = (res: ServerResponse, status: number, body: JsonValue) => {
  res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
};

const answer = (req: IncomingMessage, res: ServerResponse) => {
  const url = new URL(req.url ?? "/", "http://fake");
  const route = url.pathname.replace(/^\/accounts\/[^/]+\/artifacts\/namespaces\/[^/]+/u, "");
  const atSeed = url.searchParams.get("ref") === SEEDED_SOURCE_COMMIT;

  if (req.method === "GET" && route === `${REPO}/tree` && atSeed) {
    const files = [...SEEDED_SOURCE_FILES].map(([path, text], index) => ({
      hash: hashOf(index),
      path,
      size: Buffer.byteLength(text),
      type: "blob",
    }));

    sendJson(res, 200, {
      errors: [],
      messages: [],
      result: {
        entries: [{ hash: hashOf(9), path: "src", type: "tree" }, ...files],
        tree_hash: hashOf(10),
        truncated: false,
      },
      success: true,
    });

    return;
  }

  const text = SEEDED_SOURCE_FILES.get(url.searchParams.get("path") ?? "");

  if (req.method === "GET" && route === `${REPO}/file` && atSeed && text !== undefined) {
    res.writeHead(200, { "content-type": "application/octet-stream" }).end(text);

    return;
  }

  sendJson(res, 404, { errors: [{ message: `the fake has no ${route}` }], success: false });
};

/** Starts a read-only stand-in for the Artifacts REST API that serves the seeded game's source. */
export const startArtifactsFake = async () => {
  const server = createServer(answer);
  server.listen(ARTIFACTS_FAKE_PORT, "127.0.0.1");
  await once(server, "listening");

  return {
    close: async () => {
      server.close();
      await once(server, "close");
    },
  };
};
