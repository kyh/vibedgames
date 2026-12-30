import type { RegisteredTool } from "@modelcontextprotocol/server";
import type { ORPCContext } from "@repo/service/orpc";
import { CLIP_MEDIA_PATH, clipMediaKey } from "@repo/service/references/clip-media";
import { z } from "zod";

/** Reads an effect's frame sheet as base64 JPEG, by the effect's id. */
export type EffectSheet = (id: string) => Promise<string | null>;

type ToolResult = Awaited<ReturnType<RegisteredTool["executor"]>>;

const opened = z.object({
  content: z.array(z.object({ text: z.string(), type: z.literal("text") })),
  structuredContent: z.discriminatedUnion("type", [
    z.object({ id: z.string(), type: z.literal("effect") }),
    z.object({ moment: z.object({ url: z.url() }), type: z.literal("clip") }),
  ]),
});

const base64 = (bytes: ArrayBuffer) => {
  let binary = "";

  for (const byte of new Uint8Array(bytes)) {
    binary += String.fromCodePoint(byte);
  }

  return btoa(binary);
};

const clipSheet = async (context: ORPCContext, url: string) => {
  const key = clipMediaKey(new URL(url).pathname.slice(CLIP_MEDIA_PATH.length + 1));
  const object = key === null ? null : await context.r2?.bucket.get(key);

  return object ? base64(await object.arrayBuffer()) : null;
};

/**
 * Puts a reference's frame sheet into the answer itself, since many agents
 * cannot open a picture from its URL. The answer stands without it.
 */
export const withPicture = async (
  result: ToolResult,
  context: ORPCContext & { effectSheet: EffectSheet },
) => {
  const parsed = opened.safeParse(result);

  if (!parsed.success) {
    return result;
  }

  const { content, structuredContent: reference } = parsed.data;

  const data =
    reference.type === "effect"
      ? await context.effectSheet(reference.id)
      : await clipSheet(context, reference.moment.url);

  return data === null
    ? result
    : {
        ...result,
        content: [...content, { data, mimeType: "image/jpeg", type: "image" as const }],
      };
};
