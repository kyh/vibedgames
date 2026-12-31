import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";

import { AwsClient } from "aws4fetch";

import { contentTypeForPath } from "@repo/contract/games/content-types";
import { SITE_URL } from "@repo/contract/games/featured-games";
import { isSiteMediaKey, siteMediaUrl } from "@repo/contract/site/site-media";

import { assetsKey } from "./env.ts";

const USAGE = `Usage:
  pnpm blob put <file> --key <key>   Upload a file to a new key; a key in use is refused, never overwritten
  pnpm blob del <key> [<key>…]       Delete keys

A key is {folder}/{name}.{YYYYMMDD}.{ext}, such as covers/pong/clip.20261231.mp4.
--local works on the dev server's own bucket (pnpm dev:web) and needs no credentials.`;

const BUCKET = "vibedgames-assets";

const LIVE = {
  bucket: `https://2afe2480349f71d80252735bbade2c93.r2.cloudflarestorage.com/${BUCKET}`,
  site: SITE_URL,
};

const LOCAL = {
  accessKeyId: "local",
  bucket: `http://localhost:5173/cdn-cgi/local/r2/s3/${BUCKET}`,
  secretAccessKey: "local",
  site: "http://localhost:5173",
};

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    help: { short: "h", type: "boolean" },
    key: { type: "string" },
    local: { type: "boolean" },
  },
});

const { accessKeyId, bucket, secretAccessKey, site } =
  values.local === true ? LOCAL : { ...LIVE, ...assetsKey() };

const storage = async (method: string, key: string, init: RequestInit = {}) => {
  if (accessKeyId === undefined || secretAccessKey === undefined) {
    throw new Error(
      "VG_ASSETS_ACCESS_KEY_ID and VG_ASSETS_SECRET_ACCESS_KEY are not set (AGENTS.md, Site media)",
    );
  }

  const client = new AwsClient({ accessKeyId, region: "auto", secretAccessKey, service: "s3" });

  return await client.fetch(`${bucket}/${key}`, { ...init, method });
};

const checkKey = (key: string) => {
  if (!isSiteMediaKey(key)) {
    throw new Error(`"${key}" is not a key.\n\n${USAGE}`);
  }
};

const refusal = async (response: Response) =>
  new Error(`Storage answered ${response.status}: ${await response.text()}`);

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

  const response = await storage("PUT", key, {
    body: await readFile(file),
    headers: { "content-type": contentType, "if-none-match": "*" },
  });

  if (response.status === 412) {
    throw new Error(`${key} is in use. Browsers keep it for a year, so give this file a new key.`);
  }

  if (!response.ok) {
    throw await refusal(response);
  }

  const url = siteMediaUrl(site, key);
  const { headers, status } = await served(url, 10);

  if (status !== 200 || headers.get("content-type") !== contentType) {
    throw new Error(`Uploaded, but ${url} answers ${status} ${headers.get("content-type")}`);
  }

  console.log(url);
};

const del = async (key: string) => {
  checkKey(key);

  const response = await storage("DELETE", key);

  if (!response.ok) {
    throw await refusal(response);
  }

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
