import { REFERENCE_META } from "@repo/contract/references/references-schema";
import { ORPCError } from "@orpc/server";

import { os, rejectApiKey, requireAdmin, requireSession } from "../orpc.ts";
import { openArchive } from "./reference-archive.ts";
import { addCapture, advanceRecording, recutRecording } from "./reference-captures.ts";
import { addPrefab, readCode } from "./reference-prefabs.ts";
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

const COPY_PREFAB =
  "Copy the files into the game and import from there. Look at the sheet first, then set the colour, size and timing to the game's own look rather than shipping the defaults. Warm it during loading, and check it in the game at the real camera distance.";

const LOAD_MODEL =
  "Download `model_url` into the game's public folder and load it as `usage` shows; look at the sheet first. Clone it for each character with SkeletonUtils, and play an animation by its name in `animations`. Its materials are plain: colour them to the game's own look.";

const STUDY_SCREENSHOT =
  "Look at `image_url`. Take the composition, light, colour and how it stays readable; do not copy the game's art, characters or names. Then put a frame of your own beside it.";

const STUDY_RECORDING =
  "Look at the moment sheet and read the timing off its labels. Take the timing, spacing and weight; do not copy the game's art, characters or names. Then compare your own frames with it at the same millisecond steps.";

const searchGuidance = (found: number, input: { query: string }) =>
  found === 0
    ? `Nothing matches${input.query === "" ? "" : ` "${input.query}"`}. Try other words or a tag from \`tags\`; if the library has none, build it yourself from the vfx or game-feel skill.`
    : "Open the closest ones with references get before building. A capture shows what good looks like; a prefab is source code to start from; a model is a file to load. Set `engine` to `three` or `phaser` to leave out prefabs your game cannot use.";

export const referencesRouter = {
  add: contributor.add.handler(async ({ context, input }) => {
    const { archive_url: archiveUrl, ...capture } = input;
    const { id: createdBy } = context.session.user;

    if (archiveUrl === undefined) {
      return managedReferenceView(context, await addCapture(context, capture, createdBy));
    }

    const archive = await openArchive(context, archiveUrl);
    const add = archive.meta === REFERENCE_META.model ? addModel : addPrefab;

    return managedReferenceView(context, await add(context, archive, createdBy));
  }),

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
      case "prefab": {
        return { ...detail, files: await readCode(context, row), guidance: COPY_PREFAB };
      }

      case "model": {
        return { ...detail, guidance: LOAD_MODEL };
      }

      default: {
        const prefabs = await publicNames(context, detail.prefabs);

        const guidance = detail.recording === null ? STUDY_SCREENSHOT : STUDY_RECORDING;

        return { ...detail, guidance, prefabs };
      }
    }
  }),

  list: contributor.list.handler(async ({ context }) => {
    const rows = await context.db.query.reference.findMany({ orderBy: { createdAt: "desc" } });

    return { references: rows.map((row) => managedReferenceView(context, row)) };
  }),

  process: contributor.process.handler(async ({ context, input }) =>
    managedReferenceView(context, await advanceRecording(context, input.id, input.wait_seconds)),
  ),

  recut: admin.recut.handler(async ({ context, input }) => {
    const moved = { id: input.id, momentSeconds: input.moment_seconds };

    return managedReferenceView(
      context,
      await recutRecording(context, moved, context.session.user.id),
    );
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

  update: contributor.update.handler(async ({ context, input }) =>
    managedReferenceView(context, await updateReference(context, input)),
  ),
};
