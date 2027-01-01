import { isCritic } from "../agents.ts";
import type { CriticRole } from "../agents.ts";
import { asJsonObject, asNumber, parseJson } from "../json.ts";
import type { Store, Thread, Verdict } from "./store.ts";

const PASSING_SCORE = 8;

const EARLIER_REVIEWS = 4;

const LATE_AFTER = 5;

const LONG_FIX = 10;

/** The critics in the order they start. */
export const PANEL = ["player", "look", "feel", "qa"] as const satisfies readonly CriticRole[];

/** Whether a critic lets a build through. This is decided here and by no agent. */
export const passes = (scores: Record<string, number>, blockers: number) =>
  blockers === 0 && Object.values(scores).every((score) => score >= PASSING_SCORE);

/** Each critic's last verdict on a build, for those who gave one. */
export const reviewOf = (store: Store, build: string) => {
  const verdicts = store.verdicts().filter((verdict) => verdict.build === build);

  return verdicts.filter(
    ({ role }, index) => !verdicts.slice(index + 1).some((later) => later.role === role),
  );
};

/** The build that critics judged last, or null before the first verdict. */
export const lastReviewed = (store: Store) => store.verdicts().at(-1) ?? null;

/** Whether every critic judged a build and let it through. */
export const passedReview = (review: readonly Verdict[]) =>
  review.length === PANEL.length &&
  review.every(
    ({ passed, state }) => passed === 1 && !["queued", "working", "landing"].includes(state),
  );

/** Whether a critic still has to judge the build it was started for. */
export const underReview = (threads: readonly Thread[]) =>
  threads.some(
    ({ role, state }) => isCritic(role) && ["queued", "working", "landing"].includes(state),
  );

const scoresOf = (verdict: Verdict) => {
  const scores = asJsonObject(parseJson(verdict.scores)) ?? {};

  return Object.entries(scores)
    .map(([part, score]) => `${part} ${asNumber(score) ?? "?"}`)
    .join(", ");
};

const beforeFirst = (threads: readonly Thread[]) => {
  const built = threads
    .filter(({ role }) => role === "engineer")
    .reduce((sum, { turns }) => sum + turns, 0);

  return built < LATE_AFTER || threads.some(({ role }) => isCritic(role))
    ? "None yet."
    : `None yet, after ${built} turns of engineering. If a full run plays with its real art and sound and has something new after it, review now. What is still open can land while the critics work.`;
};

const sinceReview = (store: Store, review: readonly Verdict[]) => {
  const fixed = store.turnsSince(review.at(-1)?.at ?? "");

  return fixed < LONG_FIX || passedReview(review) || underReview(store.threads())
    ? []
    : [
        "",
        `Threads have ended ${fixed} turns since these verdicts. If the blockers and the causes you chose are fixed, review now. If one is not, put a thread on that and start nothing else. The rest can land while the critics work.`,
      ];
};

/** The last review with what each critic said, and the scores of the ones before it. */
export const describeReviews = (store: Store) => {
  const builds = [...new Set(store.verdicts().map(({ build }) => build))];
  const latest = builds.at(-1);

  if (latest === undefined) {
    return beforeFirst(store.threads());
  }

  const review = reviewOf(store, latest);

  const lines = review.map(
    (verdict) =>
      `- ${verdict.role} (t${verdict.thread}) ${verdict.passed === 1 ? "let it through" : "turned it down"}: ${scoresOf(verdict)}, ${verdict.blockers} blockers. ${verdict.reason}`,
  );

  const before = builds
    .slice(-1 - EARLIER_REVIEWS, -1)
    .map((build) => `- ${build.slice(0, 7)}: ${reviewOf(store, build).map(scoresOf).join(", ")}`);

  return [
    `Build ${latest.slice(0, 7)} ${passedReview(review) ? "PASSED" : "DID NOT PASS"}. ${review.length} of ${PANEL.length} critics have judged it. It needs ${PASSING_SCORE} of 10 or more in every part and no blockers.`,
    ...lines,
    ...sinceReview(store, review),
    ...(before.length === 0 ? [] : ["", "Reviews before it, oldest first:", ...before]),
  ].join("\n");
};
