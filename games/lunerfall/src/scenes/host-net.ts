import { FixedRate } from "@vibedgames/multiplayer";
import type { JsonValue } from "@vibedgames/multiplayer";

import { APART } from "../config.ts";
import { sfx } from "../audio/sfx.ts";
import type { HeroName } from "../data/animations.ts";
import { HEROES } from "../data/heroes.ts";
import type { CheckpointPhase } from "../net/checkpoint.ts";
import { BURST_KINDS } from "../render/bursts.ts";
import { fallCode } from "../render/drops.ts";
import { GuestCopy } from "../net/guest-copy.ts";
import { parseHero, readNetInputs } from "../net/parse.ts";
import { encodeBoss, encodeEnemy, encodePlayer, PROJ_KINDS, runTag } from "../net/snapshot.ts";
import type {
  NetAck,
  NetCast,
  NetProjRow,
  NetRoom,
  NetVersus,
  ProjKind,
  Snapshot,
} from "../net/snapshot.ts";
import { enemyId } from "../state/room-state.ts";
import type { RoomState } from "../state/room-state.ts";
import type { RunState } from "../state/run-state.ts";
import type { SeatState } from "../state/seat-state.ts";
import { VS_BIOME } from "../sys/versus.ts";
import type { Director } from "../sys/director.ts";
import type { BannerHud } from "./banner-hud.ts";
import type { CheckpointSync } from "./checkpoint-sync.ts";
import type { Combat } from "./combat.ts";
import { REVIVE_HEARTS, REVIVE_HOLD } from "./last-stand.ts";
import type { LastStand } from "./last-stand.ts";
import type { SceneHooks } from "./scene-hooks.ts";
import { moonfallAt } from "./siege.ts";
import type { VersusFlow } from "./versus-flow.ts";
import type { WorldBuilder } from "./world-builder.ts";

const NET_HZ = 30;
const CHECKPOINT_MS = 1000;

interface CheckpointMark {
  phase: CheckpointPhase["kind"];
  versus: NetVersus["phase"] | null;
  progress: string;
}

const projRow: (
  id: number,
  kind: ProjKind,
  p: { x: number; y: number; vx: number; vy: number },
) => NetProjRow = (id, kind, p) => [
  id,
  PROJ_KINDS.indexOf(kind),
  Math.round(p.x),
  Math.round(p.y),
  Math.round(p.vx),
  Math.round(p.vy),
];

export interface HostNetDeps {
  run: RunState;
  director: Director;
  room: RoomState;
  seat: SeatState;
  banners: BannerHud;
  lastStand: LastStand;
  versus: VersusFlow;
  checkpoint: CheckpointSync;
  combat: Combat;
  builder: WorldBuilder;
  hooks: SceneHooks;
}

export class HostNet {
  private readonly run: RunState;
  private readonly director: Director;
  private readonly room: RoomState;
  private readonly seat: SeatState;
  private readonly banners: BannerHud;
  private readonly lastStand: LastStand;
  private readonly versus: VersusFlow;
  private readonly checkpoint: CheckpointSync;
  private readonly combat: Combat;
  private readonly builder: WorldBuilder;
  private readonly hooks: SceneHooks;
  private readonly rate = new FixedRate(NET_HZ);
  private sinceCheckpoint = 0;
  private checkpointMark: CheckpointMark | null = null;
  private lastStamp = -1;
  private copy: GuestCopy | null = null;
  private copyOf: string | null = null;

  constructor(deps: HostNetDeps) {
    this.run = deps.run;
    this.director = deps.director;
    this.room = deps.room;
    this.seat = deps.seat;
    this.banners = deps.banners;
    this.lastStand = deps.lastStand;
    this.versus = deps.versus;
    this.checkpoint = deps.checkpoint;
    this.combat = deps.combat;
    this.builder = deps.builder;
    this.hooks = deps.hooks;
  }

  private guestCopy() {
    const id = this.seat.remoteId;

    if (this.seat.role !== "host" || !this.seat.remote || id === null) {
      return null;
    }

    if (this.copyOf !== id || !this.copy) {
      this.copy = new GuestCopy();
      this.copyOf = id;
    }

    return this.copy;
  }

  /** This tab took the authority, or got it back after its own connection
   * dropped: the guest's input reaches it by a new route. */
  admit() {
    this.copy?.relearn();
  }

  /** A peer's event, as it lands. Only the remote player's `in` (input
   * ticks) concerns the host. */
  receive(event: string, payload: JsonValue, from: string) {
    if (event !== "in" || from !== this.seat.remoteId) {
      return;
    }

    const msg = readNetInputs(payload);

    if (msg) {
      this.guestCopy()?.receive(msg, this.room.seq, performance.now());
    }
  }

  /** One host sim step of the guest's body, hit-stop or not — the guest never
   * freezes its own prediction. Runs before the step's combat; the step ends
   * at `now` on this tab's clock. */
  stepGuest(now: number) {
    const copy = this.guestCopy();
    const { remote } = this.seat;

    if (!copy || !remote) {
      return false;
    }

    copy.enter(this.room.seq);
    const moved = copy.step(remote.body, this.run.match?.frozen ?? false, now);

    while (copy.takeStomp()) {
      this.combat.claimedStomp(remote);
    }

    return moved;
  }

  /** Draw the guest's body at local time `now`, on its own tick timeline. */
  drawGuest(now: number) {
    const { remote } = this.seat;

    if (!remote) {
      return;
    }

    const copy = this.guestCopy();

    if (!copy) {
      remote.render();

      return;
    }

    const at = copy.drawAt(remote.body, now);
    remote.renderAt(at.x, at.y);
  }

  /** After the host's sim step: log what combat did to the guest's body. */
  drainGuest() {
    const { remote } = this.seat;

    if (remote) {
      this.guestCopy()?.drain(remote.body);
    }
  }

  /** The guest pressed attack since the last frame (versus rematch). Ask every
   * frame so a press from mid-fight never lingers into the match end. */
  takeRematch() {
    return this.guestCopy()?.takeRematch() ?? false;
  }

  private claimSeat(id: string) {
    if (this.seat.seats.host === id || this.seat.seats.guest === id) {
      return;
    }

    if (this.seat.seats.host === null) {
      this.seat.seats.host = id;
    } else {
      this.seat.seats.guest = id;
    }
  }

  syncRemotePresence() {
    const sess = this.seat.session;
    const myId = sess?.playerId;

    if (
      sess?.isHost !== true ||
      myId === undefined ||
      myId === null ||
      myId === "" ||
      this.run.state === "dead"
    ) {
      return;
    }

    const live = (id: string | null) => {
      const p = id === null ? undefined : sess.players[id];

      return p !== undefined && p.connected !== false;
    };

    const other = sess.otherPlayer();

    this.vacateSeat("host", live);
    this.vacateSeat("guest", live);

    this.claimSeat(myId);

    if (this.seat.remote && (!other || other.id !== this.seat.remoteId || !live(other.id))) {
      this.despawnRemote();
    }

    if (other && live(other.id) && !this.seat.remote) {
      const hero = parseHero(other.state?.hero);

      if (!hero) {
        return;
      }

      this.claimSeat(other.id);
      this.spawnRemote(other.id, hero);
    }
  }

  private vacateSeat(seat: "host" | "guest", live: (id: string) => boolean) {
    const id = this.seat.seats[seat];

    if (id !== null && id !== "" && !live(id)) {
      this.seat.seats[seat] = null;
    }
  }

  private despawnRemote() {
    if (this.run.match) {
      this.run.match.reset();
    } else if (this.run.downed) {
      this.run.downed = null;
      this.lastStand.destroyUi();

      if (this.seat.player.body.downed) {
        this.seat.player.body.revive();
      }

      this.run.hearts = Math.min(this.run.maxHearts, Math.max(this.run.hearts, REVIVE_HEARTS));
    }

    this.seat.remote?.destroy();
    this.seat.remote = undefined;
    this.seat.remoteId = null;

    if (this.run.match) {
      this.versus.respawn();
    }

    if (this.run.match) {
      this.versus.sayWaiting("RIVAL LEFT");
    } else {
      this.banners.show("PARTNER LEFT", 1600, "critical");
    }

    this.hooks.updateHud();
  }

  private spawnRemote(id: string, hero: HeroName) {
    const index = this.seat.seats.host === id ? 0 : 1;
    const spawn = (this.run.match ? this.room.vsSpawns[index] : undefined) ?? this.room.roomSpawn;
    this.seat.remote = this.hooks.spawnPlayer(
      HEROES[hero],
      this.room.grid,
      spawn.x + (this.run.match ? 0 : APART),
      spawn.y,
    );
    this.seat.remoteId = id;
    this.guestCopy()?.relearn();

    if (this.run.match) {
      this.run.match.beginMatch();
      this.versus.respawn();
      this.banners.show("ROUND 1", 1100, "critical");
      sfx.door("local");
    } else {
      this.banners.dismiss("PARTNER LEFT");
      this.banners.show("PARTNER JOINED", 1200, "critical");
    }
  }

  broadcast(dts: number, force = false) {
    const sess = this.seat.session;

    if (
      sess?.isHost !== true ||
      sess.offline ||
      !sess.clockSynced ||
      this.seat.role !== "host" ||
      this.seat.authority.kind !== "ready"
    ) {
      return;
    }

    const due = this.rate.due(dts * 1000);
    this.sinceCheckpoint += dts * 1000;

    if (!force && !due) {
      return;
    }

    const mark = this.currentCheckpointMark();
    const last = this.checkpointMark;

    const changed =
      !last ||
      mark.phase !== last.phase ||
      mark.versus !== last.versus ||
      mark.progress !== last.progress;

    const complete = force || this.room.dirty || changed || this.sinceCheckpoint >= CHECKPOINT_MS;
    const t = Math.max(this.lastStamp + 1, Math.round(sess.serverNow()));
    this.lastStamp = t;
    const patch: Record<string, JsonValue> = {};
    patch.snap = this.encodeSnapshot(t);
    patch.cast = this.encodeCast();
    patch.status = this.encodeStatus();

    if (complete) {
      const checkpoint = this.checkpoint.encode(t);

      if (!checkpoint) {
        return;
      }

      patch.checkpoint = checkpoint;

      if (this.room.dirty) {
        patch.room = this.encodeRoom();
      }

      this.sinceCheckpoint = 0;
      this.checkpointMark = mark;
    }

    sess.patchShared(patch);
    this.room.dirty = false;
  }

  private currentCheckpointMark() {
    const phase = this.checkpoint.phase();
    const bought = this.room.merchantItems.filter((m) => m.bought).length;

    return {
      phase: phase.kind,
      progress: [
        this.director.night,
        this.director.phase,
        this.run.ownedRelics.size,
        bought,
        this.room.fountain?.used ?? "-",
        this.room.moonfalls.length,
        this.room.beacon !== null,
        this.run.downed !== null,
      ].join(":"),
      versus: this.run.match?.phase ?? null,
    } satisfies CheckpointMark;
  }

  private encodeSnapshot(t: number) {
    const auth = this.seat.authority;
    const players = [encodePlayer(this.seat.player.body)];
    const acks: NetAck[] = [];
    const { remote } = this.seat;
    const copy = this.guestCopy();

    if (remote && this.seat.remoteId !== null && this.seat.remoteId !== "") {
      players.push(encodePlayer(remote.body));

      if (copy) {
        copy.enter(this.room.seq);
        acks.push(copy.report(1));
      }
    }

    const enemies = this.room.enemies.map((e) =>
      encodeEnemy(enemyId(this.room, e), {
        elapsed: e.body.stateT,
        flash: e.body.hitFlash > 0,
        flip: e.body.facing < 0,
        moving: Math.abs(e.body.vx) > 10,
        state: e.body.state,
        x: e.body.x,
        y: e.body.y,
      }),
    );

    const b = this.room.boss?.body;

    const proj: NetProjRow[] = [
      ...this.room.arrows.map((a) => projRow(a.id, "arrow", a)),
      ...this.room.shots.map((s) => projRow(s.id, s.look, s)),
      ...this.room.hazards.map((h) => projRow(h.id, "hazard", { ...h, vy: 0 })),
      ...this.dropRows(),
    ];

    return {
      acks,
      boss: b
        ? encodeBoss({
            elapsed: b.stateT,
            flash: b.hitFlash > 0,
            flip: b.facing < 0,
            hpFrac: b.hpFrac,
            land: b.slamAt,
            moving: Math.abs(b.vx) > 12,
            state: b.state,
            telegraph: b.telegraphing,
            x: b.x,
            y: b.y,
          })
        : null,
      enemies,
      lastStand: this.run.downed
        ? {
            bleed: Math.round(this.run.downed.bleedT * 10) / 10,
            rev: Math.round((this.run.downed.reviveT / REVIVE_HOLD) * 100) / 100,
          }
        : null,
      players,
      proj,
      room: this.room.seq,
      run: auth.kind === "ready" ? runTag(auth.runId) : 0,
      t,
      term: auth.kind === "ready" ? auth.term : 0,
      vs: this.run.match ? this.run.match.encode() : null,
    } satisfies Snapshot;
  }

  private dropRows() {
    const rows = this.room.rifts.map((r) =>
      projRow(r.id, "rift", { vx: r.left * 100, vy: 0, x: r.spawn.x, y: r.spawn.y }),
    );

    for (const p of this.room.pickups) {
      rows.push(projRow(p.id, p.kind, { vx: 0, vy: 0, x: p.x, y: p.y }));
    }

    for (const m of this.room.moonfalls) {
      const load = { vx: m.left * 100, vy: fallCode(m.fall) };
      rows.push(projRow(m.id, m.landed ? "cache" : "meteor", { ...load, ...moonfallAt(m) }));

      if (!m.landed) {
        rows.push(projRow(m.markId, "mark", { ...load, x: m.x, y: m.y }));
      }
    }

    for (const b of this.room.bolts) {
      rows.push(projRow(b.id, "bolt", { vx: b.left * 100, vy: b.biome, x: b.x, y: b.y }));
    }

    for (const b of this.room.bursts) {
      const load = { vx: b.r, vy: BURST_KINDS.indexOf(b.kind) };
      rows.push(projRow(b.id, "burst", { ...load, x: b.x, y: b.y }));
    }

    const { beacon } = this.room;

    if (beacon) {
      const { id, fill, x, y } = beacon;
      rows.push(projRow(id, "beacon", { vx: 0, vy: fill * 100, x, y }));
    }

    return rows;
  }

  private encodeStatus() {
    return {
      ...this.run.tally,
      biome: this.run.match ? VS_BIOME : this.director.biome,
      calm: this.director.phase === "calm",
      clock: Math.floor(this.director.t + 0.001),
      combo: this.run.combo,
      gold: this.run.gold,
      hearts: this.run.hearts,
      maxHearts: this.run.maxHearts,
      night: this.director.night,
      omen: this.director.omen,
      over: this.run.state === "dead",
      rival: this.rivalLife(),
      score: this.run.score,
      taken: this.run.taken,
      tellings: this.run.told.n,
      told: this.run.told.code,
    };
  }

  private rivalLife() {
    const rival = this.room.enemies.find((e) => !e.body.dead && e.body.kind.behavior === "rival");

    return rival ? Math.round((rival.body.hp / rival.body.fullHp) * 100) / 100 : null;
  }

  private encodeCast() {
    const players: NetCast["players"] = [
      [this.seat.session?.playerId ?? "host", this.seat.player.name],
    ];

    if (this.seat.remote && this.seat.remoteId !== null && this.seat.remoteId !== "") {
      players.push([this.seat.remoteId, this.seat.remote.name]);
    }

    return {
      enemies: this.room.enemies.map((e) => [enemyId(this.room, e), e.body.kind.name, e.baseTint]),
      players,
    } satisfies NetCast;
  }

  private encodeRoom() {
    return {
      mode: this.seat.mode === "versus" ? "vs" : "coop",
      seed: this.builder.seed,
      seq: this.room.seq,
    } satisfies NetRoom;
  }
}
