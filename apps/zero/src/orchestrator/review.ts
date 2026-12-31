import { isCritic } from "../agents.ts";
import type { Store, Thread } from "./store.ts";
import { PANEL, reviewOf } from "./verdict.ts";

/** Set in the store while the orchestrator's request for a review waits. */
export const REVIEW_ASKED = "review";

const TITLES = {
  feel: "Judge feel and sound",
  look: "Judge the picture",
  player: "Play it cold",
  qa: "Break it",
} satisfies Record<(typeof PANEL)[number], string>;

/** Whether a critic still has to judge the build it was started for. */
export const underReview = (threads: readonly Thread[]) =>
  threads.some(
    ({ role, state }) => isCritic(role) && ["queued", "working", "landing"].includes(state),
  );

/**
 * Starts the critics the orchestrator asked for, all on `build`, and answers with a note when there
 * is nothing to start. A critic who judged this build already is not asked again, so the only way to
 * a better score is a better game.
 */
export const openReview = (store: Store, build: string) => {
  if (store.meta(REVIEW_ASKED) === "" || underReview(store.threads())) {
    return null;
  }

  store.setMeta(REVIEW_ASKED, "");

  const judged = new Set<string>(reviewOf(store, build).map(({ role }) => role));
  const missing = PANEL.filter((role) => !judged.has(role));

  for (const role of missing) {
    store.addThread({
      build,
      goal: "Judge this build. Your instructions say how.",
      role,
      title: TITLES[role],
    });
  }

  return missing.length === 0
    ? "No review started: the critics have judged this very build. Change the game first."
    : null;
};
