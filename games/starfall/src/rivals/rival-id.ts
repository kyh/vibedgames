import { rand } from "../shared/rng.ts";
import { PATHS, ROUTES, routeOf } from "../shared/upgrades.ts";
import type { Path, Route, Skill } from "../shared/upgrades.ts";

const PREFIX = "rival-";
const NAME_LEN = 5;
const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";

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
  const route = Math.floor(rand() * ROUTES.length);

  const name = Array.from(
    { length: NAME_LEN },
    () => LETTERS[Math.floor(rand() * LETTERS.length)] ?? "a",
  ).join("");

  return `${PREFIX}${PATHS.indexOf(path)}${route}${name}`;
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

const NERVE = { gunner: 0.65, miner: 0.2, raider: 0.85 } satisfies Record<Path, number>;
const JUGGERNAUT_NERVE = 0.6;

const nerveOf = (path: Path, route: Route) =>
  path === "miner" && route >= 2 ? JUGGERNAUT_NERVE : NERVE[path];

export const natureOf = (id: string) => {
  const path = PATHS[Number(id.charAt(PREFIX.length))] ?? PATHS[0];
  const route = ROUTES[Number(id.charAt(PREFIX.length + 1))] ?? ROUTES[0];

  return {
    aim: 0.35 + rollOf(id, 17) * 0.55,
    build: routeOf(path, route),
    nerve: nerveOf(path, route) * (0.75 + rollOf(id, 19) * 0.5),
    path,
  } satisfies Nature;
};
