import type { Scene } from "phaser";

import { Interpolator } from "@vibedgames/multiplayer";

import { sfx } from "../audio/sfx.ts";
import { COLORS, MAX_LAG, MAX_STEPS, PACE, STEP } from "../config.ts";
import { bossKind, midriff } from "../data/bosses.ts";
import { ENEMIES, LIT_FUSE } from "../data/enemies.ts";
import type { EnemyKind } from "../data/enemies.ts";
import { HEROES } from "../data/heroes.ts";
import { settleRun } from "../data/run-recap.ts";
import { Enemy } from "../entities/enemy.ts";
import type { Player } from "../entities/player.ts";
import { onBossHead, onEnemyHead } from "../entities/player-body.ts";
import { pointUp } from "../entities/enemy-body.ts";
import type { PlayerBody } from "../entities/player-body.ts";
import type { ExpeditionCheckpoint } from "../net/checkpoint.ts";
import { HostClock } from "../net/host-clock.ts";
import { INTERP_MS, lerpBoss, lerpEnemy, lerpPlayer, lerpProj } from "../net/interp.ts";
import type { ProjPose } from "../net/interp.ts";
import type { JsonValue } from "../net/json.ts";
import { parseEnemy, parseHero, readCast, readSnapshot, readStatus } from "../net/parse.ts";
import { Prediction } from "../net/predict.ts";
import type { Replayed } from "../net/predict.ts";
import type { NetSession } from "../net/session.ts";
import {
  decodeBoss,
  decodeEdge,
  decodeEnemy,
  decodePlayer,
  PROJ_KINDS,
  runTag,
} from "../net/snapshot.ts";
import type {
  BossPose,
  EnemyPose,
  NetCast,
  NetStatus,
  PlayerPose,
  ProjKind,
  Snapshot,
} from "../net/snapshot.ts";
import { RELICS } from "../data/relics.ts";
import type { Relic } from "../data/relics.ts";
import { BURST_KINDS } from "../render/bursts.ts";
import type { BurstKind } from "../render/bursts.ts";
import {
  arrowSprite,
  dropSprite,
  endDrop,
  flyArrow,
  flyCrescent,
  shotSprite,
  showDrop,
} from "../render/drops.ts";
import type { DropKind } from "../render/drops.ts";
import { flySurge, surgeSprite } from "../render/surge.ts";
import type { ProjPuppet, RoomState, SnapPlayer } from "../state/room-state.ts";
import type { RunState } from "../state/run-state.ts";
import { livePlayers } from "../state/seat-state.ts";
import type { SeatState } from "../state/seat-state.ts";
import { featherPuff, gather, hitBurst, hitSpark, soulBurst } from "../sys/fx.ts";
import { NEUTRAL_INPUT } from "../sys/input.ts";
import { vsPhaseFrozen } from "../sys/versus.ts";
import { biomeOf, isBossNight } from "../sys/director.ts";
import type { Director } from "../sys/director.ts";
import type { BannerHud } from "./banner-hud.ts";
import type { CheckpointSync } from "./checkpoint-sync.ts";
import { LAST_CRACK } from "./combat.ts";
import type { Combat } from "./combat.ts";
import type { LastStand } from "./last-stand.ts";
import type { SceneHooks } from "./scene-hooks.ts";
import type { Siege } from "./siege.ts";
import type { VersusFlow } from "./versus-flow.ts";
import type { WorldBuilder } from "./world-builder.ts";

const DRIFT_MS = 70;
const DRIFT_SNAP = 160;
const INBOX = 32;
const STOMP_HUSH = 700;
const AFTER_FIND = 80;
const TAKEN = 56;
const VOLLEY = 150;

const wentOff = (kind: EnemyKind, was: EnemyPose, is: EnemyPose) =>
  (was.state === "plunge" && is.state === "recover") ||
  (kind.behavior === "bomber" &&
    is.state === "dead" &&
    is.elapsed >= LIT_FUSE &&
    is.elapsed < LIT_FUSE + 0.18 &&
    (was.state !== "dead" || was.elapsed < LIT_FUSE));

const isDrop = (kind: ProjKind): kind is DropKind =>
  kind !== "arrow" &&
  kind !== "shot" &&
  kind !== "hazard" &&
  kind !== "crescent" &&
  kind !== "burst";

const dropPose = (kind: DropKind, p: ProjPose) => ({
  code: p.vy,
  kind,
  left: p.vx / 100,
  x: p.x,
  y: p.y,
});

const AWAY_AFTER = 1.2;
const AWAY = "THE OTHER PLAYER IS AWAY\nHOLD ON";

interface Arrival {
  receivedAt: number;
  snap: JsonValue;
  cast: JsonValue | undefined;
  status: JsonValue | undefined;
  room: JsonValue | undefined;
}

export interface GuestSyncDeps {
  scene: Scene;
  run: RunState;
  director: Director;
  room: RoomState;
  seat: SeatState;
  banners: BannerHud;
  checkpoint: CheckpointSync;
  combat: Combat;
  lastStand: LastStand;
  siege: Siege;
  builder: WorldBuilder;
  versus: VersusFlow;
  hooks: SceneHooks;
}

export class GuestSync {
  private readonly scene: Scene;
  private readonly run: RunState;
  private readonly director: Director;
  private readonly room: RoomState;
  private readonly seat: SeatState;
  private readonly banners: BannerHud;
  private readonly checkpoint: CheckpointSync;
  private readonly combat: Combat;
  private readonly lastStand: LastStand;
  private readonly siege: Siege;
  private readonly builder: WorldBuilder;
  private readonly versus: VersusFlow;
  private readonly hooks: SceneHooks;
  private readonly prediction = new Prediction();
  private readonly clock: HostClock;
  private readonly remote: Interpolator<PlayerPose>;
  private remotePrev: PlayerPose | null = null;
  private remoteWarps: number | null = null;
  private readonly inbox: Arrival[] = [];
  private toldUpTo: number | null = null;
  private seenSnap: JsonValue | undefined;
  private castRef: JsonValue | undefined;
  private cast: NetCast | null = null;
  private statusRef: JsonValue | undefined;
  private status: NetStatus | null = null;
  private finds: { at: number; relic: Relic }[] = [];
  private wavedAt = Number.NEGATIVE_INFINITY;
  private bossFell = 0;
  private bossCracks = 0;
  private driftX = 0;
  private driftY = 0;
  private tickAt = 0;
  private quiet = 0;
  private heard = 0;

  constructor(deps: GuestSyncDeps) {
    this.scene = deps.scene;
    this.run = deps.run;
    this.director = deps.director;
    this.room = deps.room;
    this.seat = deps.seat;
    this.banners = deps.banners;
    this.checkpoint = deps.checkpoint;
    this.combat = deps.combat;
    this.lastStand = deps.lastStand;
    this.siege = deps.siege;
    this.builder = deps.builder;
    this.versus = deps.versus;
    this.hooks = deps.hooks;
    this.clock = new HostClock(() => deps.seat.session);
    this.remote = new Interpolator<PlayerPose>({
      clock: this.clock,
      delayMs: INTERP_MS,
      lerp: lerpPlayer,
    });
  }

  /** NetSession.onShared: every new shared state, as it lands. */
  receive(shared: Record<string, JsonValue>) {
    const { cast, room, snap, status } = shared;

    if (this.seat.role !== "guest" || snap === undefined || snap === this.seenSnap) {
      return;
    }

    this.seenSnap = snap;
    this.inbox.push({ cast, receivedAt: performance.now(), room, snap, status });

    if (this.inbox.length > INBOX) {
      this.inbox.shift();
    }
  }

  /** A new authority adopted: everything predicted before is stale. Stamps
   * are server time, so the host clock carries on whoever the host is; it
   * relearns the route itself when a new host or a reconnect changes it. */
  admit() {
    this.finds = [];
    this.prediction.admit();
    this.remote.clear();
    this.remotePrev = null;
    this.driftX = 0;
    this.driftY = 0;
  }

  /** What the night asks, for someone who has just joined. */
  sayGoal() {
    this.siege.sayGoal();
  }

  /** Pause / reconnect: drop the body's queued input — the host's copy drops
   * it on the same tick. */
  dropQueued() {
    this.prediction.dropQueued(this.seat.player.body);
  }

  step(dts: number, frameAt: number) {
    const sess = this.seat.session;

    if (sess?.live !== true) {
      return;
    }

    this.drainInbox(sess);
    this.syncCheckpoint();
    this.missHost(dts);

    if (this.run.state !== "active") {
      return;
    }

    this.director.coast(dts * PACE);
    this.versus.noticeOpponentGone(sess);
    this.predict(dts, frameAt, sess);
    this.renderViews();
    this.lastStand.render();
  }

  private missHost(dts: number) {
    const heard = this.room.guest.snapT;
    this.quiet = heard === this.heard ? this.quiet + dts : 0;
    this.heard = heard;

    if (this.quiet > AWAY_AFTER && heard > 0) {
      this.banners.show(AWAY, 60_000, "critical");
    } else if (this.quiet === 0) {
      this.banners.dismiss(AWAY);
    }
  }

  private drainInbox(sess: NetSession) {
    const auth = this.seat.authority;

    if (auth.kind !== "ready") {
      return;
    }

    const run = runTag(auth.runId);

    for (const arrival of this.inbox.splice(0)) {
      const s = readSnapshot(arrival.snap);

      if (
        !s ||
        s.run !== run ||
        s.term !== auth.term ||
        s.t <= this.room.guest.snapT ||
        s.room < this.room.seq
      ) {
        continue;
      }

      const cast = this.castOf(arrival.cast);
      const status = this.statusOf(arrival.status);

      if (
        !cast ||
        !status ||
        (s.room > this.room.seq && !this.enterRoom(s, status, arrival.room, sess))
      ) {
        continue;
      }

      this.clock.observe(s.t, arrival.receivedAt);
      this.apply(s, cast, status, arrival.receivedAt);

      if (this.run.state !== "active") {
        return;
      }
    }
  }

  private castOf(v: JsonValue | undefined) {
    if (v !== this.castRef) {
      this.castRef = v;
      this.cast = readCast(v);
    }

    return this.cast;
  }

  private statusOf(v: JsonValue | undefined) {
    if (v !== this.statusRef) {
      this.statusRef = v;
      this.status = readStatus(v);
    }

    return this.status;
  }

  private enterRoom(
    s: Snapshot,
    status: NetStatus,
    value: JsonValue | undefined,
    sess: NetSession,
  ) {
    const layout = this.checkpoint.layoutOf(value);

    if (!layout || layout.seq !== s.room) {
      return false;
    }

    this.flushInput(sess, true);
    this.director.follow(status.night, status.calm, status.clock, status.omen);
    this.siege.recall(status.night);
    this.builder.buildFromNet(layout, status.biome);
    this.builder.setOmen(status.calm ? "none" : status.omen);
    this.prediction.reset();
    this.remote.clear();
    this.remotePrev = null;
    this.driftX = 0;
    this.driftY = 0;

    return true;
  }

  private apply(s: Snapshot, cast: NetCast, status: NetStatus, receivedAt: number) {
    this.room.guest.snapT = s.t;
    this.run.hearts = status.hearts;
    this.run.maxHearts = status.maxHearts;
    this.run.taken = status.taken;
    this.run.since ??= { night: status.night, taken: status.taken };
    this.run.tally = { bestCombo: status.bestCombo, by: status.by, foes: status.foes };
    this.run.gold = status.gold;
    this.run.score = status.score;
    this.followCombo(status.combo);
    this.hear(status);
    this.run.rivalNet = status.rival;
    this.turnNight(status);

    const players = s.players.flatMap((row, i) => {
      const named = cast.players[i];

      return (
        named ? [{ ...decodePlayer(row), hero: named[1], id: named[0] }] : []
      ) satisfies SnapPlayer[];
    });

    this.room.guest.players = players;
    const myId = this.seat.session?.playerId;
    const mine = players.findIndex((p) => p.id === myId);
    const me = players[mine];

    if (me) {
      this.reconcileSelf(s, me, mine);
    }

    const other = players.find((p) => p.id !== myId);

    if (other) {
      if (
        this.ensureRemote(other.hero) ||
        this.seat.remoteId !== other.id ||
        this.remoteWarps !== other.warps
      ) {
        this.remote.clear();
        this.remotePrev = null;
      }

      this.seat.remoteId = other.id;
      this.remoteWarps = other.warps;
      this.remote.push(s.t, other, receivedAt);
    }

    if (this.seat.mode === "versus") {
      this.versus.applyNet(s.vs);
      this.applyProj(s, receivedAt);
      this.hooks.updateHud();

      return;
    }

    const downed = players.find((p) => p.downed)?.id ?? null;
    this.lastStand.applyNet(status.over ? null : s.lastStand, downed, status.hearts);
    this.applyEnemies(s, cast, receivedAt);
    this.applyBoss(s, status.biome, receivedAt);
    this.applyProj(s, receivedAt);
    this.hooks.updateHud();

    if (status.over || (this.run.hearts <= 0 && !this.run.downedNet)) {
      this.die();
    }
  }

  private reconcileSelf(s: Snapshot, me: SnapPlayer, row: number) {
    const ack = s.acks.find((a) => a.row === row);

    if (!ack) {
      return;
    }

    const { body } = this.seat.player;

    const edges = ack.edges.flatMap((e) => {
      const decoded = decodeEdge(e);

      return decoded ? [decoded] : [];
    });

    const jump = this.prediction.replay(body, edges);

    if (jump) {
      this.showJump(jump);
    }

    this.syncLife(me);
    this.prediction.reconcile(me.x, me.y, ack.ack, ack.age);
  }

  private showJump(jump: Replayed) {
    if (jump.hurt) {
      this.seat.player.cueHurt();
    }

    this.driftX += jump.dx;
    this.driftY += jump.dy;

    if (jump.teleport || Math.hypot(this.driftX, this.driftY) > DRIFT_SNAP) {
      this.driftX = 0;
      this.driftY = 0;
    }
  }

  private syncLife(me: SnapPlayer) {
    const { player } = this.seat;
    const b = player.body;

    if (me.downed !== b.downed) {
      b.applyEdge(me.downed ? { kind: "down", x: me.x, y: me.y } : { kind: "revive" });
    }

    if (me.dead && !b.dead) {
      b.applyEdge({ kind: "dead" });
    } else if (!me.dead && b.dead) {
      player.respawn(this.room.grid, me.x, me.y);
      this.prediction.reset();
    }
  }

  private syncCheckpoint() {
    const read = this.checkpoint.accepted();

    if (read.kind !== "ready") {
      return;
    }

    const baseline = this.room.guest.progressT < 0;

    if (this.syncProgress(read.value)) {
      this.checkpoint.syncShrine(read.value, baseline);
    }
  }

  /** What the build looks and moves like; the host alone decides what it does. */
  syncProgress(c: ExpeditionCheckpoint) {
    const auth = this.seat.authority;

    if (
      this.seat.role !== "guest" ||
      auth.kind !== "ready" ||
      c.runId !== auth.runId ||
      c.term !== auth.term ||
      c.room !== this.room.seq ||
      c.t <= this.room.guest.progressT
    ) {
      return false;
    }

    if (this.room.guest.progressT >= 0) {
      this.nameFound(c.relics, c.t + AFTER_FIND);
    }

    this.room.guest.progressT = c.t;
    this.run.ownedRelics = new Set(c.relics);
    this.run.mods = { ...c.mods };

    return true;
  }

  private nameFound(relics: readonly string[], at: number) {
    const sold = new Set(this.room.merchantItems.map((m) => m.relic.id));

    for (const relic of RELICS) {
      if (relics.includes(relic.id) && !this.run.ownedRelics.has(relic.id) && !sold.has(relic.id)) {
        this.finds.push({ at, relic });
      }
    }
  }

  private showFinds(now: number) {
    const drawnAt = this.remote.renderTime(now);
    const { drawn } = this.seat.player;

    for (const { relic } of this.finds.filter((f) => f.at <= drawnAt)) {
      this.siege.showRelic(relic, drawn.x, drawn.y - 12);
    }

    this.finds = this.finds.filter((f) => f.at > drawnAt);
  }

  private hear({ tellings: n, told: code }: NetStatus) {
    if (this.toldUpTo !== null && n > this.toldUpTo) {
      this.combat.say(code);
    }

    this.toldUpTo = n;
    this.run.told = { code, n };
  }

  private followCombo(combo: number) {
    if (combo > this.run.combo && combo >= 2) {
      this.combat.showCombo(combo);
    } else if (combo === 0 && this.run.combo > 0) {
      this.combat.breakCombo();
    }

    this.run.combo = combo;
  }

  private turnNight(status: NetStatus) {
    const was = this.director.phase;
    const { night } = this.director;
    this.director.follow(status.night, status.calm, status.clock, status.omen);

    if (this.seat.mode === "versus") {
      return;
    }

    if (status.calm && status.night > night) {
      this.builder.closeShrine();
      this.siege.showDawn(status.night - 1);
    } else if (!status.calm && was === "calm") {
      this.builder.closeShrine();
      this.siege.showNightfall(isBossNight(status.night));
    }

    this.builder.paint(biomeOf(status.night));
  }

  private crackBoss(now: number, pose: BossPose) {
    const step = Math.min(LAST_CRACK, Math.floor((now - this.bossFell) / 220));

    if (step > this.bossCracks) {
      this.combat.bossCrackFx(pose.x, pose.y, step, bossKind(this.director.biome));
    }

    this.bossCracks = step;
  }

  private projCue(kind: ProjKind, pose: ProjPose) {
    if (kind === "rift") {
      sfx.rift();
    } else if (kind === "meteor") {
      const shower = this.director.omen === "shower";
      sfx.meteor(shower ? "routine" : "essential");

      if (!shower) {
        this.banners.show("GRAB THE FALLEN MOON", 1100, "status");
      }
    } else if (kind === "arrow") {
      sfx.arrow();
    } else if (kind === "hazard") {
      this.soundWave();
    } else if (kind === "beacon") {
      sfx.vigil();
      this.siege.sayBeacon();
    } else if (kind === "burst") {
      const burst = BURST_KINDS[Math.round(pose.vy)];

      if (burst) {
        this.siege.showBurst(burst, pose.x, pose.y, pose.vx);
        this.burstWords(burst);
      }
    }
  }

  private soundWave() {
    const { now } = this.scene.time;

    if (now - this.wavedAt > VOLLEY) {
      sfx.flame("essential");
    }

    this.wavedAt = now;
  }

  private burstWords(kind: BurstKind) {
    if (kind === "slay") {
      this.banners.show("THE FALLEN IS DOWN\nTAKE WHAT IT CARRIED", 2200, "payoff");
    } else if (kind === "vigil") {
      this.siege.sayKept();
    }
  }

  private endProj(p: ProjPuppet) {
    if (!isDrop(p.kind) || p.kind === "mark" || !p.pose) {
      return;
    }

    if (p.kind === "shard" && !this.taken(p.pose)) {
      return;
    }

    endDrop(this.scene, dropPose(p.kind, p.pose));

    if (p.kind === "meteor") {
      sfx.boom("essential");
      this.hooks.shakeAt(p.pose.x, p.pose.y, 0.6);
    } else if (p.kind === "shard") {
      sfx.shard("routine");
    }
  }

  private taken({ x, y }: ProjPose) {
    return livePlayers(this.seat).some(
      ({ drawn }) => Math.hypot(drawn.x - x, drawn.y - 11 - y) < TAKEN,
    );
  }

  private applyEnemies(s: Snapshot, cast: NetCast, receivedAt: number) {
    const puppets = this.room.guest.enemyPuppets;
    const listed = new Set<number>();

    for (const row of s.enemies) {
      const [id] = row;
      listed.add(id);
      const pose = decodeEnemy(row);
      let p = puppets.get(id);

      if (!p) {
        const named = cast.enemies.find(([castId]) => castId === id);

        if (!named) {
          continue;
        }

        const [, name, tint] = named;

        const view = new Enemy(
          this.scene,
          this.room.grid,
          ENEMIES[parseEnemy(name)],
          pose.x,
          pose.y,
        );

        view.setBaseTint(tint);
        this.siege.meet(view.body.kind, tint);
        view.sprite.setVisible(false);
        p = {
          born: s.t,
          gone: null,
          hushUntil: 0,
          interp: new Interpolator<EnemyPose>({
            clock: this.clock,
            delayMs: INTERP_MS,
            lerp: lerpEnemy,
          }),
          prev: null,
          seen: s.t,
          view,
        };
        puppets.set(id, p);
      }

      p.seen = s.t;
      p.gone = null;
      p.interp.push(s.t, pose, receivedAt);
    }

    for (const [id, p] of puppets) {
      if (!listed.has(id) && p.gone === null) {
        p.gone = p.seen;
      }
    }
  }

  private applyBoss(s: Snapshot, biome: number, receivedAt: number) {
    const g = this.room.guest;

    if (!s.boss) {
      if (g.bossPuppet) {
        g.bossPuppet.view.destroy();
        g.bossPuppet = undefined;
        this.room.bossAnnounced = false;
      }

      return;
    }

    const pose = decodeBoss(s.boss);
    g.bossPuppet ??= {
      born: s.t,
      gone: null,
      hushUntil: 0,
      interp: new Interpolator<BossPose>({ clock: this.clock, delayMs: INTERP_MS, lerp: lerpBoss }),
      prev: null,
      seen: s.t,
      view: this.builder.bossView(pose.x, pose.y, biome),
    };
    g.bossPuppet.seen = s.t;
    g.bossPuppet.interp.push(s.t, pose, receivedAt);

    if (pose.state !== "dead") {
      this.siege.announceBoss(biome, pose.x, pose.y);
    }
  }

  private applyProj(s: Snapshot, receivedAt: number) {
    const flying = this.room.guest.proj;
    const listed = new Set<number>();

    for (const row of s.proj) {
      const [id, code, x, y, vx, vy] = row;
      const kind = PROJ_KINDS[code];

      if (!kind) {
        continue;
      }

      listed.add(id);
      let p = flying.get(id);

      if (!p) {
        p = {
          born: s.t,
          gone: null,
          interp: new Interpolator<ProjPose>({
            clock: this.clock,
            delayMs: INTERP_MS,
            lerp: lerpProj,
          }),
          kind,
          pose: null,
          seen: s.t,
          spr: this.projSprite(kind, vx),
        };
        flying.set(id, p);
      }

      p.seen = s.t;
      p.gone = null;
      p.interp.push(s.t, { vx, vy, x, y }, receivedAt);
    }

    for (const [id, p] of flying) {
      if (!listed.has(id) && p.gone === null) {
        p.gone = p.seen;
      }
    }
  }

  private projSprite(kind: ProjKind, vx: number) {
    if (isDrop(kind)) {
      return dropSprite(this.scene, kind, 0, 0).setVisible(false);
    }

    if (kind === "arrow") {
      return arrowSprite(this.scene, 0, 0).setVisible(false);
    }

    if (kind === "shot" || kind === "crescent") {
      return shotSprite(this.scene, 0, 0, vx, kind).setVisible(false);
    }

    if (kind === "burst") {
      return this.scene.add.sprite(0, 0, "fx-px").setVisible(false);
    }

    return surgeSprite(this.scene, 0, 0, vx, this.director.biome).setVisible(false);
  }

  private predict(dts: number, frameAt: number, sess: NetSession) {
    const frozen =
      this.seat.mode === "versus" &&
      this.run.matchNet !== null &&
      vsPhaseFrozen(this.run.matchNet.phase);

    this.seat.player.body.airJumps = this.run.mods.feather;
    this.prediction.sample(this.seat.controlsPaused ? NEUTRAL_INPUT : this.seat.guestIn, frozen);
    const { body } = this.seat.player;
    this.run.acc = Math.min(this.run.acc + dts, MAX_LAG);
    let steps = 0;

    while (this.run.acc >= STEP && steps < MAX_STEPS) {
      this.prediction.step(body, this.stomps);
      this.run.acc -= STEP;
      steps += 1;
    }

    if (steps > 0) {
      this.tickAt = frameAt - this.run.acc * 1000;
    }

    this.flushInput(sess);
    body.dropIntents();
    const ease = Math.exp((-dts * 1000) / DRIFT_MS);
    this.driftX *= ease;
    this.driftY *= ease;
    this.seat.player.render(Math.min(this.run.acc / STEP, 1), this.driftX, this.driftY);
  }

  private readonly stomps = (body: PlayerBody) => {
    if (this.seat.mode !== "coop" || body.dead || body.downed || body.vy <= 20) {
      return false;
    }

    const now = performance.now();
    const parries = body.diving && this.run.mods.dive > 0;

    for (const p of this.room.guest.enemyPuppets.values()) {
      const pose = p.prev;
      const { kind } = p.view.body;

      if (
        pose &&
        pose.state !== "dead" &&
        (parries || !pointUp(pose.state, pose.elapsed)) &&
        p.view.sprite.visible &&
        onEnemyHead(body.x, body.y, pose.x, pose.y, kind)
      ) {
        p.hushUntil = now + STOMP_HUSH;
        hitSpark(this.scene, pose.x, pose.y - kind.h, COLORS.white, 8);
        sfx.hit();

        return true;
      }
    }

    const boss = this.room.guest.bossPuppet;

    if (
      boss?.prev &&
      boss.prev.state !== "dead" &&
      onBossHead(body.x, body.y, boss.prev.x, boss.view.body.hurtBox().top)
    ) {
      boss.hushUntil = now + STOMP_HUSH;
      sfx.hit();

      return true;
    }

    return false;
  };

  private flushInput(sess: NetSession, force = false) {
    if (!sess.clockSynced) {
      return;
    }

    const msg = this.prediction.flush(
      this.room.seq,
      Math.floor(sess.serverNow(this.tickAt)),
      force,
    );

    if (msg) {
      sess.sendToHost("in", msg);
    }
  }

  private renderViews() {
    if (!this.clock.synced) {
      return;
    }

    const now = performance.now();
    this.renderRemote(now);
    this.renderEnemies(now);
    this.renderBoss(now);
    this.renderProj(now);
    this.showFinds(now);
  }

  private renderRemote(now: number) {
    const g = this.room.guest;

    if (
      this.seat.remote &&
      g.players.length > 0 &&
      !g.players.some((p) => p.id === this.seat.remoteId)
    ) {
      this.seat.remote.destroy();
      this.seat.remote = undefined;
      this.seat.remoteId = null;
      this.remote.clear();
      this.remotePrev = null;

      return;
    }

    const pup = this.seat.remote;
    const pose = this.remote.sample(now);

    if (!pup || !pose) {
      return;
    }

    if (this.remotePrev) {
      this.remoteCues(this.remotePrev, pose, pup);
    }

    this.remotePrev = pose;
    pup.applyPose(pose);
  }

  private remoteCues(prev: PlayerPose, next: PlayerPose, pup: Player) {
    if (next.dead || next.downed) {
      return;
    }

    if (next.hurting && !prev.hurting) {
      sfx.hurt("routine");
    }

    if (next.dashing && !prev.dashing) {
      sfx.dash();
    }

    this.remoteJump(prev, next);

    if (next.attackStep > 0 && next.swingId > prev.swingId) {
      this.combat.showSwing(pup, next.attackStep);
      sfx.slash(pup.heft(next.attackStep));
    }

    if (next.diving && !prev.diving) {
      hitSpark(this.scene, next.x, next.y - 12, pup.color, 5);
      sfx.dive();
    }

    if (prev.diving && !next.diving && next.grounded) {
      this.combat.showSlam(next.x, next.y, 0.6, pup.color);
      sfx.slam("routine");
    }

    if (next.specialActive && next.specialId > prev.specialId) {
      this.remoteSpecial(next, pup);
    }
  }

  private remoteSpecial(at: PlayerPose, pup: Player) {
    const { color, kit } = HEROES[pup.name];
    const { special } = kit;

    const show = () => {
      this.combat.showSpecial(special.kind, at.x, at.y, at.facing, color, false);
    };

    if (special.kind !== "blink" && special.kind !== "heal") {
      for (let i = 0; i < 8; i += 1) {
        gather(this.scene, at.x, at.y - 11, color, 26);
      }

      sfx.channel();
    }

    if (special.kind === "aoe") {
      this.scene.time.delayedCall(special.a0 * 1000, show);
    } else if (special.kind === "projectile") {
      this.scene.time.delayedCall(special.fireAt * 1000, show);
    } else {
      show();
    }
  }

  private remoteJump(prev: PlayerPose, next: PlayerPose) {
    if (next.grounded) {
      return;
    }

    const again = !prev.grounded && prev.vy > -60 && next.vy < -240;

    if (again) {
      featherPuff(this.scene, next.x, next.y);
    }

    if (again || (prev.grounded && next.vy < 0)) {
      sfx.jump();
    }
  }

  private renderEnemies(now: number) {
    for (const [id, p] of this.room.guest.enemyPuppets) {
      const renderAt = p.interp.renderTime(now);

      if (p.gone !== null && renderAt > p.gone) {
        p.view.destroy();
        this.room.guest.enemyPuppets.delete(id);
        continue;
      }

      const pose = p.interp.sample(now);

      if (!pose) {
        continue;
      }

      const { prev } = p;

      if (prev && prev.state !== "dead" && pose.state === "dead") {
        const elite = p.view.baseTint !== 0xff_ff_ff;
        soulBurst(
          this.scene,
          pose.x,
          pose.y - p.view.body.kind.h / 2,
          elite ? p.view.baseTint : this.siege.tint,
        );
        sfx.kill("routine", this.run.combo);
        this.hooks.shakeAt(pose.x, pose.y, 0.42);
      } else if (prev && pose.flash && !prev.flash && now > p.hushUntil) {
        hitBurst(
          this.scene,
          pose.x,
          pose.y - p.view.body.kind.h / 2,
          Math.sign(pose.x - prev.x) || 1,
          COLORS.white,
          false,
        );
        sfx.hit();
        this.hooks.shakeAt(pose.x, pose.y, 0.16);
      }

      if (prev && wentOff(p.view.body.kind, prev, pose)) {
        const { blastR = 38, h } = p.view.body.kind;
        this.combat.showEnemyBlast({ r: blastR, x: pose.x, y: pose.y - h / 2 }, h);
      }

      p.prev = pose;
      p.view.sprite.setVisible(renderAt >= p.born);
      p.view.applyPose(pose);

      if (p.view.body.flies) {
        p.view.aimAt(pose, this.preyOf(pose));
      }
    }
  }

  private preyOf(at: { x: number; y: number }) {
    const { player, remote } = this.seat;
    const mine = { x: player.x, y: player.y };

    if (!remote) {
      return mine;
    }

    const far = (p: { x: number; y: number }) => Math.hypot(p.x - at.x, p.y - at.y);

    return far(remote.drawn) < far(mine) ? remote.drawn : mine;
  }

  private renderBoss(now: number) {
    const p = this.room.guest.bossPuppet;
    const pose = p?.interp.sample(now);

    if (!p || !pose) {
      return;
    }

    const { prev } = p;

    if (prev && prev.state !== "dead" && pose.state === "dead") {
      this.combat.bossDefeatFx(pose.x, pose.y, this.director.biome);
      sfx.boom("essential");
      this.hooks.shake(1);
      this.bossFell = now;
      this.banners.show(`${bossKind(this.director.biome).name} SLAIN`, 1800, "payoff");
    } else if (prev && pose.flash && !prev.flash && now > p.hushUntil) {
      const { x } = this.preyOf(pose);
      const dir = Math.sign(pose.x - x) || 1;
      const mid = pose.y - midriff(bossKind(this.director.biome));
      hitBurst(this.scene, pose.x - dir * 8, mid, dir, COLORS.white, false);
      sfx.hit();
      this.hooks.shakeAt(pose.x, pose.y, 0.2);
    }

    if (pose.state === "dead") {
      this.crackBoss(now, pose);
    }

    p.prev = pose;
    p.view.applyPose(pose);
  }

  private renderProj(now: number) {
    for (const [id, p] of this.room.guest.proj) {
      const renderAt = p.interp.renderTime(now);

      if (p.gone !== null && renderAt > p.gone) {
        this.endProj(p);
        p.spr.destroy();
        this.room.guest.proj.delete(id);
        continue;
      }

      const pose = p.interp.sample(now);

      if (!pose) {
        continue;
      }

      const born = renderAt >= p.born;

      if (born && !p.pose) {
        this.projCue(p.kind, pose);
      }

      p.pose = born ? pose : null;
      p.spr
        .setVisible(born && p.kind !== "burst")
        .setPosition(Math.round(pose.x), Math.round(pose.y));

      if (born && isDrop(p.kind)) {
        showDrop(this.scene, p.spr, dropPose(p.kind, pose));
      }

      if (born && p.kind === "crescent") {
        flyCrescent(p.spr);
      }

      if (born && p.kind === "hazard") {
        flySurge(this.scene, pose.x, pose.y, this.director.biome);
      }

      if (born && p.kind === "arrow") {
        flyArrow(p.spr, pose);
      }
    }
  }

  /** The other player's view for this hero; true when it had to be (re)built. */
  ensureRemote(heroRaw: string) {
    const hero = parseHero(heroRaw) ?? "axion";

    if (this.seat.remote?.name === hero) {
      return false;
    }

    this.seat.remote?.destroy();
    this.seat.remote = this.hooks.spawnPlayer(
      HEROES[hero],
      this.room.grid,
      this.room.roomSpawn.x,
      this.room.roomSpawn.y,
    );

    return true;
  }

  private die() {
    if (this.run.state === "dead") {
      return;
    }

    this.run.downed = null;
    this.run.downedNet = null;
    this.run.runRecap = this.hooks.trailerActive()
      ? null
      : settleRun(this.run, this.director.night, true);
    this.run.state = "dead";
    this.lastStand.destroyUi();
    this.run.deadT = 0;

    for (const pl of livePlayers(this.seat)) {
      pl.body.applyEdge({ kind: "dead" });
    }

    this.hooks.shake(0.9);
    this.hooks.mourn();
    sfx.die();
  }
}
