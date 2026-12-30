import { isJsonNumber, isJsonObject, isJsonString } from "@vibedgames/multiplayer";
import type { JsonRecord, JsonValue } from "@vibedgames/multiplayer";

import { HERO_NAMES, ENEMY_NAMES } from "../data/animations.ts";
import type { HeroName, EnemyName } from "../data/animations.ts";
import { OMENS } from "../data/omens.ts";
import { RELICS } from "../data/relics.ts";
import type { RunMods } from "../data/relics.ts";
import type { PlayerBodyCheckpoint } from "../entities/player-body.ts";
import type { EnemyBodyCheckpoint } from "../entities/enemy-body.ts";
import type { BossBodyCheckpoint } from "../entities/boss-body.ts";
import type { DirectorCheckpoint, FallKind, Spawn } from "../sys/director.ts";
import type { VersusCheckpoint } from "../sys/versus.ts";
import type { ShotLook } from "../state/room-state.ts";
import { BOSS_STATES, ENEMY_STATES } from "./snapshot.ts";
import type { NetRoom } from "./snapshot.ts";

export type CheckpointSeats = {
  host: string | null;
  guest: string | null;
};

export type CheckpointCombat = {
  hitSwing: number[];
  lastSwing: number;
  hitSpecial: number[];
  lastSpecial: number;
  bossSwing: number;
  bossSpecial: number;
};

export type CheckpointPlayer = {
  id: string;
  hero: HeroName;
  body: PlayerBodyCheckpoint;
  combat: CheckpointCombat;
  versusHits: { swing: number; special: number };
};

export type CheckpointEnemy = {
  id: number;
  name: EnemyName;
  body: EnemyBodyCheckpoint;
  tint: number;
  deathAge: number | null;
};

export type CheckpointArrow = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  dmg: number;
};

export type CheckpointShot = CheckpointArrow & {
  owner: string | null;
  look: ShotLook;
  hit: number[];
  hitP: string[];
  hitBoss: boolean;
};

export type CheckpointHazard = {
  x: number;
  y: number;
  vx: number;
  life: number;
  dmg: number;
  hitPlayer: boolean;
};

export type CheckpointRift = Spawn & { left: number };

export type CheckpointPickup = {
  kind: "shard" | "heart";
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
};

export type CheckpointMoonfall = {
  x: number;
  y: number;
  fall: FallKind;
  landed: boolean;
  left: number;
};

export type CheckpointMerchant = {
  x: number;
  y: number;
  relic: string;
  price: number;
  bought: boolean;
};

export type CheckpointPhase = { kind: "active" } | { kind: "dead"; elapsed: number };

type CheckpointBase = {
  version: 1;
  runId: string;
  writer: string;
  term: number;
  t: number;
  room: number;
  rng: number;
  seats: CheckpointSeats;
  players: CheckpointPlayer[];
  enemies: CheckpointEnemy[];
  boss: BossBodyCheckpoint | null;
  bossDeathAge: number;
  nextEnemyId: number;
  arrows: CheckpointArrow[];
  shots: CheckpointShot[];
  hazards: CheckpointHazard[];
  rifts: CheckpointRift[];
  pickups: CheckpointPickup[];
  moonfalls: CheckpointMoonfall[];
  bolts: { x: number; y: number; left: number; dmg: number; biome: number }[];
  beacon: { x: number; y: number; fill: number } | null;
  director: DirectorCheckpoint;
  mods: RunMods;
  relics: string[];
  merchant: CheckpointMerchant[];
  /** Whether this calm's spring has been drunk; null while there is none. */
  fountain: { used: boolean } | null;
  hearts: number;
  maxHearts: number;
  gold: number;
  score: number;
  combo: number;
  comboTime: number;
  freeze: number;
  accumulator: number;
  dry: number;
  taken: number;
  bare: number;
  tally: { bestCombo: number; by: string; foes: number };
  embers: number;
  phase: CheckpointPhase;
};

export type ExpeditionCheckpoint = CheckpointBase &
  (
    | {
        mode: "coop";
        versus: null;
        lastStand: { id: string; bleed: number; revive: number } | null;
      }
    | { mode: "versus"; versus: VersusCheckpoint; lastStand: null }
  );

export type CheckpointRead =
  | { kind: "absent" }
  | { kind: "invalid" }
  | { kind: "ready"; value: ExpeditionCheckpoint; room: NetRoom };

const bool = (v: JsonValue | undefined): v is boolean => v === true || v === false;
const id = (v: JsonValue | undefined): v is string => isJsonString(v) && v.length > 0;

const integer = (v: JsonValue | undefined): v is number =>
  isJsonNumber(v) && Number.isSafeInteger(v) && v >= 0;

const face = (v: JsonValue | undefined): v is 1 | -1 => v === 1 || v === -1;

const nums = (v: JsonRecord, keys: readonly string[]) => keys.every((k) => isJsonNumber(v[k]));

const bools = (v: JsonRecord, keys: readonly string[]) => keys.every((k) => bool(v[k]));
const numbers = (v: JsonValue | undefined): v is number[] => Array.isArray(v) && v.every(integer);
const ids = (v: JsonValue | undefined): v is string[] => Array.isArray(v) && v.every(id);
const relic = (v: JsonValue | undefined): v is string => RELICS.some((r) => r.id === v);
const nullableId = (v: JsonValue | undefined): v is string | null => v === null || id(v);
const point = (v: JsonValue | undefined) => isJsonObject(v) && nums(v, ["x", "y"]);

const projectile = (v: JsonValue | undefined) => isJsonObject(v) && nums(v, ["x", "y", "vx", "vy"]);

const blast = (v: JsonValue | undefined) => isJsonObject(v) && nums(v, ["x", "y", "r", "dmg"]);

export const isPlayerCheckpoint = (v: JsonValue | undefined): v is PlayerBodyCheckpoint =>
  isJsonObject(v) &&
  nums(v, [
    "x",
    "y",
    "prevX",
    "prevY",
    "vx",
    "vy",
    "iframes",
    "attackStep",
    "swingId",
    "toss",
    "specialId",
    "pendingHeal",
    "attackTime",
    "attackBuf",
    "attackCd",
    "comboStage",
    "comboGrace",
    "specialBuf",
    "specialCd",
    "specialElapsed",
    "specialDur",
    "hurtStun",
    "coyote",
    "jumpBuf",
    "dashBuf",
    "dashTime",
    "dashCd",
    "wallLock",
    "wallAgo",
    "dashDirX",
    "dashDirY",
    "landVy",
    "diveT",
    "diveY",
    "slamLock",
    "jumpsLeft",
    "leaps",
    "lift",
    "risen",
  ]) &&
  bools(v, [
    "grounded",
    "dead",
    "downed",
    "specialActive",
    "comboQueued",
    "specialFired",
    "airDash",
    "jumping",
    "hLeft",
    "hRight",
    "hUp",
    "hDown",
    "jumpHeld",
    "diving",
    "dropShut",
    "pendingPrick",
  ]) &&
  face(v.facing) &&
  (v.pendingSlam === null || isJsonNumber(v.pendingSlam)) &&
  (v.wallWas === -1 || v.wallWas === 0 || v.wallWas === 1) &&
  (v.wallDir === -1 || v.wallDir === 0 || v.wallDir === 1) &&
  (v.pendingShot === null ||
    (projectile(v.pendingShot) && isJsonObject(v.pendingShot) && isJsonNumber(v.pendingShot.dmg)));

export const isEnemyCheckpoint = (v: JsonValue | undefined): v is EnemyBodyCheckpoint =>
  isJsonObject(v) &&
  nums(v, [
    "x",
    "y",
    "prevX",
    "prevY",
    "vx",
    "vy",
    "hp",
    "stateT",
    "hitFlash",
    "iframes",
    "speedMult",
    "dmgTakenMult",
    "dmgOutMult",
    "attackCd",
    "dropT",
    "strain",
    "fullHp",
    "turnT",
    "links",
    "overT",
    "raiseCd",
  ]) &&
  (v.leap === null || point(v.leap)) &&
  (v.aim === null || point(v.aim)) &&
  Array.isArray(v.pendingBolts) &&
  v.pendingBolts.every(point) &&
  bools(v, ["grounded", "dead", "hitWall", "exploded"]) &&
  face(v.facing) &&
  face(v.chargeDir) &&
  ENEMY_STATES.some((s) => s === v.state) &&
  (v.pendingProjectile === null || projectile(v.pendingProjectile)) &&
  (v.pendingBlast === null || blast(v.pendingBlast));

export const isBossCheckpoint = (v: JsonValue | undefined): v is BossBodyCheckpoint =>
  isJsonObject(v) &&
  nums(v, [
    "x",
    "y",
    "prevX",
    "prevY",
    "vx",
    "vy",
    "hp",
    "maxHp",
    "soaked",
    "crowd",
    "digX",
    "stateT",
    "hitFlash",
    "iframes",
    "attackCd",
  ]) &&
  (v.slamAt === null || point(v.slamAt)) &&
  (v.phase === 1 || v.phase === 2) &&
  bools(v, ["grounded", "dead", "fell"]) &&
  face(v.facing) &&
  BOSS_STATES.some((s) => s === v.state) &&
  (v.last === null || BOSS_STATES.some((s) => s === v.last)) &&
  Array.isArray(v.pendingMarks) &&
  v.pendingMarks.every((m) => isJsonObject(m) && nums(m, ["x", "y", "left"])) &&
  Array.isArray(v.pendingWaves) &&
  v.pendingWaves.every((w) => isJsonObject(w) && nums(w, ["x", "y", "vx", "dmg"])) &&
  (v.pendingBlast === null || blast(v.pendingBlast)) &&
  (v.pendingAdds === null ||
    (Array.isArray(v.pendingAdds) &&
      v.pendingAdds.every(
        (a) => isJsonObject(a) && point(a) && ENEMY_NAMES.some((n) => n === a.name),
      )));

const combat = (v: JsonValue | undefined): v is CheckpointCombat =>
  isJsonObject(v) &&
  numbers(v.hitSwing) &&
  numbers(v.hitSpecial) &&
  nums(v, ["lastSwing", "lastSpecial", "bossSwing", "bossSpecial"]);

const player = (v: JsonValue | undefined): v is CheckpointPlayer =>
  isJsonObject(v) &&
  id(v.id) &&
  HERO_NAMES.some((h) => h === v.hero) &&
  isPlayerCheckpoint(v.body) &&
  combat(v.combat) &&
  isJsonObject(v.versusHits) &&
  nums(v.versusHits, ["swing", "special"]);

const enemy = (v: JsonValue | undefined): v is CheckpointEnemy =>
  isJsonObject(v) &&
  integer(v.id) &&
  ENEMY_NAMES.some((n) => n === v.name) &&
  isEnemyCheckpoint(v.body) &&
  integer(v.tint) &&
  v.tint <= 0xff_ff_ff &&
  (v.deathAge === null || isJsonNumber(v.deathAge));

const arrow = (v: JsonValue | undefined): v is CheckpointArrow =>
  isJsonObject(v) && nums(v, ["x", "y", "vx", "vy", "life", "dmg"]);

const shot = (v: JsonValue | undefined): v is CheckpointShot =>
  isJsonObject(v) &&
  nums(v, ["x", "y", "vx", "vy", "life", "dmg"]) &&
  nullableId(v.owner) &&
  (v.look === "shot" || v.look === "crescent") &&
  numbers(v.hit) &&
  ids(v.hitP) &&
  bool(v.hitBoss);

const hazard = (v: JsonValue | undefined): v is CheckpointHazard =>
  isJsonObject(v) && nums(v, ["x", "y", "vx", "life", "dmg"]) && bool(v.hitPlayer);

const rift = (v: JsonValue | undefined): v is CheckpointRift =>
  isJsonObject(v) &&
  nums(v, ["x", "y", "left"]) &&
  ENEMY_NAMES.some((n) => n === v.name) &&
  nullableId(v.affix);

const pickup = (v: JsonValue | undefined): v is CheckpointPickup =>
  isJsonObject(v) &&
  (v.kind === "shard" || v.kind === "heart") &&
  nums(v, ["x", "y", "vx", "vy", "age"]);

const moonfall = (v: JsonValue | undefined): v is CheckpointMoonfall =>
  isJsonObject(v) &&
  nums(v, ["x", "y", "left"]) &&
  ["relic", "heart", "shards", "dust"].some((k) => k === v.fall) &&
  bool(v.landed);

const merchant = (v: JsonValue | undefined): v is CheckpointMerchant =>
  isJsonObject(v) && point(v) && relic(v.relic) && isJsonNumber(v.price) && bool(v.bought);

const phase = (v: JsonValue | undefined): v is CheckpointPhase => {
  if (!isJsonObject(v)) {
    return false;
  }

  if (v.kind === "active") {
    return true;
  }

  return v.kind === "dead" && isJsonNumber(v.elapsed) && v.elapsed >= 0;
};

const versus = (v: JsonValue | undefined): v is VersusCheckpoint =>
  isJsonObject(v) &&
  ["waiting", "countdown", "fighting", "roundEnd", "matchEnd"].some((p) => p === v.phase) &&
  integer(v.round) &&
  isJsonNumber(v.t) &&
  isJsonObject(v.hp) &&
  nums(v.hp, ["host", "guest"]) &&
  isJsonObject(v.score) &&
  nums(v.score, ["host", "guest"]) &&
  (v.winner === null || v.winner === "host" || v.winner === "guest");

const room = (v: JsonValue | undefined): v is NetRoom =>
  isJsonObject(v) &&
  integer(v.seq) &&
  (v.mode === "coop" || v.mode === "vs") &&
  integer(v.seed) &&
  v.seed <= 0xff_ff_ff_ff;

const header = (v: JsonRecord) =>
  v.version === 1 &&
  id(v.runId) &&
  id(v.writer) &&
  integer(v.term) &&
  integer(v.t) &&
  integer(v.room) &&
  integer(v.rng) &&
  v.rng <= 0xff_ff_ff_ff;

const seats = (v: JsonValue | undefined): v is CheckpointSeats =>
  isJsonObject(v) &&
  nullableId(v.host) &&
  nullableId(v.guest) &&
  (v.host === null || v.host !== v.guest);

const actors = (v: JsonRecord) =>
  Array.isArray(v.players) &&
  v.players.length <= 2 &&
  v.players.every(player) &&
  Array.isArray(v.enemies) &&
  v.enemies.every(enemy) &&
  (v.boss === null || isBossCheckpoint(v.boss));

const projectiles = (v: JsonRecord) =>
  Array.isArray(v.arrows) &&
  v.arrows.every(arrow) &&
  Array.isArray(v.shots) &&
  v.shots.every(shot) &&
  Array.isArray(v.hazards) &&
  v.hazards.every(hazard);

const drops = (v: JsonRecord) =>
  Array.isArray(v.rifts) &&
  v.rifts.every(rift) &&
  Array.isArray(v.pickups) &&
  v.pickups.every(pickup) &&
  Array.isArray(v.moonfalls) &&
  v.moonfalls.every(moonfall) &&
  Array.isArray(v.bolts) &&
  v.bolts.every((b) => isJsonObject(b) && nums(b, ["x", "y", "left", "dmg", "biome"])) &&
  (v.beacon === null || (isJsonObject(v.beacon) && nums(v.beacon, ["x", "y", "fill"])));

const omen = (v: JsonValue | undefined) => OMENS.some((o) => o === v);

const director = (v: JsonValue | undefined): v is DirectorCheckpoint =>
  isJsonObject(v) &&
  integer(v.night) &&
  v.night >= 1 &&
  (v.phase === "calm" || v.phase === "night") &&
  nums(v, ["t", "spawnT", "omenT", "held"]) &&
  integer(v.meteors) &&
  integer(v.calls) &&
  omen(v.omen) &&
  Array.isArray(v.bag) &&
  v.bag.every(omen);

const mods = (v: JsonValue | undefined): v is RunMods =>
  isJsonObject(v) &&
  nums(v, [
    "dmg",
    "maxHearts",
    "lifesteal",
    "goldMult",
    "armor",
    "crit",
    "critMult",
    "regen",
    "rage",
    "magnet",
    "chain",
    "dive",
    "phantom",
    "crescent",
    "moons",
    "thunder",
    "nova",
    "feather",
    "mirror",
    "quake",
    "ember",
  ]);

const loot = (v: JsonRecord) =>
  Array.isArray(v.relics) &&
  v.relics.every(relic) &&
  Array.isArray(v.merchant) &&
  v.merchant.every(merchant) &&
  (v.fountain === null || (isJsonObject(v.fountain) && bool(v.fountain.used)));

const counters = (v: JsonRecord) =>
  nums(v, [
    "bossDeathAge",
    "hearts",
    "maxHearts",
    "gold",
    "score",
    "combo",
    "comboTime",
    "freeze",
    "accumulator",
    "dry",
    "taken",
    "bare",
    "embers",
  ]) &&
  isJsonObject(v.tally) &&
  nums(v.tally, ["bestCombo", "foes"]) &&
  isJsonString(v.tally.by) &&
  integer(v.nextEnemyId) &&
  phase(v.phase);

const lastStand = (v: JsonValue | undefined) =>
  v === null || (isJsonObject(v) && id(v.id) && nums(v, ["bleed", "revive"]));

const mode = (v: JsonRecord) => {
  if (v.mode === "versus") {
    return versus(v.versus) && v.lastStand === null;
  }

  if (v.mode === "coop") {
    return v.versus === null && lastStand(v.lastStand);
  }

  return false;
};

const references = (v: ExpeditionCheckpoint) => {
  const playerIds = new Set(v.players.map((p) => p.id));
  const enemyIds = new Set(v.enemies.map((e) => e.id));

  if (playerIds.size !== v.players.length || enemyIds.size !== v.enemies.length) {
    return false;
  }

  if ([v.seats.host, v.seats.guest].some((s) => s !== null && !playerIds.has(s))) {
    return false;
  }

  if (v.players.some((p) => p.id !== v.seats.host && p.id !== v.seats.guest)) {
    return false;
  }

  if (
    v.players.some((p) =>
      [...p.combat.hitSwing, ...p.combat.hitSpecial].some((e) => !enemyIds.has(e)),
    )
  ) {
    return false;
  }

  if (
    v.shots.some(
      (s) =>
        (s.owner !== null && !playerIds.has(s.owner)) ||
        s.hit.some((e) => !enemyIds.has(e)) ||
        s.hitP.some((p) => !playerIds.has(p)),
    )
  ) {
    return false;
  }

  if (v.lastStand !== null && !playerIds.has(v.lastStand.id)) {
    return false;
  }

  return v.enemies.every((e) => e.id < v.nextEnemyId);
};

const wellFormed = (v: JsonValue | undefined): v is ExpeditionCheckpoint =>
  isJsonObject(v) &&
  header(v) &&
  seats(v.seats) &&
  actors(v) &&
  projectiles(v) &&
  drops(v) &&
  director(v.director) &&
  mods(v.mods) &&
  loot(v) &&
  counters(v) &&
  mode(v);

const checkpoint = (v: JsonValue | undefined): v is ExpeditionCheckpoint =>
  wellFormed(v) && references(v);

/** A validated map, detached from the wire, or null. */
export const readRoom = (v: JsonValue | undefined) => (room(v) ? structuredClone(v) : null);

/** Strict whole-boundary admission. Neither invalid data nor a mismatched room
 * can fall through to initial seeding. Returned mutable state is detached.
 * Pass the room already read when only the checkpoint changed: the layout is
 * the bulk of the work and changes once per room. */
export const readCheckpoint: (
  shared: Record<string, JsonValue> | null,
  layout?: NetRoom | null,
) => CheckpointRead = (shared, layout = readRoom(shared?.room)) => {
  if (
    !shared ||
    (shared.checkpoint === undefined && shared.room === undefined && shared.snap === undefined)
  ) {
    return { kind: "absent" };
  }

  const c = shared.checkpoint;

  if (
    !checkpoint(c) ||
    !layout ||
    c.room !== layout.seq ||
    (c.mode === "versus") !== (layout.mode === "vs")
  ) {
    return { kind: "invalid" };
  }

  return { kind: "ready", room: layout, value: structuredClone(c) };
};
