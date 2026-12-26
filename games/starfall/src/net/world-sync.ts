import { Interpolator, lerp, lerpAngle } from "@vibedgames/multiplayer";
import { Math as PhaserMath } from "phaser";
import type { Hud } from "../render/hud.ts";
import { now as simNow } from "../shared/clock.ts";
import {
  ASTEROID_ROT_SPEED,
  BASE_WORLD_H,
  BASE_WORLD_W,
  REMOTE_RENDER_DELAY_MS,
  UFO_SPEED,
  WORLD_H,
  WORLD_W,
} from "../shared/constants.ts";
import type { EnemyState, SharedState, UfoState, Vec } from "../shared/constants.ts";
import { rand } from "../shared/rng.ts";
import type { Link } from "../state/link.ts";
import type { EnemyAi } from "../sys/enemy-ai.ts";
import type { Pickups } from "../sys/pickups.ts";
import type { Shield } from "../sys/shield.ts";
import type { HostDirector } from "./host-director.ts";
import { adoptShared, emptyShared } from "./shared-world.ts";
import { asWireRecord, wireNum } from "./wire-read.ts";
import type { WireRecord, WireValue } from "./wire-read.ts";
import {
  ASTEROIDS_KEY,
  BEACON_KEY,
  DETAILS_KEY,
  EPOCH_KEY,
  EPOCH_TRACK_MS,
  HOT_KEY,
  ITEMS_KEY,
  PULLS_KEY,
  ROCK_SEED_KEY,
  SHARDS_KEY,
  SHOTS_KEY,
  UFO_KEY,
  isWorld,
  readAsteroidRow,
  readBeaconRow,
  readEnemyDetail,
  readEnemyMotion,
  readHot,
  readItemRow,
  readPullRow,
  readShardRow,
  readShotRow,
  readUfoRow,
  stepUfo,
  toSim,
} from "./world-wire.ts";
import type { Aged, EnemyDetail } from "./world-wire.ts";

export interface WorldSyncDeps {
  world: SharedState;
  link: Link;
  hud: Hud;
  shield: Shield;
  pickups: Pickups;
  host: HostDirector;
  ai: EnemyAi;
}

const RESEND_SLACK_MS = 1000;
const QUIET_CAP_MS = 250;
const KEYS_KEPT = 8;
const ROCK_SEEDS = 1_000_000_000;

interface Mover {
  id: string;
  x: number;
  y: number;
}

interface Key {
  st: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dest: Vec | null;
}

interface Track<T extends Mover> {
  e: T;
  keys: Key[];
  raw: WireValue;
  bornAt: number;
  goneAt: number;
}

interface Fold<T extends Mover & { vx: number; vy: number }> {
  key: string;
  tracks: Map<string, Track<T>>;
  read: (id: string, row: WireValue | undefined, epoch: number) => Aged<T> | null;
  update: (cur: T, row: T) => void;
  taken: ((id: string) => boolean) | null;
}

interface EnemyPose {
  x: number;
  y: number;
  angle: number;
}

interface EnemyTrack {
  e: EnemyState | null;
  interp: Interpolator<EnemyPose>;
  vx: number;
  vy: number;
  bornAt: number;
  goneAt: number;
}

const blendEnemy = (a: EnemyPose, b: EnemyPose, k: number) => ({
  angle: lerpAngle(a.angle, b.angle, k),
  x: lerp(a.x, b.x, k),
  y: lerp(a.y, b.y, k),
});

/** Host↔guest world sync: seeding the room world, adopting it on host promotion, and on guests drawing the host's world on the host's timeline (`client.hostClock`). Enemies steer, so each plays through an `Interpolator` fed every share; every other mover's row is its exact line from a server-time stamp, evaluated at the same render time and blended across a rewrite. Spawns show and removals land when that timeline reaches them, and nothing runs past the newest share by more than QUIET_CAP_MS. */
export class WorldSync {
  offlineSeeded = false;

  private decodedRef: WireRecord | null = null;

  private ingestedRef: WireRecord | null = null;

  private readonly adopted = new Map<string, WireValue>();

  private readonly details = new Map<string, EnemyDetail>();

  private readonly detailRaw = new Map<string, WireValue>();

  private readonly enemyTracks = new Map<string, EnemyTrack>();

  private readonly asteroidTracks = new Map<string, Track<SharedState["asteroids"][number]>>();

  private readonly shotTracks = new Map<string, Track<SharedState["enemyShots"][number]>>();

  private readonly shardTracks = new Map<string, Track<SharedState["shards"][number]>>();

  private readonly itemTracks = new Map<string, Track<SharedState["items"][number]>>();

  private ufoTrack: Track<UfoState> | null = null;

  private timeline: Interpolator<number> | null = null;

  private lastStamp = Number.NaN;

  private drawLagMs = 0;

  private worldLive = false;

  private foldEpoch = Number.NaN;

  private rawEpoch = Number.NaN;

  private readonly world: SharedState;

  private readonly link: Link;

  private readonly hud: Hud;

  private readonly shield: Shield;

  private readonly pickups: Pickups;

  private readonly host: HostDirector;

  private readonly ai: EnemyAi;

  constructor(deps: WorldSyncDeps) {
    this.world = deps.world;
    this.link = deps.link;
    this.hud = deps.hud;
    this.shield = deps.shield;
    this.pickups = deps.pickups;
    this.host = deps.host;
    this.ai = deps.ai;
  }

  /** The room holds a world (solo: the local one is it). */
  roomHasWorld() {
    if (this.link.offline) {
      return this.offlineSeeded;
    }

    const s = this.link.sharedState;

    return s !== null && isWorld(s);
  }

  /** Server election alone is not adoption. Before host commands/ticks, a
   *  newly promoted host folds in the last snapshot it received and moves
   *  everything it drew in the past up to the present: its rows' lines and
   *  each enemy's newest pose along its velocity. From then on it keeps its
   *  OWN working copy; the server's copy is as old as the departing host's
   *  last send. Local ship, rewards and pending pickup guards remain
   *  owner-controlled. Its shares then carry on from the rows the old host
   *  wrote, rewriting only those its working copy no longer matches. */
  prepareHost() {
    if (this.link.offline) {
      return true;
    }

    if (!this.link.amHost) {
      this.link.hostSnapshotReady = false;

      return false;
    }

    if (this.link.hostSnapshotReady) {
      return true;
    }

    this.decode(simNow());

    if (!this.worldLive) {
      return false;
    }

    this.settleToPresent();
    this.link.hostSnapshotReady = true;
    this.ai.enemySim.clear();
    this.host.wasHost = false;
    this.hud.bossEncounters.reset();
    this.hud.battleBeat.reset();
    this.hud.observeBossEncounters(this.world);

    return true;
  }

  /**
   * The first host to connect seeds the world (arenaEpoch = now, and the seed
   * its rock is built from). Guests adopt the host's existing state; a guest promoted
   * to host after a migration keeps the live world — and the epoch — instead
   * of resetting it. Polled every frame: an online seed waits for the room
   * clock (Link.connected), and a solo seed for the SDK's offline fallback,
   * and no socket message announces either.
   */
  ensureSeeded() {
    const seedField = (s: SharedState) => {
      const { bareStage } = this.link;
      s.playW = bareStage ? BASE_WORLD_W : WORLD_W;
      s.playH = bareStage ? BASE_WORLD_H : WORLD_H;
      s.rockSeed = bareStage ? 0 : 1 + Math.floor(rand() * ROCK_SEEDS);
    };

    if (this.link.offline) {
      if (!this.offlineSeeded) {
        this.offlineSeeded = true;
        const seeded = emptyShared();
        seedField(seeded);
        adoptShared(this.world, seeded);
      }

      return;
    }

    if (this.link.amHost && this.link.connected && !this.roomHasWorld()) {
      const seeded = emptyShared();
      seedField(seeded);
      adoptShared(this.world, seeded);
      this.link.hostSnapshotReady = true;
      this.worldLive = true;
      this.host.shareNow(simNow());
    }
  }

  /** Guests, from the socket listener as each patch lands: the share's
   *  stamp and every enemy's pose go into the host timeline with their
   *  exact arrival time. */
  ingest(perfNow: number) {
    if (this.link.amHost || this.link.offline) {
      return;
    }

    const s = this.link.sharedState;

    if (!s || s === this.ingestedRef) {
      return;
    }

    this.ingestedRef = s;
    const wireEpoch = wireNum(s[EPOCH_KEY]);
    const hot = readHot(s[HOT_KEY]);
    const timeline = this.hostTimeline();

    if (wireEpoch === null || !hot || !timeline) {
      return;
    }

    const stamp = wireEpoch + hot.t;

    if (stamp === this.lastStamp || !timeline.push(stamp, stamp, perfNow)) {
      return;
    }

    this.lastStamp = stamp;
    const live = new Set<string>();

    for (const raw of hot.rows) {
      const m = readEnemyMotion(raw);

      if (!m) {
        continue;
      }

      let track = this.enemyTracks.get(m.id);

      if (!track) {
        track = {
          bornAt: stamp,
          e: null,
          goneAt: Number.NaN,
          interp: new Interpolator<EnemyPose>({
            clock: timeline.clock,
            delayMs: REMOTE_RENDER_DELAY_MS,
            lerp: blendEnemy,
          }),
          vx: 0,
          vy: 0,
        };
        this.enemyTracks.set(m.id, track);
      }

      track.goneAt = Number.NaN;
      track.interp.push(stamp, { angle: m.angle, x: m.x, y: m.y }, perfNow);
      track.vx = m.vx;
      track.vy = m.vy;
      live.add(m.id);
    }

    for (const [id, track] of this.enemyTracks) {
      if (!live.has(id) && Number.isNaN(track.goneAt)) {
        track.goneAt = stamp;
      }
    }
  }

  /** Guests, once per frame: fold in whatever rows the host sent since the
   *  last frame, then place the world where the host timeline is drawn. */
  reconcile(now: number, perfNow: number, dt: number) {
    if (this.link.amHost) {
      return;
    }

    this.ingest(perfNow);
    this.decode(now);
    this.place(now, perfNow, dt);
    this.hud.observeBossEncounters(this.world);
  }

  /** The host's movement integration, one fixed step. */
  advanceWorld(dt: number) {
    const w = this.world;

    for (const a of w.asteroids) {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.rot += ASTEROID_ROT_SPEED * dt;
    }

    const u = w.ufo;

    if (u) {
      stepUfo(u, UFO_SPEED * dt);
    }

    for (const it of w.items) {
      it.x += it.vx * dt;
      it.y += it.vy * dt;
    }

    for (const s of w.shards) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }

    for (const e of w.enemies) {
      e.x = PhaserMath.Clamp(e.x + e.vx * dt, -40, w.playW + 40);
      e.y = PhaserMath.Clamp(e.y + e.vy * dt, -40, w.playH + 40);
    }

    for (const s of w.enemyShots) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
  }

  private hostTimeline() {
    if (!this.timeline) {
      const clock = this.link.hostClock;

      if (!clock) {
        return null;
      }

      this.timeline = new Interpolator<number>({
        clock,
        delayMs: REMOTE_RENDER_DELAY_MS,
        lerp,
      });
    }

    return this.timeline;
  }

  private renderTime(perfNow: number) {
    const timeline = this.hostTimeline();

    if (timeline?.clock.synced === true) {
      return timeline.renderTime(perfNow);
    }

    return this.link.serverNow(perfNow) - REMOTE_RENDER_DELAY_MS;
  }

  private place(now: number, perfNow: number, dt: number) {
    const t = this.renderTime(perfNow);
    this.drawLagMs = Math.max(0, this.link.serverNow(perfNow) - t);
    const lineT = Number.isFinite(this.lastStamp) ? Math.min(t, this.lastStamp + QUIET_CAP_MS) : t;
    const w = this.world;
    w.asteroids = placeTracks(this.asteroidTracks, t, lineT);

    for (const a of w.asteroids) {
      a.rot += ASTEROID_ROT_SPEED * dt;
    }

    w.enemyShots = placeTracks(this.shotTracks, t, lineT);
    w.shards = placeTracks(this.shardTracks, t, lineT);
    w.items = placeTracks(this.itemTracks, t, lineT);
    const ufo = this.ufoTrack;

    if (ufo && ufo.goneAt <= t) {
      this.ufoTrack = null;
    }

    w.ufo = null;

    if (this.ufoTrack && this.ufoTrack.bornAt <= t) {
      placeKeys(this.ufoTrack.keys, lineT, this.ufoTrack.e);
      w.ufo = this.ufoTrack.e;
    }

    this.placeEnemies(t, perfNow);
    w.pulls = w.pulls.filter((p) => p.until > now);

    if (w.beacon && w.beacon.diesAt <= now) {
      w.beacon = null;
    }
  }

  private placeEnemies(t: number, perfNow: number) {
    const list: EnemyState[] = [];

    for (const [id, track] of this.enemyTracks) {
      if (track.goneAt <= t) {
        this.enemyTracks.delete(id);
        continue;
      }

      const e = this.enemyFor(id, track);

      if (!e || track.bornAt > t) {
        continue;
      }

      const pose = track.interp.sample(perfNow);

      if (pose) {
        e.x = pose.x;
        e.y = pose.y;
        e.angle = pose.angle;
      }

      e.vx = track.vx;
      e.vy = track.vy;
      list.push(e);
    }

    this.world.enemies = list;
  }

  private enemyFor(id: string, track: EnemyTrack) {
    if (!track.e) {
      const d = this.details.get(id);
      const pose = track.interp.latest;

      if (!d || !pose) {
        return null;
      }

      track.e = { ...d, ...pose, lances: [...d.lances], vx: track.vx, vy: track.vy };
    }

    return track.e;
  }

  private settleToPresent() {
    const t = this.link.serverNow();
    const age = Number.isFinite(this.lastStamp) ? Math.max(0, t - this.lastStamp) / 1000 : 0;
    const w = this.world;
    w.asteroids = settleTracks(this.asteroidTracks, t);
    w.enemyShots = settleTracks(this.shotTracks, t);
    w.shards = settleTracks(this.shardTracks, t);
    w.items = settleTracks(this.itemTracks, t);
    const ufo = this.ufoTrack;
    w.ufo = null;

    if (ufo && Number.isNaN(ufo.goneAt)) {
      placeKeys(ufo.keys, t, ufo.e);
      w.ufo = ufo.e;
    }

    this.ufoTrack = null;
    const enemies: EnemyState[] = [];

    for (const [id, track] of this.enemyTracks) {
      const e = this.enemyFor(id, track);
      const pose = track.interp.latest;

      if (!e || !pose || !Number.isNaN(track.goneAt)) {
        continue;
      }

      e.x = pose.x + track.vx * age;
      e.y = pose.y + track.vy * age;
      e.angle = pose.angle;
      enemies.push(e);
    }

    w.enemies = enemies;
    this.enemyTracks.clear();
    this.details.clear();
    this.detailRaw.clear();
    this.adopted.clear();
    this.decodedRef = null;
    this.ingestedRef = null;
    this.lastStamp = Number.NaN;
  }

  private decode(now: number) {
    const s = this.link.sharedState;
    const wireEpoch = s ? wireNum(s[EPOCH_KEY]) : null;

    if (!s || wireEpoch === null) {
      return;
    }

    const epoch = toSim(wireEpoch, { now, serverNow: this.link.serverAt(now) });
    const all = !(Math.abs(epoch - this.foldEpoch) <= EPOCH_TRACK_MS);

    if (s === this.decodedRef && !all) {
      return;
    }

    this.decodedRef = s;

    if (all) {
      this.foldEpoch = epoch;
    }

    this.decodeArena(s, wireEpoch, epoch);
    const hot = readHot(s[HOT_KEY]);
    const shareAt = hot ? wireEpoch + hot.t : Number.NaN;
    const clock = { all, drawEpoch: epoch + this.drawLagMs, shareAt, wireEpoch };
    foldTracks(s, clock, {
      key: ASTEROIDS_KEY,
      read: readAsteroidRow,
      taken: null,
      tracks: this.asteroidTracks,
      update: (cur, row) => {
        cur.vx = row.vx;
        cur.vy = row.vy;
        cur.radius = row.radius;
      },
    });
    foldTracks(s, clock, {
      key: SHOTS_KEY,
      read: readShotRow,
      taken: (id) => this.shield.recentConsumedShots.has(id),
      tracks: this.shotTracks,
      update: (cur, row) => {
        cur.vx = row.vx;
        cur.vy = row.vy;
        cur.diesAt = row.diesAt;
      },
    });
    foldTracks(s, clock, {
      key: SHARDS_KEY,
      read: readShardRow,
      taken: (id) => this.pickups.shardTaken(id),
      tracks: this.shardTracks,
      update: (cur, row) => {
        cur.vx = row.vx;
        cur.vy = row.vy;
        cur.diesAt = row.diesAt;
      },
    });
    foldTracks(s, clock, {
      key: ITEMS_KEY,
      read: readItemRow,
      taken: (id) => this.pickups.itemTaken(id),
      tracks: this.itemTracks,
      update: (cur, row) => {
        cur.vx = row.vx;
        cur.vy = row.vy;
        cur.diesAt = row.diesAt;
      },
    });
    this.decodeUfo(s, clock);
    this.decodeStatics(s, epoch);
    this.decodeDetails(s, clock.drawEpoch);
    this.worldLive = true;
  }

  private decodeArena(s: WireRecord, wireEpoch: number, epoch: number) {
    const w = this.world;

    if (!(Math.abs(wireEpoch - this.rawEpoch) <= RESEND_SLACK_MS)) {
      this.rawEpoch = wireEpoch;
      w.arenaEpoch = epoch;
    }

    const bossIdx = wireNum(s.roundBossIdx);

    if (bossIdx !== null) {
      w.roundBossIdx = bossIdx;
    }

    w.round = wireNum(s.round) ?? 0;
    w.rockSeed = wireNum(s[ROCK_SEED_KEY]);
    const playW = wireNum(s.playW);

    if (playW !== null) {
      w.playW = PhaserMath.Clamp(playW, BASE_WORLD_W, WORLD_W);
    }

    const playH = wireNum(s.playH);

    if (playH !== null) {
      w.playH = PhaserMath.Clamp(playH, BASE_WORLD_H, WORLD_H);
    }
  }

  private changed(s: WireRecord, key: string, all: boolean) {
    const raw = s[key];

    if (raw === undefined || (!all && this.adopted.get(key) === raw)) {
      return false;
    }

    this.adopted.set(key, raw);

    return true;
  }

  private decodeUfo(
    s: WireRecord,
    clock: { all: boolean; drawEpoch: number; shareAt: number; wireEpoch: number },
  ) {
    if (!this.changed(s, UFO_KEY, clock.all)) {
      return;
    }

    const raw = s[UFO_KEY] ?? null;
    const row = readUfoRow(raw, clock.drawEpoch);
    const cur = this.ufoTrack;

    if (!row) {
      if (cur && Number.isNaN(cur.goneAt)) {
        cur.goneAt = Number.isFinite(clock.shareAt) ? clock.shareAt : Number.NEGATIVE_INFINITY;
      }

      return;
    }

    const next = row.e;

    const key: Key = {
      dest: { x: next.destX, y: next.destY },
      st: clock.wireEpoch + (row.at - clock.drawEpoch),
      vx: 0,
      vy: 0,
      x: next.x,
      y: next.y,
    };

    if (!cur || cur.e.id !== next.id) {
      this.ufoTrack = { bornAt: key.st, e: next, goneAt: Number.NaN, keys: [key], raw };

      return;
    }

    cur.e.hp = next.hp;
    cur.e.blinkUntil = Math.max(cur.e.blinkUntil, next.blinkUntil);
    cur.e.destX = next.destX;
    cur.e.destY = next.destY;

    if (cur.raw !== raw) {
      pushKey(cur.keys, key);
    }

    cur.raw = raw;
  }

  private decodeStatics(s: WireRecord, epoch: number) {
    const w = this.world;

    if (this.changed(s, PULLS_KEY, false)) {
      const pulls = asWireRecord(s[PULLS_KEY]) ?? {};
      w.pulls = [];

      for (const [id, raw] of Object.entries(pulls)) {
        const p = readPullRow(id, raw, epoch);

        if (p) {
          w.pulls.push(p);
        }
      }
    }

    if (this.changed(s, BEACON_KEY, false)) {
      w.beacon = readBeaconRow(s[BEACON_KEY], epoch);
    }
  }

  private decodeDetails(s: WireRecord, drawEpoch: number) {
    const details = asWireRecord(s[DETAILS_KEY]);

    if (!details) {
      return;
    }

    for (const [id, raw] of Object.entries(details)) {
      if (this.detailRaw.get(id) === raw) {
        continue;
      }

      this.detailRaw.set(id, raw);
      const d = readEnemyDetail(id, raw, drawEpoch);

      if (!d) {
        continue;
      }

      this.details.set(id, d);
      const e = this.enemyTracks.get(id)?.e;

      if (e) {
        applyDetail(e, d);
      }
    }

    for (const id of this.detailRaw.keys()) {
      if (!(id in details) && !this.enemyTracks.has(id)) {
        this.detailRaw.delete(id);
        this.details.delete(id);
      }
    }
  }
}

const foldTracks = <T extends Mover & { vx: number; vy: number }>(
  s: WireRecord,
  clock: { all: boolean; drawEpoch: number; shareAt: number; wireEpoch: number },
  spec: Fold<T>,
) => {
  const rows = asWireRecord(s[spec.key]);

  if (!rows) {
    return;
  }

  const { tracks } = spec;
  const taken = spec.taken ?? (() => false);

  for (const [id, raw] of Object.entries(rows)) {
    if (taken(id)) {
      tracks.delete(id);
      continue;
    }

    let track = tracks.get(id);

    if (track && !clock.all && track.raw === raw) {
      continue;
    }

    const row = spec.read(id, raw, clock.drawEpoch);

    if (!row) {
      continue;
    }

    const { e } = row;

    const key: Key = {
      dest: null,
      st: clock.wireEpoch + (row.at - clock.drawEpoch),
      vx: e.vx,
      vy: e.vy,
      x: e.x,
      y: e.y,
    };

    if (track) {
      spec.update(track.e, e);

      if (track.raw !== raw) {
        pushKey(track.keys, key);
      }

      track.raw = raw;
      track.goneAt = Number.NaN;
    } else {
      track = { bornAt: key.st, e, goneAt: Number.NaN, keys: [key], raw };
      tracks.set(id, track);
    }
  }

  for (const [id, track] of tracks) {
    if (!(id in rows) && Number.isNaN(track.goneAt)) {
      track.goneAt = Number.isFinite(clock.shareAt) ? clock.shareAt : Number.NEGATIVE_INFINITY;
    }
  }
};

const pushKey = (keys: Key[], key: Key) => {
  const last = keys.at(-1);

  if (last && key.st <= last.st) {
    keys[keys.length - 1] = key;

    return;
  }

  keys.push(key);

  if (keys.length > KEYS_KEPT) {
    keys.shift();
  }
};

const keyAt = (k: Key, t: number, out: Vec) => {
  const s = (t - k.st) / 1000;

  if (!k.dest) {
    out.x = k.x + k.vx * s;
    out.y = k.y + k.vy * s;

    return;
  }

  const dx = k.dest.x - k.x;
  const dy = k.dest.y - k.y;
  const dist = Math.hypot(dx, dy);
  const step = UFO_SPEED * s;

  if (dist < 1e-6) {
    out.x = k.x;
    out.y = k.y;
  } else if (step >= dist) {
    out.x = k.dest.x;
    out.y = k.dest.y;
  } else {
    out.x = k.x + (dx / dist) * step;
    out.y = k.y + (dy / dist) * step;
  }
};

const scratchA: Vec = { x: 0, y: 0 };
const scratchB: Vec = { x: 0, y: 0 };

const placeKeys = (keys: Key[], t: number, e: Vec) => {
  let i = keys.length - 1;

  while (i > 0 && (keys[i]?.st ?? 0) > t) {
    i -= 1;
  }

  const a = keys[i];

  if (!a) {
    return;
  }

  keyAt(a, t, scratchA);
  const b = keys[i + 1];

  if (b && b.st > a.st && t > a.st) {
    keyAt(b, t, scratchB);
    const k = (t - a.st) / (b.st - a.st);
    e.x = lerp(scratchA.x, scratchB.x, k);
    e.y = lerp(scratchA.y, scratchB.y, k);
  } else {
    e.x = scratchA.x;
    e.y = scratchA.y;
  }

  if (i > 1) {
    keys.splice(0, i - 1);
  }
};

const placeTracks = <T extends Mover>(tracks: Map<string, Track<T>>, t: number, lineT: number) => {
  const out: T[] = [];

  for (const [id, track] of tracks) {
    if (track.goneAt <= t) {
      tracks.delete(id);
      continue;
    }

    if (track.bornAt > t) {
      continue;
    }

    placeKeys(track.keys, lineT, track.e);
    out.push(track.e);
  }

  return out;
};

const settleTracks = <T extends Mover>(tracks: Map<string, Track<T>>, t: number) => {
  const out: T[] = [];

  for (const track of tracks.values()) {
    if (Number.isNaN(track.goneAt)) {
      placeKeys(track.keys, t, track.e);
      out.push(track.e);
    }
  }

  tracks.clear();

  return out;
};

const applyDetail = (e: EnemyState, d: EnemyDetail) => {
  e.hp = d.hp;
  e.maxHp = d.maxHp;
  e.shielded = d.shielded;
  e.telegraphUntil = d.telegraphUntil;
  e.chargeUntil = d.chargeUntil;
  e.attackAt = d.attackAt;
  e.blinkUntil = Math.max(e.blinkUntil, d.blinkUntil);
  e.graceUntil = d.graceUntil;
  e.lances = d.lances;
};
