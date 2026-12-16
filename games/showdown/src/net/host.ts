import { BRAWLERS, TUNING } from "../config.ts";
import type { BrawlerId } from "../config.ts";
import { Brawler } from "../entities/brawler.ts";
import type { BrawlerDrive } from "../entities/brawler.ts";
import { leapPoint } from "../entities/movement.ts";
import type { Game } from "../game.ts";
import { cleanName } from "../hud-lobby.ts";
import { directionVector, lookAngle } from "./input-intent.ts";
import { maxHpFor } from "./interpolation.ts";
import { seatId } from "./protocol.ts";
import type { SequencedIntent } from "./protocol.ts";
import type { BrawlerState, Identity, WorldState } from "./snapshot.ts";
import { GRID } from "../world/grid.ts";
import { terrainHeight } from "../world/terrain.ts";

const EVADE_GRACE = 0.1;

/** Where a guest last saw its own body, kept across a promotion so the player does not jump. */
export interface OwnPose {
  x: number;
  z: number;
}

export interface Pick {
  kit: BrawlerId;
  name: string;
}

/** A human's claim on a roster slot for the next brawl. */
export interface Seat {
  isLocal: boolean;
  kit: BrawlerId;
  name: string;
  owner: string;
}

/** Connected humans with a pick, the local player first, capped at the roster size. */
export const onlineSeats = (game: Game) => {
  const { session } = game;

  if (!session) {
    return [];
  }

  const me = session.playerId;
  const seats: Seat[] = [];

  for (const [owner, pick] of game.picks) {
    if (!session.players[owner] || session.players[owner]?.connected === false) {
      continue;
    }

    seats.push({ isLocal: owner === me, kit: pick.kit, name: pick.name, owner });
  }

  seats.sort((a, b) => Number(b.isLocal) - Number(a.isLocal));

  return seats.slice(0, TUNING.bots + 1);
};

/** Build a brawler from a roster identity and its frame row, carrying every field the row holds. */
export const spawnFromNet = (
  game: Game,
  identity: Identity,
  n: BrawlerState,
  drive: BrawlerDrive,
  isLocal: boolean,
  owner: string | null = identity.owner,
) => {
  const b = new Brawler(game, BRAWLERS[identity.kit], {
    drive,
    hueShift: identity.hue,
    isPlayer: isLocal,
    name: identity.name,
    netId: identity.id,
    owner,
    x: n.x,
    z: n.z,
  });

  b.root.position.y = terrainHeight(n.x, n.z);
  const { super: special } = b.def;

  if (n.leap && drive === "sim" && special.kind === "leap") {
    b.leap = { ...n.leap, a: special };
    leapPoint(b.leap, special.flight, terrainHeight, b.root.position);
  } else if (n.leap && drive === "puppet") {
    b.netAir = true;
    b.netLeap = { ...n.leap };
  }

  b.meleeCue = n.melee ? { ...n.melee } : null;
  b.rangedCue = n.alive && n.ranged ? { ...n.ranged } : null;
  b.evasion = n.alive && n.evasion ? { ...n.evasion } : null;
  b.evadeCooldown = n.evadeCooldown;
  b.evadeResult = n.evade;
  b.knockSeq = n.knockSeq;
  b.hp = n.hp;
  b.maxHp = maxHpFor(b.def, n.cubes);
  b.ammo = n.ammo;
  b.reloadT = n.reload;
  b.superCharge = n.charge;
  b.cubes = n.cubes;
  b.kills = n.kills;
  b.rank = n.rank;
  b.facing = n.facing;
  b.aimAngle = n.facing;
  b.root.rotation.y = n.facing;

  if (!n.alive) {
    b.alive = false;
    b.hp = 0;
    b.deadT = 1;
    b.root.visible = false;
    b.root.scale.setScalar(0);
  }

  return b;
};

const humanBrawler = (game: Game, owner: string) => game.brawlers.find((b) => b.owner === owner);

const seatLateArrivals = (game: Game) => {
  for (const seat of onlineSeats(game)) {
    if (humanBrawler(game, seat.owner)) {
      continue;
    }

    const bot = game.brawlers.find((b) => b.owner === null && !b.isPlayer && b.alive);

    if (!bot) {
      return;
    }

    const { x, z } = bot;
    game.removeBrawler(bot, false);

    const b = new Brawler(game, BRAWLERS[seat.kit], {
      isPlayer: seat.isLocal,
      name: seat.name,
      netId: seatId(seat.owner),
      owner: seat.owner,
      x,
      z,
    });

    game.addBrawler(b, false);

    if (seat.isLocal) {
      game.adoptLocalSeat(b);
    }
  }
};

/** Every frame while hosting: leavers vanish, dropped peers stand still, arrivals are seated. */
export const reconcileSeats = (game: Game) => {
  const { session } = game;

  if (!session) {
    return;
  }

  const { players } = session;
  const me = session.playerId;

  for (const owner of game.picks.keys()) {
    if (owner !== me && !players[owner]) {
      game.picks.delete(owner);
    }
  }

  let removed = false;

  for (const b of game.brawlers) {
    if (b.owner === null) {
      continue;
    }

    if (!players[b.owner]) {
      game.removeBrawler(b, true);
      removed = true;
    } else if (players[b.owner]?.connected === false) {
      b.moveX = 0;
      b.moveZ = 0;
      b.lookAngle = null;
    }
  }

  if (removed) {
    game.afterRosterChange();
  }

  if (game.state === "countdown") {
    seatLateArrivals(game);
  }
};

const applyIntent = (b: Brawler, intent: SequencedIntent) => {
  if (intent.kind === "evade") {
    b.evadeResult = b.evade(intent.dx, intent.dz, EVADE_GRACE) ? intent.seq : -intent.seq;

    return;
  }

  if (!b.alive) {
    return;
  }

  if (intent.kind === "input") {
    const move = directionVector(intent.dir);
    b.moveX = move.x;
    b.moveZ = move.z;
    b.lookAngle = lookAngle(intent.look);
  } else if (intent.kind === "attack") {
    b.attack(intent.dx, intent.dz, intent.x, intent.z);
  } else {
    b.useSuper(intent.dx, intent.dz, intent.x, intent.z);
  }
};

/**
 * Drain the intent queue into picks, and play the brawler actions due this
 * sim step: `step` counts the host's fixed steps of wall-clock time,
 * dropped ones included (a stall past the catch-up cap), so a guest's intents
 * stay as far behind it however the host stalls; `stepStartMs` is the sim
 * time this step began. Each guest's intents are played spaced as the guest's
 * own steps were (see `IntentAck`), and each body remembers the newest intent
 * it ran and since when, which its row reports. Guests only learn picks.
 */
export const applyRemoteIntents = (game: Game, step: number, stepStartMs: number) => {
  const { session } = game;

  if (!session) {
    return;
  }

  const me = session.playerId;

  for (const { from, intent } of session.drainIntents()) {
    if (intent.kind === "join") {
      game.picks.set(from, { kit: intent.kit, name: cleanName(intent.name) });
      continue;
    }

    if (game.mode !== "host" || from === me) {
      continue;
    }

    humanBrawler(game, from)?.ack.schedule(intent, step);
  }

  if (game.mode !== "host") {
    return;
  }

  for (const b of game.brawlers) {
    if (b.remoteControlled) {
      for (const intent of b.ack.due(step, stepStartMs)) {
        applyIntent(b, intent);
      }
    }
  }
};

const restoreLoot = (game: Game, snap: WorldState) => {
  const { combat, world } = game;

  for (const i of snap.broken) {
    world.destroyTile(i % GRID, Math.floor(i / GRID));
  }

  for (const row of snap.boxes) {
    const spot = world.boxSpots[row.i];

    if (!spot) {
      continue;
    }

    const box = combat.addBox(spot[0], spot[1]);
    box.hp = row.hp;
  }

  for (const cube of snap.cubes) {
    combat.spawnCube(cube.x, cube.z, cube.x, cube.z);
  }

  for (const cube of combat.cubes) {
    cube.t = 1;
  }
};

const restorePhase = (game: Game, world: WorldState) => {
  const { frame, match } = world;
  game.generation = match.gen;
  game.winner = match.winner;
  game.pendingResult = null;
  game.endT = 0;

  if (frame.phase === "countdown") {
    game.state = "countdown";
    game.countdownT = frame.clock;
    game.lastCount = 4;
  } else {
    game.state = frame.phase;
    game.matchTime = frame.clock;
    game.lastCount = 0;
  }

  game.gas.update(0, game.matchTime, false);
};

const restoreRoster = (
  game: Game,
  world: WorldState,
  departed: string | null,
  own: OwnPose | null,
) => {
  const players = game.session?.players ?? {};
  const me = game.session?.playerId ?? null;

  for (const [i, identity] of world.match.roster.entries()) {
    const n = world.frame.brawlers[i];
    const { owner } = identity;

    if (n) {
      const present = owner !== null && owner !== departed && players[owner] !== undefined;
      const isLocal = owner !== null && owner === me;
      const state = isLocal && own && !n.leap ? { ...n, x: own.x, z: own.z } : n;
      const b = spawnFromNet(game, identity, state, "sim", isLocal, present ? owner : null);
      game.addBrawler(b, !present);

      if (isLocal) {
        game.adoptLocalSeat(b);
      }
    }
  }
};

/**
 * Promotion: rebuild the sim from the room's state in place. Seats whose owner
 * is gone become bots so the brawl keeps its numbers; bullets and bombs in
 * flight are dropped. `departed` is the host we were following: the server's
 * election can land before its `player_left`, so it counts as gone regardless.
 * `own` is where this client's predicted body stood — newer than the frame.
 */
export const restoreFromWorld = (
  game: Game,
  world: WorldState,
  departed: string | null = null,
  own: OwnPose | null = null,
) => {
  if (departed !== null) {
    game.picks.delete(departed);
  }

  if (game.world.seed !== world.match.seed) {
    game.rebuildWorld(world.match.seed);
  }

  game.clearEntities();
  game.world.broken = [];
  restoreLoot(game, world);
  restoreRoster(game, world, departed, own);
  restorePhase(game, world);
  const { player } = game;

  if (player && !player.alive) {
    game.pendingResult = { rank: player.rank, t: 0.5, won: false };
  }

  game.world.aoDirty = true;
  game.world.aoTimer = 0;
};
