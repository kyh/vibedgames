import { asJsonObject, asNumber, parseJson } from "../json.ts";
import type { Thread, Verdict } from "./store.ts";

/** What a playtester scores, each from 1 to 5. */
export const SCORED = ["start", "core", "feel", "look", "sound", "stability"] as const;

/** The lowest score a part may have in a build that goes live. */
export const PASSING_SCORE = 4;

type Scores = Record<(typeof SCORED)[number], number>;

/** Whether a build may go live. This is decided here and by no agent. */
export const passes = (scores: Scores, blockers: number) =>
  blockers === 0 && SCORED.every((part) => scores[part] >= PASSING_SCORE);

/** Whether a playtester's turn is covered by its score: one from this turn, or for the same build. */
export const hasScored = (
  verdict: Verdict | null,
  thread: Pick<Thread, "build" | "id" | "started">,
) =>
  verdict?.thread === thread.id && (verdict.at >= thread.started || verdict.build === thread.build);

export const describeVerdict = (verdict: Verdict) => {
  const scores = asJsonObject(parseJson(verdict.scores));
  const list = SCORED.map((part) => `${part} ${asNumber(scores?.[part]) ?? "?"}`).join(", ");

  return `${verdict.passed === 1 ? "PASSED" : "DID NOT PASS"} (t${verdict.thread}): ${list} out of 5, ${verdict.blockers} blockers. ${verdict.reason}`;
};
