import {
  ELITE_HP_BASE,
  ENEMY_CAP_MAX,
  ENEMY_SPECS,
  eliteHp,
  spawnEnemyState,
} from "../shared/constants.ts";
import type { EnemyKind, SharedState, Vec } from "../shared/constants.ts";
import { SWARM_GAP_MS, dangerOf, swarmSize } from "../shared/noise.ts";
import type { Quarry } from "../shared/noise.ts";
import { rand } from "../shared/rng.ts";
import type { Link } from "../state/link.ts";
import type { EnemyAi } from "../sys/enemy-ai.ts";
import type { Rocks } from "../sys/rocks.ts";
import type { WireRecord } from "./wire-read.ts";
import { SWARMS_KEY, encodeSwarm, readSwarms } from "./world-wire.ts";

const PACK_MIN = 5;
const GATE_MIN = 1350;
const GATE_MAX = 1550;
const GATE_TRIES = 14;
const BYSTANDER_CLEAR = 900;
const SPREAD = 170;
const TRACE_PX = 40;
const TRACE_STEPS = 90;
const TRACE_TO = 420;
const WASPS = 0.45;
const ELITE_EVERY_S = 200;

type Way = Pick<EnemyAi["flow"], "heading" | "reaches">;

export interface SwarmsDeps {
  world: Pick<SharedState, "enemies">;
  link: Pick<Link, "patchShared" | "sharedState" | "stampAt">;
  rocks: Pick<Rocks, "openRing"> & { terrain: Pick<Rocks["terrain"], "clear"> };
  ai: Pick<EnemyAi, "rush"> & {
    track: (ship: Quarry, now: number) => Way;
  };
  /** One kind out of `kinds`, by how likely each is at this danger. */
  roll: (kinds: readonly EnemyKind[], danger: number) => EnemyKind | null;
}

/** An enemy as the host brings it in, `tSec` into the round. */
export const freshEnemy = (kind: EnemyKind, at: Vec, angle: number, tSec: number) => {
  const e = spawnEnemyState(kind, at.x, at.y);
  e.angle = angle;

  if (ELITE_HP_BASE.has(kind)) {
    e.hp = eliteHp(kind, tSec);
    e.maxHp = e.hp;
  }

  return e;
};

/**
 * What full noise brings: a pack that rushes in out of one direction. Who was
 * swarmed, from where and when is kept in the room, so the ship it is for can
 * mark the side it comes from, and a promoted host calls none twice.
 */
export class Swarms {
  private readonly world: SwarmsDeps["world"];

  private readonly link: SwarmsDeps["link"];

  private readonly rocks: SwarmsDeps["rocks"];

  private readonly ai: SwarmsDeps["ai"];

  private readonly roll: SwarmsDeps["roll"];

  private readonly owed = new Set<string>();

  /** A swarm is due and the arena is too full for it: let nothing else in. */
  waiting = false;

  constructor(deps: SwarmsDeps) {
    this.world = deps.world;
    this.link = deps.link;
    this.rocks = deps.rocks;
    this.ai = deps.ai;
    this.roll = deps.roll;
  }

  /** Send a pack after every ship that was at full noise and has not gone silent
   *  since. `seen`: elites met so far. */
  tick(
    now: number,
    tSec: number,
    ships: readonly Quarry[],
    players: readonly Vec[],
    seen: ReadonlySet<EnemyKind>,
  ) {
    this.waiting = false;

    for (const ship of ships) {
      if (ship.noise <= 0) {
        this.owed.delete(ship.id);
      } else if (ship.noise >= 1 && !this.lately(now).has(ship.id)) {
        this.owed.add(ship.id);
      }

      if (!this.owed.has(ship.id)) {
        continue;
      }

      if (ENEMY_CAP_MAX - this.world.enemies.length < PACK_MIN) {
        this.waiting = true;
      } else if (this.call(now, tSec, ship, players, seen)) {
        this.owed.delete(ship.id);
      }
    }
  }

  private lately(now: number) {
    const t = this.link.stampAt(now);
    const all = readSwarms(this.link.sharedState?.[SWARMS_KEY]);

    return new Map([...all].filter(([, last]) => Math.abs(t - last.t) < SWARM_GAP_MS));
  }

  private call(
    now: number,
    tSec: number,
    ship: Quarry,
    players: readonly Vec[],
    seen: ReadonlySet<EnemyKind>,
  ) {
    const room = ENEMY_CAP_MAX - this.world.enemies.length;
    const way = this.ai.track(ship, now);
    const gate = this.gate(ship, players, way);

    if (!gate) {
      return false;
    }

    this.record(now, ship.id, this.sideOf(gate, ship, way));

    for (const kind of this.kinds(tSec, seen).slice(0, room)) {
      const at = this.rocks.openRing(gate, 0, SPREAD, ENEMY_SPECS[kind].hitRadius, rand, 10);
      const { x, y } = at ?? gate;
      const e = freshEnemy(kind, { x, y }, Math.atan2(ship.y - y, ship.x - x), tSec);
      this.world.enemies.push(e);
      this.ai.rush(e.id, ship.id, now);
    }

    return true;
  }

  private gate(ship: Vec, players: readonly Vec[], way: Way) {
    let walledOff: Vec | null = null;

    for (let i = 0; i < GATE_TRIES; i += 1) {
      const p = this.rocks.openRing(ship, GATE_MIN, GATE_MAX, 26, rand, 6);

      if (p && players.every((q) => Math.hypot(q.x - p.x, q.y - p.y) >= BYSTANDER_CLEAR)) {
        if (way.reaches(p.x, p.y)) {
          return p;
        }

        walledOff ??= p;
      }
    }

    return walledOff;
  }

  private sideOf(gate: Vec, ship: Vec, track: Way) {
    let { x, y } = gate;

    for (let i = 0; i < TRACE_STEPS && Math.hypot(ship.x - x, ship.y - y) > TRACE_TO; i += 1) {
      const way = this.rocks.terrain.clear({ x, y }, ship) ? null : track.heading(x, y);

      if (!way) {
        break;
      }

      x += way.x * TRACE_PX;
      y += way.y * TRACE_PX;
    }

    return { x, y } satisfies Vec;
  }

  private kinds(tSec: number, seen: ReadonlySet<EnemyKind>) {
    const elites = [...seen].filter((k) => ELITE_HP_BASE.has(k));
    const some = Math.floor(tSec / ELITE_EVERY_S);

    return Array.from({ length: swarmSize(tSec) }, (_, i) => {
      const elite = i < some ? this.roll(elites, dangerOf(1, tSec)) : null;

      return elite ?? (rand() < WASPS ? "wasp" : "drone");
    });
  }

  private record(now: number, id: string, gate: Vec) {
    const rows: WireRecord = { [id]: encodeSwarm(gate, this.link.stampAt(now)) };

    for (const [other, last] of this.lately(now)) {
      rows[other] = encodeSwarm(last, last.t);
    }

    this.link.patchShared({ [SWARMS_KEY]: rows });
  }
}
