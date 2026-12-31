import { z } from "zod";

import { adminBase, anyAdminBase, publicBase, requiresScope } from "../base.ts";
import { documented } from "../openapi.ts";
import {
  managedReference,
  referenceIdInput,
  referencesAddCaptureInput,
  referencesAddPrefabInput,
  referencesAddModelInput,
  referencesGetInput,
  referencesGetOutput,
  referencesProcessInput,
  referencesRecutInput,
  referencesSearchInput,
  referencesSearchOutput,
  referencesUpdateInput,
} from "./references-schema.ts";

/** The references library: prefabs and models to copy into a game and captures of games to study, plus how they get in. */
export const referencesContract = {
  addCapture: anyAdminBase
    .meta(requiresScope("generate"))
    .meta(
      documented({
        description:
          "Adds a screenshot or a recording to the library as a private capture. A screenshot is `ready` at once; a recording starts having its frames cut, so follow it with `references.process` until its status is `ready`. An admin then checks and publishes it under Manage at /references. Admins only. Backs `vg references add`.",
        errors: [403, 412],
        summary: "Add a reference capture",
      }),
    )
    .input(referencesAddCaptureInput)
    .output(managedReference),

  addPrefab: anyAdminBase
    .meta(requiresScope("generate"))
    .meta(
      documented({
        description:
          "Uploads a prefab to the library. A new one is private until an admin publishes it under Manage at /references. One the library already has is replaced at once, live or not, and its old files are deleted. Admins only. Backs `vg references add` when it is given a folder.",
        errors: [403, 412],
        summary: "Add a reference prefab",
      }),
    )
    .input(referencesAddPrefabInput)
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
          "Opens one reference. A prefab, which here means code rather than a Unity object, comes with its source files, controls, cost and notes: copy the files into the game and change them to fit. A model comes with its GLB to download, every animation in it by name, and how to play them. A capture comes with what to take from it, and either the screenshot or a dense sheet of the recording's key moment, every frame labelled in milliseconds, with what happens when: study it, then build your own.",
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
          "Moves a new recording along: starts the job that cuts its frames once there is room for it, waits up to `wait_seconds`, then stores the frames and drafts its text. Call it until the status is not `processing`. Admins only.",
        errors: [403, 404],
        summary: "Process a recording",
      }),
    )
    .input(referencesProcessInput)
    .output(managedReference),

  recut: adminBase
    .meta(
      documented({
        description:
          "Cuts a recording's frames again with its key moment starting somewhere else. The old frames stay up until the new ones are ready. Admin only.",
        errors: [404],
        summary: "Move a recording's key moment",
      }),
    )
    .input(referencesRecutInput)
    .output(managedReference),

  search: publicBase
    .meta(
      documented({
        description:
          "Searches the references library: prefabs (ready-made code to copy into a three.js or Phaser game, not Unity prefabs: today visual effects such as hits, explosions, portals, shields and trails), models (rigged, animated 3D characters and props to load into a game) and captures (screenshots and recordings of games whose timing, layout or weight is worth studying). Search it before building a prefab or tuning how something feels. Returns each match's id for references get.",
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
