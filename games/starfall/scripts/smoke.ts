import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";

import { OFFLINE_PLAYER_ID, applyPatch, diffState } from "@vibedgames/multiplayer";
import { gunsOf, packGuns, scalePickup, unpackGuns } from "../src/shared/guns.ts";
import {
  PATHS,
  SKILL_IDS,
  buySkill,
  buyable,
  downTree,
  isSkill,
  offer,
  packSkills,
  TIER_MAX,
  stripSkills,
  unpackSkills,
} from "../src/shared/upgrades.ts";
import type { Skill } from "../src/shared/upgrades.ts";
import { natureOf, newRivalId } from "../src/rivals/rival-id.ts";
import {
  RIVALS_HOT_KEY,
  RIVALS_KEY,
  encodeRivals,
  readRivalPoses,
  readRivals,
} from "../src/rivals/rival-wire.ts";
import { newRival, rivalState } from "../src/rivals/rival.ts";
import type { PatchOp } from "@vibedgames/multiplayer";

import { BattleBeatDirector, dangerBattleBeat } from "../src/render/battle-beat.ts";
import type { BattleBeatInput } from "../src/render/battle-beat.ts";
import { BossEncounters } from "../src/render/boss-encounters.ts";
import type { BossObservation } from "../src/render/boss-encounters.ts";
import {
  enemyChargeDuration,
  enemyChargeProgress,
  usesLockedAim,
} from "../src/render/charge-progress.ts";
import { FIRE_BASE, decodeFire, encodeFire } from "../src/net/fire-wire.ts";
import { HostIntents, readIntents } from "../src/net/intents.ts";
import type { IntentBatch } from "../src/net/intents.ts";
import { Swarms } from "../src/net/swarms.ts";
import type { SwarmsDeps } from "../src/net/swarms.ts";
import { asWireRecord } from "../src/net/wire-read.ts";
import type { WireRecord } from "../src/net/wire-read.ts";
import {
  ASTEROIDS_KEY,
  DETAILS_KEY,
  DRIFT_PX,
  EPOCH_KEY,
  HOT_KEY,
  SHOTS_KEY,
  encodeWorld,
  readAsteroidRow,
  readEnemyDetail,
  readShotRow,
  readStandings,
  toSim,
  encodeLoud,
  encodeSwarm,
  readLoud,
  readSwarms,
} from "../src/net/world-wire.ts";
import { HOLD_KIND_MAX, ORE_CORE, ORE_IRON, ORE_LUMEN } from "../src/shared/ore.ts";
import type { Hold } from "../src/shared/ore.ts";
import {
  burstLifetime,
  burstStage,
  contactPoint,
  weaponLook,
} from "../src/render/combat-visuals.ts";
import {
  ELITE_HP_BASE,
  ENEMY_SPECS,
  eliteHp,
  eliteHpMult,
  enemyPoints,
  ENEMY_CAP_MAX,
  spawnEnemyState,
  WEAPONS_SPECIAL,
} from "../src/shared/constants.ts";
import type { EnemyKind } from "../src/shared/constants.ts";
import {
  NOISE_AFTER,
  NOISE_BARE_RATE,
  NOISE_BARE_S,
  NOISE_CALM_S,
  NOISE_FASTEST_S,
  NOISE_HEARD_MS,
  addNoise,
  callerOr,
  dangerOf,
  newNoise,
  seemsNearest,
  settleNoise,
} from "../src/shared/noise.ts";
import type { Noise, Quarry } from "../src/shared/noise.ts";
import { packNoise } from "../src/shared/wire.ts";
import { FlowField } from "../src/sys/flow-field.ts";
import {
  CELL,
  CHUNK,
  CHUNKS,
  GRID,
  HUB_R,
  RING_2_R,
  RING_3_R,
  Terrain,
} from "../src/shared/terrain.ts";
import { WeaponMastery } from "../src/shared/weapon-mastery.ts";
import { Link } from "../src/state/link.ts";
import { buildVolley } from "../src/sys/volley.ts";
import type { FireSpec } from "../src/sys/volley.ts";

const windups: { kind: EnemyKind; ms: number }[] = [
  { kind: "drone", ms: 400 },
  { kind: "wasp", ms: 350 },
  { kind: "lancer", ms: 600 },
  { kind: "warden", ms: 700 },
  { kind: "sniper", ms: 900 },
  { kind: "spawner", ms: 650 },
];

for (const { kind, ms } of windups) {
  const enemy = spawnEnemyState(kind, 40, 80);
  enemy.telegraphUntil = 5000;
  const duration = enemyChargeDuration(enemy);
  assert.equal(duration, ms, kind);
  assert.equal(enemyChargeProgress(5000, 5000 - ms, duration), 0);
  assert.equal(enemyChargeProgress(5000, 5000 - ms / 2, duration), 0.5);
  assert.equal(enemyChargeProgress(5000, 5000, duration), 1);
  assert.equal(enemyChargeProgress(5000, 5001, duration), 1);
  assert.equal(enemyChargeProgress(5000, 2000, duration), 0);
}

const boss = spawnEnemyState("dreadnought", 0, 0);

boss.maxHp = 14_000;

boss.hp = 14_000;

assert.equal(enemyChargeDuration(boss), 600);

boss.hp = 7000;

assert.equal(enemyChargeDuration(boss), 1100);

assert.equal(usesLockedAim(boss), true);

boss.hp = 1000;

assert.equal(enemyChargeDuration(boss), 700);

assert.equal(usesLockedAim(boss), false);

console.log("PASS charge windups per enemy kind and boss phase");

for (const kind of ELITE_HP_BASE.keys()) {
  const elite = spawnEnemyState(kind, 0, 0);
  assert.equal(
    enemyPoints(elite),
    ENEMY_SPECS[kind].points,
    `${kind}: an unstamped elite pays its spec`,
  );

  for (const at of [0, 300, 600]) {
    elite.maxHp = eliteHp(kind, at);
    const want = Math.round(ENEMY_SPECS[kind].points * eliteHpMult(at));
    assert.equal(enemyPoints(elite), want, `${kind} stamped at ${at}s`);
  }
}

const drone = spawnEnemyState("drone", 0, 0);

drone.maxHp = 999;

assert.equal(enemyPoints(drone), ENEMY_SPECS.drone.points, "fodder pays its flat spec");

console.log("PASS kill points ride the elite's own HP stamp");

const tail = { x: 0, y: 0 };
const head = { x: 1000, y: 0 };
const target = { x: 200, y: 0 };

assert.deepEqual(
  contactPoint(tail, head, target, 20, false),
  { x: 180, y: 0 },
  "pierce lands at the hull",
);

assert.deepEqual(
  contactPoint(tail, tail, target, 20, true),
  { x: 180, y: 0 },
  "AoE lands at the near surface",
);

assert.deepEqual(
  contactPoint(tail, tail, target, 20, false),
  tail,
  "zero-length segment stays finite",
);

const graze = contactPoint(tail, { x: 1000, y: 21 }, target, 0, false);

assert.ok(
  Math.abs(graze.x - 199.9) < 0.1 && Math.abs(graze.y - 4.2) < 0.1,
  "graze projects onto the segment",
);

assert.deepEqual(
  [tail, head, target],
  [
    { x: 0, y: 0 },
    { x: 1000, y: 0 },
    { x: 200, y: 0 },
  ],
);

assert.equal(burstStage(139, 140, 1000), 0);

assert.equal(burstStage(140, 140, 1000), 1);

assert.equal(burstStage(640, 140, 1000), 0.5);

assert.equal(burstStage(1140, 140, 1000), 0);

for (const delay of [0, 140, 280]) {
  assert.equal(burstStage(burstLifetime("boss"), delay, 1000), 0);
}

const looks = new Set(WEAPONS_SPECIAL.map(weaponLook));

for (const look of [
  "rapid",
  "heavy",
  "laser",
  "rail",
  "scatter",
  "missile",
  "plasma",
  "drill",
  "glaive",
  "arc",
  "orb",
  "nova",
  "mine",
] as const) {
  assert.ok(looks.has(look), look);
}

console.log("PASS contact points, blast stages and weapon looks");

const seen: (id: string, hp?: number, maxHp?: number) => BossObservation = (
  id,
  hp = 1000,
  maxHp = 1000,
) => ({
  hp,
  id,
  kind: "dreadnought",
  maxHp,
});

for (const initial of [[], [seen("a")], [seen("a", 500)], [seen("a", 0)]]) {
  const fresh = new BossEncounters();
  assert.deepEqual(
    fresh.observe(100, initial),
    [],
    "first snapshot of an epoch is a silent baseline",
  );
  assert.deepEqual(fresh.observe(100, initial), []);
}

const encounters = new BossEncounters();

encounters.observe(100, []);

assert.deepEqual(encounters.observe(100, [seen("a")]), [{ id: "a", kind: "arrival", phase: 1 }]);

assert.deepEqual(encounters.observe(100, [seen("a", 661)]), []);

assert.deepEqual(encounters.observe(100, [seen("a", 660)]), [{ id: "a", kind: "phase", phase: 2 }]);

for (const hp of [660, 900, 500, 331]) {
  assert.deepEqual(encounters.observe(100, [seen("a", hp)]), []);
}

assert.deepEqual(encounters.observe(100, [seen("a", 330)]), [{ id: "a", kind: "phase", phase: 3 }]);

assert.deepEqual(
  encounters.observe(100, [seen("a", 0)]),
  [],
  "a dead lingering boss is not yet a defeat",
);

assert.deepEqual(encounters.observe(100, []), [{ id: "a", kind: "defeat" }]);

assert.deepEqual(encounters.observe(100, []), []);

assert.deepEqual(encounters.observe(100, [seen("b", 500)]), [
  { id: "b", kind: "arrival", phase: 2 },
]);

assert.deepEqual(encounters.observe(100, [seen("b", 500), seen("b", 100)]), [
  { id: "b", kind: "phase", phase: 3 },
]);

assert.deepEqual(encounters.observe(200, [seen("b", 100)]), [], "epoch change rebaselines");

assert.deepEqual(encounters.observe(200, []), [{ id: "b", kind: "defeat" }]);

assert.deepEqual(encounters.observe(Number.NaN, [seen("c")]), []);

assert.deepEqual(encounters.observe(200, [{ ...seen("c"), kind: "lancer" }]), []);

encounters.reset();

assert.deepEqual(encounters.observe(200, [seen("d")]), []);

console.log("PASS boss arrival / phase / defeat edges, baselines and epoch changes");

const epoch = 10_000;

const rising = (t: number) => t / 25_000;

const frame = (t: number, overrides: Partial<BattleBeatInput> = {}) => ({
  bossAlive: false,
  danger: rising(t),
  epoch,
  now: epoch + t,
  presenting: true,
  ...overrides,
});

for (const [danger, mood] of [
  [0, "quiet"],
  [0.34, "quiet"],
  [0.35, "build"],
  [0.7, "crest"],
  [1.4, "crest"],
  [Number.NaN, "quiet"],
] as const) {
  assert.equal(dangerBattleBeat(danger), mood);
}

const smooth = new BattleBeatDirector();
let prior = smooth.update(frame(0));
let candidateSince = -1;

for (let t = 100; t <= 25_000; t += 100) {
  const mood = dangerBattleBeat(rising(t));

  if (mood !== prior && candidateSince < 0) {
    candidateSince = t;
  }

  const beat = smooth.update(frame(t));

  if (beat !== prior) {
    assert.ok(t - candidateSince >= 700, "beat changes only after 700ms of the new mood");
    candidateSince = -1;
  }

  assert.equal(smooth.update(frame(t)), beat, "same-time reads are idempotent");
  prior = beat;
}

assert.equal(prior, "crest");

const encounter = new BattleBeatDirector();

encounter.update(frame(0));

assert.equal(
  encounter.update(frame(10, { bossAlive: true })),
  "crest",
  "a live boss is always a crest",
);

encounter.bossDefeated(epoch + 40, epoch);

assert.equal(encounter.update(frame(40)), "aftermath");

for (let t = 1040; t < 6040; t += 1000) {
  assert.equal(encounter.update(frame(t)), "aftermath");
}

assert.equal(encounter.update(frame(6039)), "aftermath");

assert.equal(
  encounter.update(frame(6040)),
  dangerBattleBeat(rising(6040)),
  "aftermath lasts exactly 6s",
);

const stale = new BattleBeatDirector();

stale.update(frame(0));

stale.bossDefeated(epoch + 20_000, epoch);

assert.equal(
  stale.update(frame(20_000)),
  dangerBattleBeat(rising(20_000)),
  "a defeat across a gap is not an aftermath",
);

stale.bossDefeated(epoch + 20_000, epoch);

assert.equal(stale.update(frame(20_010)), "aftermath");

assert.equal(stale.update(frame(0)), "quiet", "rewind adopts the new timeline");

assert.equal(stale.update(frame(100, { epoch: epoch + 100 })), "quiet", "epoch change adopts");

assert.equal(stale.update(frame(200, { epoch: epoch + 100, presenting: false })), "quiet");

assert.equal(stale.update(frame(300, { epoch: epoch + 100, now: Infinity })), "quiet");

const paused = new BattleBeatDirector();

paused.update(frame(0));

paused.bossDefeated(epoch + 10, epoch);

assert.equal(paused.update(frame(10)), "aftermath");

assert.equal(paused.update(frame(20, { presenting: false })), "quiet", "spectating/dead is quiet");

paused.bossDefeated(epoch + 30, epoch);

assert.equal(
  paused.update(frame(40)),
  dangerBattleBeat(rising(40)),
  "a defeat while not presenting is dropped",
);

console.log("PASS battle beat hysteresis, aftermath, gaps, rewinds and pauses");

const active = (mastery: WeaponMastery) => {
  const { state } = mastery;
  assert.equal(state.phase, "active");

  if (state.phase !== "active") {
    throw new Error("unreachable");
  }

  return state;
};

const shot = (mastery: WeaponMastery, weapon: string, now: number) => {
  const value = mastery.shot(weapon, now);
  assert.ok(value);

  return value;
};

const rail = new WeaponMastery();

assert.equal(rail.shot("RAILGUN", 1000), null, "no window before pickup");

rail.pickup("RAILGUN", 1000, 21_000);

const a = shot(rail, "RAILGUN", 1000);
const twin = shot(rail, "RAILGUN", 1000);

rail.contact(a, "a", false, 1200);

rail.contact(a, "a", false, 1300);

rail.contact(twin, "b", false, 1400);

assert.equal(active(rail).completions, 0, "different beams never pool their contacts");

rail.contact(a, "b", false, 1500);

rail.contact(a, "c", false, 1600);

assert.equal(active(rail).completions, 1, "one completion per beam");

assert.equal(active(rail).contacts, 4);

const before = active(rail);

rail.pickup("RAILGUN", 5000, 41_000);

assert.deepEqual(
  rail.state,
  { ...before, endsAt: 41_000 },
  "stacking extends the deadline in place",
);

rail.contact(twin, "c", false, 21_000);

assert.equal(active(rail).completions, 2, "earlier beams stay live past the original deadline");

rail.contact(twin, "d", false, 41_000);

assert.equal(active(rail).contacts, 5, "the deadline itself is exclusive");

assert.equal(rail.shot("RAILGUN", 41_000), null);

rail.pickup("RAILGUN", 41_000, 61_000);

assert.notEqual(active(rail).generation, before.generation);

rail.contact(twin, "e", false, 41_001);

assert.equal(active(rail).contacts, 0, "old-generation beams cannot join a new window");

const glaive = new WeaponMastery();

glaive.pickup("GLAIVE", 1000, 21_000);

const blade = shot(glaive, "GLAIVE", 1000);
const other = shot(glaive, "GLAIVE", 1000);

glaive.contact(blade, "a", false, 900);

glaive.contact(blade, "a", false, 1100);

glaive.contact(other, "a", true, 1200);

glaive.contact(blade, "b", true, 1300);

assert.equal(active(glaive).completions, 0);

glaive.contact(blade, "a", true, 1400);

glaive.contact(blade, "a", true, 1401);

assert.equal(active(glaive).completions, 1, "same beam, same target, out then back");

assert.equal(active(glaive).contacts, 4);

const held = active(glaive);

for (let i = 0; i < 60; i += 1) {
  glaive.advance(1500, true, "GLAIVE");
}

assert.deepEqual(glaive.state, held);

glaive.pickup("BLASTER", 1600, 21_600);

assert.deepEqual(glaive.state, { phase: "idle" }, "non-mastery weapons clear the window");

for (const end of [
  { alive: true, now: 21_000, weapon: "RAILGUN" },
  { alive: false, now: 1100, weapon: "RAILGUN" },
  { alive: true, now: 1100, weapon: "GLAIVE" },
  { alive: true, now: 900, weapon: "RAILGUN" },
]) {
  const mastery = new WeaponMastery();
  mastery.pickup("RAILGUN", 1000, 21_000);
  mastery.advance(end.now, end.alive, end.weapon);
  assert.deepEqual(mastery.state, { phase: "idle" }, JSON.stringify(end));
  mastery.pickup("GLAIVE", 22_000, 42_000);
  assert.equal(active(mastery).weapon, "GLAIVE");
}

console.log("PASS weapon mastery windows, generations, stacking and expiry");

const worldAt = (t: number) => ({
  arenaEpoch: t - 60_000,
  rockSeed: 7,
  asteroids: [
    { id: "rock0001", radius: 41.26, rot: 0, vx: 12.34, vy: -5.67, x: 1200.4, y: 800.6 },
    { id: "rock0002", radius: 12, rot: 0, vx: 0, vy: 30, x: 300, y: 300 },
  ],
  beacon: null,
  enemies: [{ ...spawnEnemyState("sniper", 640.2, 480.7), id: "enemy001", vx: 30, vy: -40 }],
  enemyShots: [{ diesAt: t + 3000, id: "shot0001", vx: 250, vy: 0, x: 900, y: 900 }],
  items: [],
  playH: 2160,
  playW: 3840,
  pulls: [],
  round: 0,
  roundBossIdx: -1,
  shards: [],
  ufo: null,
});

const touched = (ops: PatchOp[]) =>
  ops.flatMap(([path]) => {
    const p = path.slice(0, 2).join("/");

    return !p.startsWith(HOT_KEY) &&
      !["arenaEpoch", "ts", "playW", "playH", "roundBossIdx"].includes(p)
      ? [p]
      : [];
  });

const rowOf = (room: WireRecord, key: string, id: string) => asWireRecord(room[key])?.[id];

{
  const T0 = 5_000_000;
  const S0 = 1_760_000_000_000;
  const host = worldAt(T0);
  let room: WireRecord = {};

  const share = (t: number, s: number) => {
    const patch = encodeWorld(host, t, s, room);
    const ops = diffState(room, { ...room, ...patch }, Object.keys(patch));
    room = applyPatch(room, structuredClone(ops));

    return ops;
  };

  share(T0, S0);
  assert.equal(room[EPOCH_KEY], S0 - 60_000, "the arena epoch goes out as server time");
  const hostEpoch = T0 - 60_000;
  const rock = readAsteroidRow("rock0001", rowOf(room, ASTEROIDS_KEY, "rock0001"), hostEpoch);
  assert.equal(rock?.at, T0, "a row's position holds at its arena time");
  assert.ok(
    rock !== null &&
      Math.abs(rock.e.x - 1200.4) <= 0.5 &&
      rock.e.vx === 12.3 &&
      rock.e.radius === 41.3,
  );
  const firstShot = readShotRow("shot0001", rowOf(room, SHOTS_KEY, "shot0001"), hostEpoch);
  assert.equal(firstShot?.e.diesAt, T0 + 3000, "deadlines ride as arena time");
  const detail = readEnemyDetail("enemy001", rowOf(room, DETAILS_KEY, "enemy001"), hostEpoch);
  assert.equal(detail?.kind, "sniper");
  console.log("PASS world rows round-trip (positions, velocities, arena-time deadlines)");

  const fly = (s: number) => {
    for (const m of [...host.asteroids, ...host.enemyShots]) {
      m.x += m.vx * s;
      m.y += m.vy * s;
    }
  };

  fly(0.05);
  assert.deepEqual(touched(share(T0 + 50, S0 + 50)), []);
  const [hitRock, steadyRock] = host.asteroids;
  assert.ok(hitRock && steadyRock);
  hitRock.vx = -20;
  fly(0.05);
  assert.deepEqual(touched(share(T0 + 100, S0 + 100)), [`${ASTEROIDS_KEY}/rock0001`]);
  steadyRock.y += DRIFT_PX + 1;
  fly(0.05);
  assert.deepEqual(touched(share(T0 + 150, S0 + 150)), [`${ASTEROIDS_KEY}/rock0002`]);
  host.enemyShots = [];
  fly(2.95);
  const gone = share(T0 + 3100, S0 + 3100);
  assert.ok(
    gone.some(
      ([path, ...value]) => value.length === 0 && path.join("/") === `${SHOTS_KEY}/shot0001`,
    ),
    "a removed shot deletes its row",
  );
  const [enemy] = host.enemies;
  assert.ok(enemy);
  enemy.hp -= 5;
  const hit = share(T0 + 3150, S0 + 3150).filter(([path]) => path[0] === DETAILS_KEY);
  assert.deepEqual(
    hit.map(([path]) => path.join("/")),
    [`${DETAILS_KEY}/enemy001/1`],
  );
  console.log("PASS host shares carry only the rows a guest cannot extrapolate");

  const ship = new Set<Skill>();

  const purse: Hold = new Map([
    [ORE_IRON, 900],
    [ORE_LUMEN, 900],
    [ORE_CORE, 900],
  ]);

  const state = (skill: Skill) => offer(ship, purse, skill);
  assert.deepEqual(buyable(ship, purse), ["twin", "tractor", "burner"]);
  assert.equal(state("pierce"), "needs");
  assert.ok(buySkill(ship, purse, "twin") && buySkill(ship, purse, "front"));
  assert.equal(state("burner"), "otherTree", "the first skill picks the tree");
  assert.ok(buySkill(ship, purse, "tail"));
  assert.equal(state("pierce"), "otherLimb", "one limb per ship");
  assert.equal(state("seek"), "otherLimb", "and nothing further up the other");
  assert.ok(
    ["bounce", "drone", "shrapnel"].every((id) => isSkill(id) && buySkill(ship, purse, id)),
  );
  assert.equal(state("hail"), "otherLimb", "one end per ship");
  assert.equal(ship.size, TIER_MAX, "a tree is climbed end to end");
  assert.deepEqual(unpackSkills(packSkills(ship)), new Set(SKILL_IDS.filter((id) => ship.has(id))));
  const fitted = gunsOf(ship, "charged");
  assert.deepEqual(unpackGuns(packGuns(fitted)), fitted);
  const iron = purse.get(ORE_IRON) ?? 0;
  stripSkills(ship, purse);
  assert.equal(ship.size, 0);
  assert.equal(purse.get(ORE_IRON), iron + Math.floor((900 - iron) / 2));
  console.log("PASS skills: one tree, one side of each fork, half back on a strip");

  const scatter = WEAPONS_SPECIAL.find((w) => w.name === "SCATTER");
  assert.ok(scatter);

  const guns = gunsOf(downTree("gunner", 6), "charged");

  const sent: FireSpec = {
    angle: 0.7,
    chain: null,
    code: WEAPONS_SPECIAL.indexOf(scatter),
    kind: "volley",
    guns,
    lock: null,
    seed: 4242,
    t: 1000,
    twin: 1.1,
    twinLock: null,
    weapon: scalePickup(scatter, guns),
    x: 500,
    y: 400,
  };

  const got = decodeFire(encodeFire(sent));
  assert.ok(got, "fire event decodes");
  const mine = buildVolley(sent);
  const theirs = buildVolley(got);
  assert.equal(theirs.length, mine.length, "same pellet count (nose + twin)");

  for (const [i, b] of mine.entries()) {
    const r = theirs[i];
    assert.ok(r && Math.abs(r.angle - b.angle) < 0.002 && Math.abs(r.head.x - b.head.x) < 0.2);
    assert.equal(r.weapon.power, b.weapon.power);
  }

  const chain = decodeFire(
    encodeFire({
      ...sent,
      chain: [
        { x: 1, y: 2 },
        { x: 30, y: 40 },
      ],
      code: FIRE_BASE,
      kind: "chain",
    }),
  );

  assert.equal(chain?.chain?.length, 2);
  console.log("PASS fire events rebuild the shooter's exact volley");

  fly(0.1);
  share(T0 + 3250, S0 + 3251);
  assert.equal(room[EPOCH_KEY], S0 - 60_000);
  fly(0.05);
  const revised = share(T0 + 3300, S0 + 3310);
  assert.equal(room[EPOCH_KEY], S0 - 59_990, "a revised clock moves the epoch");
  assert.deepEqual(touched(revised), [], "and no row");
  host.arenaEpoch -= 5000;
  share(T0 + 3350, S0 + 3360);
  assert.equal(room[EPOCH_KEY], S0 - 64_990);
  const G0 = 90_000;
  const guestEpoch = toSim(S0 - 60_000, { now: G0, serverNow: S0 });
  const guestShot = readShotRow("shot0001", [60_000, 900, 900, 250, 0, 63_000], guestEpoch);
  assert.equal(guestShot?.at, G0, "a row's arena time maps onto the guest's clock");
  assert.equal(guestShot?.e.diesAt, G0 + 3000, "and so does its deadline");
  console.log("PASS the epoch is server time; arena times map onto each client's clock");

  assert.deepEqual(
    [...readStandings(["a", 10, "b", 3, 7, "x", "c"])],
    [
      ["a", 10],
      ["b", 3],
    ],
  );
  assert.equal(readStandings(null).size, 0);
  console.log("PASS the relayed standings decode");

  const SOLO = {
    host: "http://localhost:8787",
    maxPlayers: 1,
    offline: true,
    onUpdate: () => null,
    room: "smoke",
  };

  let delivered: IntentBatch | null = null;

  const inboxLink = new Link({
    inbox: (_event, payload) => {
      delivered = readIntents(payload);
    },
  });

  inboxLink.connect(SOLO);
  assert.ok(inboxLink.offline && inboxLink.live && inboxLink.amHost, "offline hosts a live room");
  const intents = new HostIntents();
  intents.enemyHit("enemy001", 25, 3, -4);
  intents.asteroidHit("rock0001", 1 / 3);
  intents.shotConsumed("shot0001");
  intents.pull(10, 20, 800);
  intents.spill(100, 200, new Map([[ORE_IRON, HOLD_KIND_MAX]]));
  intents.knock(5, 6, new Map([[ORE_IRON, 4]]));
  intents.rivalHit("rival-00a", { at: { x: 7, y: 8 }, blast: 0, heavy: true, shot: 12.5 });
  intents.flush(inboxLink, 3);
  assert.deepEqual(delivered, {
    hits: [
      { damage: 25, id: "enemy001", kind: "enemy", kx: 3, ky: -4 },
      { damage: 0.333, id: "rock0001", kind: "asteroid" },
    ],
    pulls: [{ ms: 800, x: 10, y: 20 }],
    knock: { ore: new Map([[ORE_IRON, 4]]), x: 5, y: 6 },
    shots: ["shot0001"],
    round: 3,
    spill: { ore: new Map([[ORE_IRON, HOLD_KIND_MAX]]), x: 100, y: 200 },
    strikes: [
      { id: "rival-00a", salvo: { at: { x: 7, y: 8 }, blast: 0, heavy: true, shot: 12.5 } },
    ],
  });
  inboxLink.destroy();
  console.log("PASS a frame's intents reach the host as one batch");

  for (const path of PATHS) {
    for (let i = 0; i < 40; i += 1) {
      const id = newRivalId(path);
      const { build, path: read } = natureOf(id);
      assert.equal(read, path, "a rival's path is read back from its id");
      const skills = new Set<Skill>();
      const hold: Hold = new Map();

      for (const skill of build) {
        for (const kind of [ORE_IRON, ORE_LUMEN, ORE_CORE]) {
          hold.set(kind, HOLD_KIND_MAX);
        }

        assert.ok(buySkill(skills, hold, skill), `${id} can buy ${skill} in its turn`);
      }
    }
  }

  {
    const { hull } = newRival(newRivalId("raider"), 0);
    const barrel = { at: { x: 0, y: 0 }, blast: 0, heavy: false, shot: 60 };

    const drains = [0, 10, 20, 60, 130].map(
      (ms) => hull.salvo("p1", barrel, 9000 + ms)?.drain ?? 0,
    );

    assert.deepEqual(drains, [60, 30, 0, 0, 60], "barrels landing apart share one hit's cap");

    console.log("PASS a volley that lands over a few frames is capped as one hit");
  }

  {
    const flown = newRival(newRivalId("raider"), 0);
    flown.pilot.shipX = 1200.5;
    flown.pilot.hold.set(ORE_LUMEN, 9);
    flown.pilot.skills.add("burner");
    flown.pilot.noise.level = 1;
    flown.score = 77;
    const shared = rivalState(flown, 4, 5000, 0);
    const rows = encodeRivals(new Map([[flown.id, shared]]), 5000);
    const poses = readRivalPoses(rows[RIVALS_HOT_KEY]);
    assert.ok(poses, "the rivals' poses decode");
    const read = readRivals(rows[RIVALS_KEY], poses.poses, poses.t).get(flown.id);
    assert.deepEqual(
      read,
      { ...shared, hold: read?.hold },
      "a rival reads the same on every client",
    );
    assert.equal(read?.hold.get(ORE_LUMEN), 9);
  }

  assert.equal(packNoise(0.999), 0.95, "nearly full never reads as full");
  assert.equal(packNoise(1), 1);

  console.log("PASS rivals: every build can be bought, and every client reads the same ship");

  const grants: [string, string | null][] = [];

  const soloInbox: string[] = [];

  const soloLink = new Link({
    inbox: (event) => {
      soloInbox.push(event);
    },
    onClaim: (key, owner) => {
      grants.push([key, owner]);
    },
  });

  soloLink.connect(SOLO);
  soloLink.claim("i:item0001", 200);
  assert.deepEqual(grants, [["i:item0001", OFFLINE_PLAYER_ID]]);
  assert.equal(soloLink.myId, OFFLINE_PLAYER_ID, "the grant is mine");
  assert.ok(soloLink.claimed("i:item0001"));
  await sleep(400);
  assert.deepEqual(grants.at(-1), ["i:item0001", null], "the claim lapses on its TTL");
  assert.equal(soloLink.claimed("i:item0001"), false);
  soloLink.destroy();
  console.log("PASS a solo claim is granted at once and lapses");
}

const nodesOf = (t: Terrain) => {
  const out: number[] = [];

  for (let j = 0; j < GRID; j += 1) {
    for (let i = 0; i < GRID; i += 1) {
      out.push(t.node(i, j));
    }
  }

  return out;
};

const built = (seed: number) => {
  const t = new Terrain();
  t.build(seed);

  return t;
};

{
  const host = built(7);
  const guest = built(7);
  assert.deepEqual(nodesOf(host), nodesOf(guest), "one seed, one map");

  const face = host.nearestRock((GRID * CELL) / 2 + 900, (GRID * CELL) / 2, 2000);
  assert.ok(face, "there is rock near the middle");

  const cuts = Array.from(
    { length: 40 },
    (_, i) =>
      [Math.round(face.x) + (i % 7) * 9, Math.round(face.y) + (i % 5) * 11, 40, 17] as const,
  );

  let removed = 0;

  for (const c of cuts) {
    removed += host.cut(...c, 1000).removed;
  }

  for (const c of cuts.toReversed()) {
    guest.cut(...c, 2000);
  }

  assert.ok(removed > 0, "the cuts bit");
  assert.deepEqual(nodesOf(host), nodesOf(guest), "cuts land the same in any order");

  const digger = built(7);
  const told = built(7);
  let past = 0;

  for (let i = 0; i < 30; i += 1) {
    const cut = [Math.round(face.x), Math.round(face.y), 12, 17] as const;
    const got = digger.cut(...cut, 1000);

    if (got.worn) {
      told.cut(...cut, 1000);
      past += got.removed === 0 ? 1 : 0;
    }
  }

  assert.ok(past > 0, "some cuts only wear rock that is already open");
  assert.deepEqual(nodesOf(digger), nodesOf(told), "those cuts reach the others too");

  const late = built(7);

  for (const key of host.cutChunks()) {
    const text = host.encodeChunk(key);
    assert.ok(text.length <= CHUNK * CHUNK, "a chunk packs into a character a node");
    late.mergeChunk(key, text, 3000);
    late.mergeChunk(key, text, 3000);
  }

  assert.deepEqual(nodesOf(host), nodesOf(late), "the saved chunks rebuild the worn map");
  assert.equal(CHUNK * CHUNKS, GRID);
  console.log("PASS rock: same map from a seed, cuts in any order, saved chunks");

  for (const seed of [1, 7, 99, 4242]) {
    const t = built(seed);
    const mid = Math.floor(GRID / 2);
    const flown = new Uint8Array(GRID * GRID);
    const queue = [mid * GRID + mid];
    flown[queue[0] ?? 0] = 1;

    for (const idx of queue) {
      const i = idx % GRID;
      const j = Math.floor(idx / GRID);

      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const ni = i + di;
        const nj = j + dj;
        const n = nj * GRID + ni;

        if (ni >= 0 && nj >= 0 && ni < GRID && nj < GRID && flown[n] === 0 && t.node(ni, nj) <= 0) {
          flown[n] = 1;
          queue.push(n);
        }
      }
    }

    for (const [from, to] of [
      [HUB_R, RING_2_R],
      [RING_2_R, RING_3_R],
      [RING_3_R, RING_3_R + 2200],
    ] as const) {
      let open = 0;
      let reached = 0;
      let total = 0;

      for (let j = 0; j < GRID; j += 1) {
        for (let i = 0; i < GRID; i += 1) {
          const r = Math.hypot(i - mid, j - mid) * CELL;

          if (r < from || r >= to) {
            continue;
          }

          total += 1;

          if (t.node(i, j) <= 0) {
            open += 1;
            reached += flown[j * GRID + i] ?? 0;
          }
        }
      }

      const label = `seed ${seed}, ring from ${from}`;
      assert.ok(open / total > 0.65 && open / total < 0.94, `${label}: ${open / total} open`);
      assert.ok(reached / open > 0.5, `${label}: only ${reached / open} reachable without digging`);
    }
  }

  console.log("PASS rock: every ring is mostly open, and most of it can be flown to");
}

{
  const STEP_MS = 1000 / 60;

  const digFor = (n: Noise, from: number, seconds: number, rate: number) => {
    const heard: number[] = [];
    const steps = Math.round((seconds * 1000) / STEP_MS);

    for (let i = 1; i <= steps; i += 1) {
      const now = from + i * STEP_MS;
      addNoise(n, (rate * STEP_MS) / 1000, now);

      if (settleNoise(n, true, now, STEP_MS / 1000)) {
        heard.push((now - from) / 1000);
      }
    }

    return heard;
  };

  const [bare] = digFor(newNoise(), 0, NOISE_BARE_S + 2, NOISE_BARE_RATE);
  assert.ok(bare !== undefined && Math.abs(bare - NOISE_BARE_S) < 1.5, `bare ship: ${bare}s`);

  const [best] = digFor(newNoise(), 0, NOISE_BARE_S, NOISE_BARE_RATE * 1000);
  assert.ok(best !== undefined && best >= NOISE_FASTEST_S - 0.1, `best digger: ${best}s`);

  const n = newNoise();
  const cuts = digFor(n, 0, NOISE_FASTEST_S + 0.5, NOISE_BARE_RATE * 1000);
  assert.equal(cuts.length, 1, "full noise is heard once");
  const after = (NOISE_FASTEST_S + 0.5) * 1000;
  assert.deepEqual(digFor(n, after, NOISE_HEARD_MS / 1000 - 1, 9000), [], "and holds while it is");
  assert.equal(n.level, 1);

  const calm = after + NOISE_HEARD_MS + 1000;
  settleNoise(n, true, calm, 0.016);
  assert.equal(n.level, NOISE_AFTER, "then it drops, though not to nothing");

  for (let t = 0; t < (NOISE_CALM_S + 2) * 1000; t += STEP_MS) {
    settleNoise(n, true, calm + t, STEP_MS / 1000);
  }

  assert.equal(n.level, 0, "a ship that stops digging goes quiet");

  digFor(n, 90_000, 5, 9000);
  settleNoise(n, false, 95_000, 0.016);
  assert.equal(n.level, 0, "a death is silence");

  console.log("PASS noise: grows with digging, is heard once, fades when it stops");
}

{
  const near = { noise: 0, x: 4000, y: 4000 };
  const loud = { noise: 1, x: 5200, y: 4000 };
  const between = { x: 4400, y: 4000 };
  assert.equal(seemsNearest([near, loud], between), loud, "a loud ship is worth a detour");
  assert.equal(seemsNearest([near, { ...loud, noise: 0 }], between), near);
  assert.equal(seemsNearest([near, loud], { x: 4100, y: 4000 }), near, "but not past any distance");

  const flow = new FlowField(new Terrain());
  flow.update([near, loud], 0);
  assert.ok((flow.heading(between.x, between.y)?.x ?? 0) > 0, "the way round rock agrees");
  flow.update([near, { ...loud, noise: 0 }], 10_000);
  assert.ok((flow.heading(between.x, between.y)?.x ?? 0) < 0);

  for (const t of [0, 300, 600]) {
    assert.ok(dangerOf(1, t) > dangerOf(0.5, t) && dangerOf(0.5, t) > dangerOf(0, t));
  }

  const ship = { id: "p1", x: 10.4, y: 20.6 };
  assert.deepEqual([...readLoud(encodeLoud([ship]))], [["p1", { x: 10, y: 21 }]]);

  const called = { p1: encodeSwarm({ x: 30.4, y: 40 }, 5000.2), p2: encodeSwarm(ship, 9000) };
  assert.deepEqual(readSwarms(called).get("p1"), { t: 5000, x: 30, y: 40 });
  assert.equal(readSwarms(called).size, 2);

  console.log("PASS enemies go for the loud, by sight and round the rock");
}

{
  const world: SwarmsDeps["world"] = { enemies: [] };

  const ships: Quarry[] = [
    { id: "p1", noise: 1, x: 4000, y: 4000 },
    { id: "p2", noise: 1, x: 4300, y: 4000 },
  ];

  const [first, second] = ships;
  assert.ok(first && second);
  const rushed: string[] = [];
  let sharedState: WireRecord = {};

  const swarms = new Swarms({
    ai: {
      rush: (_id, caller) => {
        rushed.push(caller);
      },
      track: () => ({ heading: () => null, reaches: () => true }),
    },
    link: {
      patchShared: (patch) => {
        sharedState = { ...sharedState, ...patch };
      },
      get sharedState() {
        return sharedState;
      },
      stampAt: (t) => t,
    },
    rocks: {
      openRing: (at, min) => ({ x: at.x + min, y: at.y }),
      terrain: { clear: () => true },
    },
    roll: () => null,
    world,
  });

  const tick = (now: number) => {
    swarms.tick(now, 60, ships, ships, new Set());
  };

  world.enemies = Array.from({ length: ENEMY_CAP_MAX }, () => spawnEnemyState("drone", 9000, 9000));
  tick(20_000);
  assert.ok(swarms.waiting, "a full arena holds the swarm, and lets nothing else in");
  assert.equal(rushed.length, 0);

  first.noise = NOISE_AFTER;
  second.noise = 0;
  tick(26_000);
  world.enemies = [];
  tick(27_000);
  assert.ok(!swarms.waiting);
  assert.ok(rushed.length >= 5, "the swarm that was held still comes");
  assert.ok(
    rushed.every((id) => id === "p1"),
    "unless the ship went silent",
  );

  const sent = rushed.length;
  tick(28_000);
  assert.equal(rushed.length, sent, "and comes once");

  first.noise = 1;
  second.noise = 1;
  assert.equal(callerOr(ships, first, "p2"), second, "each pack goes for the ship that called it");
  assert.equal(callerOr(ships, second, "p1"), first);
  assert.equal(callerOr([second], first, "p1"), second, "a lost caller leaves the nearest");

  console.log("PASS a swarm waits for room, and goes for the ship that called it");
}
