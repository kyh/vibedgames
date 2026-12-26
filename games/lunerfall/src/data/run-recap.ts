import type { RunState } from "../state/run-state.ts";
import { bankRun, loadBestScore, loadMeta, recordBestScore } from "./meta.ts";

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

/** Close the books on a run. Only one that `counts` is banked and may set a record. */
export const settleRun = (
  run: RunState,
  { biome, night }: { biome: number; night: number },
  counts: boolean,
) => {
  const before = loadBestScore();

  return {
    ...run.tally,
    bestScore: counts ? recordBestScore(run.score) : before,
    earned: counts ? bankRun(loadMeta(), run.taken, night, biome) : 0,
    night,
    record: counts && run.score > before,
    relics: run.ownedRelics.size,
    score: run.score,
  };
};
