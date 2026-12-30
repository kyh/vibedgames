import type { RegisteredTool } from "@modelcontextprotocol/server";
import type { ORPCContext } from "@repo/service/orpc";
import { REFERENCE_MEDIA_PATH, referenceMediaKey } from "@repo/service/references/reference-media";
import { z } from "zod";

type ToolResult = Awaited<ReturnType<RegisteredTool["executor"]>>;

const opened = z.object({
  content: z.array(z.object({ text: z.string(), type: z.literal("text") })),
  structuredContent: z.discriminatedUnion("type", [
    z.object({ image_url: z.url(), type: z.literal("effect") }),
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

/**
 * Puts a reference's frame sheet into the answer itself, since many agents
 * cannot open a picture from its URL. The answer stands without it.
 */
export const withPicture = async (result: ToolResult, r2: ORPCContext["r2"]) => {
  const parsed = opened.safeParse(result);

  if (!parsed.success) {
    return result;
  }

  const { content, structuredContent: reference } = parsed.data;
  const url = reference.type === "effect" ? reference.image_url : reference.moment.url;
  const key = referenceMediaKey(new URL(url).pathname.slice(REFERENCE_MEDIA_PATH.length + 1));
  const sheet = key === null ? null : await r2?.bucket.get(key);

  return sheet
    ? {
        ...result,
        content: [
          ...content,
          {
            data: base64(await sheet.arrayBuffer()),
            mimeType: "image/jpeg",
            type: "image" as const,
          },
        ],
      }
    : result;
};
