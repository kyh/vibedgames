import { existsSync } from "node:fs";

import { path } from "../node-path.ts";
import type { AgentState } from "../state.ts";
import type { Store } from "./store.ts";
import { lastReviewed, passedReview, reviewOf } from "./verdict.ts";

const PUBLISHED = "published";
const REFUSED = "refused";

interface Build {
  /** The build in the game folder now. */
  current: string;
  /** Whether threads have worktrees, so that an earlier build can still be published. */
  isolated: boolean;
  root: string;
}

const passedBuild = (store: Store, { current, isolated }: Build) => {
  const reviewed = lastReviewed(store)?.build;

  if (reviewed === undefined || reviewed === store.meta(PUBLISHED)) {
    return null;
  }

  return passedReview(reviewOf(store, reviewed)) && (isolated || reviewed === current)
    ? reviewed
    : null;
};

/**
 * The build that may go live: the last one reviewed, if every critic let it through, isn't live yet, and has not
 * already failed to publish.
 */
export const releaseCandidate = (store: Store, build: Build) => {
  const passed = passedBuild(store, build);

  return passed === store.meta(REFUSED) ? null : passed;
};

/**
 * What the user's approval publishes, or null while it waits: a build that passed, or the current
 * one if they asked for it as it is, at `nowSince`. That word overrides only a verdict that was
 * given by then, so it never publishes a build nobody has judged.
 */
export const approvedBuild = (store: Store, build: Build, nowSince: string | null) => {
  const passed = passedBuild(store, build);
  const verdict = lastReviewed(store);

  if (passed !== null || nowSince === null || verdict === null || verdict.at > nowSince) {
    return passed;
  }

  return existsSync(path.join(build.root, "package.json")) ? build.current : null;
};

export const markPublished = (store: Store, build: string) => {
  store.setMeta(PUBLISHED, build);
};

/** Offers a build no more by itself, after publishing it failed or was stopped. */
export const refuseBuild = (store: Store, build: string) => {
  store.setMeta(REFUSED, build);
};

/** One line on where publishing stands, for the orchestrator. */
export const releaseNote = (state: AgentState, candidate: string | null, noShip: boolean) => {
  const live = state.shipped ? `It is live at ${state.deployUrl}.` : "It is not published yet.";

  if (noShip) {
    return `${live} Publishing is turned off for this run.`;
  }

  if (!state.named) {
    return `${live} It needs a name first, which a creative thread gives it.`;
  }

  return candidate === null
    ? `${live} No build is waiting to be published.`
    : `${live} A build passed its review and waits for the user's approval. Go on improving the game meanwhile.`;
};
