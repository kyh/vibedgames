import { execFileSync } from "node:child_process";

import { asJsonArray, asJsonObject, asString, parseJson } from "./json.ts";

const PERSONAL_FEATURES = ["apps", "plugins", "computer_use"];

/**
 * The `codex exec` options that keep a session away from what the user connected to their own Codex:
 * apps such as Gmail, plugins, control of the desktop, and MCP servers from `config.toml`. Zero's
 * agents run without approval prompts, so nothing would ask before they used one. Throws if Codex
 * cannot list its MCP servers.
 */
export const withoutConnections = (bin: string, cwd: string) => {
  const servers =
    asJsonArray(
      parseJson(
        execFileSync(bin, ["mcp", "list", "--json"], {
          cwd,
          encoding: "utf-8",
          stdio: ["ignore", "pipe", "pipe"],
        }),
      ),
    ) ?? [];

  return [
    ...PERSONAL_FEATURES.flatMap((feature) => ["--disable", feature]),
    ...servers.flatMap((server) => {
      const name = asString(asJsonObject(server)?.name);

      return name === undefined ? [] : ["-c", `mcp_servers.${name}.enabled=false`];
    }),
  ];
};
