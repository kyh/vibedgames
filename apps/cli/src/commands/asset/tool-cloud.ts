import type { HostedAssetToolName } from "@repo/contract/asset/recipe-schema";
import { hostedToolProcedure } from "@repo/contract/asset/recipe-schema";

import { createClient } from "../../lib/api.ts";
import { die, landResult, shipPaths, uploadArchive } from "../../lib/cloud-run.ts";
import { followJob } from "../../lib/recipe-job.ts";

/**
 * `vg asset <tool> --where cloud`: runs the tool on Vibedgames' servers (`asset.<camelCase tool>`) with
 * the files its arguments name, then writes what it wrote back at the same paths here.
 */
export const runToolInCloud = async (tool: HostedAssetToolName, argv: readonly string[]) => {
  const client = createClient();
  const { args, inputs } = shipPaths(argv);
  const archive = await uploadArchive(client, inputs);

  const job = await followJob(
    client,
    await client.asset[hostedToolProcedure(tool)]({
      archive_url: archive ?? undefined,
      args,
      wait_seconds: 20,
    }),
  );

  if (job.status === "failed") {
    die(job.error ?? `vg asset ${tool} failed on Vibedgames.`);
  }

  await landResult(job, tool);
};
