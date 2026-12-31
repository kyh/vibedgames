import { COATS, FURS, SHEEP_BREEDS, WOLF_BREEDS } from "../shared/breeds.ts";
import type { Breed, Picks } from "../shared/breeds.ts";
import { SEATS, WOLVES } from "../shared/constants.ts";
import { seeded } from "../shared/random.ts";
import { newUnit } from "./world.ts";
import type { Team, World } from "./world.ts";

export interface Person {
  id: string;
  name: string;
  picks: Picks;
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

/** What someone's body is, on the side they play this round. */
export const guiseOf = ({ coat, fur, sheep, wolf }: Picks, team: Team) =>
  team === "wolf" ? { breed: wolf, skin: fur } : { breed: sheep, skin: coat };

const rarest = <T extends Breed>(breeds: readonly T[], taken: Breed[], rng: () => number) => {
  const count = (b: Breed) => taken.filter((t) => t === b).length;
  const least = Math.min(...breeds.map(count));
  const open = breeds.filter((b) => count(b) === least);

  return open[Math.floor(rng() * open.length)] ?? breeds[0];
};

const shuffled = (n: number, taken: number[], rng: () => number) =>
  Array.from({ length: n }, (_, i) => ({ i, roll: rng() + (taken.includes(i) ? 1 : 0) }))
    .toSorted((a, b) => a.roll - b.roll)
    .map(({ i }) => i);

/** Seat a round: those who have hunted least take the wolves, bots fill what is left with the types nobody picked. */
export const seatRound = (world: World, people: Person[], round: number) => {
  const rng = seeded(world.seed + 77);

  const line = people
    .slice(0, SEATS)
    .toSorted((a, b) => a.hunts - b.hunts || a.id.localeCompare(b.id));

  const hunters = huntersAmong(line.length, round);
  const spoken = new Set(line.map((p) => p.name));
  const names = BOT_NAMES.filter((n) => !spoken.has(n)).toSorted(() => rng() - 0.5);
  const seated = { sheep: 0, wolf: 0 };

  for (const [i, p] of line.entries()) {
    const team = i < hunters ? "wolf" : "sheep";
    const { breed, skin } = guiseOf(p.picks, team);
    world.spawn(newUnit(p.id, p.name, team, skin, false, breed), seated[team]);
    seated[team] += 1;
  }

  const worn = (team: Team) => [...world.units.values()].filter((u) => u.team === team);

  const looks = (team: Team, n: number) =>
    shuffled(
      n,
      worn(team).map((u) => u.skin),
      rng,
    );

  const skins = { sheep: looks("sheep", COATS), wolf: looks("wolf", FURS) };

  for (let i = 0; seated.wolf + seated.sheep < SEATS; i += 1) {
    const team = seated.wolf < WOLVES ? "wolf" : "sheep";
    const taken = worn(team).map((u) => u.breed);
    const breed = rarest<Breed>(team === "wolf" ? WOLF_BREEDS : SHEEP_BREEDS, taken, rng);
    const name = names[i] ?? "Bot";
    world.spawn(
      newUnit(`bot${i}`, name, team, skins[team][seated[team]] ?? 0, true, breed),
      seated[team],
    );
    seated[team] += 1;
  }
};
