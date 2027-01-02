import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";

import { contentTypeForPath } from "@repo/contract/games/content-types";
import { parseJson } from "@repo/contract/json";
import { captureDetails } from "@repo/contract/references/references-schema";
import { repeatWhile, runInOrder } from "@repo/contract/run-in-order";
import { create as createTar } from "tar";
import { z } from "zod";

import { createClient } from "../apps/cli/src/lib/api.ts";
import { uploadFile } from "../apps/cli/src/lib/media-upload.ts";
import { isFolder, referenceFiles } from "./reference-folder.ts";

const USAGE = `Usage: node scripts/add-reference.ts [--details '<json>'] <path...>

  Adds to the references library, in private: \`node scripts/publish-reference.ts <id>\` shows them.
  A prefab or a model the library already has is replaced at once, live or not.

  <path>      a screenshot (PNG, JPEG or WebP, up to 5 MB), a recording of one
              moment (60 fps, up to 60 seconds and 100 MB, with the HUD on), or a
              folder named after its id with sheet.jpg, preview.mp4 and either
              prefab.json and <id>.ts, or model.json and model.glb
  --details   what is known about the screenshots and recordings, such as
              '{"game": "Hades", "moment_seconds": 1.5}'; the site drafts the rest

  Signs in as \`vg\` does: an admin's \`vg login\`, or VG_TOKEN with an admin's API key.`;

const POLL_MS = 3000;

const stop = (message: string) => {
  console.error(message);
  process.exitCode = 1;
};

type Client = ReturnType<typeof createClient>;

type Details = z.infer<typeof captureDetails>;

const upload = async (client: Client, file: string, contentType = contentTypeForPath(file)) =>
  await uploadFile(client, { contentType, filename: path.basename(file), path: file });

const addFolder = async (client: Client, folder: string) => {
  const { files, library } = referenceFiles(folder);
  const dir = mkdtempSync(path.join(tmpdir(), "reference-"));
  const archive = path.join(dir, "files.tgz");

  try {
    await createTar({ cwd: library, file: archive, gzip: true, portable: true }, files);

    return await client.references.add({
      archive_url: await upload(client, archive, "application/gzip"),
    });
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
};

const addCapture = async (client: Client, file: string, details: Details) => {
  const url = await upload(client, file);
  const isImage = contentTypeForPath(file).startsWith("image/");

  let capture = await client.references.add({
    ...details,
    ...(isImage ? { image_url: url } : { video_url: url }),
  });

  await repeatWhile(async () => {
    if (capture.status !== "processing") {
      return false;
    }

    capture = await client.references.process({ id: capture.id, wait_seconds: 20 });

    if (capture.status === "processing") {
      await sleep(POLL_MS);
    }

    return true;
  });

  if (capture.status === "failed") {
    throw new Error(`${capture.id}: ${capture.error ?? "its frames could not be cut"}`);
  }

  return capture;
};

const addAll = async (paths: string[], details: Details) => {
  const client = createClient();

  await runInOrder(paths, async (given) => {
    try {
      const { id, name, visibility } = isFolder(given)
        ? await addFolder(client, given)
        : await addCapture(client, given, details);

      console.log(`${id}  ${name} (${visibility})`);
    } catch (error) {
      stop(`${given}: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
};

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { details: { default: "{}", type: "string" } },
});

const details = captureDetails.strict().safeParse(parseJson(values.details));

if (positionals.length === 0) {
  stop(USAGE);
} else if (details.success) {
  await addAll(positionals, details.data);
} else {
  stop(`--details:\n${z.prettifyError(details.error)}`);
}
