import { parseArgs } from "node:util";

import { runInOrder } from "@repo/contract/run-in-order";

import { createClient } from "../src/lib/api.ts";

const USAGE = `Usage: node apps/cli/scripts/publish-reference.ts [--private] [<id...>]

  Publishes references: every agent's search finds them, and the site shows them.
  Without an id it lists the ones still private.

  <id>        as \`node apps/cli/scripts/add-reference.ts\` prints it
  --private   hides them again instead

  Signs in as \`vg\` does: an admin's \`vg login\`, or VG_TOKEN with an admin's API key.`;

const stop = (message: string) => {
  console.error(message);
  process.exitCode = 1;
};

type Client = ReturnType<typeof createClient>;

const listPrivate = async (client: Client) => {
  const { references } = await client.references.list();
  const drafts = references.filter(({ visibility }) => visibility === "private");

  for (const { id, kind, name, status } of drafts) {
    console.log(`${id}  ${name} (${kind}, ${status})`);
  }

  console.error(`${drafts.length} of ${references.length} references are private`);
};

const setVisibility = async (client: Client, ids: string[], visibility: "private" | "public") => {
  await runInOrder(ids, async (given) => {
    try {
      const updated = await client.references.update({ id: given, visibility });

      console.log(`${updated.id}  ${updated.name} (${updated.visibility})`);
    } catch (error) {
      stop(`${given}: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
};

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    help: { default: false, type: "boolean" },
    private: { default: false, type: "boolean" },
  },
});

if (values.help || (values.private && positionals.length === 0)) {
  console.error(USAGE);
  process.exitCode = values.help ? 0 : 1;
} else {
  try {
    const client = createClient();

    await (positionals.length === 0
      ? listPrivate(client)
      : setVisibility(client, positionals, values.private ? "private" : "public"));
  } catch (error) {
    stop(error instanceof Error ? error.message : String(error));
  }
}
