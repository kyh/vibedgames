import { defineCommand } from "citty";
import { consola } from "consola";

import { authErrorCode, createClient } from "../lib/api.ts";
import { getToken } from "../lib/config.ts";
import { outputArgs, writeStructured } from "../lib/output.ts";
import { assertKnownFlags } from "../lib/strict-args.ts";

const whoamiArgs = { ...outputArgs } as const;

export const whoamiCommand = defineCommand({
  args: whoamiArgs,
  meta: {
    description: "Show the signed-in account. Same as the whoami MCP tool.",
    name: "whoami",
  },
  run: async ({ args, rawArgs }) => {
    assertKnownFlags(rawArgs, whoamiArgs);

    const token = getToken();

    if (token === null || token === "") {
      consola.warn("Not logged in. Run `vg login` to authenticate.");
      process.exit(1);
    }

    const client = createClient();

    try {
      const user = await client.auth.me();

      if (writeStructured({ email: user.email, id: user.id, name: user.name }, args)) {
        return;
      }

      consola.log(
        user.email !== null && user.email !== "" ? `${user.name} (${user.email})` : user.name,
      );
    } catch (error) {
      const code = authErrorCode(error);

      if (code === "UNAUTHORIZED" || code === "FORBIDDEN") {
        consola.warn("Not authenticated. Run `vg login`, or check your VG_TOKEN / API key.");
      } else {
        consola.error(
          `Failed to fetch current user: ${error instanceof Error ? error.message : String(error)}`,
        );
      }

      process.exit(1);
    }
  },
});
