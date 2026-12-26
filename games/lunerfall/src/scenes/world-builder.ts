import type Phaser from "phaser";
import type { Scene } from "phaser";

import { sfx } from "../audio/sfx.ts";
import { APART, BASE_H, BASE_W, COLORS, PIXEL_FONT, TILE } from "../config.ts";
import { AFFIXES } from "../data/affixes.ts";
import type { Affix } from "../data/affixes.ts";
import { mix, biomePalette } from "../data/biomes.ts";
import { bossKind } from "../data/bosses.ts";
import { OMEN_KINDS } from "../data/omens.ts";
import type { Omen } from "../data/omens.ts";
import { RARITY_COLOR } from "../data/relics.ts";
import type { Relic } from "../data/relics.ts";
import { Boss } from "../entities/boss.ts";
import type { Enemy } from "../entities/enemy.ts";
import type { NetRoom } from "../net/snapshot.ts";
import { buildParallax, dropScenery, FG_TREE_NAME, sceneryWork } from "../parallax.ts";
import type { Parallax } from "../parallax.ts";
import { bossWork } from "../render/boss-art.ts";
import { ensureDropArt } from "../render/drops.ts";
import { FOE_KEYS, foeWork } from "../render/foes.ts";
import { NightSky } from "../render/night-sky.ts";
import { dimProps, halo, placePads, placeProps } from "../render/props.ts";
import { sideOf, terrainKey, terrainWork } from "../render/terrain.ts";
import { WeatherField } from "../render/weather.ts";
import type { RoomState } from "../state/room-state.ts";
import type { RunState } from "../state/run-state.ts";
import type { SeatState } from "../state/seat-state.ts";
import { Backlog } from "../sys/backlog.ts";
import type { Director } from "../sys/director.ts";
import { clearFx, ensureParticleTextures } from "../sys/fx.ts";
import { VS_BIOME } from "../sys/versus.ts";
import { DUEL, duelWorld, genWorld, GROUND } from "../sys/world.ts";
import type { Grid } from "../sys/grid.ts";
import type { World } from "../sys/world.ts";
import { isCoarse } from "../sys/screen.ts";
import type { BannerHud } from "./banner-hud.ts";
import type { CameraRig } from "./camera-rig.ts";

const PLAY_DEPTH = 10;

const BELOW = 3;

const BELOW_TOUCH = 5;

const PEEK = 7;

const FORESIGHT = 2.5;

export const affixOf = (id: string | null) => AFFIXES.find((a) => a.id === id) ?? null;

export const applyAffix = (e: Enemy, a: Affix) => {
  e.body.hp = Math.round(e.body.hp * a.hpMult) + 1;
  e.body.speedMult = a.speedMult;
  e.body.dmgTakenMult = a.dmgTakenMult;
  e.body.dmgOutMult = a.dmgOutMult;
  e.baseTint = a.tint;
  e.sprite.setTint(a.tint);
};

const cellarsOf = (grid: Grid, floor: number) => {
  const depth = Array.from({ length: grid.cols }, (_, cx) => {
    let r = grid.rows - 1;

    while (r > 0 && grid.isSolidCell(cx, r)) {
      r -= 1;
    }

    return Math.max(0, r + 3 - floor);
  });

  return depth.map(
    (_, cx) => TILE * Math.max(...depth.slice(Math.max(0, cx - PEEK), cx + PEEK + 1)),
  );
};

export interface WorldBuilderDeps {
  scene: Scene;
  run: RunState;
  director: Director;
  room: RoomState;
  seat: SeatState;
  banners: BannerHud;
  camera: CameraRig;
}

/** Raises the map and everything that dresses it, and takes it down again. */
export class WorldBuilder {
  private readonly scene: Scene;
  private readonly run: RunState;
  private readonly director: Director;
  private readonly room: RoomState;
  private readonly seat: SeatState;
  private readonly banners: BannerHud;
  private readonly camera: CameraRig;
  private world: World | null = null;
  private terrain?: Phaser.GameObjects.Image;
  private dressing: Phaser.GameObjects.GameObject[] = [];
  private parallax: Parallax | null = null;
  private painted = 0;
  private readonly backlog = new Backlog();
  private fog!: Phaser.GameObjects.Rectangle;
  private weather!: WeatherField;
  private stone = 0xff_ff_ff;
  private omen: Omen = "none";
  sky!: NightSky;

  constructor(deps: WorldBuilderDeps) {
    this.scene = deps.scene;
    this.run = deps.run;
    this.director = deps.director;
    this.room = deps.room;
    this.seat = deps.seat;
    this.banners = deps.banners;
    this.camera = deps.camera;
  }

  mount() {
    ensureParticleTextures(this.scene);
    this.sky = new NightSky(this.scene);
    this.weather = new WeatherField(this.scene);
    this.fog = this.scene.add
      .rectangle(0, 0, BASE_W, BASE_H, 0x00_00_00, 0)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(60);
  }

  /** Screen plates the trailer's lens has to hold still. */
  get plates() {
    return { fog: this.fog, sky: this.sky.pinned };
  }

  private teardown() {
    this.banners.clear();
    this.room.bossAnnounced = false;
    clearFx(this.scene);
    this.room.guest.progressT = -1;
    this.room.guest.players = [];
    this.undress();
    this.closeShrine();

    for (const e of this.room.enemies) {
      e.destroy();
    }

    for (const m of this.room.moonfalls) {
      m.mark?.destroy();
    }

    const loose = [
      this.room.arrows,
      this.room.shots,
      this.room.hazards,
      this.room.rifts,
      this.room.pickups,
      this.room.moonfalls,
      this.room.bolts,
    ];

    for (const list of loose) {
      for (const thing of list) {
        thing.spr.destroy();
      }

      list.length = 0;
    }

    this.room.enemies = [];
    this.room.beacon?.spr.destroy();
    this.room.beacon = null;
    this.room.bursts = [];
    this.setOmen("none");
    this.dropBoss();
    this.room.deadTimers = new WeakMap();
    this.seat.combatStates = new WeakMap();

    for (const p of this.room.guest.enemyPuppets.values()) {
      p.view.destroy();
    }

    this.room.guest.enemyPuppets.clear();
    this.room.guest.bossPuppet?.view.destroy();
    this.room.guest.bossPuppet = undefined;

    for (const p of this.room.guest.proj.values()) {
      p.spr.destroy();
    }

    this.room.guest.proj.clear();
  }

  dropBoss() {
    this.room.boss?.destroy();
    this.room.boss = null;
    this.run.bossDeadT = 0;
  }

  closeShrine() {
    for (const m of this.room.merchantItems) {
      this.scene.tweens.killTweensOf(m.g.list);
      m.g.destroy();
    }

    this.room.merchantItems = [];

    if (this.room.fountain) {
      this.scene.tweens.killTweensOf(this.room.fountain.g.list);
      this.room.fountain.g.destroy();
    }

    this.room.fountain = null;
  }

  private undress() {
    this.terrain?.destroy();

    for (const o of [...this.dressing, ...(this.parallax?.objects ?? [])]) {
      this.scene.tweens.killTweensOf(o);
      o.destroy();
    }

    this.dressing = [];
    this.parallax = null;
  }

  /** The night's own air and sky, over whatever the biome brings. */
  setOmen(omen: Omen) {
    if (omen === this.omen) {
      return;
    }

    this.omen = omen;
    this.sky.setOmen(omen);
    this.air();
  }

  private air() {
    if (this.world) {
      const pal = biomePalette(this.painted);
      this.weather.set(this.omen === "storm" ? "rain" : pal.weather);
      this.fog.setFillStyle(
        this.omen === "blood" ? OMEN_KINDS.blood.color : pal.fog,
        this.omen === "blood" ? 0.07 : pal.fogA,
      );
    }
  }

  /** Paint the standing map in a biome's colours; the ground itself does not move. */
  paint(biome: number) {
    if (!this.world || this.painted === biome) {
      return;
    }

    const { world } = this;
    const pal = biomePalette(biome);
    const side = sideOf(biome);
    this.backlog.need(`land:${biome}`, () => this.landWork(biome, world));
    this.undress();
    this.dropLand(biome);
    const width = world.grid.cols * TILE;
    const height = world.grid.rows * TILE;
    const duel = world.districts.length === 0;
    this.sky.setPalette(pal);
    sfx.setWorld(biome);
    this.air();
    this.stone = pal.tile;
    this.parallax = buildParallax(
      this.scene,
      { groundY: (duel ? DUEL.rows - 2 : GROUND) * TILE, height, width },
      pal,
      side,
    );
    this.terrain = this.scene.add.image(0, 0, terrainKey(side)).setOrigin(0).setDepth(0);
    this.dressing = [
      ...placeProps(this.scene, world, pal, side),
      ...placePads(this.scene, world, pal),
    ];
  }

  private *landWork(biome: number, world: World) {
    const pal = biomePalette(biome);
    const side = sideOf(biome);
    yield* sceneryWork(this.scene, pal, side);
    yield* terrainWork(this.scene, world.grid, pal, side);
  }

  private dropLand(biome: number) {
    if (this.painted > 0 && sideOf(this.painted) !== sideOf(biome)) {
      dropScenery(this.scene, biomePalette(this.painted), sideOf(this.painted));
      this.scene.textures.remove(terrainKey(sideOf(this.painted)));
    }

    this.backlog.forget(`land:${this.painted}`);
    this.painted = biome;
  }

  private foresee() {
    const { world } = this;

    if (!world || world.districts.length === 0) {
      return;
    }

    for (const foe of FOE_KEYS) {
      this.backlog.want(`foe:${foe}`, () => foeWork(this.scene, foe));
    }

    const { biome, bossNight } = this.director;
    const { sheet } = bossKind(biome);
    this.backlog.want(`boss:${sheet}`, () => bossWork(this.scene, sheet));

    if (bossNight) {
      this.backlog.want(`land:${biome + 1}`, () => this.landWork(biome + 1, world));
    }

    this.backlog.step(FORESIGHT);
  }

  dropForegroundTrees() {
    for (const t of this.parallax?.objects ?? []) {
      if (t.name === FG_TREE_NAME) {
        t.destroy();
      }
    }
  }

  /** Leave nothing but the far ridge between the shot and the moon. */
  clearTrees() {
    for (const o of this.parallax?.objects ?? []) {
      if (o.type === "Image") {
        o.destroy();
      }
    }
  }

  private raise(world: World, biome: number) {
    this.teardown();
    this.backlog.clear();
    this.world = world;
    this.painted = 0;
    this.room.grid = world.grid;
    this.room.roomSpawn = { ...world.spawn };
    const mirror = { x: world.grid.cols * TILE - world.spawn.x, y: world.spawn.y };
    this.room.vsSpawns = [{ ...world.spawn }, mirror];
    this.paint(biome);

    const touch = isCoarse();

    if (world.districts.length === 0) {
      this.camera.setWorld({
        height: (DUEL.rows + (touch ? DUEL.under : 0)) * TILE,
        left: DUEL.side * TILE,
        width: (DUEL.cols + (touch ? DUEL.side : 0)) * TILE,
      });

      return;
    }

    const floor = GROUND + (touch ? BELOW_TOUCH : BELOW);
    this.camera.setWorld({
      cellars: cellarsOf(world.grid, floor),
      height: floor * TILE,
      left: 0,
      width: world.grid.cols * TILE,
    });
  }

  get seed() {
    return this.world?.seed ?? 0;
  }

  get altars() {
    return this.world?.altars ?? [];
  }

  get spring() {
    return this.world?.fountain ?? null;
  }

  private announceBuild() {
    this.room.seq += 1;

    if (this.seat.role === "host") {
      this.room.dirty = true;
    }
  }

  build(seed: number) {
    this.raise(genWorld(seed), this.director.biome);
    const { roomSpawn } = this.room;
    this.seat.player.enterRoom(this.room.grid, roomSpawn.x, roomSpawn.y);
    this.seat.remote?.enterRoom(this.room.grid, roomSpawn.x + APART, roomSpawn.y);
    this.announceBuild();
  }

  buildVersus() {
    this.raise(duelWorld(), VS_BIOME);
    const [left, right] = this.room.vsSpawns;
    this.seat.player.enterRoom(this.room.grid, left?.x ?? 0, left?.y ?? 0);
    this.seat.remote?.enterRoom(this.room.grid, right?.x ?? 0, right?.y ?? 0);
    this.announceBuild();
  }

  buildFromNet(room: NetRoom, biome: number) {
    const vs = room.mode === "vs";

    if (vs) {
      this.seat.mode = "versus";
    }

    this.raise(vs ? duelWorld() : genWorld(room.seed), vs ? VS_BIOME : biome);
    const me = this.seat.session?.playerId;
    const { seats } = this.seat;
    const ownRight = vs && (seats.guest === me || (seats.host !== me && seats.host !== null));
    const [left, right] = this.room.vsSpawns;
    const mine = (ownRight ? right : left) ?? this.room.roomSpawn;
    const theirs = (vs && !ownRight ? right : left) ?? this.room.roomSpawn;
    this.seat.player.enterRoom(this.room.grid, mine.x, mine.y);
    this.seat.remote?.enterRoom(this.room.grid, theirs.x, theirs.y);
    this.room.seq = room.seq;
  }

  bossView(x: number, y: number, biome: number, might = 1) {
    const { sheet } = bossKind(biome);
    this.backlog.need(`boss:${sheet}`, () => bossWork(this.scene, sheet));

    return new Boss(this.scene, this.room.grid, x, y, biome, might);
  }

  update(dt: number, dark: number) {
    this.foresee();
    this.parallax?.setDark(dark);
    dimProps(this.dressing, this.stone, dark);
    const cam = this.scene.cameras.main;
    this.weather.update(dt, cam.scrollX, cam.scrollY);
  }

  buildFountain(used: boolean) {
    const { spring } = this;

    if (!spring) {
      return;
    }

    const water = this.scene.add
      .sprite(0, 0, "prop:blue-fountain")
      .setOrigin(0.49, 0.77)
      .setScale(0.6)
      .play("prop:blue-fountain");

    const glow = halo(this.scene, 0, -16, COLORS.teal, 64, 0.55);

    const heart = this.scene.add
      .text(1, -40, "HEAL 2", {
        color: "#ff8fa3",
        fontFamily: PIXEL_FONT,
        fontSize: "8px",
        stroke: "#0a0c11",
        strokeThickness: 2,
      })
      .setOrigin(0.5, 1);

    const g = this.scene.add
      .container(spring.x, spring.y, [glow, water, heart])
      .setDepth(PLAY_DEPTH - 3)
      .setVisible(!used);

    this.scene.tweens.add({
      duration: 900,
      ease: "Sine.easeInOut",
      repeat: -1,
      targets: heart,
      y: -43,
      yoyo: true,
    });
    this.room.fountain = { g, used, x: spring.x, y: spring.y };
  }

  /** Display construction only: replaying a checkpoint never rolls an offer. */
  buildMerchantItem(relic: Relic, x: number, y: number, price: number, bought: boolean) {
    const col = RARITY_COLOR[relic.rarity];
    const glow = halo(this.scene, 0, -14, col, 58, 0.75);
    const beam = halo(this.scene, 0, -34, col, 24, 0.5).setScale(0.5, 3.4);
    const base = this.scene.add.rectangle(0, 0, 18, 5, COLORS.stoneEdge).setOrigin(0.5, 1);
    const rim = this.scene.add.rectangle(0, -5, 18, 1, col).setOrigin(0.5, 1);
    ensureDropArt(this.scene);
    const plate = this.scene.add.rectangle(0, -29, 15, 15, 0x0a_0c_11).setStrokeStyle(1, col);

    const sign = this.scene.add
      .image(0, -29, `sign:${relic.sign}`)
      .setTint(mix(col, 0xff_ff_ff, 0.35));

    const cost = this.scene.add
      .text(0, -41, `${price}`, {
        backgroundColor: "#0a0c11",
        color: "#ffe9b0",
        fontFamily: PIXEL_FONT,
        fontSize: "8px",
        padding: { x: 2 },
      })
      .setOrigin(0.5, 1);

    const g = this.scene.add
      .container(x, y, [beam, glow, base, rim, plate, sign, cost])
      .setDepth(PLAY_DEPTH - 2);

    this.scene.tweens.add({
      duration: 900,
      ease: "Sine.easeInOut",
      repeat: -1,
      targets: [plate, sign],
      y: -32,
      yoyo: true,
    });
    g.setVisible(!bought);
    this.room.merchantItems.push({ bought, g, price, relic, x, y });
  }
}
