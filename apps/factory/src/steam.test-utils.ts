import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import type { TestContext } from "node:test";

import type { JsonObject, JsonValue } from "./json.ts";
import type { SteamHosts } from "./steam-web.ts";
import { trailerReply } from "./trailer.test-utils.ts";

export interface SteamReply {
  status?: number;
  json?: JsonValue;
  text?: string;
  bytes?: Uint8Array;
  type?: string;
}

/** A temporary folder, removed after the test. */
export const tempDir = (t: TestContext) => {
  const dir = mkdtempSync(path.join(tmpdir(), "factory-"));

  t.after(() => {
    rmSync(dir, { force: true, recursive: true });
  });

  return dir;
};

/** A local web server that answers with `reply`, and its address. */
export const startServer = async (t: TestContext, reply: (url: URL) => SteamReply) => {
  const server = createServer((req, res) => {
    const answer = reply(new URL(req.url ?? "/", "http://steam.invalid"));

    res.writeHead(answer.status ?? 200, { "content-type": answer.type ?? "application/json" });
    res.end(
      answer.bytes ?? (answer.json === undefined ? answer.text : JSON.stringify(answer.json)),
    );
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });

  const address = server.address();

  return `http://127.0.0.1:${address instanceof Object ? address.port : 0}`;
};

/** A game's store entry. */
export const storeItem = (appid: number, name: string, extra: JsonObject = {}) => ({
  appid,
  assets: {
    asset_url_format: `steam/apps/${appid}/\${FILENAME}?t=1`,
    library_capsule: "abc/library_capsule.jpg",
  },
  basic_info: { short_description: `Play\n${name}` },
  name,
  screenshots: {
    all_ages_screenshots: [1, 2].map((n) => ({ filename: `steam/apps/${appid}/ss_${n}.jpg?t=1` })),
    mature_content_screenshots: [{ filename: `steam/apps/${appid}/ss_mature.jpg?t=1` }],
  },
  success: 1,
  tags: [{ tagid: 2 }, { tagid: 1 }],
  trailers: {
    highlights: [
      {
        adaptive_trailers: [
          { cdn_path: "7/dash.mpd", encoding: "dash_h264" },
          { cdn_path: "7/master.m3u8", encoding: "hls_h264" },
        ],
        trailer_category: 0,
        trailer_name: "Launch",
      },
      {
        adaptive_trailers: [{ cdn_path: "8/master.m3u8", encoding: "hls_h264" }],
        trailer_category: 1,
        trailer_name: "Gameplay",
      },
    ],
  },
  type: 0,
  visible: true,
  ...extra,
});

/** A local Steam with one public wishlist. `intercept` answers a request in its place. */
export const startSteam = async (
  t: TestContext,
  store: ReturnType<typeof storeItem>[],
  intercept: (url: URL) => SteamReply | null = () => null,
) => {
  const requests: string[] = [];

  const answers = new Map<string, SteamReply>([
    ["/api/IStoreBrowseService/GetItems/v1/", { json: { response: { store_items: store } } }],
    [
      "/api/IStoreService/GetTagList/v1/",
      {
        json: {
          response: {
            tags: [
              { name: "Roguelike", tagid: 1 },
              { name: "Cozy", tagid: 2 },
            ],
          },
        },
      },
    ],
    [
      "/api/IWishlistService/GetWishlist/v1/",
      { json: { response: { items: store.map(({ appid }) => ({ appid })) } } },
    ],
    [
      "/id/kestrel/",
      { text: "<profile><steamID64>76561190000000001</steamID64></profile>", type: "text/xml" },
    ],
  ]);

  const origin = await startServer(t, (url) => {
    requests.push(url.pathname);

    return (
      intercept(url) ??
      answers.get(url.pathname) ??
      (url.pathname.startsWith("/videos/")
        ? trailerReply(url)
        : { text: url.pathname, type: "image/jpeg" })
    );
  });

  const hosts: SteamHosts = {
    api: `${origin}/api`,
    community: origin,
    images: `${origin}/images`,
    videos: `${origin}/videos`,
  };

  return { hosts, requests };
};
