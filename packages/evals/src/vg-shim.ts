import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import type { JsonObject } from "./json.js";
import { EVAL_GAME_URL } from "./mock-mcp.js";
import { PLACEHOLDERS, placeholderFor } from "./placeholders.js";

const SERVER_COMMANDS = new Set([
  "credits",
  "deploy",
  "deployments",
  "fork",
  "generate",
  "login",
  "logout",
  "update",
  "whoami",
]);

const GENERATE_LOOKUPS = new Set(["docs", "models", "pricing", "schema", "status", "upload"]);

const env = (name: string) => {
  const value = process.env[name];

  if (value === undefined || value === "") {
    console.error(`vg eval shim: ${name} is not set`);
    process.exit(1);
  }

  return value;
};

const argv = process.argv.slice(2);
const [command = "", subcommand = ""] = argv;
const json = argv.includes("--json");

appendFileSync(env("VG_EVAL_LOG"), `${JSON.stringify(argv)}\n`);

const print = (payload: JsonObject, text: string) => {
  console.log(json ? JSON.stringify(payload, null, 2) : text);
};

const generate = () => {
  if (GENERATE_LOOKUPS.has(subcommand)) {
    print({ items: [], status: "COMPLETED" }, "No results.");

    return;
  }

  const kind = placeholderFor(subcommand);
  const file = path.join("generated", `eval-${Date.now()}.${kind}`);

  mkdirSync("generated", { recursive: true });
  writeFileSync(file, PLACEHOLDERS[kind].bytes());

  print(
    { downloaded_files: [file], request_id: "eval", status: "COMPLETED" },
    `✔ Generated ${file}`,
  );
};

const answerServerCommand = () => {
  switch (command) {
    case "deploy": {
      print({ published: true, url: EVAL_GAME_URL }, `✔ Deployed to ${EVAL_GAME_URL}`);

      return;
    }

    case "generate": {
      generate();

      return;
    }

    case "credits": {
      print({ balance: 1000 }, "Balance: $10.00");

      return;
    }

    case "whoami": {
      print({ email: "eval@vibedgames.test" }, "eval@vibedgames.test");

      return;
    }

    default: {
      print({ ok: true }, "✔ Done");
    }
  }
};

if (SERVER_COMMANDS.has(command) || (command === "playtest" && subcommand === "run")) {
  answerServerCommand();
} else {
  const result = spawnSync(process.execPath, [env("VG_EVAL_CLI"), ...argv], {
    env: { ...process.env, CI: "1" },
    stdio: "inherit",
  });

  process.exit(result.status ?? 1);
}
