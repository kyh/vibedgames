import { appendFileSync } from "node:fs";

import type { Blackboard } from "./state.ts";

/**
 * One span per subagent turn — the agent's observability trail. Each turn
 * appends a single JSON line to .vgfactory/trace.jsonl capturing who ran, in what
 * phase, at what cost, and how it ended. Append-only and machine-readable so a
 * run can be replayed, audited, or monitored after the fact.
 */
export interface Span {
  /** ISO timestamp the turn finished. */
  ts: string;
  /** Monotonic turn index (the agent's cycle count). */
  turn: number;
  role: string;
  phase: string;
  cycle: number;
  iteration: number;
  model: string;
  ok: boolean;
  durationMs: number;
  costUsd?: number;
  numTurns?: number;
  /** Assigned skills the turn never opened. */
  unreadSkills?: string[];
  /** One-line outcome (result summary on success, error on failure). */
  detail?: string;
}

/** Append a single turn's span to the trace. Best-effort — never throws. */
export const appendSpan = (bb: Blackboard, span: Span) => {
  try {
    appendFileSync(bb.trace, `${JSON.stringify(span)}\n`);

    return true;
  } catch {
    return false;
  }
};
