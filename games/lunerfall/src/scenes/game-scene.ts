import { BlendModes, Scene, Scenes } from "phaser";

import { attachVirtualGamepad } from "@vibedgames/gamepad/phaser";
import type { ButtonOptions, PhaserGamepad, Viewport } from "@vibedgames/gamepad/phaser";

import { isCoarsePointer, pauseGame, resumeGame } from "@repo/embed";
import { isJsonString, isJsonValue } from "@vibedgames/multiplayer";
import { sfx } from "../audio/sfx.ts";
import {
  BASE_H,
  BASE_W,
  BEAT,
  COLORS,
  MAX_LAG,
  MAX_STEPS,
  PACE,
  PIXEL_FONT,
  STEP,
} from "../config.ts";
import { HERO_NAMES } from "../data/animations.ts";
import type { EnemyName } from "../data/animations.ts";
import { biomePalette } from "../data/biomes.ts";
import { OMEN_KINDS } from "../data/omens.ts";
import { bossKind } from "../data/bosses.ts";
import { HEROES } from "../data/heroes.ts";
import type { HeroDef } from "../data/heroes.ts";
import { RELICS } from "../data/relics.ts";
import type { Enemy } from "../entities/enemy.ts";
import { Player } from "../entities/player.ts";
import { FALL_COLOR, fallOf } from "../render/drops.ts";
import { Orbit } from "../render/orbit.ts";
import { newRoomState } from "../state/room-state.ts";
import type { RoomState } from "../state/room-state.ts";
import { newRunState } from "../state/run-state.ts";
import type { RunState } from "../state/run-state.ts";
import { inputDriven, livePlayers, newSeatState } from "../state/seat-state.ts";
import type { SeatState } from "../state/seat-state.ts";
import { settleRun } from "../data/run-recap.ts";
import type { RunRecap } from "../data/run-recap.ts";
import { ResultsView } from "../results-view.ts";
import { SurvivalHud } from "../survival-hud.ts";
import { dust, featherPuff, gather, hitSpark, impactRing, wallSmoke } from "../sys/fx.ts";
import { attachDiag, tickDiag } from "../sys/diag.ts";
import { Director } from "../sys/director.ts";
import { Grid } from "../sys/grid.ts";
import { rand, reseed, unseed } from "../sys/rng.ts";
import { Input, NEUTRAL_INPUT } from "../sys/input.ts";
import { gameInset, touchHudBand } from "../sys/screen.ts";
import { AwayTag } from "./away-tag.ts";
import { BannerHud } from "./banner-hud.ts";
import { CameraRig } from "./camera-rig.ts";
import { CheckpointSync } from "./checkpoint-sync.ts";
import { Combat } from "./combat.ts";
import { DuelCard } from "./duel-card.ts";
import { EdgeMarkers } from "./edge-markers.ts";
import type { Mark } from "./edge-markers.ts";
import { GuestSync } from "./guest-sync.ts";
import { HostNet } from "./host-net.ts";
import { LastStand } from "./last-stand.ts";
import { OnlineFlow } from "./online-flow.ts";
import { Coach } from "./coach.ts";
import type { SceneChrome, SceneHooks } from "./scene-hooks.ts";
import { ScreenFx } from "./screen-fx.ts";
import { CALL_NIGHT, KNEEL, Siege } from "./siege.ts";
import type { HungMoon } from "../render/night-sky.ts";
import { TrailerStaging } from "./trailer-staging.ts";
import type { TrailerInputs, TrailerStageOpts } from "./trailer-staging.ts";
import { VersusFlow } from "./versus-flow.ts";
import { WorldBuilder } from "./world-builder.ts";

type FixedButton = ButtonOptions & {
  position: NonNullable<ButtonOptions["position"]>;
  radius: number;
};

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

const clusterBounds = (buttons: FixedButton[], v: Viewport) => {
  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;

  for (const b of buttons) {
    const c = b.position(v);
    left = Math.min(left, c.x - b.radius);
    top = Math.min(top, c.y - b.radius);
  }

  return { left: left - 10, top: top - 10 };
};

const SPIKES_NEAR = 96;
const SLOW = 0.32;
const DUSK = 0.9;
const HEARD = 340;
const CROWD = 210;
const DEATH_BEAT = 0.7;
const DEATH_STOP = 0.13;
const FELL_AT = 0.35;
const RESULTS_AT = 1.6;
const BOSS_HEAT = 0.55;
const READ = 0.9;
const CALM_THUMB = 0.6;
const SHRINE_NEAR = 110;
const STROLL = 90;
const STRIDE = 46;
const SCRAPE = 0.11;
const CALL_SHOWN = 2.5;
const MOONLIT = 0x8f_a2_bd;
const FALLBACK_SEED = 0xff_ff_ff;

export class GameScene extends Scene implements SceneHooks {
  private readonly director = new Director();
  private run!: RunState;
  private room!: RoomState;
  private seat!: SeatState;
  private chrome!: SceneChrome;
  private banners!: BannerHud;
  private builder!: WorldBuilder;
  private rig!: CameraRig;
  private screen!: ScreenFx;
  private edges!: EdgeMarkers;
  private coach!: Coach;
  private trailer!: TrailerStaging;
  private lastStand!: LastStand;
  private versus!: VersusFlow;
  private combat!: Combat;
  private siege!: Siege;
  private hostNet!: HostNet;
  private guest!: GuestSync;
  private checkpoint!: CheckpointSync;
  private online!: OnlineFlow;
  private controls!: Input;
  private gamepad!: PhaserGamepad;
  private hud!: SurvivalHud;
  private dark = 0;
  private orbit!: Orbit;
  private orbitT = 0;
  private scraped = 0;
  private paced = 0;
  private asked = false;
  private touch = false;
  private results: ResultsView | null = null;
  private party = "";
  private awayTag!: AwayTag;
  private trouble = false;
  private mashedAt = 0;

  private demo = false;
  private demoT = 0;
  private lastFrameAt = 0;
  private prevJump = false;
  private prevDash = false;
  private prevAtk = false;
  private prevSpecial = false;

  constructor() {
    super("game");
  }

  /**
   * True only when connected to a real party room (not the solo fallback) —
   * used by the wrapper's pause handler so it never freezes a co-op/versus
   * session another player is relying on.
   */
  isOnline() {
    return this.seat.session !== undefined && !this.seat.session.offline;
  }

  isVersus() {
    return this.seat.mode === "versus";
  }

  /** Host match state; tools/two-client.mts ends rounds through it. */
  get vs() {
    return this.run.match;
  }

  /** The party connection; tools/two-client.mts counts its players. */
  get session() {
    return this.seat.session;
  }

  create() {
    const params = new URLSearchParams(location.search);
    this.demo = params.get("demo") === "1";
    this.lastFrameAt = 0;
    this.results = null;
    this.mashedAt = 0;
    const heroName = this.heroParam(params);
    this.run = newRunState();
    this.room = newRoomState();
    this.seedRun();
    const restartRequested = this.registry.get("restartExpedition") === true;
    this.registry.set("restartExpedition", false);

    const hudBand = this.buildChrome();
    const { party, mode } = this.partyParams(params);
    this.party = party;
    this.awayTag = new AwayTag(this);
    this.attachTouchControls(hudBand, mode);

    this.controls = new Input(this, this.gamepad);
    const solo = party.length === 0 || this.demo;
    const player = this.spawnPlayer(HEROES[heroName], new Grid(), BASE_W / 2, BASE_H / 2);
    this.seat = newSeatState(heroName, mode, player);
    this.wireCollaborators(restartRequested);
    attachDiag({
      builder: this.builder,
      director: this.director,
      room: this.room,
      run: this.run,
      seat: this.seat,
    });

    if (solo) {
      const night = Number(params.get("night") ?? 1);
      this.openRun(Number.isFinite(night) ? night : 1);
    } else {
      this.online.beginConnecting(party);
    }

    if (params.has("trailer")) {
      this.chrome.fadeRect.setAlpha(1);
    }

    this.trailer.pace(1);
    this.wireSceneEvents();
  }

  /** A new map and its first calm. Solo, `?night=` opens a later one to look at; that run banks nothing. */
  openRun(night = 1) {
    this.director.begin(night);
    this.run.counts = this.director.night === 1 && !this.trailer.active;
    this.builder.build(Math.floor(rand() * FALLBACK_SEED));
    this.siege.begin(this.director.night);
    this.updateHud();
  }

  private registryString(key: string) {
    const raw: unknown = this.registry.get(key);

    return isJsonValue(raw) && isJsonString(raw) ? raw : null;
  }

  private heroParam(params: URLSearchParams) {
    const { data } = this.scene.settings;
    const dataHero = data instanceof Object && "hero" in data ? data.hero : undefined;
    const wanted = params.get("hero") ?? dataHero ?? this.registryString("hero");

    return HERO_NAMES.find((h) => h === wanted) ?? "axion";
  }

  private seedRun() {
    const { data } = this.scene.settings;
    const dataSeed = data instanceof Object && "seed" in data ? data.seed : undefined;

    if (Number.isFinite(dataSeed)) {
      reseed(Number(dataSeed));
    } else {
      unseed();
    }
  }

  private partyParams(params: URLSearchParams) {
    const party = (params.get("party") ?? this.registryString("party") ?? "").trim().toUpperCase();

    const modeStr = params.get("mode") ?? this.registryString("mode") ?? "";
    const mode: SeatState["mode"] = party.length > 0 && modeStr === "vs" ? "versus" : "coop";

    return { mode, party };
  }

  private wireCollaborators(restartRequested: boolean) {
    const { run, director, room, seat, chrome } = this;
    this.banners = new BannerHud({ hooks: this, run, scene: this });
    this.lastStand = new LastStand({ banners: this.banners, hooks: this, run, scene: this, seat });
    this.rig = new CameraRig(this.cameras.main);
    this.screen = new ScreenFx(this);
    this.edges = new EdgeMarkers(this);
    this.orbit = new Orbit(this);
    this.coach = new Coach(this, this.touch);
    this.builder = new WorldBuilder({
      banners: this.banners,
      camera: this.rig,
      director,
      room,
      run,
      scene: this,
      seat,
    });
    this.siege = new Siege({
      banners: this.banners,
      builder: this.builder,
      director,
      hooks: this,
      lastStand: this.lastStand,
      room,
      run,
      scene: this,
      screen: this.screen,
      seat,
    });
    this.combat = new Combat({
      banners: this.banners,
      chrome,
      director,
      hooks: this,
      lastStand: this.lastStand,
      siege: this.siege,
      room,
      run,
      scene: this,
      seat,
    });
    this.versus = new VersusFlow({
      banners: this.banners,
      chrome,
      combat: this.combat,
      hooks: this,
      room,
      party: this.party,
      run,
      seat,
      siege: this.siege,
      touch: this.touch,
    });
    this.checkpoint = new CheckpointSync({
      banners: this.banners,
      chrome,
      combat: this.combat,
      director,
      hooks: this,
      room,
      builder: this.builder,
      run,
      scene: this,
      seat,
      siege: this.siege,
      versus: this.versus,
    });
    this.hostNet = new HostNet({
      banners: this.banners,
      builder: this.builder,
      checkpoint: this.checkpoint,
      combat: this.combat,
      director,
      hooks: this,
      lastStand: this.lastStand,
      room,
      run,
      seat,
      versus: this.versus,
    });
    this.guest = new GuestSync({
      banners: this.banners,
      checkpoint: this.checkpoint,
      combat: this.combat,
      director,
      hooks: this,
      lastStand: this.lastStand,
      siege: this.siege,
      room,
      builder: this.builder,
      run,
      scene: this,
      seat,
      versus: this.versus,
    });
    this.online = new OnlineFlow({
      banners: this.banners,
      checkpoint: this.checkpoint,
      chrome,
      controls: this.controls,
      director,
      guest: this.guest,
      hooks: this,
      hostNet: this.hostNet,
      restartRequested,
      room,
      builder: this.builder,
      run,
      scene: this,
      seat,
      versus: this.versus,
    });
    this.trailer = new TrailerStaging({
      hud: this.hud,
      siege: this.siege,
      banners: this.banners,
      chrome,
      combat: this.combat,
      director,
      hooks: this,
      lastStand: this.lastStand,
      room,
      builder: this.builder,
      run,
      scene: this,
      seat,
    });
    this.banners.mount();
    this.builder.mount();
  }

  private wireSceneEvents() {
    sfx.unlock();
    this.input.keyboard?.once("keydown", () => {
      sfx.unlock();
    });
    this.input.once("pointerdown", () => {
      sfx.unlock();
    });

    if (this.seat.mode === "versus") {
      this.input.keyboard?.on("keydown-ESC", () => {
        if (this.versus.settled) {
          this.scene.start("select");
        }
      });
    }

    this.input.keyboard?.on("keydown-ESC", () => {
      this.results?.leave();
    });

    this.events.once(Scenes.Events.SHUTDOWN, () => {
      attachDiag(null);
      this.results?.destroy();
      this.controls.destroy();
      this.gamepad.destroy();
      this.seat.session?.destroy();
    });
  }

  private buildChrome() {
    const fadeRect = this.add
      .rectangle(0, 0, BASE_W, BASE_H, 0x05_07_0b)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(100)
      .setAlpha(0);

    const ins = gameInset(this);
    const hudBand = touchHudBand(this);

    const host = new DuelCard(this, 8 + ins.left, 7 + ins.top, 1);
    const guest = new DuelCard(this, BASE_W - 8 - ins.right, 7 + ins.top + hudBand, -1);

    this.hud = new SurvivalHud(this);

    const comboText = this.add
      .text(BASE_W - 9 - ins.right, 34 + ins.top + hudBand, "", {
        color: "#ffd15c",
        fontFamily: PIXEL_FONT,
        fontSize: "16px",
        stroke: "#05070b",
        strokeThickness: 3,
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(81)
      .setAlpha(0);

    this.chrome = { comboText, fadeRect, guest, host };

    return hudBand;
  }

  private attachTouchControls(hudBand: number, mode: SeatState["mode"]) {
    this.touch = isCoarsePointer();

    const cluster: FixedButton[] = [
      {
        id: "jump",
        label: "JUMP",
        position: (v) => ({ x: v.width - 30 - v.inset.right, y: v.height - 34 - v.inset.bottom }),
        radius: 21,
      },
      {
        id: "atk",
        label: "ATK",
        position: (v) => ({ x: v.width - 76 - v.inset.right, y: v.height - 26 - v.inset.bottom }),
        radius: 18,
      },
      {
        id: "dash",
        label: "DASH",
        position: (v) => ({ x: v.width - 34 - v.inset.right, y: v.height - 82 - v.inset.bottom }),
        radius: 15,
      },
      {
        id: "sp",
        label: "SP",
        position: (v) => ({ x: v.width - 82 - v.inset.right, y: v.height - 70 - v.inset.bottom }),
        radius: 15,
      },
    ];

    const buttons: ButtonOptions[] = [...cluster];

    if (mode === "versus") {
      buttons.push({
        id: "exit",
        label: "EXIT",
        position: (v) => ({ x: v.width / 2, y: 20 + v.inset.top }),
        radius: 15,
      });
    }

    this.gamepad = attachVirtualGamepad(this, {
      buttons,
      onButtonDown: (id) => {
        if (id !== "exit") {
          return;
        }

        if (this.versus.settled) {
          this.scene.start("select");
        } else {
          pauseGame();
        }
      },
      render: {
        blendMode: BlendModes.NORMAL,
        depth: 90,
        label: { fontFamily: PIXEL_FONT, size: 8 },
      },
      sticks: [
        {
          id: "move",
          deadZone: 8,
          knobRadius: 14,
          radius: 40,
          region: (p, v) => {
            const bounds = clusterBounds(cluster, v);

            return p.x < bounds.left || p.y < bounds.top;
          },
        },
      ],
      visible: "coarse",
    });
  }

  shake(power: number, dirX = 0, dirY = 0) {
    this.rig.shake(power, dirX, dirY);
  }

  shakeAt(x: number, y: number, power: number) {
    const { player } = this.seat;
    this.rig.shake(power * Math.max(0, 1 - Math.hypot(player.x - x, player.y - y) / HEARD));
  }

  blast(x: number, y: number, r: number, dmg: number, color: number) {
    this.combat.blast(x, y, r, dmg, color);
  }

  slain(e: Enemy, dir = 0) {
    this.combat.slain(e, dir);
  }

  spawnPlayer(hero: HeroDef, grid: Grid, x: number, y: number) {
    const mine = () => pl === this.seat.player;
    const voice = () => (mine() ? "local" : "routine");

    const kick = (power: number, dirX = 0, dirY = 0) => {
      if (mine()) {
        this.shake(power, dirX, dirY);
      }
    };

    const pl: Player = new Player(this, grid, x, y, hero, {
      onAirJump: () => {
        featherPuff(this, pl.x, pl.y, pl.color);
        sfx.leap(voice());
      },
      onDash: () => {
        kick(0.08, pl.body.facing);
        impactRing(this, pl.x, pl.y - 11, pl.color, 16);
        sfx.dash(voice());
      },
      onDive: () => {
        hitSpark(this, pl.x, pl.y - 12, pl.color, 5);
        sfx.dive(voice());
      },
      onDrop: () => {
        dust(this, pl.x, pl.y);
        sfx.perch(voice());
      },
      onHurt: () => {
        kick(0.55);
        sfx.hurt(mine() ? "essential" : "routine");
      },
      onJump: () => {
        sfx.jump(voice());
      },
      onLand: (impact) => {
        kick(Math.min(0.05 + impact * 0.0004, 0.2), 0, 1);
        dust(this, pl.x, pl.y);
        sfx.land(voice());
      },
      onPad: () => {
        kick(0.18, 0, -1);
        impactRing(this, pl.x, pl.y, this.siege.tint, 22);
        sfx.spring(voice());
      },
      onSlam: (power) => {
        kick(0.35 + power * 0.4, 0, 1.6);
        this.combat.showSlam(pl.x, pl.y, power, pl.color);
        sfx.slam(voice());
      },
      onRelease: () => {
        this.combat.onSpecialFx(pl.special, pl);
      },
      onSpecial: (kind) => {
        if (kind === "blink" || kind === "heal") {
          this.combat.onSpecialFx(kind, pl);
        } else {
          for (let i = 0; i < 8; i += 1) {
            gather(this, pl.x, pl.y - 11, pl.color, 26);
          }

          sfx.channel(voice());
        }
      },
      onSwing: (step) => {
        kick(0.04, pl.body.facing);
        this.combat.showSwing(pl, step);
        sfx.slash(pl.heft(step), voice());
      },
      onWallJump: (side) => {
        wallSmoke(this, pl.x + side * 7, pl.y - 12, side);
        kick(0.05);
      },
    });

    return pl;
  }

  private localInput() {
    if (this.seat.controlsPaused) {
      return NEUTRAL_INPUT;
    }

    if (this.seat.session) {
      return this.seat.guestIn;
    }

    return this.sampleInput();
  }

  sampleInput() {
    const input = this.demo ? this.demoInput() : this.controls.sample();

    if (input.specialPressed && this.seat.player.body.specialReadiness.kind === "cooldown") {
      sfx.refuse();
      this.hud.refuse();
    }

    this.coach.heard(input, this.seat.player.body);

    return input;
  }

  pinScale() {
    return this.trailer.pinScale;
  }

  occupied(left: number, top: number, right: number, bottom: number) {
    const { scrollX: sx, scrollY: sy } = this.cameras.main;
    const { drawn } = this.seat.player;
    const hero = { x: drawn.x - sx, y: drawn.y - sy };

    return (
      (hero.x > left && hero.x < right && hero.y > top && hero.y - 24 < bottom) ||
      this.room.grid.spikesInRect(left + sx, top + sy, right + sx, bottom + sy)
    );
  }

  inTheWay(left: number, top: number, right: number, bottom: number) {
    const near = this.seat.player.drawn.x - this.cameras.main.scrollX;

    return this.occupied(
      Math.max(left, near - SPIKES_NEAR),
      top,
      Math.min(right, near + SPIKES_NEAR),
      bottom,
    );
  }

  trailerActive() {
    return this.trailer.active;
  }

  private demoInput() {
    const cyc = this.demoT % 1.9;
    const jumpHeld = cyc < 0.24;
    const dashWin = cyc > 1.4 && cyc < 1.44;
    const atkWin = (cyc > 0.5 && cyc < 0.54) || (cyc > 0.8 && cyc < 0.84);
    const specWin = cyc > 1.7 && cyc < 1.74;
    const jp = jumpHeld && !this.prevJump;
    const dp = dashWin && !this.prevDash;
    const ap = atkWin && !this.prevAtk;
    const sp = specWin && !this.prevSpecial;
    this.prevJump = jumpHeld;
    this.prevDash = dashWin;
    this.prevAtk = atkWin;
    this.prevSpecial = specWin;

    return {
      attackPressed: ap,
      dashPressed: dp,
      down: false,
      jumpHeld,
      jumpPressed: jp,
      left: false,
      right: true,
      specialPressed: sp,
      up: false,
    };
  }

  private frameSeconds(delta: number) {
    const now = performance.now();
    const wall = this.lastFrameAt === 0 ? delta : now - this.lastFrameAt;
    this.lastFrameAt = now;
    const online = this.seat.session !== undefined && !this.seat.session.offline;

    return online ? Math.min(Math.max(wall, 0) / 1000, MAX_LAG) : Math.min(delta, 100) / 1000;
  }

  update(_t: number, delta: number) {
    const dts = this.frameSeconds(delta);
    this.banners.update(dts * 1000);
    this.demoT += dts;
    tickDiag();
    this.gamepad.update();
    this.controls.update();

    if (this.seat.session && !this.online.updateSession()) {
      return;
    }

    if (this.run.state === "connecting") {
      this.online.prepareSession();

      return;
    }

    if (this.run.state === "dead") {
      this.updateDead(dts);

      return;
    }

    if (this.seat.role === "guest") {
      this.guest.step(dts, this.lastFrameAt);
      this.present(dts);

      return;
    }

    if (this.seat.role === "host") {
      this.hostNet.syncRemotePresence();
    }

    this.bufferAuthorityInputs();
    this.run.acc = Math.min(this.run.acc + dts * this.tempo(dts), MAX_LAG);
    let steps = 0;

    while (this.run.acc >= STEP && steps < MAX_STEPS) {
      this.fixedStep(this.lastFrameAt - (this.run.acc - STEP) * 1000);
      this.run.acc -= STEP;
      steps += 1;
    }

    const alpha = Math.min(this.run.acc / STEP, 1);
    this.seat.player.render(alpha);

    if (this.seat.role === "host") {
      this.hostNet.drawGuest(this.lastFrameAt);
    } else {
      this.seat.remote?.render(alpha);
    }

    for (const e of this.room.enemies) {
      e.render(alpha);
    }

    this.room.boss?.render(alpha);
    this.siege.render();
    this.lastStand.render();
    this.updateHud();
    this.present(dts);

    if (this.seat.role === "host") {
      this.hostNet.broadcast(dts);
    }
  }

  private tellApart() {
    const { player, remote } = this.seat;
    const marked = remote !== undefined && !this.trailer.active && !this.nearestOffer();
    player.stand(marked ? "own" : "alone", false);
    remote?.stand("partner", remote.name === player.name);
    const away = this.seat.session?.otherPlayer()?.state?.away === true;
    this.awayTag.update(away && remote && this.run.state === "active" ? remote.drawn : null);
  }

  private callBack() {
    const { player, remote } = this.seat;
    const down = player.body.downed || remote?.body.downed === true;
    const trouble = down || this.run.state === "dead";

    if (trouble && !this.trouble && this.seat.controlsPaused && this.isOnline()) {
      resumeGame();
    }

    this.trouble = trouble;
  }

  private tempo(dts: number) {
    const { tempo } = this.trailer;

    if (this.run.slow <= 0 || this.isOnline()) {
      return tempo;
    }

    this.run.slow -= dts * tempo;

    return SLOW * tempo;
  }

  private bossPose() {
    if (this.seat.role === "guest") {
      const pose = this.room.guest.bossPuppet?.prev;

      return pose && pose.state !== "dead" ? pose : null;
    }

    const body = this.room.boss?.body;

    return body && !body.dead ? { hpFrac: body.hpFrac, x: body.x, y: body.y } : null;
  }

  private bossLife() {
    const hpFrac =
      this.seat.role === "guest"
        ? this.room.guest.bossPuppet?.prev?.hpFrac
        : this.room.boss?.body.hpFrac;

    return hpFrac === undefined ? null : { hpFrac };
  }

  private foes() {
    return this.seat.role === "guest"
      ? [...this.room.guest.enemyPuppets.values()].flatMap((p) =>
          p.prev && p.prev.state !== "dead" ? [p.prev] : [],
        )
      : this.room.enemies.flatMap((e) => (e.body.dead ? [] : [e.body]));
  }

  private interest() {
    const { remote, player } = this.seat;

    if (this.seat.mode === "versus") {
      return remote ? { rival: true as const, x: remote.x, y: remote.y } : null;
    }

    const boss = this.bossPose();

    if (boss) {
      return boss;
    }

    const near = this.foes().filter((f) => Math.hypot(f.x - player.x, f.y - player.y) < CROWD);

    if (near.length === 0) {
      return null;
    }

    return {
      x: near.reduce((sum, f) => sum + f.x, 0) / near.length,
      y: near.reduce((sum, f) => sum + f.y, 0) / near.length,
    };
  }

  private present(dts: number) {
    this.siege.announce();

    const { player } = this.seat;
    this.tellApart();
    this.callBack();
    this.rig.update(dts * this.trailer.tempo, player.body, player.drawn, this.interest());
    const night = this.director.phase === "night" && this.seat.mode === "coop";
    const boss = night && this.director.bossNight;
    this.setMood(night, boss);
    this.footfalls(dts * PACE);
    this.orbit.update(this.orbitTime(dts), this.orbitCount(), this.wearers());
    this.dark += ((night ? 1 : 0) - this.dark) * (1 - Math.exp(-DUSK * dts));
    const { hpFrac } = this.bossLife() ?? { hpFrac: this.director.t < 1 ? 1 : 0 };
    const elapsed = Math.min(1, this.director.t / this.director.length);
    let fallen = 0;

    if (boss) {
      fallen = 1 - hpFrac;
    } else if (night) {
      fallen = elapsed;
    } else if (this.director.night > 1) {
      fallen = Math.max(0, 1 - elapsed * 1.15);
    }

    this.builder.sky.update(
      { blood: boss || (night && this.director.omen === "blood"), dark: this.dark, fallen },
      this.cameras.main.scrollX,
      this.rig.climb,
    );
    this.builder.update(dts, this.dark);
    this.screen.update(dts, this.run.hearts, this.seat.mode === "coop");
    this.coach.update(
      dts,
      this.director.night === 1 &&
        this.seat.mode === "coop" &&
        this.hudShown() &&
        !this.seat.controlsPaused &&
        !this.banners.active,
    );

    if (this.run.state !== "dead") {
      this.markEdges(night);
    }
  }

  private setMood(night: boolean, boss: boolean) {
    if (this.run.state === "dead") {
      sfx.setMood("dead");

      return;
    }

    if (this.seat.mode === "versus") {
      sfx.setMood("night", 0.7);

      return;
    }

    if (!night) {
      sfx.setMood("calm");

      return;
    }

    const { player } = this.seat;

    const near = this.foes().filter(
      (f) => Math.hypot(f.x - player.x, f.y - player.y) < CROWD * 1.4,
    );

    const fear = this.run.hearts <= 1 ? 0.25 : 0;
    const hunted = this.rivalLife() === null ? 0 : 0.35;
    const crowd = near.length / 7 + fear + hunted;
    const life = boss ? (this.bossLife()?.hpFrac ?? 1) : 1;
    const floor = boss ? BOSS_HEAT + (1 - life) * (1 - BOSS_HEAT) : 0;
    sfx.setMood(boss ? "boss" : "night", Math.min(1, Math.max(floor, crowd)));
  }

  private orbitTime(dts: number) {
    this.orbitT += dts * PACE;

    return this.seat.role === "guest" ? this.orbitT : this.combat.moonT;
  }

  private orbitCount() {
    return this.run.state === "active" && this.seat.mode === "coop" ? this.run.mods.moons : 0;
  }

  private wearers() {
    return [this.seat.player, this.seat.remote].flatMap((pl) =>
      pl && !pl.body.dead && !pl.body.downed ? [pl.drawn] : [],
    );
  }

  private rivalLife() {
    if (this.seat.role === "guest") {
      return this.run.rivalNet;
    }

    const rival = this.room.enemies.find((e) => !e.body.dead && e.body.kind.behavior === "rival");

    return rival ? rival.body.hp / rival.body.fullHp : null;
  }

  private beacon() {
    if (this.seat.role !== "guest") {
      return this.room.beacon;
    }

    for (const p of this.room.guest.proj.values()) {
      if (p.kind === "beacon" && p.pose) {
        return { fill: p.pose.vy / 100, x: p.pose.x, y: p.pose.y };
      }
    }

    return null;
  }

  private footfalls(dts: number) {
    const { body } = this.seat.player;

    if (body.grounded && Math.abs(body.vx) > STROLL && !body.dashing) {
      this.paced += Math.abs(body.vx) * dts;
    } else {
      this.paced = STRIDE * 0.6;
    }

    if (this.paced >= STRIDE) {
      this.paced -= STRIDE;
      sfx.footstep();
    }

    this.scraped = body.wallDir !== 0 && !body.grounded && body.vy > 0 ? this.scraped + dts : 0;

    if (this.scraped >= SCRAPE) {
      this.scraped -= SCRAPE;
      sfx.scrape();
    }

    const asked = body.kneel >= KNEEL;

    if (asked && !this.asked) {
      const offer = this.nearestOffer();

      if (offer && offer.price > this.run.gold) {
        sfx.refuse();
      }
    }

    this.asked = asked;
  }

  private markEdges(night: boolean) {
    if (this.trailer.active || (this.seat.controlsPaused && !this.isOnline())) {
      this.edges.hide();

      return;
    }

    if (this.seat.mode === "versus") {
      this.edges.update(this.partnerMark());

      return;
    }

    const marks: Mark[] = this.caches();
    const boss = this.bossPose();

    if (boss) {
      marks.push({ color: 0xe8_3f_a0, goal: true, x: boss.x, y: boss.y - 20 });
    }

    const beacon = this.beacon();

    if (beacon) {
      marks.push({ color: OMEN_KINDS.vigil.color, goal: true, x: beacon.x, y: beacon.y - 14 });
    }

    if (!night) {
      const { spring } = this.builder;

      if (spring) {
        marks.push({ color: 0x34_e5_c8, goal: true, x: spring.x, y: spring.y - 14 });
      }
    }

    marks.push(...this.partnerMark());
    const { player } = this.seat;
    const far = (f: { x: number; y: number }) => Math.hypot(f.x - player.x, f.y - player.y);

    for (const f of this.foes().toSorted((a, b) => far(a) - far(b))) {
      marks.push({ color: 0xff_6b_7d, goal: false, x: f.x, y: f.y - 11 });
    }

    this.edges.update(marks);
  }

  private partnerMark() {
    const { remote } = this.seat;

    if (!remote) {
      return [];
    }

    const { x, y } = remote.drawn;
    const color = remote.body.downed ? COLORS.magenta : COLORS.partner;

    return [{ color, goal: true, x, y: y - 11 }] satisfies Mark[];
  }

  private caches() {
    if (this.seat.role === "guest") {
      return [...this.room.guest.proj.values()].flatMap((p) =>
        (p.kind === "cache" || p.kind === "mark") && p.pose
          ? [{ color: FALL_COLOR[fallOf(p.pose.vy)], goal: true, x: p.pose.x, y: p.pose.y - 8 }]
          : [],
      );
    }

    return this.room.moonfalls.map((m) => ({
      color: FALL_COLOR[m.fall],
      goal: true,
      x: m.x,
      y: m.y - 8,
    }));
  }

  private fixedStep(now: number) {
    this.hostNet.drainGuest();
    const guestMoved = this.hostNet.stepGuest(now);

    if (this.run.freeze > 0) {
      this.run.freeze -= STEP;
      this.director.tick(BEAT);

      if (guestMoved && this.seat.remote && !this.run.match) {
        this.combat.playerOffense(this.seat.remote);
      }
    } else {
      this.simStep(BEAT);
    }

    this.hostNet.drainGuest();
  }

  private updateDead(dts: number) {
    this.run.deadT += dts;

    if (this.seat.role === "host" && !this.results) {
      this.hostNet.broadcast(dts);
    }

    const pace = this.run.deadT < DEATH_BEAT ? 0.35 : 1;
    const crawl = Math.min(dts, 1 / 30) * PACE * (this.run.deadT < DEATH_STOP ? 0 : pace);

    for (const pl of livePlayers(this.seat)) {
      if (crawl > 0) {
        pl.step(crawl);
      }

      pl.render();
    }

    for (const e of this.room.enemies) {
      e.render();
    }

    this.present(dts);

    const { runRecap } = this.run;

    if (this.run.deadT <= RESULTS_AT || this.trailer.active || !runRecap) {
      return;
    }

    if (!this.results) {
      this.controls.reset();
      this.showResults(runRecap);
    } else if (this.controls.sample().jumpPressed) {
      const mashing = this.run.deadT - this.mashedAt < CALM_THUMB;
      this.mashedAt = this.run.deadT;

      if (!mashing && this.run.deadT > RESULTS_AT + READ) {
        this.results.again();
      }
    }
  }

  private bufferAuthorityInputs() {
    const scripted = this.trailer.input ? this.trailer.input() : null;
    const snap = scripted ? scripted.p1 : this.localInput();
    const remoteIn = scripted?.p2 ?? null;
    const guestRematch = this.hostNet.takeRematch();

    if (!this.run.match) {
      this.seat.player.buffer(snap);

      if (this.seat.remote && remoteIn) {
        this.seat.remote.buffer(remoteIn);
      }

      return;
    }

    if (
      this.run.match.canRematch &&
      (snap.attackPressed || guestRematch || (remoteIn?.attackPressed ?? false))
    ) {
      this.run.match.beginMatch();
      this.versus.respawn();
      this.banners.show("REMATCH — ROUND 1", 1100, "critical");
      sfx.door("local");
    }

    const { frozen } = this.run.match;
    this.seat.player.buffer(frozen ? NEUTRAL_INPUT : snap);

    if (this.seat.remote && remoteIn) {
      this.seat.remote.buffer(frozen ? NEUTRAL_INPUT : remoteIn);
    }
  }

  /** Wrapper pause gates intent, not the partner's online simulation. */
  setControlsPaused(paused: boolean) {
    if (this.seat.controlsPaused === paused) {
      return;
    }

    this.seat.controlsPaused = paused;
    this.hud.setVisible(this.hudShown());
    this.controls?.reset();

    if (this.seat.role === "guest") {
      this.guest.dropQueued();
    } else {
      this.seat.player.body.clearInput();
    }

    this.seat.guestIn = NEUTRAL_INPUT;
  }

  simStep(dt: number) {
    if (this.run.match) {
      this.versus.simStep(dt);

      return;
    }

    if (this.run.combo > 0) {
      this.run.comboT -= dt;

      if (this.run.comboT <= 0) {
        this.combat.breakCombo();
      }
    }

    for (const pl of livePlayers(this.seat)) {
      pl.body.airJumps = 1 + this.run.mods.feather;

      if (!inputDriven(this.seat, pl)) {
        pl.step(dt);
      }
    }

    this.combat.stepEnemies(dt);
    this.combat.stepBoss(dt);
    this.combat.stepArrows(dt);
    this.combat.stepShots(dt);
    this.combat.stepHazards(dt);
    this.combat.stepBolts(dt);
    this.combat.stepMoons(dt);

    for (const pl of livePlayers(this.seat)) {
      this.combat.playerOffense(pl);
    }

    this.combat.enemyOffense();
    this.lastStand.step(dt);
    this.siege.step(dt);
    this.combat.cullEnemies(dt);
  }

  private fallen() {
    for (const pl of livePlayers(this.seat)) {
      pl.body.applyEdge({ kind: "dead" });
    }

    this.shake(0.9);
    this.mourn();
  }

  /** The run is over: the world dims behind the one line that matters. */
  mourn() {
    this.banners.clear();
    this.hud.setVisible(false);
    this.edges.hide();
    this.tweens.killTweensOf(this.chrome.comboText);
    this.chrome.comboText.setAlpha(0);

    this.screen.mourn();

    for (const pl of livePlayers(this.seat)) {
      pl.fall();
    }

    if (!this.trailer.active) {
      this.tweens.add({ alpha: 0.3, delay: 1000, duration: 400, targets: this.chrome.fadeRect });
      this.time.delayedCall(FELL_AT * 1000, () => {
        this.banners.show("YOU FELL", (RESULTS_AT - FELL_AT) * 1000 - 200, "critical");
      });
    }
  }

  playerDie() {
    if (this.run.state === "dead") {
      return;
    }

    this.run.downed = null;
    this.run.downedNet = null;
    this.lastStand.destroyUi();
    this.run.hearts = 0;
    this.run.state = "dead";
    this.run.deadT = 0;
    this.fallen();
    sfx.die();

    if (this.seat.role === "host") {
      this.hostNet.broadcast(0, true);
    }

    if (this.trailer.active) {
      this.banners.show(`YOU FELL ON NIGHT ${this.director.night}`, 2600, "critical");

      return;
    }

    this.run.runRecap = settleRun(this.run, this.director.night, this.run.counts);
  }

  /** Give the run up from the pause menu: it ends here and is banked like any other. */
  forfeit() {
    if (this.run.state === "active") {
      this.run.tally.by = "";
      this.playerDie();
    }
  }

  /** The results are up or the duel is done, so Escape leaves instead of pausing. */
  get over() {
    return this.results !== null || (this.isVersus() && this.versus.settled);
  }

  /** Walk out on a run others are still in, with what it has paid so far. */
  leaveOnline() {
    if (this.isVersus() || this.run.state !== "active") {
      this.scene.start("select");

      return;
    }

    this.run.tally.by = "";
    this.run.downed = null;
    this.run.downedNet = null;
    this.lastStand.destroyUi();
    this.hud.setVisible(false);
    this.edges.hide();
    this.screen.mourn();
    this.chrome.fadeRect.setAlpha(0.3);
    this.run.state = "dead";
    this.run.deadT = 0;
    this.run.runRecap = settleRun(this.run, this.director.night, this.run.counts);
    this.showResults(this.run.runRecap);
  }

  /** Nobody else is in the run. */
  get alone() {
    return !this.seat.session?.otherPlayer();
  }

  private showResults(recap: RunRecap) {
    const online = this.isOnline();
    this.seat.session?.destroy();
    this.seat.session = undefined;
    this.banners.clear();
    this.gamepad.setVisible(false);
    this.results = new ResultsView(recap, online, {
      again: () => {
        this.registry.set("restartExpedition", online);
        this.scene.start("game", { hero: this.seat.heroName });
      },
      leave: () => {
        this.scene.start("select", { fell: true });
      },
    });
  }

  private hudShown() {
    const open = !this.seat.controlsPaused || this.isOnline();

    return open && this.run.state === "active" && !this.trailer.active;
  }

  updateHud() {
    const { body } = this.seat.player;
    const special = body.specialReadiness;
    const cooldown = body.specialCooldown;

    if (this.seat.mode === "versus") {
      this.versus.updateHud();
      this.hud.updateSpecial(this.versus.frozen() ? { kind: "busy" } : special, {
        cooldown,
        right: this.versus.onRight,
        visible: this.hudShown(),
      });

      return;
    }

    const boss = this.bossLife();
    const offer = this.nearestOffer();
    const { biome, bossNight, night, omen, phase, remaining, length, t } = this.director;

    if (!this.trailer.active) {
      this.hud.setVisible(this.hudShown());
      this.banners.setShown(
        (!this.hud.inspecting && offer === null) || this.banners.active?.kind === "critical",
      );
    }

    this.hud.update({
      behind: this.behindHud(),
      combo: this.run.combo >= 2,
      biomeName: biomePalette(biome).name,
      boss: boss ? { hpFrac: boss.hpFrac, name: bossKind(biome).name } : null,
      cooldown,
      gold: this.run.gold,
      hearts: this.run.hearts,
      maxHearts: this.run.maxHearts,
      night: {
        boss: bossNight && phase === "calm" ? bossKind(biome).name : "",
        calm: phase === "calm",
        done: bossNight && phase === "night" ? 1 : t / length,
        left: Number.isFinite(remaining) ? remaining : 0,
        night,
        omen,
      },
      offer: this.trailer.active && this.banners.active ? null : offer,
      relics: RELICS.filter((r) => this.run.ownedRelics.has(r.id)),
      score: this.run.score,
      special,
      trial: this.trial(offer !== null),
    });

    if (this.run.state !== "active") {
      this.chrome.comboText.setAlpha(0);
    } else if (this.run.combo >= 2 && !this.trailer.active) {
      this.chrome.comboText.setAlpha(this.hud.purseAlpha);
    }
  }

  private trial(offered: boolean) {
    const { phase, remaining, t } = this.director;
    const beacon = this.beacon();
    const rival = this.rivalLife();

    if (rival !== null) {
      return { color: OMEN_KINDS.hunt.color, frac: rival, name: "THE FALLEN" };
    }

    if (beacon) {
      return { color: OMEN_KINDS.vigil.color, frac: beacon.fill, name: "BEACON" };
    }

    const free = !offered && !this.banners.active;

    if (free && this.shrineUnseen()) {
      return { color: MOONLIT, frac: null, name: "SPEND SHARDS AT THE SHRINE" };
    }

    const someoneDown = livePlayers(this.seat).some((pl) => pl.body.downed);

    if (
      phase === "calm" &&
      this.director.night > 1 &&
      t > CALL_SHOWN &&
      remaining > 1 &&
      free &&
      !someoneDown
    ) {
      return {
        color: MOONLIT,
        frac: clamp01(this.seat.player.body.kneel / CALL_NIGHT),
        name: this.callWords(),
      };
    }

    return null;
  }

  private callWords() {
    const { player, remote } = this.seat;
    const hold = this.touch ? "PULL DOWN" : "HOLD S";

    if (player.body.kneel < 0) {
      return `LET GO, THEN ${hold}`;
    }

    if (!remote) {
      return `${hold}: START NIGHT EARLY`;
    }

    if (player.body.kneel >= CALL_NIGHT) {
      return "YOUR PARTNER MUST HOLD TOO";
    }

    return remote.calling || remote.body.calling
      ? `PARTNER IS READY: ${hold} TOO`
      : `BOTH ${hold}: START NIGHT EARLY`;
  }

  private shrineUnseen() {
    const { night, phase } = this.director;
    const [altar] = this.builder.altars;
    const { player } = this.seat;

    return (
      phase === "calm" &&
      night === 2 &&
      this.run.ownedRelics.size === 0 &&
      altar !== undefined &&
      Math.hypot(altar.x - player.x, altar.y - player.y) > SHRINE_NEAR &&
      this.room.merchantItems.some((item) => !item.bought && item.price <= this.run.gold)
    );
  }

  private behindHud() {
    if (this.director.phase === "calm") {
      return [];
    }

    const { scrollX, scrollY } = this.cameras.main;

    const seen = (at: { x: number; y: number }, w: number, h: number) => ({
      h,
      w,
      x: at.x - scrollX,
      y: at.y - scrollY,
    });

    const boss = this.bossPose();
    const beacon = this.beacon();

    return [
      seen(this.seat.player.drawn, 16, 26),
      ...this.foes().map((f) => seen(f, 22, 28)),
      ...(boss ? [seen(boss, 64, 64)] : []),
      ...(beacon ? [seen(beacon, 30, 44)] : []),
    ];
  }

  private nearestOffer() {
    const { player } = this.seat;
    const near = this.siege.open ? this.siege.offerBy(player.body) : null;

    return near
      ? {
          desc: near.relic.desc,
          name: near.relic.name,
          price: near.price,
          row: near.y - this.cameras.main.scrollY,
          taking: clamp01(player.body.kneel / KNEEL),
        }
      : null;
  }

  trailerStage(o: TrailerStageOpts) {
    this.trailer.stage(o);
    this.dark = o.calm === true ? 0 : 1;
  }

  trailerZoom(z: number) {
    this.trailer.zoom(z);
  }

  /** Lock the shot on a point, or null to follow the hero. */
  trailerPin(at: { x: number; y: number } | null) {
    this.rig.pin = at;
  }

  trailerSpawnEnemy(name: EnemyName, x: number, y: number, affixId?: string) {
    return this.trailer.spawnEnemy(name, x, y, affixId);
  }

  trailerRift(name: EnemyName, x: number, y: number, left: number) {
    this.trailer.rift(name, x, y, left);
  }

  trailerBolt(x: number, y: number, left?: number) {
    this.trailer.bolt(x, y, left);
  }

  trailerSummon(x: number, y: number) {
    this.trailer.summon(x, y);
  }

  trailerMoon(moon: HungMoon | null) {
    this.trailer.hang(moon);
  }

  trailerPace(tempo: number) {
    this.trailer.pace(tempo);
  }

  trailerSetInput(provider: (() => TrailerInputs) | null) {
    this.trailer.setInput(provider);
  }

  trailerTick(steps: number) {
    for (let i = 0; i < steps; i += 1) {
      this.trailer.tick(1);
      const { player } = this.seat;
      this.rig.update(STEP, player.body, player.drawn, this.interest());
    }
  }

  trailerFreeze(seconds: number) {
    this.trailer.freeze(seconds);
  }

  trailerWorld() {
    return this.trailer.world();
  }
}
