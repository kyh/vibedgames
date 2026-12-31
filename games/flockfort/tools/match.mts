import { seeded } from "../src/shared/random.ts";
import { Bots } from "../src/sim/bot.ts";
import { inPen } from "../src/sim/map.ts";
import { seatRound } from "../src/sim/match.ts";
import { World } from "../src/sim/world.ts";

/** A whole round played by bots; what `match.mts` prints and the tests check. */
export const playRound = (seed: number) => {
  const world = new World(seed, 0);
  seatRound(world, [], 1);
  const bots = new Bots(seeded(seed));
  const tally = { catches: 0, rescues: 0, smashes: 0, strays: 0, stuck: 0 };
  let now = 0;

  while (!world.win && now < 400) {
    now += 1 / 20;
    bots.step(world, now, 1 / 20, () => false);
    world.step(now, 1 / 20);

    for (const e of world.drain()) {
      tally.catches += e.type === "catch" ? 1 : 0;
      tally.rescues += e.type === "rescue" ? 1 : 0;
      tally.smashes += e.type === "smash" ? 1 : 0;
    }

    for (const u of world.units.values()) {
      tally.strays += u.puff && !inPen(u.x, u.y) ? 1 : 0;
      tally.stuck += !u.puff && !u.hop && !world.fits(u, u.x, u.y) ? 1 : 0;
    }
  }

  return { ...tally, pieces: world.pieces.size, time: Math.round(now), win: world.win };
};

if (process.argv[1]?.endsWith("match.mts") === true) {
  const rounds = Number(process.argv[2] ?? 8);

  for (let seed = 1; seed <= rounds; seed += 1) {
    console.log(JSON.stringify(playRound(seed)));
  }
}
