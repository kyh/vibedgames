import { once } from "node:events";
import { createServer } from "node:http";
import type { TestContext } from "node:test";

import type { JsonValue } from "./json.ts";
import type { SteamHosts } from "./steam-web.ts";

export interface SteamReply {
  status?: number;
  json?: JsonValue;
  text?: string;
  jpeg?: string;
}

const contentType = (reply: SteamReply) => {
  if (reply.jpeg !== undefined) {
    return "image/jpeg";
  }

  return reply.json === undefined ? "text/plain" : "application/json";
};

/** A local Steam that answers with `reply`, and the hosts that lead to it. */
export const startSteam = async (t: TestContext, reply: (url: URL, body: string) => SteamReply) => {
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];

    req.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
    });
    req.on("end", () => {
      const answer = reply(
        new URL(req.url ?? "/", "http://steam.invalid"),
        Buffer.concat(chunks).toString("utf-8"),
      );

      res.writeHead(answer.status ?? 200, { "content-type": contentType(answer) });
      res.end(
        answer.json === undefined ? (answer.jpeg ?? answer.text) : JSON.stringify(answer.json),
      );
    });
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });

  const address = server.address();
  const origin = `http://127.0.0.1:${address instanceof Object ? address.port : 0}`;

  return {
    api: `${origin}/api`,
    community: origin,
    images: `${origin}/images`,
    videos: `${origin}/videos`,
  } satisfies SteamHosts;
};

export const STEAM_ID = "76561190000000001";

export const profileXml = `<?xml version="1.0"?><profile><steamID64>${STEAM_ID}</steamID64><steamID><![CDATA[Kestrel]]></steamID></profile>`;
