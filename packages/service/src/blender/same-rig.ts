import { ORPCError } from "@orpc/server";
import type { addAnimationsInput } from "@repo/contract/asset/recipe-schema";
import { GltfInputError, mergeClipsGlb, SkeletonMismatchError } from "@repo/recipes/gltf";
import type { z } from "zod";

import { badRequest, fetchModel, GLB, storeModel } from "../asset/model-files.ts";
import type { ORPCContext } from "../orpc.ts";

type AddAnimations = z.infer<typeof addAnimationsInput>;

const fetchEach = async function* fetchEach(context: ORPCContext, urls: readonly string[]) {
  for (const [index, url] of urls.entries()) {
    yield fetchModel(context, url, `animation_urls[${index}]`);
  }
};

const GLTF_PATH = /\.(?:glb|gltf)$/iu;

const UNREADABLE_GLB = / is not a GLB this can read: /u;

const blenderCanTake = (error: Error) =>
  error instanceof SkeletonMismatchError ||
  (error instanceof GltfInputError && UNREADABLE_GLB.test(error.message)) ||
  (error instanceof ORPCError && error.code === "PAYLOAD_TOO_LARGE");

const mergeSameRig = async (context: ORPCContext, input: AddAnimations) => {
  try {
    const base = await fetchModel(context, input.model_url, "model_url");

    return await mergeClipsGlb(base, fetchEach(context, input.animation_urls), input);
  } catch (error) {
    if (error instanceof Error && blenderCanTake(error)) {
      return null;
    }

    if (error instanceof GltfInputError) {
      throw badRequest(error);
    }

    throw error;
  }
};

/** `add-animations` for clips of the model's own rig, free; null for anything that needs Blender. */
export const sameRigMerge = async (context: ORPCContext, input: AddAnimations) => {
  if (!input.animation_urls.every((url) => GLTF_PATH.test(new URL(url).pathname))) {
    return null;
  }

  const merged = await mergeSameRig(context, input);

  if (!merged) {
    return null;
  }

  const url = await storeModel(context, merged.bytes, input.model_url, "animated");

  return {
    cost_usd: 0,
    error: null,
    job_id: null,
    outputs: [{ bytes: merged.bytes.byteLength, content_type: GLB, name: "model.glb", url }],
    recipe: "add-animations",
    result: {
      animations: merged.stats.animations.map((a) => a.name),
      skipped_channels: merged.skipped_channels,
    },
    seconds: null,
    status: "done" as const,
  };
};
