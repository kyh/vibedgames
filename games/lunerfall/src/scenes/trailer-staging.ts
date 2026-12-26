import type Phaser from "phaser";
import type { Scene } from "phaser";

import { BASE_H, BASE_W, STEP } from "../config.ts";
import type { EnemyName, HeroName } from "../data/animations.ts";
import { ENEMIES } from "../data/enemies.ts";
import { HEROES } from "../data/heroes.ts";
import { baseMods } from "../data/relics.ts";
import type { Omen } from "../data/omens.ts";
import type { RunMods } from "../data/relics.ts";
import type { Boss } from "../entities/boss.ts";
import { Enemy } from "../entities/enemy.ts";
import type { Player } from "../entities/player.ts";
import type { NetVersus } from "../net/snapshot.ts";
import { BOLT_TIME, FALL_TIME } from "../render/drops.ts";
import type { HungMoon } from "../render/night-sky.ts";
import type { RoomState } from "../state/room-state.ts";
import type { RunState } from "../state/run-state.ts";
import type { SeatState } from "../state/seat-state.ts";
import { Grid } from "../sys/grid.ts";
import type { InputState } from "../sys/input.ts";
import { reseed } from "../sys/rng.ts";
import { VersusMatch } from "../sys/versus.ts";
import { enemyVigor } from "../sys/director.ts";
import type { Director } from "../sys/director.ts";
import type { HudParts, SurvivalHud } from "../survival-hud.ts";
import type { BannerHud } from "./banner-hud.ts";
import type { Combat } from "./combat.ts";
import type { LastStand } from "./last-stand.ts";
import type { SceneChrome, SceneHooks } from "./scene-hooks.ts";
import type { Siege } from "./siege.ts";
import { affixOf, applyAffix } from "./world-builder.ts";
import type { WorldBuilder } from "./world-builder.ts";

const COMBO_HELD = 6;

export interface TrailerStagingDeps {
  scene: Scene;
  run: RunState;
  director: Director;
  room: RoomState;
  seat: SeatState;
  banners: BannerHud;
  combat: Combat;
  lastStand: LastStand;
  builder: WorldBuilder;
  chrome: SceneChrome;
  hud: SurvivalHud;
  siege: Siege;
  hooks: SceneHooks;
}

export class TrailerStaging {
  private readonly scene: Scene;
  private readonly run: RunState;
  private readonly director: Director;
  private readonly room: RoomState;
  private readonly seat: SeatState;
  private readonly banners: BannerHud;
  private readonly combat: Combat;
  private readonly lastStand: LastStand;
  private readonly builder: WorldBuilder;
  private readonly chrome: SceneChrome;
  private readonly hud: SurvivalHud;
  private readonly siege: Siege;
  private readonly hooks: SceneHooks;
  active = false;
  input: (() => TrailerInputs) | null = null;
  private readonly pinBase = new WeakMap<
    Phaser.GameObjects.GameObject,
    { sx: number; sy: number; x: number; y: number }
  >();
  pinScale = 1;
  /** How fast the shot runs: below 1 is real slow motion, more frames of the same fight. */
  tempo = 1;

  constructor(deps: TrailerStagingDeps) {
    this.scene = deps.scene;
    this.run = deps.run;
    this.director = deps.director;
    this.room = deps.room;
    this.seat = deps.seat;
    this.banners = deps.banners;
    this.combat = deps.combat;
    this.lastStand = deps.lastStand;
    this.builder = deps.builder;
    this.chrome = deps.chrome;
    this.hud = deps.hud;
    this.siege = deps.siege;
    this.hooks = deps.hooks;
  }

  /** Fully restage the world as one trailer shot: fresh solo/duo actors, a
   * seeded room, scene-scoped mods/hearts/gold, HUD policy, and the sim frozen
   * until the shell reveals the scene (freeze(0) on first run frame). */
  stage(o: TrailerStageOpts) {
    this.active = true;
    this.run.counts = false;
    this.run.runRecap = null;
    this.banners.clear();

    if (o.seed !== undefined) {
      reseed(o.seed);
    }

    this.pace(1);
    this.reset(o);

    if (o.versus === true) {
      this.stageVersus(o);
    } else {
      this.stageNight(o);
    }

    if (o.trees === "none") {
      this.builder.clearTrees();
    } else if (o.trees !== "all") {
      this.builder.dropForegroundTrees();
    }

    if (o.playerAt) {
      this.seat.player.enterRoom(this.room.grid, o.playerAt.x, o.playerAt.y);
    }

    if (o.player2At) {
      this.seat.remote?.enterRoom(this.room.grid, o.player2At.x, o.player2At.y);
    }

    this.dress(o.hud ?? {});
    this.banners.clear();
    this.chrome.fadeRect.setAlpha(0);
    this.hooks.updateHud();
    this.run.freeze = 9999;
  }

  private reset(o: TrailerStageOpts) {
    this.run.state = "active";
    this.run.deadT = 0;
    this.run.slow = 0;
    this.run.freeze = 0;
    this.run.mods = { ...baseMods(), ...o.mods };
    this.run.ownedRelics = new Set(o.ownedRelics);
    this.run.maxHearts = Math.max(1, this.run.mods.maxHearts);
    this.run.hearts = o.hearts ?? this.run.maxHearts;
    this.run.gold = o.gold ?? 0;
    this.run.score = o.score ?? 0;
    this.run.combo = o.combo ?? 0;
    this.run.comboT = o.combo === undefined ? 0 : COMBO_HELD;
    this.combat.lastCrit = false;
    this.combat.truce(o.truce ?? 0);
    this.scene.tweens.killTweensOf(this.chrome.comboText);
    this.chrome.comboText.setAlpha(0);
    this.run.downed = null;
    this.lastStand.destroyUi();
    this.seat.mode = "coop";
    this.run.match = null;
    this.room.vsSpawns = [];
    this.seat.duelHits = new WeakMap();
    this.seat.player.destroy();
    this.seat.remote?.destroy();
    this.seat.remote = undefined;
    this.seat.heroName = o.hero;
  }

  private stageVersus(o: TrailerStageOpts) {
    this.seat.mode = "versus";
    const vs = new VersusMatch();
    this.run.match = vs;
    const g = new Grid();
    this.seat.player = this.hooks.spawnPlayer(HEROES[o.hero], g, 0, 0);
    this.seat.remote = this.hooks.spawnPlayer(HEROES[o.hero2 ?? "reaper"], g, 0, 0);
    this.builder.buildVersus();
    vs.beginMatch();
    vs.t = 0.03;
    const st = o.vsState;

    if (st) {
      vs.hp.host = st.hostHp ?? vs.hp.host;
      vs.hp.guest = st.guestHp ?? vs.hp.guest;
      vs.score.host = st.hostScore ?? vs.score.host;
      vs.score.guest = st.guestScore ?? vs.score.guest;
      vs.round = st.round ?? vs.round;
    }
  }

  private stageNight(o: TrailerStageOpts) {
    const night = o.night ?? 1;
    this.director.restore({
      bag: [],
      calls: 1,
      held: 0,
      meteors: 9,
      night,
      omen: o.omen ?? "none",
      omenT: 0,
      phase: o.calm === true ? "calm" : "night",
      spawnT: o.quiet === false ? 0.2 : 9999,
      t: o.clock ?? 1,
    });
    const g = new Grid();
    this.seat.player = this.hooks.spawnPlayer(HEROES[o.hero], g, 0, 0);

    if (o.hero2) {
      this.seat.remote = this.hooks.spawnPlayer(HEROES[o.hero2], g, 0, 0);
    }

    this.builder.build(o.map ?? o.seed ?? 1);
    this.builder.setOmen(o.omen ?? "none");
    this.builder.sky.hung = o.moon ?? null;

    if (o.beaconAt) {
      this.siege.setBeacon(o.beaconAt);
    }

    if (o.calm === true) {
      this.siege.openShrine();
    }

    if (o.bossAt) {
      this.room.boss = this.builder.bossView(o.bossAt.x, o.bossAt.y, this.director.biome);
      this.room.bossAnnounced = true;
    }
  }

  /** Slow or restore the whole scene: the fight, its effects and its sprites together. */
  pace(tempo: number) {
    this.tempo = tempo;
    this.scene.tweens.timeScale = tempo;
    this.scene.time.timeScale = tempo;
    this.scene.anims.globalTimeScale = tempo;
  }

  private dress(hud: TrailerHudOpts) {
    this.chrome.host.root.setVisible(this.seat.mode === "versus" && (hud.hearts ?? false));
    this.chrome.guest.root.setVisible(this.seat.mode === "versus" && (hud.hearts ?? false));
    this.banners.setShown(hud.banner ?? false);
    this.banners.quiet = hud.banner !== true;
    this.chrome.comboText.setVisible(hud.combo ?? false);

    const parts: HudParts = {
      clock: hud.clock ?? false,
      hearts: hud.hearts ?? false,
      purse: hud.purse ?? false,
    };

    this.hud.setVisible(parts.clock || parts.hearts || parts.purse, parts);
  }

  /** Trailer-only lens: an INTEGER world zoom (1 = the play camera, 2 = twice
   * the subject size). Phaser scales screen-pinned (scrollFactor 0) objects
   * about the camera midpoint along with the world, so a raw setZoom would
   * double the HUD and shove the corner-anchored parts off-frame. Counter-
   * transform the pinned set instead — hearts/info/banner/combo/boss bar and
   * the sky/fog/fade plates land pixel-for-pixel where they were authored,
   * while the world gets the lens. Integer steps only: a fractional zoom
   * shimmers pixel art. */
  zoom(z: number) {
    this.scene.cameras.main.setZoom(z);
    this.pinScale = 1 / z;
    const cx = BASE_W / 2;
    const cy = BASE_H / 2;

    const { fog, sky } = this.builder.plates;

    const pinned = [
      fog,
      ...sky,
      this.chrome.fadeRect,
      this.chrome.host.root,
      this.chrome.guest.root,
      this.banners.text,
      this.banners.sub,
      this.banners.plate,
      this.chrome.comboText,
      this.hud.root,
    ];

    for (const o of pinned) {
      let base = this.pinBase.get(o);

      if (!base) {
        base = { sx: o.scaleX, sy: o.scaleY, x: o.x, y: o.y };
        this.pinBase.set(o, base);
      }

      o.setPosition((base.x - cx) / z + cx, (base.y - cy) / z + cy);
      o.setScale(base.sx / z, base.sy / z);
    }
  }

  /** Spawn one enemy into the live fight (real Enemy + biome HP scaling; the
   * optional affix id recolours/buffs it exactly like an elite-room roll). */
  spawnEnemy(name: EnemyName, x: number, y: number, affixId?: string) {
    const e = new Enemy(this.scene, this.room.grid, ENEMIES[name], x, y);
    e.body.hp += enemyVigor(this.director.night);
    const affix = affixOf(affixId ?? null);

    if (affix) {
      applyAffix(e, affix);
    }

    this.room.enemies.push(e);

    return e;
  }

  /** Open the ground for one more of them, on the game's own telegraph. */
  rift(name: EnemyName, x: number, y: number, left: number) {
    this.siege.openRift({ affix: null, name, x, y }, left);
  }

  /** Lightning marked for a spot. */
  bolt(x: number, y: number, left = BOLT_TIME) {
    this.siege.callBolt({ x, y }, left);
  }

  /** The boss's own entrance, roar and all. */
  summon(x: number, y: number) {
    const { biome } = this.director;
    this.builder.dropBoss();
    this.room.boss = this.builder.bossView(x, y, biome);
    this.room.bossAnnounced = false;
    this.siege.announceBoss(biome, x, y);
  }

  /** Hang the moon where a shot wants it, or give it back to the night. */
  hang(moon: HungMoon | null) {
    this.builder.sky.hung = moon;
  }

  /** Put the staged second hero down, for someone to bring back. */
  fell() {
    if (this.seat.remote) {
      this.lastStand.enter(this.seat.remote);
      this.run.freeze = 9999;
    }
  }

  /** Scripted input source: sampled once per frame in place of the keyboard
   * (p1 = local hero, p2 = the staged second hero). null restores normal input. */
  setInput(provider: (() => TrailerInputs) | null) {
    this.input = provider;
  }

  /** Bring a piece of the moon down on a spot, on the game's own telegraph. */
  moonfall(x: number, y: number, left = FALL_TIME) {
    this.siege.addMoonfall({ fall: "relic", landed: false, left, x, y });
  }

  /** Advance the sim by n fixed steps while the screen is black — pre-rolls
   * velocity/AI so the first visible frame is already mid-action. Bypasses the
   * freeze on purpose. */
  tick(steps: number) {
    for (let i = 0; i < steps; i += 1) {
      const s = this.input ? this.input() : null;

      if (s) {
        this.seat.player.buffer(s.p1);

        if (this.seat.remote && s.p2) {
          this.seat.remote.buffer(s.p2);
        }
      }

      this.hooks.simStep(STEP);
    }

    this.seat.player.render(1);
    this.seat.remote?.render(1);

    for (const e of this.room.enemies) {
      e.render(1);
    }

    this.room.boss?.render(1);
  }

  /** Freeze (seconds — the existing hitstop clock) or unfreeze (0) the sim. */
  freeze(seconds: number) {
    this.run.freeze = seconds;
  }

  /** Live handles for choreography: steering reads positions, boss direction
   * calls forceState, versus scripts read the encoded match state. */
  world() {
    return {
      boss: this.room.boss,
      enemies: this.room.enemies,
      p1: this.seat.player,
      p2: this.seat.remote ?? null,
      vs: this.run.match ? this.run.match.encode() : null,
    };
  }
}

export interface TrailerInputs {
  p1: InputState;
  p2: InputState | null;
}

export interface TrailerHudOpts {
  hearts?: boolean;
  /** The night's moon track, or the boss's bar. */
  clock?: boolean;
  purse?: boolean;
  banner?: boolean;
  combo?: boolean;
}

export interface TrailerStageOpts {
  hero: HeroName;
  /** Stage a second local hero (offline co-op / versus scenes). */
  hero2?: HeroName;
  /** The duel arena instead of the night map. */
  versus?: boolean;
  /** Which night: it sets the biome, the enemies' strength and the HUD. */
  night?: number;
  /** Seconds into the night, which is where the moon hangs. */
  clock?: number;
  /** What sets the night apart. */
  omen?: Omen;
  /** Between nights, with the shrine open. */
  calm?: boolean;
  /** Default true: nothing spawns but what the shot places. */
  quiet?: boolean;
  /** Seconds the crowd closes in before anyone swings. */
  truce?: number;
  bossAt?: { x: number; y: number };
  /** The vigil's beacon, and how far lit it already is. */
  beaconAt?: { x: number; y: number; fill: number };
  /** A moon hung for the shot instead of the night's own. */
  moon?: HungMoon;
  /** Kills already strung together. */
  combo?: number;
  /** Which map, when the shot wants another seed for its luck. */
  map?: number;
  /** Raises the map and seeds the gameplay RNG, for repeatable shots. */
  seed?: number;
  mods?: Partial<RunMods>;
  hearts?: number;
  gold?: number;
  score?: number;
  /** Pre-owned relic ids: narrows shrine and cache offers deterministically. */
  ownedRelics?: readonly string[];
  /** Which trees stand in the shot. By default all but the ones in front, whose trunks hide a fight. */
  trees?: "all" | "behind" | "none";
  playerAt?: { x: number; y: number };
  player2At?: { x: number; y: number };
  hud?: TrailerHudOpts;
  /** Versus only: mid-match state (hearts / round pips) staged before the shot. */
  vsState?: {
    hostHp?: number;
    guestHp?: number;
    hostScore?: number;
    guestScore?: number;
    round?: number;
  };
}

export interface TrailerWorld {
  p1: Player;
  p2: Player | null;
  boss: Boss | null;
  enemies: readonly Enemy[];
  vs: NetVersus | null;
}
