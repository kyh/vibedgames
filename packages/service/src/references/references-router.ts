import { ORPCError } from "@orpc/server";

import { os, rejectApiKey, requireAdmin, requireSession } from "../orpc.ts";
import { addClip, advanceClip, recutClip } from "./reference-clips.ts";
import { addEffect, readCode } from "./reference-effects.ts";
import { addModel } from "./reference-models.ts";
import { searchLibrary } from "./reference-search.ts";
import {
  findPublicReference,
  publicNames,
  removeReference,
  updateReference,
} from "./reference-store.ts";
import { managedReferenceView, referenceDetail } from "./reference-view.ts";

const authed = os.references.use(requireSession);
const contributor = authed.use(requireAdmin);
const admin = authed.use(rejectApiKey).use(requireAdmin);

const COPY_EFFECT =
  "Copy the files into the game and import from there. Look at the sheet first, then set the colour, size and timing to the game's own look rather than shipping the defaults. Warm it during loading, and check it in the game at the real camera distance.";

const LOAD_MODEL =
  "Download `model_url` into the game's public folder and load it as `usage` shows; look at the sheet first. Clone it for each character with SkeletonUtils, and play an animation by its name in `animations`. Its materials are plain: colour them to the game's own look.";

const STUDY_CLIP =
  "Look at the moment sheet and read the timing off its labels. Take the timing, spacing and weight; do not copy the game's art, characters or names. Then compare your own frames with it at the same millisecond steps.";

const searchGuidance = (found: number, input: { query: string }) =>
  found === 0
    ? `Nothing matches${input.query === "" ? "" : ` "${input.query}"`}. Try other words or a tag from \`tags\`; if the library has none, build it yourself from the vfx or game-feel skill.`
    : "Open the closest ones with references get before building. A clip shows what good looks like; an effect is code to start from; a model is a file to load. Set `engine` to `three` or `phaser` to leave out effects your game cannot use.";

export const referencesRouter = {
  addClip: contributor.addClip.handler(async ({ context, input }) =>
    managedReferenceView(context, await addClip(context, input, context.session.user.id)),
  ),

  addEffect: contributor.addEffect.handler(async ({ context, input }) =>
    managedReferenceView(context, await addEffect(context, input, context.session.user.id)),
  ),

  addModel: contributor.addModel.handler(async ({ context, input }) =>
    managedReferenceView(context, await addModel(context, input, context.session.user.id)),
  ),

  delete: admin.delete.handler(async ({ context, input }) => {
    await removeReference(context, input.id);

    return { success: true as const };
  }),

  get: os.references.get.handler(async ({ context, input }) => {
    const row = await findPublicReference(context, input.id);
    const detail = row === undefined ? null : referenceDetail(context, row);

    if (row === undefined || detail === null) {
      throw new ORPCError("NOT_FOUND", {
        message: `No reference "${input.id}". References search lists the ids.`,
      });
    }

    switch (detail.kind) {
      case "effect": {
        return { ...detail, files: await readCode(context, row), guidance: COPY_EFFECT };
      }

      case "model": {
        return { ...detail, guidance: LOAD_MODEL };
      }

      default: {
        const effects = await publicNames(context, detail.effects);

        return { ...detail, effects, guidance: STUDY_CLIP };
      }
    }
  }),

  list: admin.list.handler(async ({ context }) => {
    const rows = await context.db.query.reference.findMany({ orderBy: { createdAt: "desc" } });

    return { references: rows.map((row) => managedReferenceView(context, row)) };
  }),

  process: contributor.process.handler(async ({ context, input }) =>
    managedReferenceView(context, await advanceClip(context, input.id, input.wait_seconds)),
  ),

  recut: admin.recut.handler(async ({ context, input }) => {
    const moved = { id: input.id, momentSeconds: input.moment_seconds };

    return managedReferenceView(context, await recutClip(context, moved, context.session.user.id));
  }),

  search: os.references.search.handler(async ({ context, input }) => {
    const { found, tags } = await searchLibrary(context, input);

    return {
      guidance: searchGuidance(found.length, input),
      references: found.slice(0, input.limit),
      tags,
      total: found.length,
    };
  }),

  update: admin.update.handler(async ({ context, input }) =>
    managedReferenceView(context, await updateReference(context, input)),
  ),
};
