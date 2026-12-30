import type { referencesUpdateInput } from "@repo/contract/references/references-schema";
import { reference } from "@repo/db/drizzle-schema";
import { ORPCError } from "@orpc/server";
import { and, eq, ne } from "drizzle-orm";
import type { z } from "zod";

import type { ORPCContext } from "../orpc.ts";
import { deletePrefix } from "../storage/signed-urls.ts";
import { bucketOf } from "./library-storage.ts";
import { referencePrefix } from "./reference-media.ts";
import type { ReferenceRow } from "./reference-view.ts";

const notFound = (id: string) => new ORPCError("NOT_FOUND", { message: `No reference "${id}".` });

export const findReference = async (context: ORPCContext, id: string) => {
  const row = await context.db.query.reference.findFirst({ where: { id } });

  if (!row) {
    throw notFound(id);
  }

  return row;
};

/** The public reference agents know by this id: an effect's slug or a clip's own id. */
export const findPublicReference = async (context: ORPCContext, id: string) =>
  await context.db.query.reference.findFirst({
    where: { OR: [{ slug: id }, { id }], visibility: "public" },
  });

const checkUpdate = (row: ReferenceRow, input: z.infer<typeof referencesUpdateInput>) => {
  const { effects, game, take } = input;

  if (row.kind === "effect" && [effects, game, take].some((value) => value !== undefined)) {
    throw new ORPCError("BAD_REQUEST", { message: "Only a clip has effects, a game or a take." });
  }

  const isUnfinished = row.kind === "clip" && row.cut === null;

  if (input.visibility === "public" && (isUnfinished || (input.name ?? row.name) === "")) {
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "A clip needs its frames and a name before it is published.",
    });
  }
};

/** Edits a reference. Making an effect's version public hides the one it replaces, in one step. */
export const updateReference = async (
  context: ORPCContext,
  input: z.infer<typeof referencesUpdateInput>,
) => {
  const { id, ...values } = input;
  const row = await findReference(context, id);
  checkUpdate(row, input);
  const isPublishing = values.visibility === "public" && row.visibility === "private";

  const change = context.db
    .update(reference)
    .set(isPublishing ? { ...values, publishedAt: new Date() } : values)
    .where(eq(reference.id, id));

  const hideReplaced = context.db
    .update(reference)
    .set({ visibility: "private" })
    .where(
      and(
        eq(reference.slug, row.slug ?? ""),
        eq(reference.visibility, "public"),
        ne(reference.id, id),
      ),
    );

  await (isPublishing ? context.db.batch([hideReplaced, change]) : change);

  return await findReference(context, id);
};

/** Deletes a reference's row, then its files, so a public one never points at files that are gone. */
export const removeReference = async (context: ORPCContext, id: string) => {
  const r2 = bucketOf(context);

  const [removed] = await context.db
    .delete(reference)
    .where(eq(reference.id, id))
    .returning({ id: reference.id });

  if (!removed) {
    throw notFound(id);
  }

  await deletePrefix({ prefix: referencePrefix(id), r2 });
};
