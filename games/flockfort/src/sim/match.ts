import { SEATS, WOLVES } from "../shared/constants.ts";
import { seeded } from "../shared/random.ts";
import { newUnit } from "./world.ts";
import type { World } from "./world.ts";

export interface Person {
  id: string;
  name: string;
  skin: number;
  hunts: number;
  /** The seat id held before a reload, if any. */
  was?: string;
}

const BOT_NAMES = [
  "Bramble",
  "Dumpling",
  "Tuft",
  "Mossy",
  "Pickle",
  "Thistle",
  "Biscuit",
  "Burdock",
  "Clove",
  "Nettle",
  "Pebble",
  "Wick",
];

/** How many of the people hunt: a third, and never everyone's first round alone. */
export const huntersAmong = (people: number, round: number) => {
  if (people <= 1) {
    return round % 2 === 0 ? 1 : 0;
  }

  return Math.min(WOLVES, Math.max(1, Math.round(people / 3)));
};

/** Seat a round: those who have hunted least take the wolves, bots fill what is left. */
export const seatRound = (world: World, people: Person[], round: number) => {
  const rng = seeded(world.seed + 77);

  const line = people
    .slice(0, SEATS)
    .toSorted((a, b) => a.hunts - b.hunts || a.id.localeCompare(b.id));

  const hunters = huntersAmong(line.length, round);
  const spoken = new Set(line.map((p) => p.name));
  const names = BOT_NAMES.filter((n) => !spoken.has(n)).toSorted(() => rng() - 0.5);
  let wolves = 0;
  let sheep = 0;

  for (const [i, p] of line.entries()) {
    const team = i < hunters ? "wolf" : "sheep";
    const unit = newUnit(p.id, p.name, team, p.skin, false);
    world.spawn(unit, team === "wolf" ? wolves : sheep);
    wolves += team === "wolf" ? 1 : 0;
    sheep += team === "sheep" ? 1 : 0;
  }

  const taken = new Set(line.map((p) => p.skin));
  const coats = [0, 1, 2, 3, 4, 5, 6, 7].filter((c) => !taken.has(c)).toSorted(() => rng() - 0.5);

  for (let i = 0; wolves + sheep < SEATS; i += 1) {
    const team = wolves < WOLVES ? "wolf" : "sheep";

    const unit = newUnit(
      `bot${i}`,
      names[i] ?? "Bot",
      team,
      coats[i % coats.length] ?? i % 8,
      true,
    );

    world.spawn(unit, team === "wolf" ? wolves : sheep);
    wolves += team === "wolf" ? 1 : 0;
    sheep += team === "sheep" ? 1 : 0;
  }
};
