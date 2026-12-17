import { ORPCError } from "@orpc/server";
import type { blenderSearchInput, blenderSessionInput } from "@repo/contract/asset/recipe-schema";
import { z } from "zod";
import type { ORPCContext } from "../orpc.ts";

export const manageScene = async (
  context: ORPCContext,
  input: z.output<typeof blenderSessionInput>,
) => {
  if (!context.session?.user) {
    throw new ORPCError("UNAUTHORIZED");
  }

  if (!context.mediaJobs) {
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "Hosted Blender is unavailable on this deployment.",
    });
  }

  const response = await context.mediaJobs.fetch(
    new Request("https://media/scenes", {
      method: "POST",
      body: JSON.stringify({ userId: context.session.user.id, input }),
    }),
  );

  if (!response.ok) {
    throw new ORPCError("BAD_REQUEST", { message: await response.text() });
  }

  return z.json().parse(await response.json());
};

export const searchAssets = async (input: z.output<typeof blenderSearchInput>) => {
  const response = await fetch(`https://api.polyhaven.com/assets?t=${input.asset_type}`, {
    headers: { "User-Agent": "Vibedgames/1.0 (https://www.vibedgames.com)" },
    redirect: "manual",
  });

  if (!response.ok) {
    throw new ORPCError("BAD_GATEWAY", { message: "Poly Haven search unavailable." });
  }

  const rows = z
    .record(z.string(), z.object({ name: z.string(), tags: z.array(z.string()).nullish() }))
    .parse(await response.json());

  const query = input.query.trim().toLowerCase();

  return Object.entries(rows)
    .filter(([id, item]) =>
      [id, item.name, ...(item.tags ?? [])].join(" ").toLowerCase().includes(query),
    )
    .slice(0, input.limit)
    .map(([id, item]) => ({
      id,
      name: item.name,
      source: input.source,
      asset_type: input.asset_type,
      url: `https://polyhaven.com/a/${id}`,
    }));
};
