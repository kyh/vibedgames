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
  const { credit, game, prefabs, take } = input;

  if (
    row.kind !== "capture" &&
    [credit, game, prefabs, take].some((value) => value !== undefined)
  ) {
    throw new ORPCError("BAD_REQUEST", {
      message: "Only a capture's credit, game, prefabs and take can be edited.",
    });
  }

  const isUnfinished = row.kind === "capture" && row.bundle === null;

  if (input.visibility === "public" && (isUnfinished || (input.name ?? row.name) === "")) {
    throw new ORPCError("PRECONDITION_FAILED", {
      message: "A capture needs a name, and a recording its frames, before it is published.",
    });
  }
};

const withCredit = (
  { details }: ReferenceRow,
  credit: z.infer<typeof referencesUpdateInput>["credit"],
) =>
  credit === undefined || details === null || !("screenshot" in details)
    ? {}
    : { details: { ...details, credit } };

/** Edits a reference, or changes who sees it. */
export const updateReference = async (
  context: ORPCContext,
  { credit, id, ...values }: z.infer<typeof referencesUpdateInput>,
) => {
  const row = await findReference(context, id);
  checkUpdate(row, { credit, ...values });

  await context.db
    .update(reference)
    .set({ ...values, ...withCredit(row, credit) })
    .where(eq(reference.id, id));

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
