import { statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

import type { RecipeInput } from "@repo/contract/asset/recipe-schema";

import { inspectGlb } from "../gltf/gltf-ops.ts";
import type { RecipeContext } from "../recipe.ts";
import { need, one, RecipeError } from "../recipe.ts";

const ETC1S_QUALITY = (quality: number) => String(Math.max(1, Math.round((quality / 100) * 255)));

const NORMALS = "*[nN]ormalTexture";

// WARNING: gltf-transform exits 0 when it skips a texture it can't encode, so read what came out.
const assertKtx2 = async (file: string) => {
  const { textures } = await inspectGlb(await readFile(file));
  const left = textures.filter(({ mime }) => mime !== "image/ktx2");

  if (left.length > 0) {
    throw new RecipeError(
      `${left.length} of ${textures.length} textures did not become KTX2: ${left.map(({ mime, name }) => `${name || "unnamed"} (${mime})`).join(", ")}.`,
    );
  }
};

export const textureCompress = async (ctx: RecipeContext<RecipeInput<"texture-compress">>) => {
  const cli = need(ctx.tools.gltfTransform, "gltf-transform");
  const model = one(ctx.files, "model_url");
  const p = ctx.params;
  const resized = path.join(ctx.work, "resized.glb");
  const output = path.join(ctx.out, "model.glb");
  const size = String(p.max_size);

  await ctx.run(cli, ["resize", model, resized, "--width", size, "--height", size]);

  if (p.format === "ktx2") {
    need(ctx.tools.ktx, "ktx (KTX-Software 4.4 or newer)");

    const plain = path.join(ctx.work, "plain.glb");
    const colour = path.join(ctx.work, "colour.glb");

    // WARNING: the encoder skips WebP, which decimate returns, so everything goes through PNG.
    await ctx.run(cli, ["png", resized, plain, "--formats", "*"]);
    await ctx.run(cli, [
      "etc1s",
      plain,
      colour,
      "--quality",
      ETC1S_QUALITY(p.quality),
      "--slots",
      `!${NORMALS}`,
    ]);
    await ctx.run(cli, ["uastc", colour, output, "--slots", NORMALS, "--zstd", "18"]);
    await assertKtx2(output);
  } else {
    const quality = p.format === "png" ? [] : ["--quality", String(p.quality)];

    await ctx.run(cli, [p.format, resized, output, ...quality]);
  }

  return {
    outputs: [],
    result: {
      bytes_in: statSync(model).size,
      bytes_out: statSync(output).size,
      format: p.format,
      max_size: p.max_size,
    },
  };
};
