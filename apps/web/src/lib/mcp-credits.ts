import type {
  CallToolResult,
  InputRequiredResult,
  RegisteredTool,
  ServerContext,
} from "@modelcontextprotocol/server";
import { CLIENT_CAPABILITIES_META_KEY, inputRequired } from "@modelcontextprotocol/server";
import { z } from "zod";

const INSUFFICIENT_CREDITS = "insufficient_credits:";

const CREDITS_INPUT = "credits";

const ADD_CREDIT =
  "Generating game assets needs credit on your vibedgames account. Add some, then return here.";

const refusedCall = z.object({
  content: z.tuple([z.object({ text: z.string(), type: z.literal("text") })]).rest(z.unknown()),
  isError: z.literal(true),
});

const refusal = z.object({ message: z.string() });

const urlElicitation = z.object({
  elicitation: z.object({ url: z.looseObject({}) }),
});

const envelopeOf = z.record(z.string(), z.unknown()).optional();

const insufficientCredits = (result: CallToolResult | InputRequiredResult) => {
  const refused = refusedCall.safeParse(result);

  if (!refused.success) {
    return false;
  }

  try {
    const { data, success } = refusal.safeParse(JSON.parse(refused.data.content[0].text));

    return success && data.message.startsWith(INSUFFICIENT_CREDITS);
  } catch {
    return false;
  }
};

const opensUrls = ({ mcpReq }: ServerContext) => {
  const declared = envelopeOf.parse(mcpReq.envelope)?.[CLIENT_CAPABILITIES_META_KEY];

  return urlElicitation.safeParse(declared).success;
};

/**
 * Turns a generation refused for want of credit into a URL-mode elicitation of `creditsUrl`, so a
 * host that can open a link takes the person to add credit and retries the call. Only a
 * 2026-07-28 request that declares URL elicitation is asked, once per call; every other caller
 * keeps the refusal, whose text says how to add credit.
 */
export const askForCredits = (tool: RegisteredTool, creditsUrl: string) => {
  const execute = tool.executor;

  tool.update({
    callback: async (args, ctx) => {
      const result = await execute(args, ctx);

      if (
        !insufficientCredits(result) ||
        !opensUrls(ctx) ||
        ctx.mcpReq.inputResponses?.[CREDITS_INPUT] !== undefined
      ) {
        return result;
      }

      return inputRequired({
        inputRequests: {
          [CREDITS_INPUT]: inputRequired.elicitUrl({ message: ADD_CREDIT, url: creditsUrl }),
        },
      });
    },
  });
};
