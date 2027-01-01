import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";

import { codexHome } from "./env.ts";
import { asJsonArray, asJsonObject, asString, parseJson } from "./json.ts";
import { path } from "./node-path.ts";

const disable = (name: string) => ["--disable", name];

const WITHOUT_FEATURES = ["plugins", "computer_use", "memories"].flatMap(disable);

const VIDEO_APP = "connector_openai_video_tool";

const APP_TABLE = /^\s*\[\s*apps\s*\.\s*(?<quote>["']?)(?<id>[\w-]+)\k<quote>\s*[.\]]/u;

const APP_SETTING = /^\s*\[*\s*(?:profiles\s*\..*\.\s*)?["']?apps["']?\s*(?:\.|\]|=\s*\{)/u;

/**
 * The options that leave only Codex's video tool of all apps, given the user's `config.toml`. An
 * app that file turns on by name stays on whatever the default says, so each one is turned off by
 * name too. If the file sets apps in a way this can't read, all apps go, the video tool included,
 * and the same goes for a file that can't be read, which is null.
 */
export const onlyVideoApp = (config: string | null) => {
  if (config === null) {
    return disable("apps");
  }

  const settings = config.split("\n").filter((line) => APP_SETTING.test(line));
  const named = settings.flatMap((line) => APP_TABLE.exec(line)?.groups?.id ?? []);

  if (named.length < settings.length) {
    return disable("apps");
  }

  const others = [...new Set(["_default", ...named])].filter((id) => id !== VIDEO_APP);

  return [
    ...others.map((id) => `apps.${id}.enabled=false`),
    `apps.${VIDEO_APP}.enabled=true`,
  ].flatMap((setting) => ["-c", setting]);
};

const userConfig = () => {
  const file = path.join(codexHome() ?? path.join(homedir(), ".codex"), "config.toml");

  try {
    return existsSync(file) ? readFileSync(file, "utf-8") : "";
  } catch {
    return null;
  }
};

/**
 * The `codex exec` options that keep a session away from what the user connected to their own Codex:
 * apps such as Gmail, plugins, control of the desktop, and MCP servers from `config.toml`. The one
 * app that stays is the tool Codex watches video with, where the user's plan has it. Zero's agents run without approval prompts, so nothing would ask before they used one. Codex's own
 * memories are off too, so the user's other work stays out and one game's ideas don't reach the
 * next. The servers are listed with the features already off, because Codex refuses to start when
 * told to turn off a server that only a plugin provides. Throws if Codex cannot list them.
 */
export const withoutConnections = (bin: string, cwd: string) => {
  const without = [...onlyVideoApp(userConfig()), ...WITHOUT_FEATURES];

  const servers =
    asJsonArray(
      parseJson(
        execFileSync(bin, [...without, "mcp", "list", "--json"], {
          cwd,
          encoding: "utf-8",
          stdio: ["ignore", "pipe", "pipe"],
        }),
      ),
    ) ?? [];

  return [
    ...without,
    ...servers.flatMap((server) => {
      const name = asString(asJsonObject(server)?.name);

      return name === undefined ? [] : ["-c", `mcp_servers.${name}.enabled=false`];
    }),
  ];
};
