import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { path } from "./node-path.ts";

import { z } from "zod";

import { asJsonObject, asNumber, parseJson } from "./json.ts";
import { bestEffort } from "./best-effort.ts";

const PHASES = ["concept", "production"] as const;

interface Inspiration {
  appid: number;
  name: string;
}

export interface AgentState {
  slug: string;
  /** False until the creative director has replaced a provisional slug. */
  named: boolean;
  idea: string;
  /** Random starting points for the concept, used when the idea is open. Empty for old games. */
  draws: string;
  /** The Steam wishlist link that stands in for an idea. */
  wishlist: string | null;
  /** The game picked from `wishlist`, kept so a resume works from the same one. */
  inspiration: Inspiration | null;
  model: string;
  /** Which coding-agent CLI runs the subagents ("claude" | "codex"). */
  runner: string;
  /** `concept` until the creative director settled what the game is: its seed can change till then. */
  phase: (typeof PHASES)[number];
  /** Total turns by the studio's agents so far. */
  cycle: number;
  /** Releases after the first. */
  iteration: number;
  /** True when the studio is building ON an existing project in the game dir. */
  existingProject: boolean;
  /** Absolute path of a --context reference directory, persisted across resumes. */
  contextDir: string | null;
  /**
   * Token of the last deploy approval that was acted on. Approval is "pending"
   * only when the APPROVE sentinel's token differs from this — so consumption
   * is authoritative in persisted state and a failed file delete can't let one
   * approval trigger a second deploy.
   */
  lastApproval: string | null;
  shipped: boolean;
  deployUrl: string | null;
  totalCostUsd: number;
  /** Tokens of the turns that ran on Codex, which reports no dollars. */
  totalTokens: number;
  createdAt: string;
  updatedAt: string;
}

/** Resolved paths for the per-game shared memory the subagents coordinate through. */
export interface Blackboard {
  root: string;
  dir: string;
  state: string;
  context: string;
  /** The standing operator directive, given to every agent. */
  directive: string;
  /** The creative director's name for the game, until Zero takes it over. */
  slug: string;
  stop: string;
  approve: string;
  lock: string;
}

export const blackboard = (workspace: string) => {
  const dir = path.resolve(workspace, ".vgzero");

  return {
    approve: path.resolve(dir, "APPROVE"),
    context: path.resolve(dir, "context.md"),
    dir,
    directive: path.resolve(dir, "directive.md"),
    lock: path.resolve(dir, "agent.lock"),
    root: workspace,
    slug: path.resolve(dir, "slug"),
    state: path.resolve(dir, "state.json"),
    stop: path.resolve(dir, "STOP"),
  };
};

/**
 * Does the game directory already hold a project to build upon? True when it
 * contains anything other than the agent's own bookkeeping — so pointing the
 * Zero at an existing app adopts it instead of scaffolding fresh.
 */
export const hasExistingProject = (dir: string) => {
  try {
    if (!existsSync(dir)) {
      return false;
    }

    const ignore = new Set([".vgzero", ".vgfactory", ".agent", ".studio", ".git", ".DS_Store"]);

    return readdirSync(dir).some((entry) => !ignore.has(entry));
  } catch {
    return false;
  }
};

/**
 * Migrate a pre-rename workspace. The per-game dir was `.studio/`, then
 * `.agent/`, then `.vgfactory/`; it is now `.vgzero/` (specific to this tool — `.agent` was
 * generic enough to collide with other agent tooling). If a legacy dir exists
 * and the current `.vgzero/` does not, move it across so a resume keeps its
 * records (state.json, documents, approval sentinels) instead of restarting
 * from nothing. Newest legacy name wins. Best-effort and idempotent — a
 * failed migration just means a fresh start. Call it before the blackboard is
 * inspected (fresh/adopt detection, status/stop/approve lookups).
 */
export const migrateLegacyLayout = (workspace: string) => {
  const current = path.resolve(workspace, ".vgzero");

  bestEffort(() => {
    if (existsSync(current)) {
      return;
    }

    for (const name of [".vgfactory", ".agent", ".studio"]) {
      const legacy = path.resolve(workspace, name);

      if (existsSync(legacy)) {
        renameSync(legacy, current);

        return;
      }
    }
  });
};

const agentStateSchema: z.ZodType<AgentState> = z.object({
  contextDir: z.string().nullable().default(null),
  createdAt: z.string(),
  cycle: z.number(),
  deployUrl: z.string().nullable(),
  draws: z.string().default(""),
  existingProject: z.boolean().default(false),
  idea: z.string(),
  inspiration: z.object({ appid: z.number(), name: z.string() }).nullable().default(null),
  iteration: z.number(),
  lastApproval: z.string().nullable().default(null),
  model: z.string(),
  named: z.boolean().default(true),
  phase: z.enum(PHASES).catch("production"),
  runner: z.string(),
  shipped: z.boolean(),
  slug: z.string(),
  totalCostUsd: z.number(),
  totalTokens: z.number().default(0),
  updatedAt: z.string(),
  wishlist: z.string().nullable().default(null),
});

export const loadState = (bb: Blackboard) =>
  agentStateSchema.parse(JSON.parse(readFileSync(bb.state, "utf-8")));

export const saveState = (bb: Blackboard, state: AgentState) => {
  state.updatedAt = new Date().toISOString();
  writeFileSync(bb.state, `${JSON.stringify(state, null, 2)}\n`);
};

export const initWorkspace = (bb: Blackboard, seed: AgentState) => {
  mkdirSync(bb.dir, { recursive: true });

  if (existsSync(bb.state)) {
    const existing = loadState(bb);

    return existing;
  }

  saveState(bb, seed);

  return seed;
};

/** The standing operator directive, or null when none is set. */
export const readDirective = (bb: Blackboard) => {
  try {
    const text = readFileSync(bb.directive, "utf-8").trim();

    return text || null;
  } catch {
    return null;
  }
};

/** Set (or with empty text, clear) the standing operator directive. */
export const setDirective = (bb: Blackboard, text: string) => {
  mkdirSync(bb.dir, { recursive: true });
  const trimmed = text.trim();

  if (!trimmed) {
    bestEffort(() => {
      rmSync(bb.directive);
    });

    return;
  }

  writeFileSync(bb.directive, `${trimmed}\n`);
};

export const stopRequested = (bb: Blackboard) => existsSync(bb.stop);

/** Remove a stale STOP sentinel. Only safe to call while holding the lock. */
export const clearStop = (bb: Blackboard) => {
  try {
    if (existsSync(bb.stop)) {
      rmSync(bb.stop);
    }

    return true;
  } catch {
    return false;
  }
};

/** The current approval token (APPROVE file contents), or null if none. */
export const approvalToken = (bb: Blackboard) => {
  try {
    const token = readFileSync(bb.approve, "utf-8").trim();

    return token || null;
  } catch {
    return null;
  }
};

/**
 * Is there an unacted-on deploy approval? Pending only when the sentinel's
 * token differs from the last one we consumed (tracked in persisted state), so
 * a one-shot approval can't be re-used even if the file fails to delete.
 */
export const approvalPending = (bb: Blackboard, lastApproval: string | null) => {
  const token = approvalToken(bb);

  return token !== null && token !== lastApproval;
};

const NOW = "now";

/**
 * Grants a one-shot deploy approval, which publishes the next build that passes its review.
 * Granting it again while it waits publishes the current build as it is. Answers whether it did.
 */
export const requestApproval = (bb: Blackboard, lastApproval: string | null) => {
  const now = approvalPending(bb, lastApproval);

  mkdirSync(bb.dir, { recursive: true });
  writeFileSync(
    bb.approve,
    `${now ? NOW : "approved"} ${new Date().toISOString()} ${randomUUID()}\n`,
  );

  return now;
};

/** When the operator asked for the current build as it is, or null if they did not. */
export const publishNowSince = (bb: Blackboard) => {
  const [word, at] = approvalToken(bb)?.split(" ") ?? [];

  return word === NOW && at !== undefined ? at : null;
};

/** Best-effort removal of the approval sentinel after it's been acted on. */
export const consumeApproval = (bb: Blackboard) => {
  try {
    if (existsSync(bb.approve)) {
      rmSync(bb.approve);
    }

    return true;
  } catch {
    return false;
  }
};

type LockStatus =
  | { state: "free" }
  | { state: "alive"; pid: number }
  | { state: "stale" }
  | { state: "unknown" };

const errnoCode = (cause: unknown) => {
  if (!(cause instanceof Error) || !("code" in cause)) {
    return null;
  }

  const { code } = cause;

  return String(code) === code ? code : null;
};

const lockOwnerPid = (raw: string) => {
  const pid = asNumber(asJsonObject(parseJson(raw))?.pid);

  return pid !== undefined && Number.isFinite(pid) ? pid : undefined;
};

const readLock: (bb: Blackboard) => LockStatus = (bb) => {
  let raw: string;

  try {
    raw = readFileSync(bb.lock, "utf-8");
  } catch (error) {
    // WARNING: an unreadable lock counts as held, so a possibly-live lock is never deleted.
    return errnoCode(error) === "ENOENT" ? { state: "free" } : { state: "unknown" };
  }

  let pid: number | undefined;

  try {
    pid = lockOwnerPid(raw);
  } catch {
    return { state: "stale" };
  }

  if (pid === undefined) {
    return { state: "stale" };
  }

  if (pid === process.pid) {
    return { state: "stale" };
  }

  try {
    process.kill(pid, 0);

    return { pid, state: "alive" };
  } catch (error) {
    return errnoCode(error) === "EPERM" ? { pid, state: "alive" } : { state: "stale" };
  }
};

const LOCK_BUSY_UNKNOWN = -1;

/**
 * Take the per-workspace lock so only one studio runs per game. Claims it via
 * an atomic exclusive create (O_EXCL) so two simultaneous `start`s can't both
 * see an empty slot and proceed. Returns null on success; otherwise the live
 * owner pid (or LOCK_BUSY_UNKNOWN). Only a genuinely stale lock is reclaimed —
 * an unreadable lock file is treated as held, never deleted.
 */
export const acquireLock: (bb: Blackboard) => number | null = (bb) => {
  mkdirSync(bb.dir, { recursive: true });
  const payload = `${JSON.stringify({ at: new Date().toISOString(), pid: process.pid })}\n`;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      writeFileSync(bb.lock, payload, { flag: "wx" });

      return null;
    } catch (error) {
      if (errnoCode(error) !== "EEXIST") {
        throw error;
      }

      const status = readLock(bb);

      if (status.state === "alive") {
        return status.pid;
      }

      if (status.state === "unknown") {
        return LOCK_BUSY_UNKNOWN;
      }

      bestEffort(() => {
        rmSync(bb.lock);
      });
    }
  }

  const final = readLock(bb);

  return final.state === "alive" ? final.pid : LOCK_BUSY_UNKNOWN;
};

/** Release the lock if (and only if) we own it. */
export const releaseLock = (bb: Blackboard) => {
  try {
    if (lockOwnerPid(readFileSync(bb.lock, "utf-8")) === process.pid) {
      rmSync(bb.lock);
    }

    return true;
  } catch {
    return false;
  }
};
