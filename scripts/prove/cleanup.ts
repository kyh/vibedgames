import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { runInOrder } from "@repo/contract/run-in-order";

const D1_EXECUTE = path.resolve(import.meta.dirname, "../../packages/db/d1-execute.ts");

interface Step {
  readonly label: string;
  readonly undo: () => Promise<void>;
}

/** Puts one thing back after a flow; registered before the thing exists, so it must accept finding none. */
export type Defer = (label: string, undo: () => Promise<void>) => void;

/** What a flow or a run must put back, undone newest first; one failed step never skips the rest. */
export const createCleanup = () => {
  const steps: Step[] = [];

  const defer: Defer = (label, undo) => {
    steps.push({ label, undo });
  };

  const run = async () => {
    const problems = await runInOrder(steps.splice(0).toReversed(), async ({ label, undo }) => {
      try {
        await undo();

        return null;
      } catch (error) {
        return `could not ${label}: ${error instanceof Error ? error.message : String(error)}`;
      }
    });

    return problems.filter((problem) => problem !== null);
  };

  return { defer, run };
};

interface Statement {
  readonly params: readonly string[];
  readonly sql: string;
}

/** Applies statements to this checkout's local D1, never a remote one. */
export const runOnLocalD1 = async (batch: readonly Statement[]) => {
  const dir = await mkdtemp(path.join(tmpdir(), "vg-prove-"));
  const file = path.join(dir, "batch.json");

  try {
    await writeFile(file, JSON.stringify(batch));
    execFileSync(process.execPath, [D1_EXECUTE, "--batch", file], { stdio: "pipe" });
  } finally {
    await rm(dir, { force: true, recursive: true });
  }
};

/** Deletes an account a flow signed up, with everything it owns, and any code still waiting for it. */
export const deleteAccount = async (email: string) => {
  await runOnLocalD1([
    { params: [email], sql: "DELETE FROM user WHERE email = ?" },
    { params: [email], sql: "DELETE FROM verification WHERE instr(identifier, ?) > 0" },
  ]);
};
