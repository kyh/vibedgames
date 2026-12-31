import type { ReferenceDetail } from "@repo/contract/references/references-schema";
import { referencesGetInput } from "@repo/contract/references/references-schema";
import { appRouter } from "@repo/service";
import { call, ORPCError } from "@orpc/server";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";

import { createRpcContext } from "#/auth/server.ts";

const fetchReference = createServerFn({ method: "GET" })
  .validator(referencesGetInput)
  .handler(async ({ data }) => {
    try {
      const reference: ReferenceDetail = await call(appRouter.references.get, data, {
        context: await createRpcContext(new Headers(getRequestHeaders())),
      });

      return reference;
    } catch (error) {
      if (error instanceof ORPCError && error.code === "NOT_FOUND") {
        // oxlint-disable-next-line typescript/only-throw-error -- the router's own way to answer 404
        throw notFound();
      }

      throw error;
    }
  });

/** One reference's address. It draws nothing: the library it opens over shows it, so it can fly out of the grid. */
export const Route = createFileRoute("/_site/references/$id")({
  loader: async ({ params }) => await fetchReference({ data: { id: params.id } }),
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `${loaderData.name} — Vibedgames` },
          { content: loaderData.description, name: "description" },
        ]
      : [],
  }),
});
