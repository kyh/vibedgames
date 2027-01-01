import type {
  addAnimationsInput,
  AssetRecipe,
  HostedAssetToolName,
  HostedToolProcedure,
  RecipeProcedure,
} from "@repo/contract/asset/recipe-schema";
import type { z } from "zod";
import { MAX_ASSET_BYTES } from "@repo/contract/asset/asset-schema";
import {
  byHostedToolProcedure,
  byRecipeProcedure,
  hostedToolProcedure,
  recipeProcedure,
} from "@repo/contract/asset/recipe-schema";
import { ORPCError } from "@orpc/server";

import {
  GltfInputError,
  inspectGlb,
  mergeClipsGlb,
  optimizeGlb,
  SkeletonMismatchError,
} from "@repo/recipes/gltf";

import type { ORPCContext } from "../orpc.ts";
import { readBytesBounded } from "../generate/provider-io.ts";
import { os, requireSession } from "../orpc.ts";
import { isReadableUrl, openFile, storeFile } from "../storage/stored-files.ts";
import { manageScene, searchAssets } from "./blender.ts";
import { recipeStatus, submitRecipe } from "./recipe-jobs.ts";

const GLB = "model/gltf-binary";

type AddAnimations = z.infer<typeof addAnimationsInput>;

const fetchModel = async (context: ORPCContext, url: string, label: string) => {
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

const store = async (
  context: ORPCContext,
  bytes: Uint8Array<ArrayBuffer>,
  from: string,
  suffix: string,
) =>
  await storeFile(context, { bytes, contentType: GLB, fileName: `${stemOf(from)}-${suffix}.glb` });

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

const badRequest = (error: GltfInputError) =>
  new ORPCError("BAD_REQUEST", { cause: error, message: error.message });

const asBadRequest = async <T>(work: () => Promise<T>) => {
  try {
    return await work();
  } catch (error) {
    if (error instanceof GltfInputError) {
      throw badRequest(error);
    }

    throw error;
  }
};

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

const sameRigMerge = async (context: ORPCContext, input: AddAnimations) => {
  if (!input.animation_urls.every((url) => GLTF_PATH.test(new URL(url).pathname))) {
    return null;
  }

  const merged = await mergeSameRig(context, input);

  if (!merged) {
    return null;
  }

  const url = await store(context, merged.bytes, input.model_url, "animated");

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

const authed = os.asset.use(requireSession);

type RecipeRouter = {
  [N in AssetRecipe as RecipeProcedure<N>]: ReturnType<
    (typeof authed)[RecipeProcedure<N>]["handler"]
  >;
};

interface RecipeImplementer {
  handler: (
    run: (options: {
      context: ORPCContext;
      input: Parameters<typeof submitRecipe>[2];
    }) => ReturnType<typeof submitRecipe>,
  ) => object;
}

const recipeHandler = (name: AssetRecipe) => {
  const implementer: RecipeImplementer = authed[recipeProcedure(name)];

  return implementer.handler(
    async ({ context, input }) => await submitRecipe(context, name, input),
  );
};

type HostedToolRouter = {
  [N in HostedAssetToolName as HostedToolProcedure<N>]: ReturnType<
    (typeof authed)[HostedToolProcedure<N>]["handler"]
  >;
};

const hostedToolHandler = (tool: HostedAssetToolName) => {
  const implementer: RecipeImplementer = authed[hostedToolProcedure(tool)];

  return implementer.handler(
    async ({ context, input }) => await submitRecipe(context, "tool", { ...input, tool }),
  );
};

export const assetRouter = {
  blenderSession: authed.blenderSession.handler(
    async ({ context, input }) => await manageScene(context, input),
  ),
  blenderSearchAssets: authed.blenderSearchAssets.handler(
    async ({ input }) => await searchAssets(input),
  ),
  blenderExecuteCode: authed.blenderExecuteCode.handler(
    async ({ context, input }) => await submitRecipe(context, "blender-execute-code", input),
  ),
  blenderGetSceneInfo: authed.blenderGetSceneInfo.handler(
    async ({ context, input }) => await submitRecipe(context, "blender-get-scene-info", input),
  ),
  blenderPreview: authed.blenderPreview.handler(
    async ({ context, input }) => await submitRecipe(context, "blender-preview", input),
  ),
  blenderImportAsset: authed.blenderImportAsset.handler(
    async ({ context, input }) => await submitRecipe(context, "blender-import-asset", input),
  ),
  blenderExport: authed.blenderExport.handler(
    async ({ context, input }) => await submitRecipe(context, "blender-export", input),
  ),
  blenderRender: authed.blenderRender.handler(
    async ({ context, input }) => await submitRecipe(context, "blender-render", input),
  ),

  ...byRecipeProcedure<RecipeRouter>(recipeHandler),
  ...byHostedToolProcedure<HostedToolRouter>(hostedToolHandler),
  addAnimations: authed.addAnimations.handler(
    async ({ context, input }) =>
      (await sameRigMerge(context, input)) ??
      (await submitRecipe(context, "add-animations", input)),
  ),
  inspectModel: authed.inspectModel.handler(async ({ context, input }) => {
    const bytes = await fetchModel(context, input.model_url, "model_url");

    return await asBadRequest(async () => await inspectGlb(bytes));
  }),

  optimize: authed.optimize.handler(async ({ context, input }) => {
    const { model_url: url, ...options } = input;
    const bytes = await fetchModel(context, url, "model_url");
    const optimized = await asBadRequest(async () => await optimizeGlb(bytes, options));

    return {
      model_url: await store(context, optimized.bytes, url, "optimized"),
      stats: optimized.stats,
    };
  }),

  status: authed.status.handler(async ({ context, input }) => await recipeStatus(context, input)),
};
