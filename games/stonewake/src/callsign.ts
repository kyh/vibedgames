import { heroFor } from "./heroes.ts";
import { at } from "./state.ts";
import type { Fighter } from "./state.ts";

const marks = ["", " II", " III", " IV", " V", " VI", " VII", " VIII"];

/** What a fighter is called. The second Ren in the arena is Ren II. */
export const callsign = (fighters: readonly Pick<Fighter, "kit">[], seat: number) => {
  const { kit } = at(fighters, seat);
  let twins = 0;

  for (let i = 0; i < seat; i += 1) {
    twins += Number(at(fighters, i).kit === kit);
  }

  return `${heroFor(kit).name}${at(marks, twins)}`;
};

let fighters: readonly Pick<Fighter, "kit">[] = [];

/** Notes who is in the arena, for the names over their heads. */
export const enroll = (all: readonly Pick<Fighter, "kit">[]) => {
  fighters = all;
};

/** The name of a seat in the arena, or nothing before anyone is there. */
export const nameOf = (seat: number) => (seat < fighters.length ? callsign(fighters, seat) : "");
