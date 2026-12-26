import type { Scene } from "phaser";

import { sfx } from "../audio/sfx.ts";
import { COLORS } from "../config.ts";
import { ENEMIES } from "../data/enemies.ts";
import { HEROES } from "../data/heroes.ts";
import { RELICS } from "../data/relics.ts";
import { bankSoFar, settleRun } from "../data/run-recap.ts";
import type { BossBodyCheckpoint } from "../entities/boss-body.ts";
import type { PlayerBodyCheckpoint } from "../entities/player-body.ts";
import { Enemy } from "../entities/enemy.ts";
import { readCheckpoint, readRoom } from "../net/checkpoint.ts";
import type {
  CheckpointPhase,
  CheckpointPlayer,
  CheckpointRead,
  ExpeditionCheckpoint,
} from "../net/checkpoint.ts";
import type { JsonValue } from "../net/json.ts";
import type { NetRoom } from "../net/snapshot.ts";
import type { RoomState } from "../state/room-state.ts";
import type { RunState } from "../state/run-state.ts";
import { enemyId } from "../state/room-state.ts";
import { combatState, duelHits, livePlayers, ownerId, seatPlayer } from "../state/seat-state.ts";
import type { SeatState } from "../state/seat-state.ts";
import { impactRing } from "../sys/fx.ts";
import { checkpointRng, restoreRng } from "../sys/rng.ts";
import { VersusMatch } from "../sys/versus.ts";
import type { Director } from "../sys/director.ts";
import type { BannerHud } from "./banner-hud.ts";
import type { Combat } from "./combat.ts";
import type { SceneChrome, SceneHooks } from "./scene-hooks.ts";
import type { Siege } from "./siege.ts";
import type { VersusFlow } from "./versus-flow.ts";
import type { WorldBuilder } from "./world-builder.ts";

export interface CheckpointSyncDeps {
  scene: Scene;
  run: RunState;
  director: Director;
  room: RoomState;
  seat: SeatState;
  banners: BannerHud;
  combat: Combat;
  builder: WorldBuilder;
  siege: Siege;
  versus: VersusFlow;
  chrome: SceneChrome;
  hooks: SceneHooks;
}

export class CheckpointSync {
  private readonly scene: Scene;
  private readonly run: RunState;
  private readonly director: Director;
  private readonly room: RoomState;
  private readonly seat: SeatState;
  private readonly banners: BannerHud;
  private readonly combat: Combat;
  private readonly builder: WorldBuilder;
  private readonly siege: Siege;
  private readonly versus: VersusFlow;
  private readonly chrome: SceneChrome;
  private readonly hooks: SceneHooks;
  private ref: JsonValue | undefined;
  private roomRef: JsonValue | undefined;
  private layout: NetRoom | null = null;
  private cacheLayout: NetRoom | null = null;
  private cache: CheckpointRead = { kind: "absent" };
  adoptedTerminal: ExpeditionCheckpoint | null = null;

  constructor(deps: CheckpointSyncDeps) {
    this.scene = deps.scene;
    this.run = deps.run;
    this.director = deps.director;
    this.room = deps.room;
    this.seat = deps.seat;
    this.banners = deps.banners;
    this.combat = deps.combat;
    this.builder = deps.builder;
    this.siege = deps.siege;
    this.versus = deps.versus;
    this.chrome = deps.chrome;
    this.hooks = deps.hooks;
  }

  accepted() {
    const shared = this.seat.session?.sharedState ?? null;
    const layout = this.layoutOf(shared?.room);

    if (shared?.checkpoint !== this.ref || layout !== this.cacheLayout) {
      this.ref = shared?.checkpoint;
      this.cacheLayout = layout;
      this.cache = readCheckpoint(shared, layout);
    }

    return this.cache;
  }

  /** A shared `room` value as a validated layout, cached by reference. */
  layoutOf(v: JsonValue | undefined) {
    if (v !== this.roomRef) {
      this.roomRef = v;
      this.layout = readRoom(v);
    }

    return this.layout;
  }

  phase() {
    let phase: CheckpointPhase = { kind: "active" };

    if (this.run.state === "dead") {
      phase = { elapsed: this.run.deadT, kind: "dead" };
    }

    return phase;
  }

  private encodePlayers(enemyIds: (set: Set<Enemy>) => number[]) {
    const players: CheckpointPlayer[] = [];

    for (const pl of livePlayers(this.seat)) {
      const id = ownerId(this.seat, pl);

      if (id === null || id === "") {
        continue;
      }

      const c = combatState(this.seat, pl);
      players.push({
        body: pl.body.checkpoint(),
        combat: {
          bossSpecial: c.bossSpecial,
          bossSwing: c.bossSwing,
          hitSpecial: enemyIds(c.hitSpecial),
          hitSwing: enemyIds(c.hitSwing),
          lastSpecial: c.lastSpecial,
          lastSwing: c.lastSwing,
        },
        hero: pl.name,
        id,
        versusHits: { ...duelHits(this.seat, pl) },
      });
    }

    return players;
  }

  /** Everything a takeover needs, stamped `t`: the snapshot it rides with. */
  encode(t: number) {
    const auth = this.seat.authority;
    const writer = this.seat.session?.playerId;

    if (auth.kind !== "ready" || writer === undefined || writer === null || writer === "") {
      return null satisfies ExpeditionCheckpoint | null;
    }

    if (this.run.state === "dead" && this.adoptedTerminal) {
      return {
        ...structuredClone(this.adoptedTerminal),
        phase: { elapsed: this.run.deadT, kind: "dead" },
        t,
        term: auth.term,
        writer,
      } satisfies ExpeditionCheckpoint | null;
    }

    const enemies = this.room.enemies.map((e) => ({
      body: e.body.checkpoint(),
      deathAge: this.room.deadTimers.get(e) ?? null,
      id: enemyId(this.room, e),
      name: e.body.kind.name,
      tint: e.baseTint,
    }));

    const liveEnemies = new Set(this.room.enemies);

    const enemyIds = (set: Set<Enemy>) =>
      [...set].flatMap((e) => {
        const id = liveEnemies.has(e) ? this.room.enemyIds.get(e) : undefined;

        return id === undefined ? [] : [id];
      });

    const players = this.encodePlayers(enemyIds);
    const playerIds = new Set(players.map((p) => p.id));

    const common = {
      accumulator: this.run.acc,
      arrows: this.room.arrows.map((a) => ({
        dmg: a.dmg,
        life: a.life,
        vx: a.vx,
        vy: a.vy,
        x: a.x,
        y: a.y,
      })),
      beacon: this.room.beacon
        ? { fill: this.room.beacon.fill, x: this.room.beacon.x, y: this.room.beacon.y }
        : null,
      bolts: this.room.bolts.map((b) => ({
        biome: b.biome,
        left: b.left,
        x: b.x,
        y: b.y,
      })),
      boss: this.room.boss?.body.checkpoint() ?? null,
      bossDeathAge: this.run.bossDeadT,
      combo: this.run.combo,
      comboTime: this.run.comboT,
      director: this.director.checkpoint(),
      dry: this.run.dry,
      taken: this.run.taken,
      bare: this.run.bare,
      tally: { ...this.run.tally },
      embers: this.run.embers,
      enemies,
      fountain: this.room.fountain ? { used: this.room.fountain.used } : null,
      freeze: this.run.freeze,
      gold: this.run.gold,
      hazards: this.room.hazards.map((h) => ({
        dmg: h.dmg,
        hitPlayer: h.hitPlayer,
        life: h.life,
        vx: h.vx,
        x: h.x,
        y: h.y,
      })),
      hearts: this.run.hearts,
      maxHearts: this.run.maxHearts,
      merchant: this.room.merchantItems.map((m) => ({
        bought: m.bought,
        price: m.price,
        relic: m.relic.id,
        x: m.x,
        y: m.y,
      })),
      mods: { ...this.run.mods },
      moonfalls: this.room.moonfalls.map((m) => ({
        fall: m.fall,
        landed: m.landed,
        left: m.left,
        x: m.x,
        y: m.y,
      })),
      nextEnemyId: this.room.nextEnemyId,
      phase: this.phase(),
      pickups: this.room.pickups.map((p) => ({
        age: p.age,
        kind: p.kind,
        vx: p.vx,
        vy: p.vy,
        x: p.x,
        y: p.y,
      })),
      players,
      relics: [...this.run.ownedRelics],
      rifts: this.room.rifts.map((r) => ({ ...r.spawn, left: r.left })),
      rng: checkpointRng(),
      room: this.room.seq,
      runId: auth.runId,
      score: this.run.score,
      seats: { ...this.seat.seats },
      shots: this.room.shots.map((s) => {
        const owner = s.owner ? ownerId(this.seat, s.owner) : null;

        return {
          dmg: s.dmg,
          hit: enemyIds(s.hit),
          hitBoss: s.hitBoss,
          hitP: [...s.hitP].flatMap((p) => {
            const id = ownerId(this.seat, p);

            return id !== null && id !== "" && playerIds.has(id) ? [id] : [];
          }),
          life: s.life,
          look: s.look,
          owner: owner !== null && owner !== "" && playerIds.has(owner) ? owner : null,
          vx: s.vx,
          vy: s.vy,
          x: s.x,
          y: s.y,
        };
      }),
      t,
      term: auth.term,
      version: 1,
      writer,
    } satisfies Omit<ExpeditionCheckpoint, "mode" | "versus" | "lastStand">;

    if (this.seat.mode === "versus" && this.run.match) {
      return {
        ...common,
        lastStand: null,
        mode: "versus",
        versus: this.run.match.checkpoint(),
      } satisfies ExpeditionCheckpoint | null;
    }

    const downedId = this.run.downed ? ownerId(this.seat, this.run.downed.pl) : null;

    return {
      ...common,
      lastStand:
        this.run.downed && downedId !== null && downedId !== ""
          ? {
              bleed: this.run.downed.bleedT,
              id: downedId,
              revive: this.run.downed.reviveT,
            }
          : null,
      mode: "coop",
      versus: null,
    } satisfies ExpeditionCheckpoint | null;
  }

  /** Restore accepted simulation data without rerolling or replaying rewards.
   * `own`: a promoted guest's predicted body, newer than any checkpoint. */
  adopt(c: ExpeditionCheckpoint, room: NetRoom, own: PlayerBodyCheckpoint | null = null) {
    this.adoptedTerminal = c.phase.kind === "dead" ? structuredClone(c) : null;
    this.seat.mode = c.mode;
    this.director.restore(c.director);
    this.builder.buildFromNet(room, this.director.biome);
    this.banners.clear();
    this.room.bossAnnounced = c.boss !== null;
    this.siege.recall(this.director.night + 1);
    this.builder.setOmen(this.director.phase === "night" ? this.director.omen : "none");
    this.adoptProgress(c);
    this.adoptPlayers(c, own);
    const byEnemyId = this.adoptEnemies(c);
    this.adoptCombat(c, byEnemyId);

    if (c.boss) {
      this.adoptBoss(c.boss, this.director.biome);
      this.run.bossDeadT = c.bossDeathAge;
    }

    this.adoptProjectiles(c, byEnemyId);
    this.adoptDrops(c);
    this.syncShrine(c, true);
    this.run.match = c.mode === "versus" ? new VersusMatch() : null;

    if (c.mode === "versus") {
      this.run.match?.restore(c.versus);
    }

    this.adoptLastStand(c);
    this.run.downedNet = null;
    this.run.matchNet = null;
    this.room.guest.snapT = -1;
    this.adoptPhase(c);
    this.chrome.fadeRect.setAlpha(0);
    this.seat.player.sprite.setVisible(true);
    this.hooks.updateHud();
    this.versus.showAdoptedResult();
    restoreRng(c.rng);
  }

  private adoptProgress(c: ExpeditionCheckpoint) {
    this.room.seq = c.room;
    this.room.enemyIds = new WeakMap();
    this.room.nextEnemyId = c.nextEnemyId;
    this.seat.seats = { ...c.seats };
    this.run.mods = { ...c.mods };
    this.run.ownedRelics = new Set(c.relics);
    this.run.hearts = c.hearts;
    this.run.maxHearts = c.maxHearts;
    this.run.gold = c.gold;
    this.run.score = c.score;
    this.run.combo = c.combo;
    this.run.comboT = c.comboTime;
    this.run.freeze = c.freeze;
    this.run.acc = c.accumulator;
    this.run.dry = c.dry;
    this.run.taken = c.taken;
    this.run.bare = c.bare;
    this.run.tally = { ...c.tally };
    this.run.embers = c.embers;
  }

  private adoptPlayers(c: ExpeditionCheckpoint, own: PlayerBodyCheckpoint | null) {
    const me = c.players.find((p) => p.id === this.seat.session?.playerId);

    if (me && me.hero !== this.seat.heroName) {
      this.seat.player.destroy();
      this.seat.heroName = me.hero;
      this.seat.player = this.hooks.spawnPlayer(
        HEROES[me.hero],
        this.room.grid,
        me.body.x,
        me.body.y,
      );
    }

    if (me) {
      this.seat.player.body.restore(own ?? me.body);
    }

    if (this.seat.controlsPaused || this.seat.neutralOnAdmission) {
      this.seat.player.body.clearInput();
    }

    this.seat.neutralOnAdmission = false;
    this.seat.remote?.destroy();
    this.seat.remote = undefined;
    this.seat.remoteId = null;
    const peerId = this.seat.session?.otherPlayer()?.id;

    const other =
      c.players.find((p) => p.id === peerId) ??
      c.players.find((p) => p.id !== this.seat.session?.playerId);

    if (other) {
      this.seat.remote = this.hooks.spawnPlayer(
        HEROES[other.hero],
        this.room.grid,
        other.body.x,
        other.body.y,
      );
      this.seat.remote.body.restore(other.body);
      this.seat.remoteId = other.id;
    }
  }

  private adoptEnemies(c: ExpeditionCheckpoint) {
    const byEnemyId = new Map<number, Enemy>();

    for (const data of c.enemies) {
      const e = new Enemy(this.scene, this.room.grid, ENEMIES[data.name], data.body.x, data.body.y);
      e.body.restore(data.body);
      e.baseTint = data.tint;
      e.sprite.setTint(data.tint);
      this.room.enemies.push(e);
      this.room.enemyIds.set(e, data.id);
      byEnemyId.set(data.id, e);

      if (data.deathAge !== null) {
        this.room.deadTimers.set(e, data.deathAge);
      }
    }

    return byEnemyId;
  }

  private adoptCombat(c: ExpeditionCheckpoint, byEnemyId: Map<number, Enemy>) {
    const enemiesOf = (ids: number[]) =>
      new Set(
        ids.flatMap((id) => {
          const e = byEnemyId.get(id);

          return e ? [e] : [];
        }),
      );

    for (const p of c.players) {
      const pl = seatPlayer(this.seat, p.id);

      if (!pl) {
        continue;
      }

      this.seat.combatStates.set(pl, {
        ...p.combat,
        hitSpecial: enemiesOf(p.combat.hitSpecial),
        hitSwing: enemiesOf(p.combat.hitSwing),
      });
      this.seat.duelHits.set(pl, { ...p.versusHits });
    }
  }

  private adoptBoss(boss: BossBodyCheckpoint, biome: number) {
    const view = this.builder.bossView(boss.x, boss.y, biome);
    view.body.restore(boss);
    this.room.boss = view;
  }

  private adoptProjectiles(c: ExpeditionCheckpoint, byEnemyId: Map<number, Enemy>) {
    for (const a of c.arrows) {
      this.combat.spawnArrow(a.x, a.y, a.vx, a.vy, a.dmg);
      const view = this.room.arrows.at(-1);

      if (view) {
        view.life = a.life;
      }
    }

    for (const s of c.shots) {
      this.combat.spawnShot(
        s.x,
        s.y,
        s.vx,
        s.vy,
        s.dmg,
        s.owner !== null && s.owner !== "" ? (seatPlayer(this.seat, s.owner) ?? null) : null,
        s.look,
      );
      const view = this.room.shots.at(-1);

      if (view) {
        view.life = s.life;
        view.hitBoss = s.hitBoss;
        view.hit = new Set(
          s.hit.flatMap((id) => {
            const e = byEnemyId.get(id);

            return e ? [e] : [];
          }),
        );
        view.hitP = new Set(
          s.hitP.flatMap((id) => {
            const p = seatPlayer(this.seat, id);

            return p ? [p] : [];
          }),
        );
      }
    }

    for (const h of c.hazards) {
      this.combat.spawnHazard(h.x, h.y, h.vx, h.dmg);
      const view = this.room.hazards.at(-1);

      if (view) {
        view.life = h.life;
        view.hitPlayer = h.hitPlayer;
      }
    }
  }

  private adoptDrops(c: ExpeditionCheckpoint) {
    for (const { left, ...spawn } of c.rifts) {
      this.siege.openRift(spawn, left);
    }

    for (const p of c.pickups) {
      this.siege.addPickup(p);
    }

    for (const m of c.moonfalls) {
      this.siege.addMoonfall(m);
    }

    for (const b of c.bolts) {
      this.siege.callBolt(b, b.left, b.biome);
    }

    if (c.beacon) {
      this.siege.setBeacon(c.beacon);
    }
  }

  private adoptLastStand(c: ExpeditionCheckpoint) {
    const downed = c.lastStand ? seatPlayer(this.seat, c.lastStand.id) : undefined;
    this.run.downed =
      c.lastStand && downed
        ? { bleedT: c.lastStand.bleed, pl: downed, reviveT: c.lastStand.revive }
        : null;

    if (
      c.phase.kind !== "dead" &&
      c.lastStand &&
      !downed &&
      !this.seat.session?.players[c.lastStand.id]
    ) {
      this.run.hearts = Math.max(this.run.hearts, 1);
    }
  }

  private adoptPhase(c: ExpeditionCheckpoint) {
    this.run.state = c.phase.kind;

    if (c.phase.kind !== "dead") {
      this.run.runRecap = null;
    }

    this.run.deadT = c.phase.kind === "dead" ? c.phase.elapsed : 0;

    if (c.phase.kind === "dead") {
      this.observeTerminal(c);
    }
  }

  /** Pay for the dawns that broke while this player was away from a run they were in. */
  bankMissed(c: ExpeditionCheckpoint) {
    if (this.run.since && c.mode === "coop" && c.director.night > this.director.night) {
      this.run.taken = c.taken;
      bankSoFar(this.run, c.director.night);
    }
  }

  observeTerminal(c: ExpeditionCheckpoint) {
    this.run.runRecap ??= settleRun(
      this.run,
      this.director.night,
      this.run.counts && this.run.since !== null,
    );

    this.run.state = "dead";
    this.run.deadT = c.phase.kind === "dead" ? c.phase.elapsed : 0;
    this.seat.player.sprite.play(`${this.seat.heroName}:death`);
  }

  /** The shrine as the checkpoint has it: this calm's stock, what was bought, the spring. */
  syncShrine(c: ExpeditionCheckpoint, baseline: boolean) {
    const { merchantItems } = this.room;

    const same =
      merchantItems.length === c.merchant.length &&
      merchantItems.every((m, i) => m.relic.id === c.merchant[i]?.relic) &&
      (this.room.fountain !== null) === (c.fountain !== null);

    if (!same) {
      this.restock(c);

      return;
    }

    for (const [i, item] of merchantItems.entries()) {
      const bought = c.merchant[i]?.bought ?? item.bought;

      if (bought && !item.bought && !baseline) {
        if (this.siege.offerBy(this.seat.player.body) === item) {
          this.seat.player.body.forgetKneel();
        }

        this.siege.showRelic(item.relic, item.x, item.y - 16);
      }

      item.bought = bought;
      item.g.setVisible(!bought);
    }

    const { fountain } = this.room;

    if (fountain && c.fountain) {
      if (c.fountain.used && !fountain.used && !baseline) {
        impactRing(this.scene, fountain.x, fountain.y - 14, COLORS.teal, 30);
        sfx.heal();
      }

      fountain.used = c.fountain.used;
      fountain.g.setVisible(!fountain.used);
    }
  }

  private restock(c: ExpeditionCheckpoint) {
    this.builder.closeShrine();

    for (const offer of c.merchant) {
      const relic = RELICS.find((r) => r.id === offer.relic);

      if (relic) {
        this.builder.buildMerchantItem(relic, offer.x, offer.y, offer.price, offer.bought);
      }
    }

    if (c.fountain) {
      this.builder.buildFountain(c.fountain.used);
    }
  }
}
