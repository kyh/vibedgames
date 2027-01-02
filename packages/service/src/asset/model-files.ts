import { ORPCError } from "@orpc/server";
import { MAX_ASSET_BYTES } from "@repo/contract/asset/asset-schema";
import { GltfInputError } from "@repo/recipes/gltf";

import { readBytesBounded } from "../generate/provider-io.ts";
import type { ORPCContext } from "../orpc.ts";
import { isReadableUrl, openFile, storeFile } from "../storage/stored-files.ts";

/** A GLB's MIME type. */
export const GLB = "model/gltf-binary";

/** The bytes of a model we or the media hosts serve, refused past what this Worker holds in memory. */
export const fetchModel = async (context: ORPCContext, url: string, label: string) => {
  if (!isReadableUrl(context, url)) {
    throw new ORPCError("BAD_REQUEST", {
      message: `${label}: only a URL generate or an asset procedure returned can be read; put a local file through generate upload first.`,
    });
  }

  let response: Response;

  try {
    response = await openFile(context, url);
  } catch (error) {
    throw new ORPCError("BAD_GATEWAY", {
      cause: error,
      message: `${label}: ${url} could not be reached.`,
    });
  }

  if (!isReadableUrl(context, response.url || url)) {
    throw new ORPCError("BAD_REQUEST", {
      message: `${label}: ${url} redirected off the media hosts.`,
    });
  }

  if (!response.ok) {
    throw new ORPCError("BAD_GATEWAY", {
      message: `${label}: fetching ${url} failed (${response.status}).`,
    });
  }

  try {
    return await readBytesBounded(response, MAX_ASSET_BYTES, label);
  } catch (error) {
    if (
      error instanceof ORPCError &&
      error.message === `${label} exceeded ${MAX_ASSET_BYTES} bytes.`
    ) {
      throw new ORPCError("PAYLOAD_TOO_LARGE", {
        cause: error,
        message: `${label} is over ${MAX_ASSET_BYTES} bytes, more than this step holds in memory; shrink its textures first with asset texture-compress, or a generated model with blender decimate.`,
      });
    }

    throw new ORPCError("BAD_GATEWAY", {
      cause: error,
      message: `${label}: reading ${url} failed partway; try again.`,
    });
  }
};

const stemOf = (url: string) => {
  const last = new URL(url).pathname.split("/").at(-1) ?? "";
  const stem = last.replace(/\.[^.]*$/u, "").replaceAll(/[^\w.-]/gu, "_");

  return stem || "model";
};

/** Keeps a processed model, named after the one it came from, and returns its URL. */
export const storeModel = async (
  context: ORPCContext,
  bytes: Uint8Array<ArrayBuffer>,
  from: string,
  suffix: string,
) =>
  await storeFile(context, { bytes, contentType: GLB, fileName: `${stemOf(from)}-${suffix}.glb` });

/** A model that can't be read, as the caller's mistake. */
export const badRequest = (error: GltfInputError) =>
  new ORPCError("BAD_REQUEST", { cause: error, message: error.message });

/** Runs `work`, answering a model that can't be read as the caller's mistake. */
export const asBadRequest = async <T>(work: () => Promise<T>) => {
  try {
    return await work();
  } catch (error) {
    if (error instanceof GltfInputError) {
      throw badRequest(error);
    }

    throw error;
  }
};
