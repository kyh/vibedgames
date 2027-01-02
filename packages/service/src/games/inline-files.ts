import { runInOrder } from "@repo/contract/run-in-order";
import type { InlineFile } from "@repo/contract/games/games-schema";
import { contentTypeForPath } from "@repo/contract/games/content-types";
import { MAX_FILE_SIZE } from "@repo/contract/games/games-schema";
import { ORPCError } from "@orpc/server";

import type { ORPCContext } from "../orpc.ts";
import { readBytesBounded } from "../generate/provider-io.ts";
import { isReadableUrl, openFile } from "../storage/stored-files.ts";

/** A `games.deploy` file decoded to the bytes R2 stores. */
export interface DecodedFile {
  bytes: Uint8Array<ArrayBuffer>;
  contentType: string;
  path: string;
}

type FileContext = Pick<ORPCContext, "r2">;

export const MAX_FETCHED_BYTES = 32 * 1024 * 1024;

const fetchMediaFile = async (
  context: FileContext,
  { budget, path, url }: { budget: number; path: string; url: string },
) => {
  if (!isReadableUrl(context, url)) {
    throw new ORPCError("BAD_REQUEST", {
      message: `"${path}": only a URL generate or an asset step returned can be fetched; send other files as content.`,
    });
  }

  let response: Response;

  try {
    response = await openFile(context, url);
  } catch (error) {
    throw new ORPCError("BAD_GATEWAY", {
      cause: error,
      message: `"${path}": ${url} could not be reached.`,
    });
  }

  if (!isReadableUrl(context, response.url || url)) {
    throw new ORPCError("BAD_REQUEST", {
      message: `"${path}": ${url} redirected off the media hosts.`,
    });
  }

  if (!response.ok) {
    throw new ORPCError("BAD_GATEWAY", {
      message: `"${path}": fetching ${url} failed (${response.status}).`,
    });
  }

  const limit = Math.min(MAX_FILE_SIZE, budget);

  try {
    return new Uint8Array(await readBytesBounded(response, limit, `"${path}"`));
  } catch (error) {
    throw new ORPCError("BAD_REQUEST", {
      cause: error,
      message: `"${path}" is over the ${limit} bytes left to fetch: a file may be ${MAX_FILE_SIZE} bytes and one call may fetch ${MAX_FETCHED_BYTES}, so split URL files across calls.`,
    });
  }
};

/**
 * Decodes one call's files, refusing a path given twice: within a call there
 * is no telling which copy was meant. Across calls a path is replaced. URL
 * files are fetched one after another, within MAX_FETCHED_BYTES for the call.
 */
export const decodeInlineFiles = async (context: FileContext, files: InlineFile[]) => {
  const seen = new Set<string>();
  let budget = MAX_FETCHED_BYTES;

  return await runInOrder(files, async (file) => {
    if (seen.has(file.path)) {
      throw new ORPCError("BAD_REQUEST", { message: `Duplicate path "${file.path}" in upload.` });
    }

    seen.add(file.path);
    let bytes: Uint8Array<ArrayBuffer>;

    if (file.encoding === "url") {
      bytes = await fetchMediaFile(context, { budget, path: file.path, url: file.content });
      budget -= bytes.byteLength;
    } else {
      bytes = new Uint8Array(new TextEncoder().encode(file.content));
    }

    return {
      bytes,
      contentType: file.content_type ?? contentTypeForPath(file.path),
      path: file.path,
    } satisfies DecodedFile;
  });
};

export const sha256Hex = async (bytes: Uint8Array<ArrayBuffer>) => {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));

  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};
