import { parseJson } from "@vibedgames/multiplayer";

import { isJsonNumber, isJsonObject, isJsonString } from "../net/json.ts";
import type { HeroName } from "./animations.ts";

export interface MetaState {
  shards: number;
  unlocked: string[];
  bestNight: number;
  runs: number;
  upgrades: Record<string, number>;
}

const KEY = "lunerfall.meta.v1";
const DEFAULT_UNLOCKED = ["axion", "reaper"];

export interface Upgrade {
  id: string;
  name: string;
  desc: string;
  max: number;
  cost: (level: number) => number;
}

export const UPGRADES: readonly Upgrade[] = [
  {
    cost: (l) => 30 + l * 26,
    desc: "+1 starting max heart",
    id: "vitality",
    max: 3,
    name: "Vitality",
  },
  {
    cost: (l) => 22 + l * 20,
    desc: "+10% starting damage",
    id: "edge",
    max: 4,
    name: "Honed Edge",
  },
  {
    cost: (l) => 26 + l * 24,
    desc: "+8% chance to shrug off a hit",
    id: "warding",
    max: 3,
    name: "Warding",
  },
  {
    cost: (l) => 20 + l * 22,
    desc: "+15% moondust earned",
    id: "fortune",
    max: 3,
    name: "Fortune",
  },
];

export const upgradeLevel = (m: MetaState, id: string) => m.upgrades[id] ?? 0;

export interface RunBonuses {
  hearts: number;
  dmg: number;
  armor: number;
}

export const runBonuses = (m: MetaState) => ({
  armor: upgradeLevel(m, "warding") * 0.08,
  dmg: upgradeLevel(m, "edge") * 0.1,
  hearts: upgradeLevel(m, "vitality"),
});

export const saveMeta = (m: MetaState) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(m));

    return true;
  } catch {
    return false;
  }
};

export const buyUpgrade = (m: MetaState, id: string) => {
  const up = UPGRADES.find((u) => u.id === id);

  if (!up) {
    return false;
  }

  const level = upgradeLevel(m, id);

  if (level >= up.max) {
    return false;
  }

  const price = up.cost(level);

  if (m.shards < price) {
    return false;
  }

  m.shards -= price;
  m.upgrades[id] = level + 1;
  saveMeta(m);

  return true;
};

/** Why the Forge would not sell this now, in words that say what to do about it. */
export const whyNot = (m: MetaState, up: Upgrade) => {
  const level = upgradeLevel(m, up.id);

  return level >= up.max
    ? `${up.name} is fully forged.`
    : `Need ${up.cost(level) - m.shards} more moondust. Hold out more nights to earn it.`;
};

export const UNLOCK_COST = {
  axion: 0,
  mooni: 35,
  reaper: 0,
  riven: 20,
  salamander: 45,
} satisfies Record<HeroName, number>;

const fresh: () => MetaState = () => ({
  bestNight: 0,
  runs: 0,
  shards: 0,
  unlocked: [...DEFAULT_UNLOCKED],
  upgrades: {},
});

export const loadMeta: () => MetaState = () => {
  try {
    const raw = localStorage.getItem(KEY);

    if (raw === null || raw === "") {
      return fresh();
    }

    const p = parseJson(raw);
    const o = isJsonObject(p) ? p : {};

    const unlocked = Array.isArray(o.unlocked)
      ? o.unlocked.filter(isJsonString)
      : [...DEFAULT_UNLOCKED];

    const upgrades: Record<string, number> = {};
    const rawUp = o.upgrades;

    if (isJsonObject(rawUp)) {
      for (const [k, v] of Object.entries(rawUp)) {
        if (isJsonNumber(v)) {
          const most = UPGRADES.find((u) => u.id === k)?.max ?? 0;
          upgrades[k] = Math.min(most, Math.max(0, Math.floor(v)));
        }
      }
    }

    return {
      bestNight: isJsonNumber(o.bestNight) ? o.bestNight : 0,
      runs: isJsonNumber(o.runs) ? o.runs : 0,
      shards: isJsonNumber(o.shards) ? Math.max(0, Math.floor(o.shards)) : 0,
      unlocked: unlocked.length > 0 ? unlocked : [...DEFAULT_UNLOCKED],
      upgrades,
    };
  } catch {
    return fresh();
  }
};

export const isUnlocked = (m: MetaState, name: HeroName) =>
  UNLOCK_COST[name] === 0 || m.unlocked.includes(name);

const SCORE_KEY = "lunerfall.bestscore.v1";

export const loadBestScore = () => {
  try {
    const v = Number(localStorage.getItem(SCORE_KEY));

    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
};

export const recordBestScore = (score: number) => {
  const best = loadBestScore();

  if (score <= best) {
    return best;
  }

  try {
    localStorage.setItem(SCORE_KEY, String(score));
  } catch {
    return score;
  }

  return score;
};

export const unlockHero = (m: MetaState, name: HeroName) => {
  if (isUnlocked(m, name)) {
    return true;
  }

  const cost = UNLOCK_COST[name];

  if (m.shards < cost) {
    return false;
  }

  m.shards -= cost;
  m.unlocked.push(name);
  saveMeta(m);

  return true;
};

/** Put `earned` moondust and the best night away. A run is counted once, when it `ended`. */
export const bank = (
  m: MetaState,
  { earned, ended, night }: Readonly<{ earned: number; ended: boolean; night: number }>,
) => {
  m.shards += earned;
  m.bestNight = Math.max(m.bestNight, night);
  m.runs += ended ? 1 : 0;
  saveMeta(m);
};
