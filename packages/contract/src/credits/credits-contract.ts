import { z } from "zod";

import { protectedBase, requiresScope } from "../base.ts";
import { documented } from "../openapi.ts";
import { checkoutInput, redeemInput } from "./credits-schema.ts";

export const creditEntry = z.object({
  createdAt: z.date(),
  deltaMicro: z.number().int().describe("Signed micro-USD: positive is a grant or refund."),
  endpointId: z.string().nullable(),
  id: z.string(),
  kind: z.enum([
    "signup_grant",
    "admin_grant",
    "code_redeem",
    "purchase",
    "generation_hold",
    "generation_settle",
    "generation_release",
  ]),
  note: z.string().nullable(),
  requestId: z.string().nullable(),
});

export const creditsContract = {
  checkout: protectedBase
    .meta(requiresScope("credits:write"))
    .meta(
      documented({
        description:
          "Starts a card payment for `amountUsd` of generation credit and returns a hosted checkout URL for a person to open. The credit lands once the payment clears, usually within seconds of paying. 412 while card purchases aren't open (`purchasesEnabled` is false on `credits.me`).",
        errors: [412, 502],
        summary: "Buy credits",
      }),
    )
    .input(checkoutInput)
    .output(z.object({ url: z.url() })),

  me: protectedBase
    .meta(requiresScope("credits:read"))
    .meta(
      documented({
        description:
          "Returns the caller's generation credit balance in micro-USD (1,000,000 = $1), their 100 most recent ledger entries, whether card purchases are open, and whether the caller must confirm their email before redeeming a code.",
        summary: "Get your credit balance",
      }),
    )
    .output(
      z.object({
        balanceMicro: z.number().int(),
        entries: z.array(creditEntry),
        mustVerifyEmail: z
          .boolean()
          .describe(
            "True until the caller confirms their email address; `credits.redeem` answers 412 meanwhile.",
          ),
        purchasesEnabled: z
          .boolean()
          .describe(
            "Whether `credits.checkout` takes card payments; when false, credit comes from codes.",
          ),
      }),
    ),

  redeem: protectedBase
    .meta(requiresScope("credits:write"))
    .meta(
      documented({
        description:
          "Redeems a credit code for the caller, adding its value to their balance. Each account can redeem a given code once. 403 when the code is unknown, expired, revoked or used up; 409 when this account already redeemed it; 412 until the account's email address is confirmed.",
        errors: [403, 409, 412],
        summary: "Redeem a credit code",
      }),
    )
    .input(redeemInput)
    .output(z.object({ balanceMicro: z.number().int(), creditedMicro: z.number().int() })),
};
