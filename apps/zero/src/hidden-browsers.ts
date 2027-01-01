import { mkdirSync, writeFileSync } from "node:fs";

import { inheritedEnv } from "./env.ts";
import { path } from "./node-path.ts";

const FILE = "hidden-browsers.cjs";

const FLAGS = ["--headless=new", "--mute-audio"];

const IDLE_MS = 15 * 60_000;

const HOOK = `"use strict";
const childProcess = require("node:child_process");
const { syncBuiltinESMExports } = require("node:module");

const BROWSER =
  /(?:^|[\\\\/])(?:google[ -]chrome[^\\\\/]*|chrome|chromium[^\\\\/]*|msedge|microsoft[ -]edge[^\\\\/]*|brave[^\\\\/]*)(?:\\.exe)?$/i;

const hide = (args) => [
  ...${JSON.stringify(FLAGS)}.filter(
    (flag) => !args.some((arg) => String(arg).split("=")[0] === flag.split("=")[0]),
  ),
  ...args,
];

for (const name of ["spawn", "spawnSync", "execFile", "execFileSync"]) {
  const original = childProcess[name];
  const hidden = function (file, args, ...rest) {
    if (!BROWSER.test(String(file))) return original.call(this, file, args, ...rest);
    return Array.isArray(args)
      ? original.call(this, file, hide(args), ...rest)
      : original.call(this, file, hide([]), ...(args === undefined ? [] : [args]), ...rest);
  };
  childProcess[name] = Object.defineProperties(hidden, Object.getOwnPropertyDescriptors(original));
}

syncBuiltinESMExports();
`;

/**
 * The environment that keeps every browser an agent starts hidden and silent: somebody is using
 * this computer. Agents write their own test scripts and some ask for a window, so asking them not
 * to is not enough. Node scripts get a hook that adds the flags when they start Chrome, and
 * `vg playtest` gets them from its own setting, with a time after which an unused browser closes
 * itself: nobody would see one that a stopped agent left behind. Hidden Chrome still draws on the graphics card.
 * `dir` is the game's `.vgzero/`, where the hook is written.
 */
export const hiddenBrowsers = (dir: string) => {
  const file = path.join(dir, "bin", FILE);
  const env = inheritedEnv();

  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, HOOK);

  return {
    AGENT_BROWSER_ARGS: [env.AGENT_BROWSER_ARGS, ...FLAGS].filter(Boolean).join(","),
    AGENT_BROWSER_IDLE_TIMEOUT_MS: env.AGENT_BROWSER_IDLE_TIMEOUT_MS ?? String(IDLE_MS),
    BROWSER: "none",
    NODE_OPTIONS: [env.NODE_OPTIONS, `--require ${JSON.stringify(file)}`].filter(Boolean).join(" "),
  };
};
