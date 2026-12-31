import type { referencesUpdateInput } from "@repo/contract/references/references-schema";
import { reference } from "@repo/db/drizzle-schema";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import type { z } from "zod";

import type { ORPCContext } from "../orpc.ts";
import { deletePrefix } from "../storage/signed-urls.ts";
import { storageOf } from "../storage/stored-files.ts";
import { referencePrefix } from "./reference-media.ts";
import type { ReferenceRow } from "./reference-view.ts";
import { syncSearch } from "./search-entries.ts";

const notFound = (id: string) => new ORPCError("NOT_FOUND", { message: `No reference "${id}".` });

export const findReference = async (context: ORPCContext, id: string) => {
  const row = await context.db.query.reference.findFirst({ where: { id } });

  if (!row) {
    throw notFound(id);
  }

  return row;
};

/** A reference as anyone may open it, or nothing while it is private. */
export const findPublicReference = async (context: ORPCContext, id: string) =>
  await context.db.query.reference.findFirst({ where: { id, visibility: "public" } });

/** The public ones of these references, by name. */
export const publicNames = async (context: ORPCContext, ids: string[]) =>
  await context.db.query.reference.findMany({
    columns: { id: true, name: true },
    where: { id: { in: ids }, visibility: "public" },
  });

const checkUpdate = (
  row: ReferenceRow,
  input: Omit<z.infer<typeof referencesUpdateInput>, "id">,
) => {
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

/** Edits a reference, or changes who sees it. */
export const updateReference = async (
  context: ORPCContext,
  { id, ...values }: z.infer<typeof referencesUpdateInput>,
) => {
  checkUpdate(await findReference(context, id), values);
  await context.db.update(reference).set(values).where(eq(reference.id, id));
  await syncSearch(context);

  return await findReference(context, id);
};

/** Deletes a reference's row, then its files, so a public one never points at files that are gone. */
export const removeReference = async (context: ORPCContext, id: string) => {
  const r2 = storageOf(context);

  const [removed] = await context.db
    .delete(reference)
    .where(eq(reference.id, id))
    .returning({ id: reference.id });

  if (!removed) {
    throw notFound(id);
  }

  await deletePrefix({ prefix: referencePrefix(id), r2 });
};
