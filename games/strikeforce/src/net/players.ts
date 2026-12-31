import { Interpolator, isJsonNumber, lerp, lerpAngle } from "@vibedgames/multiplayer";
import type { Player, SenderClock } from "@vibedgames/multiplayer";
import { Raycaster, Vector3 } from "three";
import type { Mesh, Object3D } from "three";

import type { StrikeforceGame, ShotHit } from "../core/types.ts";
import { SoldierModel } from "../soldier/soldier-model.ts";
import { BOTS, isBot } from "./rules.ts";
import type { Point } from "./rules.ts";

export interface Pose {
  alive: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouch: number;
}

const MUZZLE_REACH = 1.6;
const CHEST = 1.2;
const HEAD = 1.6;

const BLOW_WAIT_MS = 2000;

const struck = new Vector3();
const along = new Vector3();

const lerpPose = (a: Pose, b: Pose, k: number) => ({
  alive: k < 0.5 ? a.alive : b.alive,
  crouch: lerp(a.crouch, b.crouch, k),
  pitch: lerp(a.pitch, b.pitch, k),
  x: lerp(a.x, b.x, k),
  y: lerp(a.y, b.y, k),
  yaw: lerpAngle(a.yaw, b.yaw, k),
  z: lerp(a.z, b.z, k),
});

/** A stable two-digit callsign from a player id: "SF-17"; a bot says so: "BOT-2". */
export const callsignOf = (id: string) => {
  if (isBot(id)) {
    return `BOT-${id.slice(BOTS.prefix.length)}`;
  }

  let hash = 0;

  for (const ch of id) {
    hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) % 9973;
  }

  return `SF-${String(10 + (hash % 90))}`;
};

export interface Opponent {
  readonly id: string;
  readonly callsign: string;
  avatar: SoldierModel | null;
  readonly interp: Interpolator<Pose>;
  /** Latest reported (not interpolated) body, for the host's rules. */
  reported: Point | null;
  /** The life (rules.ts) the body says it is playing. */
  life: number;
  hp: number;
  alive: boolean;
  /** Past the title screen: in the deathmatch. */
  deployed: boolean;
  connected: boolean;
  /** The interpolated pose this frame, or null before the first report. */
  pose: Pose | null;
  /** The pose put on screen this frame, alive; null when hidden or dead. */
  drawn: Pose | null;
  /** A killing round waiting for the body to be drawn falling. */
  blow: { from: Point; head: boolean; at: number } | null;
}

export interface PlayerEvents {
  joined: (p: Opponent) => void;
  left: (p: Opponent) => void;
}

const readReport = (p: Opponent, player: Player, sims: boolean) => {
  const s = player.state ?? {};
  const { t, x, y, z, yaw, pitch } = s;
  const life = isJsonNumber(s.l) ? s.l : p.life;
  p.connected = player.connected !== false;
  p.alive = s.a === 1;
  p.deployed = s.d === 1;
  p.hp = isJsonNumber(s.hp) ? s.hp : p.hp;

  if (life !== p.life) {
    p.interp.clear();
    p.life = life;
  }

  if (
    !isJsonNumber(t) ||
    !isJsonNumber(x) ||
    !isJsonNumber(y) ||
    !isJsonNumber(z) ||
    !isJsonNumber(yaw) ||
    !isJsonNumber(pitch)
  ) {
    return;
  }

  p.reported = { x, y, z };

  if (!sims) {
    p.interp.push(t, { alive: p.alive, crouch: s.c === 1 ? 1 : 0, pitch, x, y, yaw, z });
  }
};

const strike = (p: Opponent, pose: Pose, wall: number) => {
  const { blow } = p;

  if (!blow) {
    return;
  }

  if (wall - blow.at > BLOW_WAIT_MS) {
    p.blow = null;

    return;
  }

  if (pose.alive) {
    return;
  }

  p.blow = null;
  struck.set(pose.x, pose.y + (blow.head ? HEAD : CHEST), pose.z);
  p.avatar?.hit(struck, along.set(struck.x - blow.from.x, 0, struck.z - blow.from.z));
};

export class Players {
  readonly all = new Map<string, Opponent>();
  private readonly game: StrikeforceGame;
  private readonly events: PlayerEvents;
  private readonly ray = new Raycaster();

  constructor(game: StrikeforceGame, events: PlayerEvents) {
    this.game = game;
    this.events = events;
  }

  /**
   * Read every other player's report. Bots share `hostClock`: one sender
   * stamps them all. `sims` says which bodies this page simulates itself:
   * their reports are not buffered, `draw` takes them from the sim.
   */
  read(
    players: Record<string, Player>,
    myId: string,
    hostClock: SenderClock,
    sims: (id: string) => boolean,
  ) {
    for (const [id, player] of Object.entries(players)) {
      if (id !== myId) {
        readReport(this.all.get(id) ?? this.add(id, hostClock), player, sims(id));
      }
    }

    for (const [id, p] of this.all) {
      if (players[id]) {
        continue;
      }

      this.all.delete(id);
      p.avatar?.dispose();
      this.events.left(p);
    }
  }

  /**
   * Pose every avatar: a remote body at its Interpolator's sample, one this
   * page simulates (`local`) where the sim has it. `seat`: in the roster.
   */
  draw(seat: (id: string) => boolean, local: (id: string) => Pose | null, dt: number) {
    const wall = performance.now();

    for (const p of this.all.values()) {
      const seated = seat(p.id);

      if (seated) {
        this.dress(p);
      }

      p.pose = local(p.id) ?? p.interp.sample() ?? null;
      const shown = Boolean(p.pose && p.avatar && seated);
      p.drawn = shown && p.pose?.alive === true ? p.pose : null;

      if (!p.avatar) {
        continue;
      }

      p.avatar.root.visible = shown;

      if (p.pose && shown) {
        strike(p, p.pose, wall);
        p.avatar.update({ ...p.pose, aiming: true }, dt);
      }
    }
  }

  /** The moment, on `id`'s timeline, its body is drawn at; null for one with none. */
  renderTime(id: string) {
    const p = this.all.get(id);

    return p && p.interp.latest !== undefined ? p.interp.renderTime() : null;
  }
  /**
   * The nearest living enemy hitbox along a shot, closer than `maxDist`.
   * `isEnemy` says which ids may be hit.
   */
  hitTest(origin: Vector3, dir: Vector3, maxDist: number, isEnemy: (id: string) => boolean) {
    const boxes: Mesh[] = [];
    const owner = new Map<Object3D, string>();

    for (const [id, p] of this.all) {
      if (!p.avatar || !p.avatar.root.visible || !isEnemy(id)) {
        continue;
      }

      p.avatar.root.updateMatrixWorld(true);

      for (const box of p.avatar.hitboxes) {
        boxes.push(box);
        owner.set(box, id);
      }
    }

    if (boxes.length === 0) {
      return null satisfies (ShotHit & { id: string }) | null;
    }

    this.ray.set(origin, dir);
    this.ray.far = maxDist;
    const [hit] = this.ray.intersectObjects(boxes, false);
    const id = hit ? owner.get(hit.object) : undefined;

    if (!hit || id === undefined || id === "") {
      return null satisfies (ShotHit & { id: string }) | null;
    }

    const normal = hit.face
      ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
      : dir.clone().negate();

    return {
      dist: hit.distance,
      id,
      normal,
      part: hit.object.userData.part === "head" ? "head" : "body",
      point: hit.point.clone(),
      who: hit.object,
    } satisfies (ShotHit & { id: string }) | null;
  }

  /**
   * `shooter` fired from `muzzle`: its carbine kicks. Without a shooter,
   * whoever is standing there kicks: a muzzle is never more than an arm and
   * a carbine from its owner.
   */
  fired(muzzle: Vector3, shooter: string | null) {
    const own = shooter === null ? undefined : this.all.get(shooter);

    if (own) {
      own.avatar?.fire();

      return;
    }

    let nearest: Opponent | null = null;
    let best = MUZZLE_REACH;

    for (const p of this.all.values()) {
      if (!p.pose || p.avatar?.root.visible !== true) {
        continue;
      }

      const d = Math.hypot(p.pose.x - muzzle.x, p.pose.z - muzzle.z);

      if (d < best) {
        best = d;
        nearest = p;
      }
    }

    nearest?.avatar?.fire();
  }

  /**
   * `victim` was killed by a round from `from`: its body is thrown the way
   * the round was going once it is drawn falling. The wire says who shot
   * whom, not where it struck.
   */
  felled(victim: string, from: Point, head: boolean) {
    const p = this.all.get(victim);

    if (p) {
      p.blow = { at: performance.now(), from: { x: from.x, y: from.y, z: from.z }, head };
    }
  }

  /** Keep every avatar out of the scene's way (solo PvE, the title). */
  hide() {
    for (const p of this.all.values()) {
      p.drawn = null;

      if (p.avatar) {
        p.avatar.root.visible = false;
      }
    }
  }

  clear() {
    for (const p of this.all.values()) {
      p.avatar?.dispose();
    }

    this.all.clear();
  }

  private add(id: string, hostClock: SenderClock) {
    const p: Opponent = {
      alive: false,
      avatar: null,
      blow: null,
      callsign: callsignOf(id),
      connected: true,
      deployed: false,
      drawn: null,
      hp: 100,
      id,
      interp: new Interpolator<Pose>(
        isBot(id) ? { clock: hostClock, lerp: lerpPose } : { lerp: lerpPose },
      ),
      life: -1,
      pose: null,
      reported: null,
    };

    this.all.set(id, p);
    this.events.joined(p);

    return p;
  }

  private dress(p: Opponent) {
    if (p.avatar) {
      return;
    }

    p.avatar = new SoldierModel("operator", p.callsign, this.game.physics);
    p.avatar.root.visible = false;
    this.game.scene.add(p.avatar.root);
  }
}

export const toVector = (p: Point) => new Vector3(p.x, p.y, p.z);
