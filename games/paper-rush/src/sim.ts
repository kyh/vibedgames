import { Brain } from "./bots.ts";
import { ability, fire, heal, moveBlades, ram, reload, shift } from "./combat.ts";
import type { Court } from "./map.ts";
import { district } from "./map.ts";
import { distance, floor, move } from "./motion.ts";
import { Actor, base, heroes, newFlag } from "./roster.ts";
import type { Blade, Flag, Hero, Input, SimEvent, Team, World } from "./roster.ts";

export { heroes, heroIds } from "./roster.ts";

export { visible } from "./motion.ts";

export type { Actor, Blade, Flag, Hero, Input, Pack, Point, SimEvent, Team } from "./roster.ts";

const countdown = (time: number, dt: number) => (time < dt + 1e-6 ? 0 : time - dt);

const tick = (actor: Actor, dt: number) => {
  actor.fire = countdown(actor.fire, dt);
  actor.shift = countdown(actor.shift, dt);
  actor.ability = countdown(actor.ability, dt);
  actor.shield = countdown(actor.shield, dt);
  actor.haste = countdown(actor.haste, dt);
  actor.slow = countdown(actor.slow, dt);
  actor.boost = countdown(actor.boost, dt);
  actor.invulnerable = countdown(actor.invulnerable, dt);

  if (actor.reload > 0) {
    actor.reload = countdown(actor.reload, dt);

    if (actor.reload === 0) {
      actor.ammo = heroes[actor.hero].ammo;
    }
  }
};

const touching = (actor: Actor, flag: Flag) =>
  distance(actor, flag) < 1.55 && Math.abs(actor.y - flag.y) < 1.65;

const offense: Hero[] = [0, 3, 6, 7];
const tanks: Hero[] = [1, 4, 8];
const supports: Hero[] = [2, 5, 9];

const squads = (player: Actor, random: () => number) => {
  const roster = [player];

  const recruit = (pool: Hero[]) => {
    const available = pool.filter((id) => !roster.some((a) => a.hero === id));
    const hero = available[Math.floor(random() * available.length)];

    if (hero === undefined) {
      throw new Error("No available hero for this role");
    }

    roster.push(new Actor(roster.length, hero));
  };

  recruit(tanks.includes(player.hero) ? supports : tanks);
  recruit(offense.includes(player.hero) ? supports : offense);
  recruit(offense);
  recruit(tanks);
  recruit(supports);

  return roster;
};

export class Match implements World {
  readonly player: Actor;
  readonly actors: Actor[];
  readonly score: [number, number] = [0, 0];
  readonly flags: [Flag, Flag] = [newFlag(0), newFlag(1)];
  readonly court: Court;
  readonly packs;
  readonly blades: Blade[] = [];
  readonly events: SimEvent[] = [];
  elapsed = 0;
  remaining = 240;
  winner: Team | null = null;
  private seed: number;
  private readonly brains = new Map<Actor, Brain>();

  constructor(hero: Hero, seed = Date.now(), court: Court = district) {
    this.court = court;
    this.packs = court.packs.map((p) => ({ ...p, cooldown: 0 }));
    this.seed = Math.abs(seed) % 4_294_967_296;
    this.player = new Actor(0, hero);
    this.actors = squads(this.player, () => this.random());

    for (const a of this.actors.slice(1)) {
      const brain = new Brain();
      this.brains.set(a, brain);
      brain.reset(this, a);
    }
  }

  random() {
    this.seed = (this.seed * 1_664_525 + 1_013_904_223) % 4_294_967_296;

    return this.seed / 4_294_967_296;
  }

  private turn(a: Actor, dt: number, playerInput: Input) {
    const brain = this.brains.get(a);

    if (a.hp <= 0) {
      a.respawn = countdown(a.respawn, dt);

      if (a.respawn === 0) {
        a.revive();
        brain?.reset(this, a);
        this.events.push({ actor: a.id, type: "respawn" });
      }

      return;
    }

    tick(a, dt);
    const input = brain ? brain.input(this, a, dt) : playerInput;
    a.yaw = input.yaw;
    a.pitch = input.pitch;

    if (input.jump && a.grounded) {
      a.vy = 8.18;
      this.events.push({ actor: a.id, type: "jump" });
    }

    if (input.shift) {
      shift(this, a);
    }

    const charging = a.hero === 4 && a.dash > 0;
    move(a, input, dt, this.actors, this.court.boxes);

    if (charging) {
      ram(this, a);
    }

    if (input.ability) {
      ability(this, a);
    }

    if (input.reload) {
      reload(this, a);
    }

    if (input.fire || a.burst > 0) {
      fire(this, a);
    }

    if (this.elapsed - a.lastHit > 4.5) {
      a.hp = Math.min(heroes[a.hero].hp, a.hp + dt * 18);
    }

    for (const pack of this.packs) {
      if (
        pack.cooldown === 0 &&
        a.y <= 1.5 &&
        a.hp < heroes[a.hero].hp &&
        distance(a, pack) < 1.3
      ) {
        heal(this, a, a, 90);
        pack.cooldown = 10;
      }
    }
  }

  private updateFlag(flag: Flag, dt: number) {
    if (flag.carrier !== null) {
      const a = this.actors[flag.carrier];

      if (!a) {
        return;
      }

      flag.x = a.x;
      flag.y = a.y;
      flag.z = a.z;

      if (a.hp <= 0) {
        flag.carrier = null;
        flag.y = floor(flag, this.court.boxes);
        flag.returnIn = 12;
        this.events.push({ action: "drop", actor: a.id, team: flag.team, type: "flag" });
      }

      return;
    }

    if (!flag.home) {
      flag.returnIn = countdown(flag.returnIn, dt);
      const ally = this.actors.find((a) => a.team === flag.team && a.hp > 0 && touching(a, flag));

      if (ally || flag.returnIn === 0) {
        Object.assign(flag, newFlag(flag.team));
        this.events.push({
          action: "return",
          actor: ally?.id ?? null,
          team: flag.team,
          type: "flag",
        });

        return;
      }
    }

    const thief = this.actors.find((a) => a.team !== flag.team && a.hp > 0 && touching(a, flag));

    if (thief) {
      if (flag.home) {
        thief.shield = Math.max(thief.shield, 2);
      }

      flag.home = false;
      flag.returnIn = 0;
      flag.carrier = thief.id;
      flag.x = thief.x;
      flag.y = thief.y;
      flag.z = thief.z;
      this.events.push({ action: "take", actor: thief.id, team: flag.team, type: "flag" });
    }
  }

  step(dt: number, input: Input) {
    if (this.winner !== null) {
      return;
    }

    this.elapsed += dt;
    this.remaining = countdown(this.remaining, dt);

    for (const pack of this.packs) {
      pack.cooldown = countdown(pack.cooldown, dt);
    }

    for (const a of this.actors) {
      this.turn(a, dt, input);
    }

    moveBlades(this, dt);

    for (const flag of this.flags) {
      this.updateFlag(flag, dt);
    }

    for (const flag of this.flags) {
      if (flag.carrier === null) {
        continue;
      }

      const a = this.actors[flag.carrier];

      if (!a || !this.flags[a.team].home || distance(a, base(a.team)) > 1.9 || a.y > 1.65) {
        continue;
      }

      this.score[a.team] += 1;
      a.captures += 1;
      this.events.push({ action: "capture", actor: a.id, team: flag.team, type: "flag" });
      Object.assign(flag, newFlag(flag.team));
    }

    const [blue, red] = this.score;

    if (blue !== red && (this.remaining === 0 || blue >= 3 || red >= 3)) {
      this.winner = blue > red ? 0 : 1;
    }
  }
}
