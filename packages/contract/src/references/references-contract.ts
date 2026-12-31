import { z } from "zod";

import { adminBase, anyAdminBase, publicBase, requiresScope } from "../base.ts";
import { documented } from "../openapi.ts";
import {
  managedReference,
  referenceIdInput,
  referencesAddClipInput,
  referencesAddEffectInput,
  referencesAddModelInput,
  referencesGetInput,
  referencesGetOutput,
  referencesProcessInput,
  referencesRecutInput,
  referencesSearchInput,
  referencesSearchOutput,
  referencesUpdateInput,
} from "./references-schema.ts";

/** The references library: effects and models to copy into a game and clips of games to study, plus how they get in. */
export const referencesContract = {
  addClip: anyAdminBase
    .meta(requiresScope("generate"))
    .meta(
      documented({
        description:
          "Adds a recording to the library as a private clip and starts cutting its frames. Follow with `references.process` until its status is `ready`; an admin then checks and publishes it under Manage at /references. Admins only. Backs `vg references add`.",
        errors: [403, 412],
        summary: "Add a reference clip",
      }),
    )
    .input(referencesAddClipInput)
    .output(managedReference),

  addEffect: anyAdminBase
    .meta(requiresScope("generate"))
    .meta(
      documented({
        description:
          "Uploads an effect to the library. A new one is private until an admin publishes it under Manage at /references. One the library already has is replaced at once, live or not, and its old files are deleted. Admins only. Backs `vg references add` when it is given a folder.",
        errors: [403, 412],
        summary: "Add a reference effect",
      }),
    )
    .input(referencesAddEffectInput)
    .output(managedReference),

  addModel: anyAdminBase
    .meta(requiresScope("generate"))
    .meta(
      documented({
        description:
          "Uploads a 3D model to the library, once its GLB is up through `generate.upload`. Its animations, triangles and size are read from the file. A new one is private until an admin publishes it under Manage at /references. One the library already has is replaced at once, live or not, and its old files are deleted. Admins only. Backs `vg references add` when it is given a folder with a model.json.",
        errors: [403, 412],
        summary: "Add a reference model",
      }),
    )
    .input(referencesAddModelInput)
    .output(managedReference),

  delete: adminBase
    .meta(
      documented({
        description: "Deletes a reference and its files. Admin only.",
        errors: [404],
        summary: "Delete a reference",
      }),
    )
    .input(referenceIdInput)
    .output(z.object({ success: z.literal(true) })),

  get: publicBase
    .meta(
      documented({
        description:
          "Opens one reference. An effect comes with its source files, controls, cost and notes: copy the files into the game and change them to fit. A model comes with its GLB to download, every animation in it by name, and how to play them. A clip comes with a dense sheet of its key moment, every frame labelled in milliseconds, what happens when, and what to take from it: study it, then build your own.",
        errors: [404],
        summary: "Open a reference",
      }),
    )
    .input(referencesGetInput)
    .output(referencesGetOutput),

  list: adminBase
    .meta(
      documented({
        description: "Lists every reference, newest first, private ones included. Admin only.",
        summary: "List references",
      }),
    )
    .output(z.object({ references: z.array(managedReference) })),

  process: anyAdminBase
    .meta(requiresScope("generate"))
    .meta(
      documented({
        description:
          "Moves a new clip along: starts the job that cuts its frames once there is room for it, waits up to `wait_seconds`, then stores the frames and drafts its text. Call it until the status is not `processing`. Admins only.",
        errors: [403, 404],
        summary: "Process a reference clip",
      }),
    )
    .input(referencesProcessInput)
    .output(managedReference),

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
    .output(managedReference),

  search: publicBase
    .meta(
      documented({
        description:
          "Searches the references library: effects (finished code for hits, explosions, portals, shields, trails and more, to copy into a three.js or Phaser game), models (rigged, animated 3D characters and props to load into a game) and clips (recordings of games whose timing, layout or weight is worth studying). Search it before building an effect or tuning how something feels. Returns each match's id for references get.",
        summary: "Search references",
      }),
    )
    .input(referencesSearchInput)
    .output(referencesSearchOutput),

  update: adminBase
    .meta(
      documented({
        description: "Edits a reference's text, and publishes or hides it. Admin only.",
        errors: [400, 404, 412],
        summary: "Edit or publish a reference",
      }),
    )
    .input(referencesUpdateInput)
    .output(managedReference),
};
