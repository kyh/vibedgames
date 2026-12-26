import type { Scene } from "phaser";

import { sfx } from "../audio/sfx.ts";
import { TILE } from "../config.ts";
import { AFFIXES } from "../data/affixes.ts";
import { biomePalette } from "../data/biomes.ts";
import { bossKind } from "../data/bosses.ts";
import type { EnemyName } from "../data/animations.ts";
import { ENEMIES } from "../data/enemies.ts";
import type { EnemyKind } from "../data/enemies.ts";
import { OMEN_KINDS } from "../data/omens.ts";
import { buildMight, pickOffers, pickRelics, RARITY_COLOR, RELICS } from "../data/relics.ts";
import type { Relic } from "../data/relics.ts";
import { Enemy } from "../entities/enemy.ts";
import type { Player } from "../entities/player.ts";
import { rectsOverlap } from "../entities/player-body.ts";
import { BURST_SHAKE, showBurst } from "../render/bursts.ts";
import type { BurstKind } from "../render/bursts.ts";
import {
  BEACON_R,
  BOLT_TIME,
  dropSprite,
  endDrop,
  fallCode,
  FALL_COLOR,
  FALL_TIME,
  RIFT_TIME,
  showDrop,
} from "../render/drops.ts";
import { bankSoFar } from "../data/run-recap.ts";
import { projId } from "../state/room-state.ts";
import type { Moonfall, Pickup, PickupKind, Rift, RoomState } from "../state/room-state.ts";
import type { RunState } from "../state/run-state.ts";
import { livePlayers } from "../state/seat-state.ts";
import type { SeatState } from "../state/seat-state.ts";
import {
  DEBUTS,
  enemyHarm,
  enemyHaste,
  enemyVigor,
  NIGHTS_PER_BIOME,
  spotBeside,
} from "../sys/director.ts";
import type { Director, FallKind, Spawn } from "../sys/director.ts";
import {
  debris,
  explosion,
  gather,
  hitSpark,
  impactRing,
  lightning,
  popText,
  scorch,
  soulBurst,
} from "../sys/fx.ts";
import { footing, surfacesOf } from "../sys/nav.ts";
import { rand } from "../sys/rng.ts";
import type { Spot } from "../sys/world.ts";
import type { BannerHud } from "./banner-hud.ts";
import type { LastStand } from "./last-stand.ts";
import type { SceneHooks } from "./scene-hooks.ts";
import type { ScreenFx } from "./screen-fx.ts";
import { affixOf, applyAffix } from "./world-builder.ts";
import type { WorldBuilder } from "./world-builder.ts";

const LOOT_GRAVITY = 720;
const LOOT_LIFE = 16;
const LOOT_WAIT = 0.35;
const PULL_RANGE = 54;
const PULL_SPEED = 330;
const CACHE_LIFE = 22;
const FALL_FROM = 330;
const FALL_SLANT = 70;
const FALL_BLAST = 56;
const FALL_DMG = 4;
const FALL_NEAR = 130;
const FALL_FAR = 430;
const CACHE_SHARDS = 14;
const DUST_SHARDS = 5;
const BLOOD_PAY = 1.4;
const STALL = 90;
const DAWN_SAYS = 2.3;
const BARGAINS = RELICS.flatMap((r) => (r.toll ? [r.id] : []));
const BEACON_TIME = 12;
const BEACON_FADE = 70;
const BEACON_NEAR = 150;
const BEACON_FAR = 460;
const BEACON_WIDE = 6;
const BEACON_BLAST = 130;
const VIGIL_DMG = 6;
const STORM_SPREAD = 150;
const STORM_BOLTS = 4;
const RIVAL_STRAY = 2.2;
const RIVAL_SHARDS = 14;
const RIVAL_GROWTH = 5;
const REWARD_LIFE = 60;
const BURST_LIFE = 0.35;
const LAMP = 0xff_d1_5c;
const HEART_CHANCE = 0.03;
const HEART_DRY = 0.004;
const STRAY = 430;
const STRAY_TIME = 4;
const STALL_TIME = 2.6;
const STALL_SPAN = 10;
const STALL_NEAR = 46;
export const KNEEL = 0.32;

const OFFER_NEAR = 24;
const OFFER_HIGH = 20;

/** Seconds everyone must kneel in a calm to bring the night on early. */
export const CALL_NIGHT = 1.1;
const BOSS_FALL = 1.15;
const SPIKE_FLOAT = 12;
const ELBOW = 20;
const ELBOW_KIN = 26;
const ELBOW_RATE = 160;
const PRICE_RISE = 0.16;
const PRICE_OWNED = 1.17;
const SUNLIGHT = 0xff_e2_a8;

const hunts = (e: Enemy) => e.body.flies || e.body.kind.behavior === "rival";

export interface SiegeDeps {
  scene: Scene;
  run: RunState;
  director: Director;
  room: RoomState;
  seat: SeatState;
  banners: BannerHud;
  builder: WorldBuilder;
  screen: ScreenFx;
  hooks: SceneHooks;
  lastStand: LastStand;
}

/** The night itself: what the director calls for, made real, and everything it leaves lying around. */
export class Siege {
  private readonly scene: Scene;
  private readonly run: RunState;
  private readonly director: Director;
  private readonly room: RoomState;
  private readonly seat: SeatState;
  private readonly banners: BannerHud;
  private readonly builder: WorldBuilder;
  private readonly screen: ScreenFx;
  private readonly hooks: SceneHooks;
  private readonly lastStand: LastStand;
  private readonly strays = new WeakMap<Enemy, number>();
  private readonly met = new Set<EnemyName>();
  private readonly marked = new Set<string>();
  private readonly stalls = new WeakMap<Enemy, { x: number; y: number; t: number }>();

  constructor(deps: SiegeDeps) {
    this.scene = deps.scene;
    this.run = deps.run;
    this.director = deps.director;
    this.room = deps.room;
    this.seat = deps.seat;
    this.banners = deps.banners;
    this.builder = deps.builder;
    this.screen = deps.screen;
    this.hooks = deps.hooks;
    this.lastStand = deps.lastStand;
  }

  get tint() {
    return biomePalette(this.director.biome).oneway;
  }

  /** A fresh run on the standing map. */
  begin(night: number) {
    this.director.begin(night);
    this.met.clear();
    this.marked.clear();
    this.builder.paint(this.director.biome);

    if (night > 1) {
      for (const pl of livePlayers(this.seat)) {
        pl.body.forgetKneel();
      }

      this.openShrine();
    }

    this.banners.show("HOLD OUT UNTIL THE MOON SETS", 2600, "status");
  }

  step(dt: number) {
    const standing = livePlayers(this.seat).filter((p) => !p.body.dead && !p.body.downed);
    const alive = this.room.enemies.filter((e) => !e.body.dead).length + this.room.rifts.length;

    const falling = this.room.boss?.body.dead === true;

    if (falling && this.run.bossDeadT > BOSS_FALL) {
      this.director.bossSlain();
      this.dawn();
    }

    const cues = falling
      ? []
      : this.director.step(dt, {
          alive,
          beacon: this.room.beacon !== null,
          count: (name) =>
            this.room.enemies.filter((e) => !e.body.dead && e.body.kind.name === name).length +
            this.room.rifts.filter((r) => r.spawn.name === name).length,
          grid: this.room.grid,
          players: standing.map((p) => ({ x: p.x, y: p.y })),
        });

    for (const cue of cues) {
      switch (cue.kind) {
        case "nightfall": {
          this.nightfall(cue.boss);
          break;
        }

        case "dawn": {
          this.dawn();
          break;
        }

        case "spawn": {
          for (const spawn of cue.spawns) {
            this.openRift(spawn);
          }

          break;
        }

        case "meteor": {
          this.callMoonfall(cue.fall);
          break;
        }

        case "beacon": {
          this.lightBeacon();
          break;
        }

        case "rival": {
          this.callRival();
          break;
        }

        case "bolts": {
          this.stormBreaks();
          break;
        }

        default: {
          const unhandled: never = cue;
          throw new Error("unhandled case", { cause: unhandled });
        }
      }
    }

    this.stepRifts(dt);
    this.stepPickups(dt);
    this.stepMoonfalls(dt);
    this.stepBeacon(dt);
    this.stepBursts(dt);
    this.stepShrine();
    this.stepCrowd(dt);
  }

  /** Something everyone sees once: shown here, and sent to a guest. */
  burst(kind: BurstKind, x: number, y: number, r = 0) {
    this.room.bursts.push({ id: projId(this.room), kind, left: BURST_LIFE, r, x, y });
    this.showBurst(kind, x, y, r);
  }

  showBurst(kind: BurstKind, x: number, y: number, r: number) {
    showBurst(this.scene, { kind, r, x, y });
    this.hooks.shakeAt(x, y, BURST_SHAKE[kind]);
  }

  private stepBursts(dt: number) {
    for (const b of this.room.bursts) {
      b.left -= dt;
    }

    this.room.bursts = this.room.bursts.filter((b) => b.left > 0);
  }

  /** The first of its kind a run meets says how it is beaten, and so does the first of its colour. */
  meet(kind: EnemyKind, tint: number | null) {
    if (this.introduce(kind) || tint === null || this.bossUp || this.banners.active) {
      return;
    }

    const affix = AFFIXES.find((a) => a.tint === tint);

    if (affix && !this.marked.has(affix.id)) {
      this.marked.add(affix.id);
      this.banners.show(affix.hint, 2600, "objective");
    }
  }

  private get bossUp() {
    return this.room.boss !== null || this.room.guest.bossPuppet !== undefined;
  }

  private introduce(kind: EnemyKind) {
    if (this.met.has(kind.name) || (this.bossUp && kind.behavior !== "rival")) {
      return false;
    }

    this.met.add(kind.name);

    if (kind.behavior === "rival") {
      sfx.bossRoar();
      this.hooks.shake(0.5);
      this.banners.show(`THE FALLEN\n${kind.hint ?? ""}`, 2600, "arrival");
    } else if (kind.hint !== undefined) {
      this.banners.show(`THE ${kind.name.toUpperCase()}\n${kind.hint}`, 2600, "objective");
    }

    return true;
  }

  /** Everything a run this far along has already met. */
  recall(night: number) {
    for (const [name, first] of DEBUTS) {
      if (first < night) {
        this.met.add(name);
      }
    }
  }

  private nightfall(boss: boolean) {
    this.run.embers = 0;
    this.builder.closeShrine();
    this.showNightfall(boss);

    if (boss) {
      this.summonBoss();
    }
  }

  showNightfall(boss: boolean) {
    sfx.nightfall();
    this.screen.flash(boss ? 0x5a_10_38 : 0x10_15_28, 0.6, 700);

    this.builder.setOmen(this.director.omen);

    if (boss) {
      return;
    }

    const omen = OMEN_KINDS[this.director.omen];

    if (omen.name === "") {
      const cost = enemyHarm(this.director.night) + 1;
      const line = cost > 1 ? `\nEVERY BLOW COSTS ${cost} HEARTS` : "";
      this.banners.show(`NIGHT ${this.director.night}${line}`, 1400, "objective");
    } else {
      sfx.omen();
      this.screen.flash(omen.color, 0.16, 900);
      this.banners.show(`${omen.name}\n${omen.line}`, 2800, "arrival");
    }
  }

  private randomGround(near: number, far: number, wide: number) {
    const at = this.seat.player.body;
    const spots: Spot[] = [];

    for (const s of surfacesOf(this.room.grid)) {
      const x = (s.x0 + 0.5 + rand() * (s.x1 - s.x0)) * TILE;
      const y = (s.r + 1) * TILE;
      const d = Math.hypot(x - at.x, y - at.y);

      if (d > near && d < far && s.x1 - s.x0 >= wide && !this.room.grid.padUnder(x, y)) {
        spots.push({ x: Math.round(x), y });
      }
    }

    return spots[Math.floor(rand() * spots.length)] ?? { x: at.x, y: at.y };
  }

  private lightBeacon() {
    this.setBeacon({ ...this.randomGround(BEACON_NEAR, BEACON_FAR, BEACON_WIDE), fill: 0 });
    sfx.vigil();
    this.sayBeacon();
  }

  setBeacon(at: { x: number; y: number; fill: number }) {
    this.room.beacon?.spr.destroy();
    const spr = dropSprite(this.scene, "beacon", at.x, at.y);
    this.room.beacon = { ...at, id: projId(this.room), spr };
  }

  private stepBeacon(dt: number) {
    const { beacon } = this.room;

    if (!beacon) {
      return;
    }

    const kept = livePlayers(this.seat).some(
      (pl) =>
        !pl.body.dead &&
        !pl.body.downed &&
        pl.y < beacon.y + TILE &&
        Math.hypot(pl.x - beacon.x, pl.y - beacon.y) < BEACON_R,
    );

    beacon.fill = Math.max(0, beacon.fill + (kept ? dt / BEACON_TIME : -dt / BEACON_FADE));

    if (beacon.fill < 1) {
      return;
    }

    const { x, y } = beacon;
    this.dropBeacon();
    this.burst("vigil", x, y - 14, BEACON_BLAST);
    this.hooks.blast(x, y - 14, BEACON_BLAST, VIGIL_DMG, LAMP);
    this.addMoonfall({ fall: "relic", landed: true, left: REWARD_LIFE, x, y });
    this.sayKept();
  }

  private dropBeacon() {
    this.room.beacon?.spr.destroy();
    this.room.beacon = null;
  }

  private callRival() {
    const prey = this.seat.player.body;
    const side = rand() < 0.5 ? -1 : 1;
    const land = footing(this.room.grid, { x: prey.x + side * 130, y: prey.y }, 10, 32);
    this.openRift({ affix: null, name: "fallen", ...(land ?? { x: prey.x, y: prey.y }) });
  }

  /** The hunter is down: what it stole falls out of it. */
  rivalSlain(at: Spot) {
    const land = footing(this.room.grid, at, 10, 26) ?? { x: at.x, y: at.y };
    this.burst("slay", at.x, at.y - 14, 80);
    this.run.slow = Math.max(this.run.slow, 0.7);
    this.run.freeze = Math.max(this.run.freeze, 0.14);
    this.scatter(at.x, at.y - 14, RIVAL_SHARDS, 1);
    this.addMoonfall({ fall: "relic", landed: true, left: REWARD_LIFE, ...land });
    this.banners.show("THE FALLEN IS DOWN\nTAKE WHAT IT CARRIED", 2200, "payoff");
  }

  /** Mark the ground: lightning is coming down on it, or whatever that realm's boss sends instead. */
  callBolt(at: Spot, left: number, biome = 0) {
    const spr = dropSprite(this.scene, "bolt", at.x, at.y);
    this.room.bolts.push({ biome, id: projId(this.room), left, spr, x: at.x, y: at.y });
  }

  private stormBreaks() {
    for (const pl of livePlayers(this.seat)) {
      if (pl.body.dead || pl.body.downed) {
        continue;
      }

      const aim = pl.x + pl.body.vx * 0.35;

      for (let i = 0; i < STORM_BOLTS; i += 1) {
        const off = i === 0 ? 0 : (rand() - 0.5) * 2 * STORM_SPREAD;
        const land = footing(this.room.grid, { x: aim + off, y: pl.y }, 6, 20);

        if (land) {
          this.callBolt(land, BOLT_TIME + i * 0.12);
        }
      }
    }
  }

  private summonBoss() {
    const at = this.seat.player.body;
    const side = at.x > (this.room.grid.cols * TILE) / 2 ? -1 : 1;
    const land = footing(this.room.grid, { x: at.x + side * 120, y: at.y }, 18, 42);
    const spot = land ?? { x: at.x, y: at.y };
    this.room.boss = this.builder.bossView(
      spot.x,
      spot.y,
      this.director.biome,
      buildMight(this.run.mods, this.run.bare),
    );
    this.run.bossDeadT = 0;
    this.announceBoss(this.director.biome, spot.x, spot.y);
  }

  announceBoss(biome: number, x: number, y: number) {
    if (this.room.bossAnnounced) {
      return;
    }

    this.room.bossAnnounced = true;
    const kind = bossKind(biome);
    sfx.bossRoar();
    explosion(this.scene, x, y - 20, 46, kind.tint);
    scorch(this.scene, x, y, 96, kind.tint);

    for (let i = 0; i < 3; i += 1) {
      const at = x + (i - 1) * 34;
      lightning(this.scene, at + (rand() - 0.5) * 60, y - 210, at, y, kind.tint);
    }

    for (let i = 0; i < 14; i += 1) {
      gather(this.scene, x, y - 20, kind.tint, 46);
    }

    this.hooks.shake(0.8);
    this.banners.show(`THE MOON WILL NOT SET\n${kind.epithet}`, 1250, "arrival");
  }

  private dawn() {
    const survived = this.director.night - 1;
    const bonus = 50 * survived;
    this.run.score += bonus;

    this.hush();
    this.builder.dropBoss();
    this.room.bossAnnounced = false;
    this.showDawn(survived);
    this.lastStand.raise();
    this.openShrine();

    if (this.run.mods.regen > 0 && this.run.hearts < this.run.maxHearts) {
      this.heal(this.run.mods.regen);
    }

    this.hooks.updateHud();
  }

  /** Everything hostile gone at once: dawn, or the boss that called them falling. */
  hush() {
    for (const e of this.room.enemies) {
      if (!e.body.dead) {
        e.body.perish();
        e.body.pendingBlast = null;
        e.body.pendingBolts = [];
        this.burnFx(e.body.x, e.body.y - e.body.kind.h / 2);
      }
    }

    this.dropBeacon();

    for (const list of [this.room.rifts, this.room.arrows, this.room.hazards, this.room.bolts]) {
      for (const thing of list.splice(0)) {
        thing.spr.destroy();
      }
    }
  }

  /** `survived`: the night that just ended. The director already holds the next one. */
  showDawn(survived: number) {
    const pal = biomePalette(this.director.biome);
    const turned = survived % NIGHTS_PER_BIOME === 0;
    sfx.dawn();

    for (const pl of livePlayers(this.seat)) {
      pl.body.forgetKneel();
    }

    if (this.run.counts) {
      bankSoFar(this.run, this.director.night);
    }

    this.screen.dawn(SUNLIGHT);
    this.builder.setOmen("none");

    if (turned) {
      this.screen.flash(pal.sky[1], 1, 1300);
      this.builder.paint(this.director.biome);
      this.hooks.shake(0.7);
      const cost = enemyHarm(this.director.night);
      const news = cost > 0 ? `${pal.name}\nEVERY BLOW NOW COSTS ${cost + 1} HEARTS` : pal.name;
      this.banners.show(`THE WORLD TURNS\n${news}`, cost > 0 ? 4200 : 2600, "payoff");
    } else {
      this.screen.flash(SUNLIGHT, 0.5, 900);
      this.banners.show(`NIGHT ${survived} SURVIVED`, 2200, "payoff");
    }
  }

  sayBeacon() {
    this.banners.show("LIGHT THE BEACON\nSTAND BESIDE IT AND HOLD YOUR GROUND", 2200, "objective");
  }

  sayKept() {
    this.banners.show("THE BEACON BURNS\nTAKE YOUR RELIC", 2000, "payoff");
  }

  burnFx(x: number, y: number) {
    soulBurst(this.scene, x, y, SUNLIGHT);
  }

  openShrine() {
    this.builder.closeShrine();
    const past = this.director.night - 1;
    const rise = (1 + PRICE_RISE * past) * PRICE_OWNED ** this.run.ownedRelics.size;
    const offers = pickOffers(this.builder.altars.length, this.run.ownedRelics);
    const least = Math.min(...offers.map((o) => o.price));

    for (const [i, relic] of offers.entries()) {
      const at = this.builder.altars[i];

      if (at) {
        const full = Math.round(relic.price * rise);
        const gift = past === 1 && relic.price === least;
        const price = gift ? Math.max(1, Math.min(full, this.run.gold)) : full;
        this.builder.buildMerchantItem(relic, at.x, at.y, price, false);
      }
    }

    this.builder.buildFountain(false);
  }

  /** The relic someone standing here is being offered: the prompt and the taking both go by this. */
  offerBy(at: Spot) {
    const [near] = this.room.merchantItems
      .filter(
        (m) => !m.bought && Math.abs(m.x - at.x) <= OFFER_NEAR && Math.abs(m.y - at.y) < OFFER_HIGH,
      )
      .toSorted((a, b) => Math.abs(a.x - at.x) - Math.abs(b.x - at.x));

    return near ?? null;
  }

  private stepShrine() {
    if (this.director.phase !== "calm") {
      return;
    }

    if (this.open) {
      this.sell();
    }

    this.pour();
  }

  /** The shrine trades once dawn has had its say, so nothing sells before its card can be read. */
  get open() {
    return this.director.night === 1 || this.director.t > DAWN_SAYS;
  }

  private sell() {
    for (const taker of livePlayers(this.seat)) {
      const m = taker.body.downed || taker.body.kneel < KNEEL ? null : this.offerBy(taker.body);

      if (m && this.run.gold >= m.price) {
        m.bought = true;
        this.run.gold -= m.price;
        taker.body.forgetKneel();
        m.g.setVisible(false);
        this.applyRelic(m.relic, m.x, m.y - 16);
      }
    }

    const standing = livePlayers(this.seat).filter((pl) => !pl.body.downed);

    const ready =
      standing.length > 0 &&
      standing.every((pl) => pl.body.kneel >= CALL_NIGHT && !this.offerBy(pl.body));

    if (ready) {
      this.director.callNight();
    }
  }

  private pour() {
    const spring = this.room.fountain;

    if (spring && !spring.used && this.run.hearts < this.run.maxHearts) {
      const box = {
        bottom: spring.y,
        left: spring.x - 9,
        right: spring.x + 9,
        top: spring.y - 22,
      };

      const drinker = livePlayers(this.seat).find(
        (pl) => !pl.body.downed && rectsOverlap(box, pl.body.hurtBox()),
      );

      if (drinker) {
        spring.used = true;
        spring.g.setVisible(false);
        this.heal(2, drinker);
        impactRing(this.scene, spring.x, spring.y - 14, 0x34_e5_c8, 30);
        popText(this.scene, spring.x, spring.y - 26, "+2 HP", "#ff8fa3");
      }
    }
  }

  private applyRelic(relic: Relic, x: number, y: number) {
    this.run.ownedRelics.add(relic.id);
    relic.apply(this.run.mods);
    const before = this.run.maxHearts;
    this.run.maxHearts = Math.max(1, this.run.mods.maxHearts);
    this.run.hearts = Math.min(
      this.run.hearts + Math.max(0, this.run.maxHearts - before),
      this.run.maxHearts,
    );
    this.showRelic(relic, x, y);
    this.hooks.updateHud();
  }

  showRelic(relic: Relic, x: number, y: number) {
    const color = RARITY_COLOR[relic.rarity];
    sfx.pickup("local");
    impactRing(this.scene, x, y, color, 34);
    hitSpark(this.scene, x, y, color, 18);
    this.hooks.shake(0.18);
    this.banners.show(`${relic.name.toUpperCase()}\n${relic.desc}`, 2000, "payoff");
  }

  heal(n: number, by: Player = this.seat.player) {
    this.run.hearts = Math.min(this.run.maxHearts, this.run.hearts + n);
    sfx.heal(by === this.seat.player ? "local" : "routine");
    this.hooks.updateHud();
  }

  openRift(spawn: Spawn, left = RIFT_TIME) {
    const spr = dropSprite(this.scene, "rift", spawn.x, spawn.y);
    const rift: Rift = { id: projId(this.room), left, spawn, spr };
    this.room.rifts.push(rift);
    sfx.rift();
  }

  private stepRifts(dt: number) {
    for (let i = this.room.rifts.length - 1; i >= 0; i -= 1) {
      const r = this.room.rifts[i];

      if (!r) {
        continue;
      }

      r.left -= dt;

      if (r.left <= 0) {
        this.room.rifts.splice(i, 1);
        r.spr.destroy();
        endDrop(this.scene, { code: 0, kind: "rift", left: 0, x: r.spawn.x, y: r.spawn.y });
        this.release(r.spawn);
      }
    }
  }

  /** One enemy steps out into the fight. */
  release(spawn: Spawn) {
    const e = new Enemy(this.scene, this.room.grid, ENEMIES[spawn.name], spawn.x, spawn.y);
    const { night } = this.director;
    e.body.hp += this.vigorFor(e.body.kind, night);
    const affix = affixOf(spawn.affix);

    if (affix) {
      applyAffix(e, affix);
    }

    e.body.fullHp = e.body.hp;
    e.body.speedMult *= enemyHaste(night);
    this.room.enemies.push(e);
    this.meet(e.body.kind, affix?.tint ?? null);

    return e;
  }

  private vigorFor(kind: EnemyKind, night: number) {
    switch (kind.behavior) {
      case "bomber":
      case "flyer": {
        return 0;
      }

      case "rival": {
        const pair = livePlayers(this.seat).length > 1 ? 1.5 : 1;

        return Math.round((kind.hp + night * RIVAL_GROWTH) * pair) - kind.hp;
      }

      case "archer":
      case "charger":
      case "melee":
      case "storm": {
        return enemyVigor(night) * (kind.guard === undefined ? 1 : 2);
      }

      default: {
        const unhandled: never = kind.behavior;
        throw new Error("unhandled case", { cause: unhandled });
      }
    }
  }

  /** Loot thrown up out of a kill. */
  scatter(x: number, y: number, shards: number, hearts: number) {
    for (let i = 0; i < shards + hearts; i += 1) {
      const kind: PickupKind = i < shards ? "shard" : "heart";
      this.addPickup({
        age: 0,
        kind,
        vx: (rand() - 0.5) * (kind === "heart" ? 60 : 170),
        vy: -130 - rand() * 130,
        x,
        y,
      });
    }
  }

  addPickup(p: Omit<Pickup, "id" | "spr">) {
    const spr = dropSprite(this.scene, p.kind, p.x, p.y);
    this.room.pickups.push({ ...p, id: projId(this.room), spr });
  }

  /** What a kill pays: shards by worth, and a heart when it has been a while. */
  reward(x: number, y: number, worth: number) {
    this.run.dry += 1;
    const hurt = this.run.hearts < this.run.maxHearts;
    const lucky = hurt && rand() < HEART_CHANCE + HEART_DRY * this.run.dry;

    if (lucky) {
      this.run.dry = 0;
    }

    const stalling = this.room.boss !== null && this.director.t > STALL;
    const rich = this.director.omen === "blood" ? Math.floor(worth * BLOOD_PAY + rand()) : worth;
    const pay = stalling ? 0 : rich;
    this.scatter(x, y, pay, lucky ? 1 : 0);
  }

  private stepPickups(dt: number) {
    const reach = PULL_RANGE + this.run.mods.magnet;
    const settled = this.director.phase === "calm" ? 900 : reach;

    for (let i = this.room.pickups.length - 1; i >= 0; i -= 1) {
      const p = this.room.pickups[i];

      if (!p) {
        continue;
      }

      p.age += dt;
      const taker = this.nearest(p);
      const dx = taker ? taker.x - p.x : 0;
      const dy = taker ? taker.y - 10 - p.y : 0;
      const far = Math.hypot(dx, dy);

      if (taker && p.age > LOOT_WAIT && far < settled) {
        const speed = Math.min(PULL_SPEED + p.age * 40, 620);
        const turn = 1 - Math.exp(-9 * dt);
        p.vx += ((dx / Math.max(1, far)) * speed - p.vx) * turn;
        p.vy += ((dy / Math.max(1, far)) * speed - p.vy) * turn;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else {
        this.unbury(p);
        this.roll(p, dt);
      }

      if (taker && p.age > LOOT_WAIT * 0.6 && far < 15) {
        this.collect(p, taker);
        this.room.pickups.splice(i, 1);
      } else if (p.age > LOOT_LIFE) {
        p.spr.destroy();
        this.room.pickups.splice(i, 1);
      }
    }
  }

  private unbury(p: Pickup) {
    if (this.room.grid.solidInRect(p.x - 1, p.y - 6, p.x + 1, p.y - 2)) {
      p.y = Math.floor((p.y - 2) / TILE) * TILE;
      p.vx = 0;
      p.vy = 0;
    }
  }

  private roll(p: Pickup, dt: number) {
    p.vy = Math.min(p.vy + LOOT_GRAVITY * dt, 400);
    const nx = p.x + p.vx * dt;

    if (this.room.grid.solidInRect(nx - 2, p.y - 7, nx + 2, p.y - 1)) {
      p.vx *= -0.5;
    } else {
      p.x = nx;
    }

    if (p.vy >= 0 && this.room.grid.spikesInRect(p.x - 2, p.y, p.x + 2, p.y + SPIKE_FLOAT)) {
      p.vy = 0;
      p.vx *= 0.9;

      return;
    }

    const ny = p.y + p.vy * dt;
    const top = Math.floor(ny / TILE) * TILE;
    const crossed = p.vy > 0 && p.y <= top + 0.5;

    const floor =
      this.room.grid.solidInRect(p.x - 2, ny - 1, p.x + 2, ny) ||
      (crossed && this.room.grid.oneWayInRect(p.x - 2, top, p.x + 2, top + 1));

    if (p.vy > 0 && floor) {
      p.y = top;
      p.vy = p.vy > 90 ? -p.vy * 0.45 : 0;
      p.vx *= p.vy === 0 ? 0.8 : 0.7;
    } else {
      p.y = ny;
    }
  }

  private collect(p: Pickup, by: Player) {
    if (p.kind === "shard") {
      const worth = this.worth();
      this.run.gold += worth;
      this.run.taken += worth;
      sfx.shard(by === this.seat.player ? "local" : "routine");
    } else {
      this.heal(1, by);
      popText(this.scene, p.x, p.y - 14, "+1 HP", "#ff8fa3");
    }

    endDrop(this.scene, { code: 0, kind: p.kind, left: 0, x: p.x, y: p.y });
    p.spr.destroy();
    this.hooks.updateHud();
  }

  private worth() {
    const gold = this.run.mods.goldMult;
    const whole = Math.floor(gold);

    return whole + (rand() < gold - whole ? 1 : 0);
  }

  private nearest(at: Spot) {
    let best: Player | null = null;
    let far = Number.POSITIVE_INFINITY;

    for (const pl of livePlayers(this.seat)) {
      const d = Math.hypot(pl.x - at.x, pl.y - at.y);

      if (!pl.body.dead && !pl.body.downed && d < far) {
        best = pl;
        far = d;
      }
    }

    return best;
  }

  private callMoonfall(fall: FallKind) {
    const spot = this.randomGround(FALL_NEAR, FALL_FAR, 3);
    this.addMoonfall({ fall, landed: false, left: FALL_TIME, ...spot });

    if (this.director.omen === "shower") {
      sfx.meteor("routine");

      return;
    }

    sfx.meteor();
    this.banners.show("GRAB THE FALLEN MOON", 1100, "status");
  }

  addMoonfall(m: Omit<Moonfall, "id" | "markId" | "spr" | "mark">) {
    const spr = dropSprite(this.scene, m.landed ? "cache" : "meteor", m.x, m.y);
    const mark = m.landed ? null : dropSprite(this.scene, "mark", m.x, m.y);
    this.room.moonfalls.push({
      ...m,
      id: projId(this.room),
      mark,
      markId: projId(this.room),
      spr,
    });
  }

  private stepMoonfalls(dt: number) {
    for (let i = this.room.moonfalls.length - 1; i >= 0; i -= 1) {
      const m = this.room.moonfalls[i];

      if (!m) {
        continue;
      }

      m.left -= dt;

      if (!m.landed) {
        if (m.left <= 0) {
          this.land(m);
        }

        continue;
      }

      const box = { bottom: m.y, left: m.x - 11, right: m.x + 11, top: m.y - 16 };

      const opened = livePlayers(this.seat).some(
        (pl) => !pl.body.downed && !pl.body.dead && rectsOverlap(box, pl.body.hurtBox()),
      );

      if (opened) {
        this.openCache(m);
      }

      if (opened || m.left <= 0) {
        m.spr.destroy();
        this.room.moonfalls.splice(i, 1);
      }
    }
  }

  private land(m: Moonfall) {
    m.mark?.destroy();
    m.spr.destroy();
    m.mark = null;
    m.landed = true;
    m.left = CACHE_LIFE;
    m.id = projId(this.room);
    m.spr = dropSprite(this.scene, "cache", m.x, m.y);
    endDrop(this.scene, { code: fallCode(m.fall), kind: "meteor", left: 0, x: m.x, y: m.y });
    sfx.boom("essential");
    this.hooks.shakeAt(m.x, m.y, 0.6);

    for (const e of this.room.enemies) {
      if (!e.body.dead && Math.hypot(e.body.x - m.x, e.body.y - m.y) < FALL_BLAST) {
        e.body.takeHit(FALL_DMG, 200, Math.sign(e.body.x - m.x) || 1);

        if (e.body.dead) {
          this.hooks.slain(e);
        }
      }
    }
  }

  private openCache(m: Moonfall) {
    endDrop(this.scene, { code: fallCode(m.fall), kind: "cache", left: 0, x: m.x, y: m.y });
    debris(this.scene, m.x, m.y - 6, FALL_COLOR[m.fall], 12);

    if (m.fall === "dust") {
      sfx.pickup("local");
      this.scatter(m.x, m.y - 10, DUST_SHARDS, 0);

      return;
    }

    if (m.fall === "heart") {
      this.scatter(m.x, m.y - 10, 4, 2);

      return;
    }

    const taken = new Set([...this.run.ownedRelics, ...BARGAINS]);

    for (const item of this.room.merchantItems) {
      if (!item.bought) {
        taken.add(item.relic.id);
      }
    }

    const [relic] = m.fall === "relic" ? pickRelics(1, taken) : [];

    if (relic) {
      this.applyRelic(relic, m.x, m.y - 12);
    } else {
      sfx.pickup("local");
      this.scatter(m.x, m.y - 10, CACHE_SHARDS, 0);
    }
  }

  private stepCrowd(dt: number) {
    const { enemies } = this.room;
    this.elbow(dt);

    for (let i = enemies.length - 1; i >= 0; i -= 1) {
      const e = enemies[i];
      const near = e && !e.body.dead ? this.nearest(e.body) : null;

      if (e && near && this.losing(e, near, dt)) {
        this.recover(e, near, i);
      }
    }
  }

  private elbow(dt: number) {
    const { enemies } = this.room;

    for (const [i, a] of enemies.entries()) {
      for (const b of enemies.slice(i + 1)) {
        const dx = b.body.x - a.body.x;
        const room = a.body.kind.behavior === b.body.kind.behavior ? ELBOW_KIN : ELBOW;
        const touching = Math.abs(dx) < room && Math.abs(b.body.y - a.body.y) < 8;

        if (touching && !a.body.dead && !b.body.dead) {
          const push = (dx === 0 ? 1 : Math.sign(dx)) * ELBOW_RATE * (1 - Math.abs(dx) / room) * dt;
          a.body.nudge(-push);
          b.body.nudge(push);
        }
      }
    }
  }

  private losing(e: Enemy, near: Player, dt: number) {
    const lost = Math.hypot(near.x - e.body.x, near.y - e.body.y) > STRAY;
    const t = lost ? (this.strays.get(e) ?? 0) + dt : 0;
    this.strays.set(e, t);

    return (
      t > (hunts(e) ? RIVAL_STRAY : STRAY_TIME) || (!e.body.flies && this.stalled(e, near, dt))
    );
  }

  private recover(e: Enemy, near: Player, i: number) {
    if (hunts(e)) {
      this.comeBack(e, near);

      return;
    }

    if ((this.strays.get(e) ?? 0) <= STRAY_TIME) {
      this.sendAgain(e, near);
    }

    endDrop(this.scene, { code: 0, kind: "rift", left: 0, x: e.body.x, y: e.body.y });
    e.destroy();
    this.room.enemies.splice(i, 1);
  }

  /** It steps out of the dark again, near its prey. */
  comeBack(e: Enemy, prey: Player) {
    const side = Math.sign(e.body.x - prey.x) || 1;
    const spot = spotBeside(this.room.grid, prey, side);
    endDrop(this.scene, { code: 0, kind: "rift", left: 0, x: e.body.x, y: e.body.y });
    e.body.reappear(e.body.flies ? { x: spot.x, y: spot.y - 60 } : spot);
    endDrop(this.scene, { code: 0, kind: "rift", left: 0, x: e.body.x, y: e.body.y });
    sfx.rift();
    this.strays.set(e, 0);
    this.stalls.delete(e);
  }

  private stalled(e: Enemy, prey: Player, dt: number) {
    const { body } = e;
    const at = this.stalls.get(e);

    const reached =
      Math.abs(prey.x - body.x) < STALL_NEAR && Math.abs(prey.y - body.y) < STALL_NEAR / 2;

    const idle =
      at !== undefined &&
      body.state === "chase" &&
      !reached &&
      Math.hypot(body.x - at.x, body.y - at.y) < STALL_SPAN;

    if (!idle) {
      this.stalls.set(e, { t: 0, x: body.x, y: body.y });

      return false;
    }

    at.t += dt;

    return at.t >= STALL_TIME;
  }

  private sendAgain(e: Enemy, prey: Player) {
    const { body } = e;
    const spot = spotBeside(this.room.grid, prey, Math.sign(body.x - prey.x) || 1);
    this.openRift({
      affix: AFFIXES.find((a) => a.tint === e.baseTint)?.id ?? null,
      name: body.kind.name,
      ...spot,
    });
  }

  /** Per frame, on the host: the loose things, where the step left them. */
  render() {
    for (const r of this.room.rifts) {
      showDrop(this.scene, r.spr, {
        code: 0,
        kind: "rift",
        left: r.left,
        x: r.spawn.x,
        y: r.spawn.y,
      });
    }

    for (const p of this.room.pickups) {
      showDrop(this.scene, p.spr, { code: 0, kind: p.kind, left: 0, x: p.x, y: p.y });
    }

    for (const b of this.room.bolts) {
      showDrop(this.scene, b.spr, { code: b.biome, kind: "bolt", left: b.left, x: b.x, y: b.y });
    }

    const { beacon } = this.room;

    if (beacon) {
      const { fill, spr, x, y } = beacon;
      showDrop(this.scene, spr, { code: fill * 100, kind: "beacon", left: 0, x, y });
    }

    for (const m of this.room.moonfalls) {
      const code = fallCode(m.fall);
      const kind = m.landed ? "cache" : "meteor";
      showDrop(this.scene, m.spr, { code, kind, left: m.left, ...moonfallAt(m) });

      if (m.mark) {
        showDrop(this.scene, m.mark, { code, kind: "mark", left: m.left, x: m.x, y: m.y });
      }
    }
  }
}

/** Where a piece of the moon is on its way down. */
export const moonfallAt = (m: Moonfall) => {
  const k = m.landed ? 0 : Math.max(0, m.left / FALL_TIME);

  return { x: m.x + FALL_SLANT * k, y: m.y - FALL_FROM * k };
};
