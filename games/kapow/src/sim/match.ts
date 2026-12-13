import { GRID } from "../shared/constants.ts";
import { seeded } from "../shared/random.ts";
import { Bots } from "./bot.ts";
import { idx } from "./map.ts";
import { World, cellX, cellY, newBody } from "./world.ts";
import type { Body } from "./world.ts";

export interface Seat {
  id: string;
  name: string;
  skin: number;
  bot: boolean;
}

const BOT_NAMES = [
  "Fizz",
  "Kaboodle",
  "Pipsqueak",
  "Dynamo",
  "Wick",
  "Boomer",
  "Sparky",
  "Clank",
  "Fuse",
  "Pepper",
  "Mallow",
  "Scoot",
  "Nugget",
  "Crumpet",
  "Zapp",
  "Ruckus",
  "Tumble",
  "Biscuit",
  "Jinx",
  "Rocket",
  "Noodle",
  "Pickles",
  "Blip",
  "Gizmo",
  "Hush",
  "Taffy",
  "Rumble",
  "Snap",
  "Widget",
  "Sprout",
  "Bonbon",
  "Kettle",
  "Pogo",
  "Squash",
  "Doodle",
  "Muffin",
  "Ziggy",
  "Pebble",
  "Thimble",
  "Waffle",
  "Gumdrop",
  "Riff",
  "Cinder",
  "Tinker",
  "Bramble",
  "Flick",
  "Mochi",
  "Oddball",
];

export const botName = (i: number) =>
  `${BOT_NAMES[i % BOT_NAMES.length] ?? "Bot"}${i >= BOT_NAMES.length ? Math.floor(i / BOT_NAMES.length) + 1 : ""}`;

/** Fills the field to `size` with bots behind the people. */
export const fillSeats = (people: Seat[], size: number, skins: number, seed: number) => {
  const rng = seeded(seed + 0xb0_75);
  const seats: Seat[] = [...people];

  const offset = Math.floor(rng() * BOT_NAMES.length);

  for (let i = 0; seats.length < size; i += 1) {
    seats.push({
      bot: true,
      id: `bot${i}`,
      name: botName(i + offset),
      skin: Math.floor(rng() * skins),
    });
  }

  return seats;
};

/** Puts every seat on a spawn, shuffled by the round's seed. */
export const seatBodies = (world: World, seats: Seat[]) => {
  const rng = seeded(world.map.seed + 0x5e_a7);
  const spawns = [...world.map.spawns];

  for (let i = spawns.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const spawn = spawns[i] ?? 0;
    spawns[i] = spawns[j] ?? 0;
    spawns[j] = spawn;
  }

  for (const [i, seat] of seats.entries()) {
    const cell = spawns[i % spawns.length] ?? idx(1, 1, world.grid);

    const body = newBody(
      seat.id,
      seat.name,
      seat.skin,
      seat.bot,
      cellX(cell, world.grid),
      cellY(cell, world.grid),
    );

    world.bodies.set(seat.id, body);
  }
};

/**
 * The host's frame: bots think and walk, pick-ups go to whoever stands on
 * them, fuses run, the zone falls, and blasts and the zone take bodies.
 * `local` are the people this client simulates (its own body).
 */
export const stepHost = (
  world: World,
  bots: Bots,
  now: number,
  dt: number,
  local: Body[] = [],
  live = true,
) => {
  if (now >= world.go) {
    bots.step(world, now, dt, (body) => {
      world.placeBomb(body.id, world.bombCell(body), body.range, now);
    });
  }

  for (const body of world.bodies.values()) {
    if (body.bot) {
      world.collect(body, now);
    }
  }

  world.detonate(now);
  world.fallZone(now);

  if (live) {
    const judged = [...world.bodies.values()].filter((b) => b.bot);
    world.judge(now, [...judged, ...local], true);
  }

  world.cool(now);
};

/** A whole bots-only round, headless, for tests and tuning. */
export const playRound = (
  seed: number,
  size: number,
  opts: { dt?: number; until?: number; grid?: number } = {},
) => {
  const dt = opts.dt ?? 1 / 30;
  const grid = opts.grid ?? GRID;
  const world = new World(seed, size, 0, grid);
  seatBodies(world, fillSeats([], size, 8, seed));
  const bots = new Bots();
  const deaths: { t: number; cause: string }[] = [];
  let t = 0;

  while (t < (opts.until ?? 240) && world.alive() > 1) {
    stepHost(world, bots, t, dt);

    for (const event of world.drain()) {
      if (event.type === "death") {
        deaths.push({ cause: event.cause, t });
      }
    }

    t += dt;
  }

  return { deaths, t, world };
};
