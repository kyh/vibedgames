import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import { z } from "zod";

import { D1_DATABASE_ID, localD1File } from "./local-d1.ts";

const batchSchema = z.array(z.object({ params: z.array(z.string()).optional(), sql: z.string() }));

type Statement = z.infer<typeof batchSchema>[number];

const readBatch = (file: string) => batchSchema.parse(JSON.parse(readFileSync(file, "utf-8")));

const runScriptLocally = (file: string) => {
  const db = new DatabaseSync(localD1File());

  try {
    db.exec(readFileSync(file, "utf-8"));
  } finally {
    db.close();
  }
};

const runBatchLocally = (batch: Statement[]) => {
  const db = new DatabaseSync(localD1File());

  try {
    db.exec("BEGIN");

    for (const { params = [], sql } of batch) {
      db.prepare(sql).run(...params);
    }

    db.exec("COMMIT");
  } finally {
    db.close();
  }
};

const confirmRemote = async (batch: Statement[]) => {
  if (!process.stdin.isTTY) {
    throw new Error("--remote writes to PRODUCTION D1 and asks first: run it from a terminal.");
  }

  console.log(`\nPlan for PRODUCTION D1 (${D1_DATABASE_ID}):\n`);

  for (const { params = [], sql } of batch) {
    console.log(`  ${sql}\n    params: ${JSON.stringify(params)}\n`);
  }

  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await prompt.question("Apply the plan above to PRODUCTION? Type yes: ");

  prompt.close();

  return answer === "yes";
};

const runBatchRemotely = async (file: string) => {
  const batch = readBatch(file);

  if (!(await confirmRemote(batch))) {
    console.error("Not applied.");

    return 1;
  }

  const web = path.join(import.meta.dirname, "..", "..", "apps", "web");

  const result = spawnSync(
    "pnpm",
    ["exec", "cf", "d1", "query", D1_DATABASE_ID, "--batch", JSON.stringify(batch)],
    { cwd: web, stdio: "inherit" },
  );

  if (result.error) {
    // WARNING: never throw this error; Node prints its `spawnargs`, which hold the whole batch.
    console.error(`Not applied: ${result.error.message}`);

    return 1;
  }

  return result.status ?? 1;
};

const { values } = parseArgs({
  options: {
    batch: { type: "string" },
    file: { type: "string" },
    remote: { default: false, type: "boolean" },
  },
});

if (values.file !== undefined && values.batch === undefined && !values.remote) {
  runScriptLocally(path.resolve(values.file));
} else if (values.batch !== undefined && values.file === undefined) {
  const file = path.resolve(values.batch);

  if (values.remote) {
    process.exitCode = await runBatchRemotely(file);
  } else {
    runBatchLocally(readBatch(file));
  }
} else {
  throw new Error(
    "Pass --file <script.sql> (local D1 only) or --batch <statements.json> [--remote].",
  );
}
