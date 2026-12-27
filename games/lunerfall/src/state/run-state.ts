import { loadMeta, runBonuses } from "../data/meta.ts";
import { baseMods } from "../data/relics.ts";
import type { RunMods } from "../data/relics.ts";
import type { RunRecap } from "../data/run-recap.ts";
import type { Player } from "../entities/player.ts";
import type { NetLastStand, NetVersus } from "../net/snapshot.ts";
import type { VersusMatch } from "../sys/versus.ts";

export type SceneState = "active" | "dead" | "connecting";

export interface LastStandLive {
  pl: Player;
  bleedT: number;
  reviveT: number;
}

/** What the end of a run has to tell. */
export interface Tally {
  foes: number;
  bestCombo: number;
  /** What landed the last blow, as it reads after "SLAIN BY". */
  by: string;
}

export interface RunState {
  state: SceneState;
  hearts: number;
  maxHearts: number;
  gold: number;
  score: number;
  combo: number;
  comboT: number;
  freeze: number;
  /** Seconds of slow motion left, for the beats that decide a night. */
  slow: number;
  acc: number;
  mods: RunMods;
  ownedRelics: Set<string>;
  bossDeadT: number;
  deadT: number;
  runRecap: RunRecap | null;
  tally: Tally;
  /** Killing blows Last Ember has already turned tonight. */
  embers: number;
  /** Shards picked up all run, spent or not: what moondust is paid on. */
  taken: number;
  /** Where the run stood when this player came in; null until that is known. */
  since: Readonly<{ night: number; taken: number }> | null;
  /** Damage before any relic: the Forge of whoever began the run. */
  bare: number;
  /** Moondust already put away for this run. */
  banked: number;
  /** The best score as it stood before this run banked its own. */
  bestBefore: number | null;
  /** Whether the run pays: one opened late to look at does not. */
  counts: boolean;
  /** Kills since the last heart fell: a dry spell makes the next one likelier. */
  dry: number;
  /** The last line meant for the other screen, and how many there have been. */
  told: Readonly<{ code: number; n: number }>;
  downed: LastStandLive | null;
  downedNet: NetLastStand | null;
  match: VersusMatch | null;
  matchNet: NetVersus | null;
  /** A guest's word from the host on the rival's life, 0..1. */
  rivalNet: number | null;
}

export const metaMods = () => {
  const mods = baseMods();
  const bonus = runBonuses(loadMeta());
  mods.dmg += bonus.dmg;
  mods.armor += bonus.armor;
  mods.maxHearts += bonus.hearts;

  return mods;
};

export const newRunState = (mods = metaMods()) =>
  ({
    acc: 0,
    bossDeadT: 0,
    combo: 0,
    comboT: 0,
    deadT: 0,
    downed: null,
    downedNet: null,
    dry: 0,
    taken: 0,
    since: null,
    bare: mods.dmg,
    banked: 0,
    bestBefore: null,
    counts: true,
    embers: 0,
    freeze: 0,
    gold: 0,
    hearts: mods.maxHearts,
    match: null,
    matchNet: null,
    maxHearts: mods.maxHearts,
    mods,
    ownedRelics: new Set(),
    rivalNet: null,
    runRecap: null,
    score: 0,
    slow: 0,
    state: "active",
    told: { code: 0, n: 0 },
    tally: { bestCombo: 0, by: "", foes: 0 },
  }) satisfies RunState;
