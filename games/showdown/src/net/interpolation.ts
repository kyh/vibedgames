import { Interpolator, lerp, lerpAngle } from "@vibedgames/multiplayer";
import type { SenderClock } from "@vibedgames/multiplayer";

import { BRAWLER_RADIUS, TUNING } from "../config.ts";
import type { BrawlerDef } from "../config.ts";
import type { Brawler } from "../entities/brawler.ts";
import { leapFlight, leapPoint } from "../entities/movement.ts";
import type { MoverWorld } from "../entities/movement.ts";
import { INTERP_DELAY_MS } from "./protocol.ts";
import type { BrawlerState } from "./snapshot.ts";

interface PuppetPose {
  facing: number;
  x: number;
  z: number;
}

/** What a puppet's track writes: its pose, and the discrete state rows carry. */
export type PuppetBody = Pick<
  Brawler,
  | "alive"
  | "ammo"
  | "burst"
  | "cubes"
  | "deadT"
  | "def"
  | "evadeCooldown"
  | "evasion"
  | "facing"
  | "flash"
  | "hp"
  | "inBush"
  | "kills"
  | "maxHp"
  | "meleeCue"
  | "netAir"
  | "netLeap"
  | "rangedCue"
  | "rank"
  | "recoil"
  | "reloadT"
  | "revealT"
  | "root"
  | "squash"
  | "superCharge"
  | "swing"
  | "vel"
>;

interface PendingRow {
  state: BrawlerState;
  t: number;
}

const lerpPose = (a: PuppetPose, b: PuppetPose, k: number) => ({
  facing: lerpAngle(a.facing, b.facing, k),
  x: lerp(a.x, b.x, k),
  z: lerp(a.z, b.z, k),
});

const MAX_PENDING = 90;
const MAX_EXTRAPOLATE_MS = 100;

const scratch = { x: 0, y: 0, z: 0 };

/**
 * The moment the host's stream is drawn at, local time `localNow`: INTERP_DELAY_MS
 * behind `clock`, or as far as the stream needs — what every puppet's
 * `Interpolator` renders at. Rows, fx and loot changes play at this moment
 * too, so each lands with the body it belongs to.
 */
export const hostRenderTime = (clock: SenderClock, localNow: number) =>
  clock.now(localNow) - Math.max(INTERP_DELAY_MS, clock.hold?.(localNow, INTERP_DELAY_MS) ?? 0);

export const maxHpFor = (def: BrawlerDef, cubes: number) => def.hp + cubes * TUNING.cubeHp;

/** Fold a host row's discrete state into a puppet, `age` seconds after the frame that carried it. */
export const applyPuppetRow = (b: PuppetBody, n: BrawlerState, age: number) => {
  if (n.hp < b.hp) {
    b.flash = 1;
    b.squash = 1;
  }

  if (n.ammo + n.reload < b.ammo + b.reloadT - 0.5 || n.charge < b.superCharge - 0.5) {
    b.recoil = 1;
  }

  b.hp = n.hp;
  b.maxHp = maxHpFor(b.def, n.cubes);
  b.ammo = n.ammo;
  b.reloadT = n.reload;
  b.superCharge = n.charge;
  b.cubes = n.cubes;
  b.kills = n.kills;
  b.rank = n.rank;
  b.evadeCooldown = n.evadeCooldown;
  b.inBush = n.concealed;
  b.revealT = 0;
  b.meleeCue = n.melee ? { ...n.melee, elapsed: n.melee.elapsed + age } : null;
  b.rangedCue = n.alive && n.ranged ? { ...n.ranged, elapsed: n.ranged.elapsed + age } : null;
  b.evasion = n.evasion ? { ...n.evasion, elapsed: n.evasion.elapsed + age } : null;
  b.netLeap = n.leap ? { ...n.leap, t: n.leap.t + age } : null;
  b.netAir = n.leap !== null;

  if (b.alive && !n.alive) {
    b.alive = false;
    b.hp = 0;
    b.deadT = 0;
    b.burst = null;
    b.swing = null;
    b.meleeCue = null;
    b.rangedCue = null;
    b.evasion = null;
    b.netLeap = null;
    b.netAir = false;
  }
};

/** One remote brawler's timeline on a guest. */
export class PuppetTrack {
  private readonly interp: Interpolator<PuppetPose>;
  private readonly pending: PendingRow[] = [];
  private posedAt: number | null = null;

  constructor(clock: SenderClock) {
    this.interp = new Interpolator({
      clock,
      delayMs: INTERP_DELAY_MS,
      lerp: lerpPose,
      maxExtrapolateMs: MAX_EXTRAPOLATE_MS,
    });
  }

  /** A frame stamped `t` on the room's server clock arrived at local `receivedAt`. */
  receive(t: number, state: BrawlerState, receivedAt: number) {
    this.interp.push(t, { facing: state.facing, x: state.x, z: state.z }, receivedAt);
    this.pending.push({ state, t });

    if (this.pending.length > MAX_PENDING) {
      this.pending.shift();
    }
  }

  /** Pose the body for local time `now`, applying the rows its render time has reached. */
  pose(b: PuppetBody, now: number, world: MoverWorld) {
    const renderAt = this.interp.renderTime(now);

    while (this.pending.length > 0) {
      const [row] = this.pending;

      if (!row || row.t > renderAt) {
        break;
      }

      this.pending.shift();
      applyPuppetRow(b, row.state, Math.max(0, renderAt - row.t) / 1000);
    }

    const pose = this.interp.sample(now);

    if (!pose) {
      return;
    }

    const pos = b.root.position;
    const fromX = pos.x;
    const fromZ = pos.z;
    pos.x = pose.x;
    pos.z = pose.z;

    if (b.netLeap) {
      leapPoint(b.netLeap, leapFlight(b.def), world.heightAt, scratch);
      pos.y = Math.max(world.heightAt(pos.x, pos.z), scratch.y);
    } else {
      world.resolveCircle(pos, BRAWLER_RADIUS);
      pos.y = world.heightAt(pos.x, pos.z);
    }

    b.facing = pose.facing;
    const since = this.posedAt === null ? 0 : (now - this.posedAt) / 1000;

    if (since > 0) {
      b.vel.set((pos.x - fromX) / since, (pos.z - fromZ) / since);
      this.posedAt = now;
    } else {
      this.posedAt ??= now;
    }
  }
}
