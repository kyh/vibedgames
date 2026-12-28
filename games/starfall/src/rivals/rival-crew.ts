import type { HostCombat } from "../net/host-combat.ts";
import type { Salvo } from "../net/intents.ts";
import { now as simNow } from "../shared/clock.ts";
import {
  INVULNERABLE_MS,
  ITEM_PICKUP_RADIUS,
  KNOCK_GAP_MS,
  POINTS,
  RESPAWN_DELAY_MS,
  RESPAWN_RING_MAX,
  RESPAWN_RING_MIN,
  SHOP_GUARD_MS,
  SPECIAL_WEAPON_DURATION_MS,
  WEAPONS_SPECIAL,
  enemyPoints,
} from "../shared/constants.ts";
import type { PlayerNetState, SharedState, Vec } from "../shared/constants.ts";
import { gunsOf, ownGun, scalePickup } from "../shared/guns.ts";
import { NOISE_AFTER, addNoise, settleNoise } from "../shared/noise.ts";
import { HOLD_KIND_MAX, ORE_IRON, ORE_LUMEN, ORE_SPECS, holdTotal } from "../shared/ore.ts";
import { rand } from "../shared/rng.ts";
import { PATHS, buySkill, digOf, oreYield, spillHold } from "../shared/upgrades.ts";
import type { Link } from "../state/link.ts";
import type { TargetRef } from "../sys/beam.ts";
import { REFINE_EVERY, knockLoose } from "../sys/cargo.ts";
import { flyShip } from "../sys/flight.ts";
import { QUAKE_GAP_MS, STOLEN_IRON, breakCover, reachNow, thrillOf } from "../sys/perks.ts";
import { itemClaimKey, shardClaimKey } from "../sys/pickups.ts";
import { MEND_PER_ORE, SIPHON_HEAL } from "../sys/progression.ts";
import type { Rocks } from "../sys/rocks.ts";
import { salvoOf } from "../sys/shooter-hits.ts";
import type { Landing } from "../sys/shooter-hits.ts";
import type { FireSpec } from "../sys/volley.ts";
import { OreFields } from "./ore-fields.ts";
import type { Arena } from "./rival-arena.ts";
import { pullTrigger, rivalExtra } from "./rival-guns.ts";
import { meetHazards } from "./rival-harm.ts";
import type { Hazards } from "./rival-harm.ts";
import { isRival, newRivalId } from "./rival-id.ts";
import { nextSkill, putBy, think, usableGun } from "./rival-mind.ts";
import { handle } from "./rival-moves.ts";
import { newRival, rivalState } from "./rival.ts";
import type { Rival } from "./rival.ts";
import { WayFinder } from "./way-finder.ts";

const CLAIM_MS = 25_000;
const ASK_MS = 5000;
const GRUDGE_MS = 9000;
const SPARE_MS = 60_000;
const SPAWN_CLEAR = 1000;
const SPAWN_ROOM = 40;
const RAM_ROCK_SPEED = 40;
const QUIT_ODDS = 0.12;
const SETTLE_MS = 160;

/** What the crew needs of the rest of the game. */
export interface CrewHooks {
  /** A rival fires: fly it here, and tell whoever could see it. */
  fire: (r: Rival, spec: FireSpec) => void;
  /** A player brought a rival down. */
  killedBy: (player: string, victim: string) => void;
}

export interface CrewDeps {
  world: SharedState;
  link: Link;
  rocks: Rocks;
  hostCombat: HostCombat;
  hooks: CrewHooks;
}

interface Asked {
  who: string;
  at: number;
  take: (r: Rival) => void;
}

interface Blow {
  by: string;
  target: TargetRef;
  power: number;
  at: Vec;
}

const spot = (r: Rival) => ({ x: r.pilot.shipX, y: r.pilot.shipY }) satisfies Vec;

const refit = (r: Rival) => {
  const { pilot } = r;
  const guns = gunsOf(pilot.skills);
  pilot.weapon = pilot.specialBase ? scalePickup(pilot.specialBase, guns) : ownGun(guns);
};

const wearOff = (r: Rival, now: number) => {
  const { pilot } = r;

  for (const [kind, until] of pilot.boosts) {
    if (now >= until) {
      pilot.boosts.delete(kind);
    }
  }

  if (pilot.specialBase && now >= pilot.weaponUntil) {
    pilot.specialBase = null;
    refit(r);
  }
};

const shop = (r: Rival, now: number) => {
  const { hull, mind, pilot } = r;

  if (mind.dockedAt === 0) {
    mind.dockedAt = now;
    mind.buyAt = now + 900 + rand() * 1600;
  }

  if ((mind.goal.kind !== "shop" && mind.goal.kind !== "flee") || now < mind.buyAt) {
    return;
  }

  const next = nextSkill(r);
  const before = hull.max;

  if (next && buySkill(pilot.skills, pilot.hold, next)) {
    hull.hp += hull.max - before;
    mind.buyAt = now + 500 + rand() * 900;
    refit(r);
  } else {
    putBy(r);
  }
};

const bank = (r: Rival, kind: number, count: number) => {
  const { hold, skills } = r.pilot;
  hold.set(kind, Math.min(HOLD_KIND_MAX, (hold.get(kind) ?? 0) + count));

  if (skills.has("mend")) {
    r.hull.heal(MEND_PER_ORE * count);
  }
};

/**
 * The rivals the host flies, by the rules a player's ship goes by: the same
 * flight, guns, digging, hold, shops and shield. What they do reaches the room
 * the way a player's doings would, so nothing else has to know they are not
 * people. Host only; everyone else draws them (RivalFeed).
 */
export class RivalCrew {
  readonly rivals = new Map<string, Rival>();

  private readonly fields: OreFields;

  private readonly ways: WayFinder;

  private readonly asked = new Map<string, Asked>();

  private readonly salvos = new Map<string, Map<string, Salvo>>();

  private blows: Blow[] = [];

  private readonly upSince = new Map<string, number>();

  private ships = new Map<string, PlayerNetState>();

  private readonly world: SharedState;

  private readonly link: Link;

  private readonly rocks: Rocks;

  private readonly hostCombat: HostCombat;

  private readonly hooks: CrewHooks;

  constructor(deps: CrewDeps) {
    this.world = deps.world;
    this.link = deps.link;
    this.rocks = deps.rocks;
    this.hostCombat = deps.hostCombat;
    this.hooks = deps.hooks;
    this.fields = new OreFields(deps.rocks.terrain);
    this.ways = new WayFinder(deps.rocks.terrain);
  }

  /** Send them all home: this client no longer hosts, or starts over. */
  clear() {
    this.rivals.clear();
    this.asked.clear();
    this.salvos.clear();
    this.blows = [];
    this.upSince.clear();
    this.ways.forget();
  }

  /** Fly on what another host flew, from what the room last heard of it. */
  adopt(states: ReadonlyMap<string, PlayerNetState>, now: number) {
    for (const [id, st] of states) {
      const r = newRival(id, now);
      const { hull, pilot } = r;

      for (const skill of st.skills) {
        pilot.skills.add(skill);
      }

      Object.assign(pilot, {
        alive: st.alive,
        hold: new Map(st.hold),
        respawnAt: st.alive ? 0 : now + RESPAWN_DELAY_MS,
        shipAngle: st.angle,
        shipVX: st.vx,
        shipVY: st.vy,
        shipX: st.x,
        shipY: st.y,
        spawned: true,
      });
      hull.hp = st.shieldHp;
      pilot.noise.level = Math.min(NOISE_AFTER, st.noise);
      r.score = st.roundScore;
      refit(r);
      this.rivals.set(id, r);
    }
  }

  /** Someone new turns up, on a path few others have taken. */
  join(now: number, players: readonly Vec[]) {
    const id = newRivalId(this.rarePath());
    const r = newRival(id, now);
    this.rivals.set(id, r);
    this.spawn(r, now, players);
  }

  /** A rival leaves for good, and its ore stays behind as a player's would. */
  leave(id: string, now: number) {
    const r = this.rivals.get(id);

    if (r?.pilot.alive === true && holdTotal(r.pilot.hold) > 0) {
      this.hostCombat.hostSpill(id, { ore: r.pilot.hold, ...spot(r) }, now);
    }

    this.rivals.delete(id);
  }

  private rarePath() {
    const count = (path: Rival["nature"]["path"]) =>
      [...this.rivals.values()].filter((r) => r.nature.path === path).length;

    const paths = PATHS.map((path) => ({ n: count(path) + rand(), path }));

    return paths.toSorted((a, b) => a.n - b.n)[0]?.path ?? "gunner";
  }

  /** The round turned: everyone starts from nothing on the new map. */
  turnRound(now: number, players: readonly Vec[]) {
    this.ways.forget();
    this.asked.clear();
    this.salvos.clear();
    this.blows = [];

    for (const id of this.rivals.keys()) {
      const r = newRival(id, now);
      this.rivals.set(id, r);
      this.spawn(r, now, players);
    }
  }

  private spawn(r: Rival, now: number, players: readonly Vec[]) {
    const mid = { x: this.world.playW / 2, y: this.world.playH / 2 };
    let best: Vec = mid;
    let bestGap = -1;

    for (let i = 0; i < 12 && bestGap < SPAWN_CLEAR; i += 1) {
      const p = this.rocks.openRing(mid, RESPAWN_RING_MIN, RESPAWN_RING_MAX, SPAWN_ROOM, rand);
      const gap = p ? Math.min(...players.map((q) => Math.hypot(q.x - p.x, q.y - p.y))) : -1;

      if (p && gap > bestGap) {
        best = p;
        bestGap = gap;
      }
    }

    const { hull, pilot } = r;
    pilot.shipX = best.x;
    pilot.shipY = best.y;
    pilot.shipVX = 0;
    pilot.shipVY = 0;
    pilot.shipAngle = rand() * Math.PI * 2;
    pilot.alive = true;
    pilot.spawned = true;
    pilot.respawnAt = 0;
    pilot.foughtAt = 0;
    pilot.hiddenUntil = 0;
    pilot.specialBase = null;
    pilot.invulnUntil = now + INVULNERABLE_MS;
    refit(r);
    hull.restore();
    r.mind.goal = { kind: "roam", to: { x: 0, y: 0 } };
    r.mind.thinkAt = 0;
    r.mind.stuckAt = now;
  }

  /** One frame: every rival thinks, flies, shoots, digs, scoops and shops.
   *  `players` are the people's ships, by id. */
  step(players: ReadonlyMap<string, PlayerNetState>, t: number, now: number, dt: number) {
    if (this.rocks.terrain.seed === 0) {
      return;
    }

    this.fields.survey();
    this.ships = new Map(players);

    for (const r of this.rivals.values()) {
      this.ships.set(r.id, rivalState(r, this.rocks.round, t, now));
    }

    for (const id of this.upSince.keys()) {
      if (!this.ships.has(id)) {
        this.upSince.delete(id);
      }
    }

    for (const [id, st] of this.ships) {
      if (!st.alive) {
        this.upSince.delete(id);
      } else if (!this.upSince.has(id)) {
        this.upSince.set(id, now);
      }
    }

    const arena: Arena = {
      crew: this.rivals,
      dt,
      fields: this.fields,
      now,
      owed: (shard) => this.hostCombat.owed(shard, now),
      roundStart: this.rocks.roundStart,
      routed: false,
      ships: this.ships,
      terrain: this.rocks.terrain,
      upSince: this.upSince,
      ways: this.ways,
      world: this.world,
    };

    const people = [...players.values()];

    for (const r of this.rivals.values()) {
      settleNoise(r.pilot.noise, r.pilot.alive, now, dt);

      if (r.pilot.alive) {
        this.fly(r, arena, t);
      } else if (now >= r.pilot.respawnAt) {
        this.comeBack(r, now, people);
      }
    }

    for (const [key, { at }] of this.asked) {
      if (now - at > ASK_MS) {
        this.asked.delete(key);
      }
    }
  }

  private comeBack(r: Rival, now: number, people: readonly Vec[]) {
    if (rand() < QUIT_ODDS) {
      this.rivals.delete(r.id);
    } else {
      this.spawn(r, now, people);
    }
  }

  /** Every rival as the room sees it. */
  states(t: number, now: number) {
    return new Map(
      Array.from(this.rivals, ([id, r]) => [id, rivalState(r, this.rocks.round, t, now)]),
    );
  }

  private fly(r: Rival, arena: Arena, t: number) {
    const { hull, pilot } = r;
    const { dt, now, terrain } = arena;
    think(r, arena);
    const { fire, lock, steer } = handle(r, arena);
    const docked = terrain.shopAt(pilot.shipX, pilot.shipY) !== null;

    flyShip(pilot, steer, dt, {
      cut: (x, y, radius, power) => this.cut(r.id, x, y, radius, power),
      docked,
      playH: this.world.playH,
      playW: this.world.playW,
      rams: (thrusting) =>
        pilot.skills.has("breach") &&
        (thrusting || Math.hypot(pilot.shipVX, pilot.shipVY) > RAM_ROCK_SPEED),
      terrain,
    });

    const ready = fire && !docked && now >= hull.phasedUntil;

    for (const spec of pullTrigger(r, ready, lock, dt * 1000, t, now)) {
      this.hooks.fire(r, spec);
    }

    hull.tick(now, dt);
    wearOff(r, now);

    if (docked) {
      shop(r, now);
    } else {
      r.mind.dockedAt = 0;
    }

    this.scoop(r, now);
  }

  /** Cut rock for a rival, as wide and hard as its ship digs. */
  cut(id: string, x: number, y: number, radius: number, power: number) {
    const r = this.rivals.get(id);

    if (!r) {
      return 0;
    }

    const dig = digOf(r.pilot.skills);
    const now = simNow();
    const removed = this.rocks.cut(x, y, radius * dig.width, power * dig.power, now, false);
    addNoise(r.pilot.noise, removed, now);

    return removed;
  }

  private scoop(r: Rival, now: number) {
    if (!this.link.canClaim || now < r.hull.phasedUntil) {
      return;
    }

    const { shipX, shipY } = r.pilot;
    const reach = reachNow(r.pilot);
    const near = (p: Vec, by = reach) => Math.hypot(p.x - shipX, p.y - shipY) <= by;

    for (const piece of this.rocks.terrain.looseNear(shipX, shipY, reach)) {
      if (near(piece) && now - piece.bornAt > SETTLE_MS) {
        const key = this.rocks.claimKey(piece.idx);

        if (this.asked.has(key)) {
          continue;
        }

        this.ask(key, r, now, (one) => {
          const kind = refined(one, piece.kind);
          const count = oreYield(one.pilot.skills);
          bank(one, kind, count);
          one.score += (ORE_SPECS.get(kind)?.points ?? 0) * count;
        });

        if (!this.rocks.grabFor(piece.idx, now)) {
          this.asked.delete(key);
        }
      }
    }

    const shards = this.world.shards.filter((s) => near(s) && !this.hostCombat.owed(s.id, now));

    for (const s of shards) {
      this.world.shards.splice(this.world.shards.indexOf(s), 1);
      const key = shardClaimKey(s.id);
      this.ask(key, r, now, (one) => {
        bank(one, s.kind, s.count);
      });
      this.link.claim(key, CLAIM_MS);
    }

    const gun = this.world.items.find(
      (it) => it.kind === "weapon" && usableGun(it.weaponIdx) && near(it, ITEM_PICKUP_RADIUS),
    );

    if (gun?.kind === "weapon" && r.pilot.specialBase === null) {
      this.world.items.splice(this.world.items.indexOf(gun), 1);
      const key = itemClaimKey(gun.id);
      this.ask(key, r, now, (one) => {
        one.pilot.specialBase = WEAPONS_SPECIAL[gun.weaponIdx] ?? null;
        one.pilot.weaponUntil = simNow() + SPECIAL_WEAPON_DURATION_MS;
        refit(one);
      });
      this.link.claim(key, CLAIM_MS);
    }
  }

  private ask(key: string, r: Rival, now: number, take: (r: Rival) => void) {
    this.asked.set(key, { at: now, take, who: r.id });
  }

  /** A claim's answer: what a rival reached for is its own, or someone else's. */
  onClaim(key: string, owner: string | null) {
    const asked = this.asked.get(key);
    this.asked.delete(key);
    const r = asked && owner === this.link.myId ? this.rivals.get(asked.who) : undefined;

    if (asked && r?.pilot.alive === true) {
      asked.take(r);
    }
  }

  /** One of a rival's shots landed on something. It counts at the end of the
   *  frame (`settle`), with the rest. */
  landed(by: string, hit: Landing) {
    if (hit.target.kind === "player") {
      this.struck(hit.target.id, by, salvoOf(hit));
    } else {
      this.blows.push({ at: hit.at, by, power: hit.power, target: hit.target });
    }
  }

  /** A ship's shots landed on a rival. */
  struck(id: string, by: string, hit: Salvo) {
    const all = this.salvos.get(id) ?? new Map<string, Salvo>();
    const sum = all.get(by);

    if (sum) {
      sum.blast += hit.blast;
      sum.shot += hit.shot;
      sum.heavy ||= hit.heavy;
    } else {
      all.set(by, { ...hit, at: { ...hit.at } });
    }

    this.salvos.set(id, all);
  }

  /** The frame's shots have all flown: count what they hit. */
  settle(now: number, dt: number) {
    for (const blow of this.blows.splice(0)) {
      this.land(blow, now);
    }

    const hazards: Hazards = {
      dt,
      hostCombat: this.hostCombat,
      hurt: (r, amount, at, by) => {
        this.hurt(r, amount, at, by, now);
      },
      now,
      rammed: (r) => {
        this.quake(r, now);
      },
      ships: this.ships,
      threw: (r, angle) => {
        this.extra(r, "reflect", spot(r), angle);
      },
      world: this.world,
    };

    for (const r of this.rivals.values()) {
      const salvos = this.salvos.get(r.id);

      if (this.sheltered(r, now)) {
        continue;
      }

      for (const [by, salvo] of salvos ?? []) {
        this.takeSalvo(r, by, salvo, now);
      }

      meetHazards(r, hazards);
    }

    this.salvos.clear();
  }

  private sheltered(r: Rival, now: number) {
    const { foughtAt, shipX, shipY } = r.pilot;

    return (
      this.rocks.terrain.shopAt(shipX, shipY) !== null &&
      (foughtAt === 0 || now - foughtAt >= SHOP_GUARD_MS)
    );
  }

  private takeSalvo(r: Rival, by: string, salvo: Salvo, now: number) {
    const got = r.pilot.alive ? r.hull.salvo(by, salvo, now) : null;

    if (!got) {
      return;
    }

    const from = this.ships.get(by) ?? salvo.at;

    if (got.thrown) {
      this.extra(r, "reflect", spot(r), Math.atan2(from.y - r.pilot.shipY, from.x - r.pilot.shipX));
    }

    this.hurt(r, got.drain, salvo.at, by, now);
    const robs = this.ships.get(by)?.skills.has("steal") === true;

    if (robs && r.pilot.alive && now - r.knockedAt >= KNOCK_GAP_MS) {
      const lost = knockLoose(r.pilot.hold, spot(r), from);

      if (lost) {
        r.knockedAt = now;
        this.hostCombat.hostKnock(r.id, lost, now);
      }
    }
  }

  private hurt(r: Rival, amount: number, at: Vec, by: string | null, now: number) {
    if (by !== null) {
      const sore = r.mind.grudges.get(by);
      const harm = amount + (sore && sore.until > now ? sore.harm : 0);
      r.mind.grudges.set(by, { harm, until: now + GRUDGE_MS });
      r.mind.thinkAt = Math.min(r.mind.thinkAt, now + 120);
    }

    if (r.hull.drain(amount, at, now) === "dead") {
      this.die(r, by, now);
    }
  }

  private die(r: Rival, by: string | null, now: number) {
    const { pilot } = r;
    pilot.alive = false;
    pilot.respawnAt = now + RESPAWN_DELAY_MS + rand() * 1500;
    pilot.boosts.clear();
    const at = spot(r);
    const ore = spillHold(pilot.skills, pilot.hold);

    if (holdTotal(ore) > 0) {
      this.hostCombat.hostSpill(r.id, { ore, ...at }, now);
    }

    if (by === null) {
      return;
    }

    if (isRival(by)) {
      this.killed(by, { id: r.id, kind: "player" }, at, POINTS.PLAYER_KILL, now);
    } else {
      this.hooks.killedBy(by, r.id);
    }
  }

  private land({ at, by, power, target }: Blow, now: number) {
    const w = this.world;

    switch (target.kind) {
      case "enemy": {
        const e = w.enemies.find((one) => one.id === target.id);
        this.hostCombat.hostHandleHit({
          damage: power * 100,
          id: target.id,
          kind: "enemy",
          kx: 0,
          ky: 0,
        });

        if (e && !w.enemies.includes(e)) {
          this.killed(by, target, e, enemyPoints(e), now);
        }

        break;
      }

      case "asteroid": {
        const a = w.asteroids.find((one) => one.id === target.id);
        this.hostCombat.hostHandleHit({ damage: power, id: target.id, kind: "asteroid" });

        if (a && !w.asteroids.includes(a)) {
          this.killed(by, target, a, POINTS.ASTEROID_DESTROY, now);
        }

        break;
      }

      case "ufo": {
        const had = w.ufo !== null;
        this.hostCombat.hostHandleHit({ damage: power, kind: "ufo" });

        if (had && w.ufo === null) {
          this.killed(by, target, at, POINTS.UFO_DESTROY, now);
        }

        break;
      }

      case "player": {
        break;
      }

      default: {
        target satisfies never;
      }
    }
  }

  /** A rival destroyed something: its points, and whatever its skills do on a kill. */
  killed(by: string, victim: TargetRef, at: Vec, points: number, now: number) {
    const r = this.rivals.get(by);

    if (!r) {
      return;
    }

    const { alive, skills } = r.pilot;
    r.score += points;

    if (victim.kind === "player" && !isRival(victim.id)) {
      r.mind.spared.set(victim.id, now + SPARE_MS);
      r.mind.grudges.delete(victim.id);
    }

    if (!alive) {
      return;
    }

    if (skills.has("drain")) {
      r.hull.heal(SIPHON_HEAL[victim.kind], true);
    }

    if (skills.has("shrapnel")) {
      this.extra(r, "shrapnel", at, rand() * Math.PI * 2, victim);
    }

    if (skills.has("steal") && victim.kind === "enemy") {
      bank(r, ORE_IRON, STOLEN_IRON);
    }

    thrillOf(r.pilot, victim, now);
  }

  private quake(r: Rival, now: number) {
    r.pilot.foughtAt = now;

    if (r.pilot.skills.has("quake") && now - r.quakeAt >= QUAKE_GAP_MS) {
      r.quakeAt = now;
      this.extra(r, "quake", spot(r), r.pilot.shipAngle);
    }
  }

  private extra(
    r: Rival,
    which: Parameters<typeof rivalExtra>[0],
    at: Vec,
    angle: number,
    lock: TargetRef | null = null,
  ) {
    breakCover(r.pilot, simNow());
    this.hooks.fire(r, rivalExtra(which, at, angle, this.link.serverNow(), lock));
  }
}

const refined = (r: Rival, kind: number) => {
  if (kind !== ORE_IRON || !r.pilot.skills.has("refine")) {
    return kind;
  }

  r.smelted = (r.smelted + 1) % REFINE_EVERY;

  return r.smelted === 0 ? ORE_LUMEN : kind;
};
