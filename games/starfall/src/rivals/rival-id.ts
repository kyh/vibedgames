import { rand } from "../shared/rng.ts";
import { PATHS, SKILL_IDS, TREES, placeOf } from "../shared/upgrades.ts";
import type { Path, Skill } from "../shared/upgrades.ts";

const PREFIX = "rival-";
const NAME_LEN = 5;
const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";
const EXTRA_ODDS = 0.55;

const COLORS = [
  "hsl(206, 100%, 50%)",
  "hsl(336, 80%, 57.8%)",
  "hsl(190, 95%, 39%)",
  "hsl(151, 55%, 41.5%)",
  "hsl(226, 70%, 55.5%)",
  "hsl(24, 94%, 50%)",
  "hsl(322, 65%, 54.5%)",
  "hsl(292, 45%, 51%)",
  "hsl(10, 78%, 54%)",
] as const;

/** Who a rival is, for as long as it is here: all of it read from its id, so a
 *  new host flies the same pilot on. */
export interface Nature {
  path: Path;
  /** What it saves up for, in order. */
  build: readonly Skill[];
  /** 0 to 1: how well it aims and how fast it reacts. */
  aim: number;
  /** 0 to 1: how readily it starts a fight, and how long it stays in one. */
  nerve: number;
}

/** A ship the host flies, not a player's. */
export const isRival = (id: string | null) => id?.startsWith(PREFIX) === true;

/** A new rival of one path. */
export const newRivalId = (path: Path) => {
  const side = rand() < 0.5 ? 0 : 1;

  const name = Array.from(
    { length: NAME_LEN },
    () => LETTERS[Math.floor(rand() * LETTERS.length)] ?? "a",
  ).join("");

  return `${PREFIX}${PATHS.indexOf(path)}${side}${name}`;
};

const rollOf = (id: string, salt: number) => {
  let h = salt;

  for (let i = 0; i < id.length; i += 1) {
    h = (h * 31 + (id.codePointAt(i) ?? 0)) % 1_000_003;
  }

  return ((h * 7919) % 1_000_003) / 1_000_003;
};

/** Its color, as the server gives players theirs. */
export const rivalColor = (id: string) =>
  COLORS[Math.floor(rollOf(id, 5) * COLORS.length)] ?? COLORS[0];

const NERVE = { gunner: 0.65, miner: 0.2, raider: 0.85, tank: 0.6 } satisfies Record<Path, number>;

export const natureOf = (id: string) => {
  const path = PATHS[Number(id.charAt(PREFIX.length))] ?? PATHS[0];
  const { branches, trunk } = TREES[path];
  const branch = branches[id.charAt(PREFIX.length + 1) === "1" ? 1 : 0];
  const others = SKILL_IDS.filter((s) => placeOf(s).tier === 1 && s !== trunk);
  const extra = others[Math.floor(rollOf(id, 11) * others.length)];
  const [first, ...rest] = branch.skills;
  const second = extra && rollOf(id, 13) < EXTRA_ODDS ? [extra] : [];

  return {
    aim: 0.35 + rollOf(id, 17) * 0.55,
    build: [trunk, first, ...second, ...rest],
    nerve: NERVE[path] * (0.75 + rollOf(id, 19) * 0.5),
    path,
  } satisfies Nature;
};
