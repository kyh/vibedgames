import type { RegisteredTool } from "@modelcontextprotocol/server";
import type { ORPCContext } from "@repo/service/orpc";
import { REFERENCE_MEDIA_PATH, referenceMediaKey } from "@repo/service/references/reference-media";
import { z } from "zod";

type ToolResult = Awaited<ReturnType<RegisteredTool["executor"]>>;

const opened = z.object({
  content: z.array(z.object({ text: z.string(), type: z.literal("text") })),
  structuredContent: z.discriminatedUnion("kind", [
    z.object({ image_url: z.url(), kind: z.enum(["prefab", "model"]) }),
    z.object({
      image_url: z.url(),
      kind: z.literal("capture"),
      recording: z.object({ moment: z.object({ url: z.url() }) }).nullable(),
    }),
  ]),
});

/**
 * Puts a reference's frame sheet, or its screenshot, into the answer itself, since many agents
 * cannot open a picture from its URL. The answer stands without it.
 */
export const withPicture = async (result: ToolResult, r2: ORPCContext["r2"]) => {
  const parsed = opened.safeParse(result);

  if (!parsed.success) {
    return result;
  }

  const { content, structuredContent: reference } = parsed.data;

  const url =
    reference.kind === "capture" && reference.recording !== null
      ? reference.recording.moment.url
      : reference.image_url;

  const key = referenceMediaKey(new URL(url).pathname.slice(REFERENCE_MEDIA_PATH.length + 1));
  const sheet = key === null ? null : await r2?.bucket.get(key);

  return sheet
    ? {
        ...result,
        content: [
          ...content,
          {
            data: Buffer.from(await sheet.arrayBuffer()).toString("base64"),
            mimeType: sheet.httpMetadata?.contentType ?? "image/jpeg",
            type: "image" as const,
          },
        ],
      }
    : result;
};
