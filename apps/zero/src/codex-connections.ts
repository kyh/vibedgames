import { execFileSync } from "node:child_process";

import { asJsonArray, asJsonObject, asString, parseJson } from "./json.ts";

const WITHOUT_FEATURES = ["apps", "plugins", "computer_use", "memories"].flatMap((name) => [
  "--disable",
  name,
]);

/**
 * The `codex exec` options that keep a session away from what the user connected to their own Codex:
 * apps such as Gmail, plugins, control of the desktop, and MCP servers from `config.toml`. Zero's
 * agents run without approval prompts, so nothing would ask before they used one. Codex's own
 * memories are off too, so the user's other work stays out and one game's ideas don't reach the
 * next. The servers are listed with the features already off, because Codex refuses to start when
 * told to turn off a server that only a plugin provides. Throws if Codex cannot list them.
 */
export const withoutConnections = (bin: string, cwd: string) => {
  const servers =
    asJsonArray(
      parseJson(
        execFileSync(bin, [...WITHOUT_FEATURES, "mcp", "list", "--json"], {
          cwd,
          encoding: "utf-8",
          stdio: ["ignore", "pipe", "pipe"],
        }),
      ),
    ) ?? [];

  return [
    ...WITHOUT_FEATURES,
    ...servers.flatMap((server) => {
      const name = asString(asJsonObject(server)?.name);

      return name === undefined ? [] : ["-c", `mcp_servers.${name}.enabled=false`];
    }),
  ];
};
