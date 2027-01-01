import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { PARTS_LIBRARY } from "@repo/recipes";
import { defineCommand } from "citty";
import { consola } from "consola";

import { assertKnownFlags } from "../lib/strict-args.ts";

const args = {
  out: {
    type: "string",
    default: "parts.py",
    description: "Where to write it, beside the scripts that import it",
  },
} as const;

export const partsCommand = defineCommand({
  args,
  meta: {
    name: "parts",
    description:
      "Write parts.py, the helpers that build characters and props from measured parts, for scripts run in the Blender on this machine. Cloud scenes have it already.",
  },
  run: ({ args: given, rawArgs }) => {
    assertKnownFlags(rawArgs, args);
    const file = path.resolve(given.out);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, PARTS_LIBRARY);
    consola.success(`Wrote ${file}`);
  },
});
