import type { HOSTED_ASSET_TOOLS } from "@repo/contract/asset/recipe-schema";

import { createClient } from "../../lib/api.ts";
import { die, landResult, shipPaths, uploadArchive } from "../../lib/cloud-run.ts";
import { followJob } from "../../lib/recipe-job.ts";

type HostedTool = (typeof HOSTED_ASSET_TOOLS)[number];

/**
 * `vg asset <tool> --where cloud`: runs the tool on vibedgames' servers (the `tool` recipe) with
 * the files its arguments name, then writes what it wrote back at the same paths here.
 */
export const runToolInCloud = async (tool: HostedTool, argv: readonly string[]) => {
  const client = createClient();
  const { args, inputs } = shipPaths(argv);
  const archive = await uploadArchive(client, inputs);

  const job = await followJob(
    client,
    await client.asset.tool({ archive_url: archive ?? undefined, args, tool, wait_seconds: 20 }),
  );

  if (job.status === "failed") {
    die(job.error ?? `vg asset ${tool} failed on vibedgames.`);
  }

  await landResult(job, tool);
};
