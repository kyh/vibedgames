import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";

import { contentTypeForPath } from "@repo/contract/games/content-types";
import { SITE_URL } from "@repo/contract/games/featured-games";
import { isSiteMediaKey, siteMediaUrl } from "@repo/contract/site/site-media";

import { describeResponse } from "./app-session.ts";
import { vgToken } from "./env.ts";

const USAGE = `Usage:
  pnpm blob put <file> --key <key>   Upload a file to a new key; a key in use is refused, never overwritten
  pnpm blob del <key> [<key>…]       Delete keys

A key is {folder}/{name}.{YYYYMMDD}.{ext}, such as covers/pong/clip.20261231.mp4.
It acts as an admin: VG_TOKEN, or a key the cloud environment adds to requests.
--local works on the dev server's own bucket (pnpm dev:web) as the seeded admin.`;

const LOCAL = { site: "http://localhost:5173", token: "dev-local-session-token-0000000000" };

// WARNING: a cloud environment's network secret replaces this header on the way out, so it is sent even with no token.
const LIVE = { site: SITE_URL, token: vgToken() ?? "added-by-the-network" };

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    help: { short: "h", type: "boolean" },
    key: { type: "string" },
    local: { type: "boolean" },
  },
});

const { site, token } = values.local === true ? LOCAL : LIVE;

const send = async (method: string, key: string, init: RequestInit = {}) => {
  const response = await fetch(siteMediaUrl(site, key), {
    ...init,
    headers: { authorization: `Bearer ${token}` },
    method,
  });

  if (response.status === 401) {
    throw new Error(`${site} needs an admin's API key (AGENTS.md, Site media)`);
  }

  if (!response.ok) {
    throw new Error(`${site} refused: ${await describeResponse(response)}`);
  }
};

const checkKey = (key: string) => {
  if (!isSiteMediaKey(key)) {
    throw new Error(`"${key}" is not a key.\n\n${USAGE}`);
  }
};

const served: (url: string, attempts: number) => Promise<Response> = async (url, attempts) => {
  const response = await fetch(url, { method: "HEAD" });

  if (response.ok || attempts <= 1) {
    return response;
  }

  await sleep(1000);

  return await served(url, attempts - 1);
};

const put = async (file: string, key: string) => {
  checkKey(key);

  const contentType = contentTypeForPath(key);

  if (contentTypeForPath(file) !== contentType) {
    throw new Error(`${file} and ${key} are different types of file`);
  }

  await send("PUT", key, { body: await readFile(file) });

  const url = siteMediaUrl(site, key);
  const { headers, status } = await served(url, 10);

  if (status !== 200 || headers.get("content-type") !== contentType) {
    throw new Error(`Uploaded, but ${url} answers ${status} ${headers.get("content-type")}`);
  }

  console.log(url);
};

const del = async (key: string) => {
  checkKey(key);

  await send("DELETE", key);

  console.log(`Deleted ${key}`);
};

const main = async () => {
  const [command, ...rest] = positionals;
  const [target] = rest;

  if (values.help === true) {
    console.log(USAGE);
  } else if (command === "put" && target !== undefined && values.key !== undefined) {
    await put(target, values.key);
  } else if (command === "del" && target !== undefined) {
    await Promise.all(rest.map(del));
  } else {
    throw new Error(USAGE);
  }
};

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
