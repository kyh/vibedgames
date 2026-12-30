import { ORPCError } from "@orpc/server";

import type { ORPCContext } from "../orpc.ts";

/** The absolute URL of a path on this site. */
export const siteUrl = (context: ORPCContext, path: string) =>
  new URL(
    path,
    context.signing?.baseUrl ?? context.productionURL ?? "https://www.vibedgames.com",
  ).toString();

export const bucketOf = (context: ORPCContext) => {
  if (!context.r2) {
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "The library's storage is not configured on this server.",
    });
  }

  return context.r2;
};
