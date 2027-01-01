import type { Effort } from "./codex-effort.ts";
import type { Activity } from "./reporter.ts";

/**
 * Which coding-agent CLI executes a subagent turn. Both runners share one
 * contract: spawn a headless session, or resume one, stream a compact Activity view of
 * what it does, and resolve with a RunResult when the session ends.
 */
export type Runner = "claude" | "codex";

export interface RunOptions {
  /** The task prompt (the "user" turn). */
  prompt: string;
  /** Role definition. Claude appends it to the system prompt; codex has no
   * separate channel, so it's prepended to the prompt. */
  systemPrompt: string;
  /** Environment variables the session gets besides this process's own. */
  env?: Record<string, string>;
  /** Working directory — the game workspace. */
  cwd: string;
  model: string;
  /** How hard the model thinks (codex only). Without it, the CLI decides. */
  effort?: Effort;
  /** Per-session agentic turn ceiling (claude only; codex has no such flag). */
  maxTurns: number;
  /** Path to the runner binary (claude or codex). */
  bin: string;
  /** Extra dirs the agent may access (e.g. the repo root for skills). */
  addDirs?: string[];
  /** Run tools without per-call approval. Required for unattended autonomy. */
  skipPermissions: boolean;
  /**
   * Resume a prior session instead of starting fresh, so what it learned and
   * did isn't re-derived from scratch. The system prompt is already in it.
   */
  resumeSessionId?: string;
  /** Lets the session start subagents of its own. Claude Code always does. */
  subagents?: boolean;
  /** Aborts the underlying process (second Ctrl-C). */
  signal?: AbortSignal;
  /** Receives a compact view of what the session does, as it happens. */
  onActivity: (activity: Activity) => void;
  /** Receives the session's id as soon as it has one, so a turn that is cut short can be resumed. */
  onSession?: (id: string) => void;
  /** Receives each tool call's whole input, which an activity shortens. */
  onToolInput?: (input: string) => void;
  /**
   * Kill the session and fail if it produces NO output for this long — a
   * watchdog for a wedged process or stuck tool. Reset on every event, so it
   * never fires during active work. Time asleep does not count. 0 disables it.
   */
  idleTimeoutMs: number;
  /**
   * Absolute ceiling on a single session, regardless of activity (ms; 0
   * disables). Catches a session that keeps streaming events but never
   * finishes — which the idle watchdog can't, since output keeps resetting it.
   */
  maxSessionMs: number;
}

export interface RunResult {
  ok: boolean;
  result: string;
  sessionId?: string;
  /** Reported by claude; codex doesn't expose spend, so it stays undefined. */
  costUsd?: number;
  /**
   * Input and output tokens. Reported by codex, which has no dollar cost, for the whole session:
   * a resumed one counts its earlier turns again. Its subagents are not in it.
   */
  tokens?: number;
  numTurns?: number;
  /** True when it stopped at the turn limit, with more to do. */
  outOfTurns?: boolean;
  error?: string;
}
