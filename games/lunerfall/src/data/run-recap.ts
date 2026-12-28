import type { RunState } from "../state/run-state.ts";
import { biomeOf } from "../sys/director.ts";
import { bank, loadBestScore, loadMeta, recordBestScore, upgradeLevel } from "./meta.ts";
import type { MetaState } from "./meta.ts";

/** Everything the results screen has to say about a finished run. */
export interface RunRecap {
  night: number;
  score: number;
  bestScore: number;
  /** The score beat every one before it. */
  record: boolean;
  /** Moondust banked. */
  earned: number;
  foes: number;
  bestCombo: number;
  relics: number;
  /** What landed the last blow; empty where nobody saw. */
  by: string;
}

type Standing = NonNullable<RunState["since"]>;

const climb = (night: number) => (night - 1) * (night + 2) + (biomeOf(night) - 1) * 6;

/** Moondust for a run joined at `since`: a little for every shard `taken`, and more for each night survived than for the one before it. */
export const payFor = (
  m: MetaState,
  { night, since, taken }: Readonly<{ night: number; since: Standing; taken: number }>,
) => {
  const base = Math.floor((taken - since.taken) / 14) + climb(night) - climb(since.night);

  return Math.round(base * (1 + upgradeLevel(m, "fortune") * 0.15));
};

/** Put away what the run has earned so far, so that nothing after this can lose it. */
export const bankSoFar = (run: RunState, night: number, ended = false) => {
  run.since ??= { night: 1, taken: 0 };
  run.bestBefore ??= loadBestScore();
  const m = loadMeta();
  const earned = Math.max(0, payFor(m, { night, since: run.since, taken: run.taken }) - run.banked);
  run.banked += earned;
  bank(m, { earned, ended, night });
  recordBestScore(run.score);
};

/** Close the books on a run. Only one that `counts` is banked and may set a record. */
export const settleRun = (run: RunState, night: number, counts: boolean) => {
  if (counts) {
    bankSoFar(run, night, true);
  }

  const before = run.bestBefore ?? loadBestScore();

  return {
    ...run.tally,
    bestScore: Math.max(before, counts ? run.score : 0),
    earned: run.banked,
    night,
    record: counts && run.score > before,
    relics: run.ownedRelics.size,
    score: run.score,
  };
};
