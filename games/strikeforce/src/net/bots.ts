import { isJsonObject } from "@vibedgames/multiplayer";
import type { JsonRecord, JsonValue, PlayerMap } from "@vibedgames/multiplayer";
import { Vector3 } from "three";

import type { StrikeforceGame } from "../core/types.ts";
import { SoldierBrain } from "../soldier/soldier-brain.ts";
import type { Combatant, Orders, Profile, Shot } from "../soldier/soldier-brain.ts";
import { safestSpawn } from "./map.ts";
import type { Pose } from "./players.ts";
import type { Spawn } from "./map.ts";
import { q3 } from "./protocol.ts";
import { isBot } from "./rules.ts";
import type { Fighter, Point } from "./rules.ts";
import { nums } from "./wire.ts";

const PROFILE: Profile = {
  aim: {
    burst: [3, 6],
    cadence: 0.14,
    damage: 16,
    falloff: 0.011,
    headChance: 0.06,
    hit: 0.62,
    minHit: 0.12,
    pause: [0.45, 0.9],
    reaction: [0.45, 0.8],
  },
  gait: { accel: 12, hold: 22, pause: [0, 0.5], run: 4.5, strafe: 2.4, turn: 6, walk: 4.2 },
  senses: { cone: Math.cos((100 * Math.PI) / 180), lose: 1.5, range: 60, search: 4 },
};

const ROAM = 30;

interface Seat {
  brain: SoldierBrain;
  life: number;
}

export class Bots {
  private readonly brains = new Map<string, Seat>();
  private readonly game: StrikeforceGame;
  private readonly spawns: readonly Spawn[];
  private people: readonly Combatant[] = [];
  private live = false;
  private fire: ((shot: Shot) => void) | null = null;
  private readonly orders: Orders = {
    fire: (shot) => this.fire?.(shot),
    mayOpenFire: () => this.live,
    wander: (bot) => {
      const others = this.people.filter((p) => p.id !== bot.id);
      const near = others[Math.floor(Math.random() * others.length)];

      return this.game.physics.nav.randomPoint(
        near ? new Vector3(near.pos.x, 0, near.pos.z) : bot.pos,
        ROAM,
      );
    },
  };

  constructor(game: StrikeforceGame, spawns: readonly Spawn[]) {
    this.game = game;
    this.spawns = spawns;
  }

  /**
   * Think and move every bot seated in `roster`. `people` are the players
   * still standing; `seed` is where a bot was last seen, for a host that
   * inherits bots it did not place. `live`: shots count.
   */
  update(
    dt: number,
    roster: ReadonlyMap<string, Fighter>,
    people: readonly Combatant[],
    seed: (id: string) => Point | undefined,
    live: boolean,
    fire: (shot: Shot) => void,
  ) {
    for (const [id, bot] of this.brains) {
      if (!roster.has(id)) {
        bot.brain.stop(this.orders);
        this.brains.delete(id);
      }
    }

    this.live = live;
    this.fire = fire;
    this.people = [...people, ...this.standing(roster)];

    for (const [id, fighter] of roster) {
      if (!isBot(id)) {
        continue;
      }

      const bot = this.brains.get(id) ?? this.seat(id, fighter, seed(id));

      if (!fighter.alive) {
        bot.brain.stop(this.orders);
        continue;
      }

      if (bot.life !== fighter.life) {
        this.place(bot.brain);
        bot.life = fighter.life;
      }

      bot.brain.update(dt, this.people, this.orders);
    }
  }

  /** A bot was shot from `from`: it turns to deal with it. */
  alert(id: string, from: Point | undefined) {
    const bot = this.brains.get(id);

    if (bot && from) {
      bot.brain.investigate(from);
    }
  }

  /** Every bot's body, for BOTS_KEY: `{ [id]: [t, x, y, z, yaw, pitch, alive, life] }`. */
  encode(now: number, roster: ReadonlyMap<string, Fighter>) {
    const out: JsonRecord = {};

    for (const [id, { brain }] of this.brains) {
      const fighter = roster.get(id);
      out[id] = [
        Math.round(now),
        q3(brain.pos.x),
        q3(brain.pos.y),
        q3(brain.pos.z),
        q3(brain.yaw),
        q3(brain.pitch),
        fighter?.alive === true ? 1 : 0,
        fighter?.life ?? 0,
      ];
    }

    return out;
  }

  /** Where this host's sim has bot `id` now, or null for a bot it does not run. */
  pose(id: string, roster: ReadonlyMap<string, Fighter>) {
    const seat = this.brains.get(id);
    const fighter = roster.get(id);

    if (!seat || !fighter) {
      return null;
    }

    const { brain } = seat;

    return {
      alive: fighter.alive,
      crouch: 0,
      pitch: brain.pitch,
      x: brain.pos.x,
      y: brain.pos.y,
      yaw: brain.yaw,
      z: brain.pos.z,
    } satisfies Pose;
  }

  private seat(id: string, fighter: Fighter, from: Point | undefined) {
    const brain = new SoldierBrain(id, this.game.physics, PROFILE);
    const bot = { brain, life: from ? fighter.life : -1 };

    if (from) {
      brain.place(from, 0, this.orders);
    }

    this.brains.set(id, bot);

    return bot;
  }

  private standing(roster: ReadonlyMap<string, Fighter>) {
    const out: Combatant[] = [];

    for (const [id, { brain }] of this.brains) {
      if (roster.get(id)?.alive === true) {
        out.push({ crouch: false, id, moving: true, pos: brain.pos });
      }
    }

    return out;
  }

  private place(brain: SoldierBrain) {
    const spawn = safestSpawn(
      this.spawns,
      this.people.filter((p) => p.id !== brain.id).map((p) => p.pos),
    );

    if (spawn) {
      brain.place(spawn.pos, spawn.yaw, this.orders);
    }
  }
}

/**
 * The bots in a BOTS_KEY record as player reports, so `Players` treats them
 * like anyone else. Alive and life ride with each body, on its timeline.
 */
export const botPlayers = (
  raw: JsonValue | undefined,
  roster: ReadonlyMap<string, Fighter> | undefined,
) => {
  const out: PlayerMap = {};

  if (!isJsonObject(raw) || !roster) {
    return out;
  }

  for (const [id, body] of Object.entries(raw)) {
    const v = nums(body, 8);
    const fighter = roster.get(id);

    if (!v || !fighter) {
      continue;
    }

    const [t = 0, x = 0, y = 0, z = 0, yaw = 0, pitch = 0, alive = 0, life = 0] = v;
    out[id] = {
      id,
      state: {
        a: alive,
        c: 0,
        d: 1,
        hp: fighter.hp,
        l: life,
        pitch,
        t,
        x,
        y,
        yaw,
        z,
      },
    };
  }

  return out;
};
