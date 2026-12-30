import { z } from "zod";

import { adminBase, anyAdminBase, publicBase, requiresScope } from "../base.ts";
import { documented } from "../openapi.ts";
import {
  clipIdInput,
  effectVersionInput,
  managedClip,
  managedEffect,
  referencesAddEffectInput,
  referencesAddInput,
  referencesGetInput,
  referencesGetOutput,
  referencesProcessInput,
  referencesPublishEffectInput,
  referencesRecutInput,
  referencesSearchInput,
  referencesSearchOutput,
  referencesUpdateInput,
} from "./references-schema.ts";

/** The references library: effects to copy into a game and clips of games to study, plus how both get in. */
export const referencesContract = {
  add: anyAdminBase
    .meta(requiresScope("generate"))
    .meta(
      documented({
        description:
          "Adds a recording to the library as an unpublished clip and starts cutting its frames. Follow with `references.process` until its state is `ready`; an admin then checks and publishes it under Manage at /references. Admins only. Backs `vg references add`.",
        errors: [403, 412],
        summary: "Add a reference clip",
      }),
    )
    .input(referencesAddInput)
    .output(managedClip),

  addEffect: anyAdminBase
    .meta(requiresScope("generate"))
    .meta(
      documented({
        description:
          "Adds an effect to the library as a draft, replacing an earlier draft of it; a live version stays up until an admin publishes this one under Manage at /references. Admins only. Backs `vg references add` when it is given a folder.",
        errors: [403, 412],
        summary: "Add a reference effect",
      }),
    )
    .input(referencesAddEffectInput)
    .output(managedEffect),

  delete: adminBase
    .meta(
      documented({
        description: "Deletes a clip and its files. Admin only.",
        errors: [404],
        summary: "Delete a reference clip",
      }),
    )
    .input(clipIdInput)
    .output(z.object({ success: z.literal(true) })),

  deleteEffect: adminBase
    .meta(
      documented({
        description: "Deletes one version of an effect and its files. Admin only.",
        errors: [404],
        summary: "Delete a version of a reference effect",
      }),
    )
    .input(effectVersionInput)
    .output(z.object({ success: z.literal(true) })),

  get: publicBase
    .meta(
      documented({
        description:
          "Opens one reference. An effect comes with its source files, controls, cost and notes: copy the files into the game and change them to fit. A clip comes with a dense sheet of its key moment, every frame labelled in milliseconds, what happens when, and what to take from it: study it, then build your own.",
        errors: [404],
        summary: "Open a reference",
      }),
    )
    .input(referencesGetInput)
    .output(referencesGetOutput),

  list: adminBase
    .meta(
      documented({
        description:
          "Lists every clip and every version of each effect, newest first, with its state. Admin only.",
        summary: "List references",
      }),
    )
    .output(z.object({ clips: z.array(managedClip), effects: z.array(managedEffect) })),

  process: anyAdminBase
    .meta(requiresScope("generate"))
    .meta(
      documented({
        description:
          "Moves a new clip along: starts the job that cuts its frames once there is room for it, waits up to `wait_seconds`, then stores the frames and drafts its text. Call it until the state is not `processing`. Admins only.",
        errors: [403, 404],
        summary: "Process a reference clip",
      }),
    )
    .input(referencesProcessInput)
    .output(managedClip),

  publishEffect: adminBase
    .meta(
      documented({
        description:
          "Publishes one version of an effect in place of the live one, which is kept as an old version, or hides it. Admin only.",
        errors: [404],
        summary: "Publish a reference effect",
      }),
    )
    .input(referencesPublishEffectInput)
    .output(managedEffect),

  recut: adminBase
    .meta(
      documented({
        description:
          "Cuts a clip's frames again with its key moment starting somewhere else. The old frames stay up until the new ones are ready. Admin only.",
        errors: [404],
        summary: "Move a clip's key moment",
      }),
    )
    .input(referencesRecutInput)
    .output(managedClip),

  search: publicBase
    .meta(
      documented({
        description:
          "Searches the references library: effects (finished code for hits, explosions, portals, shields, trails and more, to copy into a three.js or Phaser game) and clips (recordings of games whose timing, layout or weight is worth studying). Search it before building an effect or tuning how something feels. Returns each match's id for references get.",
        summary: "Search references",
      }),
    )
    .input(referencesSearchInput)
    .output(referencesSearchOutput),

  update: adminBase
    .meta(
      documented({
        description: "Edits a clip's text, and publishes or hides it. Admin only.",
        errors: [404, 412],
        summary: "Edit or publish a reference clip",
      }),
    )
    .input(referencesUpdateInput)
    .output(managedClip),
};
