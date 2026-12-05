import { BlendModes, Scene, Scenes } from "phaser";

import { attachVirtualGamepad } from "@vibedgames/gamepad/phaser";
import type { ButtonOptions, PhaserGamepad, Viewport } from "@vibedgames/gamepad/phaser";

import { sfx, sound } from "../audio/sfx.ts";
import { BASE_H, BASE_W, MAX_LAG, MAX_STEPS, STEP } from "../config.ts";
import { HERO_NAMES } from "../data/animations.ts";
import type { EnemyName } from "../data/animations.ts";
import { biomePalette } from "../data/biomes.ts";
import { bossKind } from "../data/bosses.ts";
import { HEROES } from "../data/heroes.ts";
import type { HeroDef } from "../data/heroes.ts";
import { bankRun, loadMeta, recordBestScore } from "../data/meta.ts";
import { RELICS } from "../data/relics.ts";
import type { RunMods } from "../data/relics.ts";
import { parseRoomType } from "../data/rooms.ts";
import type { RoomType } from "../data/rooms.ts";
import { Player } from "../entities/player.ts";
import { isJsonString, isJsonValue } from "../net/json.ts";
import { ExpeditionHud } from "../expedition-hud.ts";
import type { ExpeditionOffer } from "../expedition-hud.ts";
import { newRoomState } from "../state/room-state.ts";
import type { MerchantItem, RoomState } from "../state/room-state.ts";
import { newRunState } from "../state/run-state.ts";
import type { RunState } from "../state/run-state.ts";
import { inputDriven, livePlayers, newSeatState } from "../state/seat-state.ts";
import type { SeatState } from "../state/seat-state.ts";
import { dust, wallSmoke } from "../sys/fx.ts";
import { attachDiag, tickDiag } from "../sys/diag.ts";
import { Grid } from "../sys/grid.ts";
import { reseed, unseed } from "../sys/rng.ts";
import { RunManager } from "../sys/run.ts";
import { Input, NEUTRAL_INPUT } from "../sys/input.ts";
import { gameInset, isCoarse, REDUCED_MOTION, touchHudBand } from "../sys/screen.ts";
import { mountTouchHud, unmountTouchHud } from "../touch-hud.ts";
import { BannerHud } from "./banner-hud.ts";
import { CheckpointSync } from "./checkpoint-sync.ts";
import { Combat } from "./combat.ts";
import { GuestSync } from "./guest-sync.ts";
import { HostNet } from "./host-net.ts";
import { LastStand } from "./last-stand.ts";
import { OnlineFlow } from "./online-flow.ts";
import { RoomBuilder } from "./room-builder.ts";
import { RoomProgress } from "./room-progress.ts";
import type { SceneChrome, SceneHooks } from "./scene-hooks.ts";
import { TrailerStaging } from "./trailer-staging.ts";
import type { TrailerInputs, TrailerStageOpts } from "./trailer-staging.ts";
import { VersusFlow } from "./versus-flow.ts";

type FixedButton = ButtonOptions & {
  position: NonNullable<ButtonOptions["position"]>;
  radius: number;
};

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

export class GameScene extends Scene implements SceneHooks {
  private readonly expedition = new RunManager();
  private run!: RunState;
  private room!: RoomState;
  private seat!: SeatState;
  private chrome!: SceneChrome;
  private banners!: BannerHud;
  private rooms!: RoomBuilder;
  private trailer!: TrailerStaging;
  private lastStand!: LastStand;
  private versus!: VersusFlow;
  private combat!: Combat;
  private progress!: RoomProgress;
  private hostNet!: HostNet;
  private guest!: GuestSync;
  private checkpoint!: CheckpointSync;
  private online!: OnlineFlow;
  private controls!: Input;
  private gamepad!: PhaserGamepad;
  private expeditionHud?: ExpeditionHud;
  private touch = false;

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

  /** Versus binds Escape to "leave the duel" — the wrapper pause defers to it. */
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
    const heroName = this.heroParam(params);
    this.run = newRunState();
    this.room = newRoomState();
    this.seedRun();
    const restartRequested = this.registry.get("restartExpedition") === true;
    this.registry.set("restartExpedition", false);

    const hudBand = this.buildChrome();
    const { party, mode } = this.partyParams(params);
    this.attachTouchControls(hudBand, mode);

    if (!params.has("trailer")) {
      mountTouchHud();
    }

    this.controls = new Input(this, this.gamepad);
    const def = party.length > 0 && !this.demo ? null : this.soloRoomDef(params);
    const spawn = def ? def.playerSpawn : { x: BASE_W / 2, y: BASE_H / 2 };
    const player = this.spawnPlayer(HEROES[heroName], def?.grid ?? new Grid(), spawn.x, spawn.y);
    this.seat = newSeatState(heroName, mode, player);
    this.wireCollaborators(restartRequested);
    attachDiag({ expedition: this.expedition, room: this.room, run: this.run, seat: this.seat });

    if (def) {
      this.rooms.build(def);
      this.updateHud();
    } else {
      this.online.beginConnecting(party);
    }

    if (params.has("trailer")) {
      this.chrome.fadeRect.setAlpha(1);
    }

    this.wireSceneEvents();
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
    const { run, expedition, room, seat, chrome } = this;
    this.banners = new BannerHud({ hooks: this, run, scene: this });
    this.lastStand = new LastStand({ banners: this.banners, hooks: this, run, scene: this, seat });
    this.progress = new RoomProgress({
      banners: this.banners,
      expedition,
      hooks: this,
      room,
      run,
      scene: this,
      seat,
    });
    this.rooms = new RoomBuilder({
      banners: this.banners,
      expedition,
      progress: this.progress,
      room,
      run,
      scene: this,
      seat,
    });
    this.combat = new Combat({
      banners: this.banners,
      chrome,
      expedition,
      hooks: this,
      lastStand: this.lastStand,
      progress: this.progress,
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
      run,
      scene: this,
      seat,
      touch: this.touch,
    });
    this.checkpoint = new CheckpointSync({
      banners: this.banners,
      chrome,
      combat: this.combat,
      expedition,
      hooks: this,
      room,
      rooms: this.rooms,
      run,
      scene: this,
      seat,
      versus: this.versus,
    });
    this.hostNet = new HostNet({
      banners: this.banners,
      checkpoint: this.checkpoint,
      combat: this.combat,
      expedition,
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
      expedition,
      hooks: this,
      lastStand: this.lastStand,
      progress: this.progress,
      room,
      rooms: this.rooms,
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
      expedition,
      guest: this.guest,
      hooks: this,
      hostNet: this.hostNet,
      restartRequested,
      room,
      rooms: this.rooms,
      run,
      scene: this,
      seat,
      versus: this.versus,
    });
    this.trailer = new TrailerStaging({
      banners: this.banners,
      chrome,
      combat: this.combat,
      expedition,
      hooks: this,
      lastStand: this.lastStand,
      room,
      rooms: this.rooms,
      run,
      scene: this,
      seat,
    });
    this.banners.mount();
    this.rooms.mount();
  }

  private wireSceneEvents() {
    sfx.unlock();
    this.input.keyboard?.once("keydown", () => {
      sfx.unlock();
    });
    this.input.once("pointerdown", () => {
      sfx.unlock();
    });
    this.input.keyboard?.on("keydown-M", () => {
      sound?.set(!sfx.muted);
      this.banners.show(sfx.muted ? "SOUND OFF" : "SOUND ON", 700, "status");
    });

    if (this.seat.mode === "versus") {
      this.input.keyboard?.on("keydown-ESC", () => this.scene.start("select"));
    }

    this.events.once(Scenes.Events.SHUTDOWN, () => {
      attachDiag(null);
      this.controls.destroy();
      this.gamepad.destroy();
      this.seat.session?.destroy();
      unmountTouchHud();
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

    const heartsText = this.add
      .text(8 + ins.left, 6 + ins.top, "", {
        color: "#ff4d6d",
        fontFamily: "monospace",
        fontSize: "12px",
      })
      .setScrollFactor(0)
      .setDepth(80);

    const infoText = this.add
      .text(BASE_W - 8 - ins.right, 7 + ins.top + hudBand, "", {
        color: "#8b95a1",
        fontFamily: "monospace",
        fontSize: "9px",
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(80);

    this.expeditionHud = new ExpeditionHud(this, heartsText, infoText);

    const comboText = this.add
      .text(BASE_W / 2, 30, "", { color: "#ffd15c", fontFamily: "monospace", fontSize: "14px" })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(81)
      .setAlpha(0);

    this.chrome = { comboText, fadeRect, heartsText, infoText };

    return hudBand;
  }

  private attachTouchControls(hudBand: number, mode: SeatState["mode"]) {
    this.touch = isCoarse();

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
        position: (v) => ({ x: v.width - 24 - v.inset.right, y: 44 + v.inset.top + hudBand }),
        radius: 15,
      });
    }

    this.gamepad = attachVirtualGamepad(this, {
      buttons,
      onButtonDown: (id) => {
        if (id === "exit") {
          this.scene.start("select");
        }
      },
      render: { blendMode: BlendModes.NORMAL, depth: 90 },
      stick: {
        deadZone: 8,
        knobRadius: 14,
        radius: 40,
        region: (p, v) => {
          const bounds = clusterBounds(cluster, v);

          return p.x < bounds.left || p.y < bounds.top;
        },
      },
      visible: "coarse",
    });
  }

  private soloRoomDef(params: URLSearchParams) {
    const roomParam = parseRoomType(params.get("room") ?? "");
    const def = roomParam ? this.expedition.debugEnter(roomParam) : this.expedition.begin();
    const biomeParam = Math.floor(Number(params.get("biome")));

    if (roomParam && Number.isFinite(biomeParam) && biomeParam >= 1) {
      this.expedition.biome = biomeParam;
    }

    return def;
  }

  shake(duration: number, intensity: number) {
    if (!REDUCED_MOTION.matches) {
      this.cameras.main.shake(duration, intensity);
    }
  }

  spawnPlayer(hero: HeroDef, grid: Grid, x: number, y: number) {
    const pl: Player = new Player(this, grid, x, y, hero, {
      onDash: () => {
        if (pl === this.seat.player) {
          this.shake(60, 0.0025);
        }

        sfx.dash(pl === this.seat.player ? "local" : "routine");
      },
      onHurt: () => {
        if (pl === this.seat.player) {
          this.shake(180, 0.012);
        }

        sfx.hurt(pl === this.seat.player ? "essential" : "routine");
      },
      onJump: () => {
        sfx.jump(pl === this.seat.player ? "local" : "routine");
      },
      onLand: (impact) => {
        if (pl === this.seat.player) {
          this.shake(80, Math.min(0.003 + impact * 0.00002, 0.008));
        }

        dust(this, pl.x, pl.y);
      },
      onSpecial: (kind) => {
        this.combat.onSpecialFx(kind, pl);
      },
      onSwing: () => {
        if (pl === this.seat.player) {
          this.shake(50, 0.0015);
        }

        sfx.slash(pl === this.seat.player ? "local" : "routine");
      },
      onWallJump: (side) => {
        wallSmoke(this, pl.x + side * 7, pl.y - 12, side);

        if (pl === this.seat.player) {
          this.shake(40, 0.002);
        }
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
    return this.demo ? this.demoInput() : this.controls.sample();
  }

  pinScale() {
    return this.trailer.pinScale;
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
    this.expeditionHud?.setVisible(
      !this.seat.controlsPaused && this.run.state === "active" && !this.trailer.active,
    );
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

    if (this.run.state === "transition") {
      this.updateTransition(dts);

      return;
    }

    if (this.seat.role === "guest") {
      this.guest.step(dts, this.lastFrameAt);

      return;
    }

    if (this.seat.role === "host") {
      this.hostNet.syncRemotePresence();
    }

    this.bufferAuthorityInputs();
    this.run.acc = Math.min(this.run.acc + dts, MAX_LAG);
    let steps = 0;

    while (this.run.acc >= STEP && steps < MAX_STEPS) {
      this.fixedStep(this.lastFrameAt - (this.run.acc - STEP) * 1000);
      this.run.acc -= STEP;
      steps += 1;
    }

    const alpha = Math.min(this.run.acc / STEP, 1);
    this.seat.player.render(alpha);
    this.seat.remote?.render(alpha);

    for (const e of this.room.enemies) {
      e.render(alpha);
    }

    this.room.boss?.render(alpha);
    this.lastStand.render();
    this.updateHud();

    if (this.seat.role === "host") {
      this.hostNet.broadcast(dts);
    }
  }

  private fixedStep(now: number) {
    this.hostNet.drainGuest();
    const guestMoved = this.hostNet.stepGuest(now);

    if (this.run.freeze > 0) {
      this.run.freeze -= STEP;

      if (guestMoved && this.seat.remote && !this.run.match) {
        this.combat.playerOffense(this.seat.remote);
      }
    } else {
      this.simStep(STEP);
    }

    this.hostNet.drainGuest();
  }

  private updateDead(dts: number) {
    this.run.deadT += dts;

    if (this.seat.role === "host") {
      this.hostNet.broadcast(dts);
    }

    for (const e of this.room.enemies) {
      e.render();
    }

    if (this.run.deadT > 2.4 && !this.trailer.active) {
      this.scene.start("select", { recap: this.run.runRecap });
    }
  }

  private updateTransition(dts: number) {
    this.run.transT += dts;
    const half = 0.22;
    this.chrome.fadeRect.setAlpha(
      this.run.transT < half
        ? this.run.transT / half
        : Math.max(0, 1 - (this.run.transT - half) / half),
    );

    if (!this.run.transBuilt && this.run.transT >= half && this.run.pendingOffer) {
      this.rooms.build(this.expedition.choose(this.run.pendingOffer));
      this.updateHud();
      this.run.transBuilt = true;
    }

    if (this.run.transT >= half * 2) {
      this.chrome.fadeRect.setAlpha(0);
      this.run.pendingOffer = null;
      this.run.state = "active";
    }

    this.seat.player.render();
    this.seat.remote?.render();

    for (const e of this.room.enemies) {
      e.render();
    }

    this.room.boss?.render();

    if (this.seat.role === "host") {
      this.hostNet.broadcast(dts);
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
    this.expeditionHud?.setVisible(!paused && this.run.state === "active" && !this.trailer.active);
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
      if (!inputDriven(this.seat, pl)) {
        pl.step(dt);
      }
    }

    for (const e of this.room.enemies) {
      const t = this.combat.nearestPlayer(e.body.x, e.body.y);
      e.body.step(dt, t.x, t.y);
    }

    this.combat.stepBoss(dt);
    this.combat.stepArrows(dt);
    this.combat.stepShots(dt);
    this.combat.stepHazards(dt);

    for (const pl of livePlayers(this.seat)) {
      this.combat.playerOffense(pl);
    }

    this.combat.enemyOffense();
    this.lastStand.step(dt);
    this.progress.stepFeature();
    this.progress.stepMerchant();
    this.combat.cullEnemies(dt);
    this.progress.checkClear();
    this.progress.checkDoors();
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
    this.seat.player.sprite.play(`${this.seat.heroName}:death`);
    sfx.die();

    if (this.seat.role === "host") {
      this.hostNet.broadcast(0, true);
    }

    if (this.trailer.active) {
      const would =
        Math.floor(this.run.gold / 4) + this.expedition.depth * 2 + (this.expedition.biome - 1) * 6;

      this.banners.show(`YOU FELL   SCORE ${this.run.score}   +${would} ✦`, 2600, "critical");

      return;
    }

    const earned = bankRun(loadMeta(), this.run.gold, this.expedition.depth, this.expedition.biome);
    const best = recordBestScore(this.run.score);
    this.run.runRecap = {
      bestScore: best,
      biome: this.expedition.biome,
      depth: this.expedition.depth,
      gold: this.run.gold,
      hero: this.seat.heroName,
      kind: "banked",
      score: this.run.score,
      shardsEarned: earned,
    };
    const pb = this.run.score > 0 && this.run.score >= best ? "  ★ NEW BEST" : "";
    this.banners.show(`YOU FELL   SCORE ${this.run.score}${pb}   +${earned} ✦`, 2600, "critical");
  }

  private offerKind(item: MerchantItem) {
    if (item.bought) {
      return "sold";
    }

    return this.run.gold >= item.relic.price ? "affordable" : "unaffordable";
  }

  updateHud() {
    const special = this.seat.player.body.specialReadiness;

    const visible =
      !this.seat.controlsPaused && this.run.state === "active" && !this.trailer.active;

    if (this.seat.mode === "versus") {
      this.versus.updateHud();
      this.expeditionHud?.updateSpecial(this.versus.frozen() ? { kind: "busy" } : special, visible);

      return;
    }

    const guest = this.seat.role === "guest";
    const biome = guest ? this.expedition.biome : this.expedition.biome;
    const depth = guest ? this.expedition.depth : this.expedition.depth;
    const type = guest ? this.expedition.type : this.expedition.type;

    const bossAlive = guest
      ? (this.room.guest.bossPuppet?.interp.latest?.state ?? "dead") !== "dead"
      : this.room.boss !== null && !this.room.boss.body.dead;

    const bossName = bossAlive ? bossKind(biome).name : null;

    if (!this.trailer.active) {
      this.layoutHudText(type, bossName !== null);
    }

    this.expeditionHud?.update({
      biome,
      biomeName: biomePalette(biome).name,
      bossAt: this.expedition.bossAt,
      bossName,
      depth,
      gold: this.run.gold,
      hearts: this.run.hearts,
      maxHearts: this.run.maxHearts,
      offer: type === "merchant" ? this.nearestOffer() : null,
      relics: RELICS.filter((r) => this.run.ownedRelics.has(r.id)),
      safeRoom: !this.expedition.isCombat(type),
      score: this.run.score,
      special,
      visible,
    });
  }

  private layoutHudText(type: RoomType, bossShown: boolean) {
    this.banners.text.setY(type === "merchant" ? 170 : BASE_H / 2 - 20);
    this.banners.text.setVisible(
      this.expeditionHud?.inspecting !== true || this.banners.active?.kind === "critical",
    );
    this.chrome.comboText.setY(bossShown ? 67 + gameInset(this).top : 42 + gameInset(this).top);
  }

  private nearestOffer() {
    let nearest: MerchantItem | undefined;

    for (const item of this.room.merchantItems) {
      if (
        !nearest ||
        Math.abs(item.x - this.seat.player.x) < Math.abs(nearest.x - this.seat.player.x)
      ) {
        nearest = item;
      }
    }

    if (!nearest) {
      return null satisfies ExpeditionOffer | null;
    }

    return {
      desc: nearest.relic.desc,
      kind: this.offerKind(nearest),
      name: nearest.relic.name,
      price: nearest.relic.price,
    } satisfies ExpeditionOffer | null;
  }

  trailerStage(o: TrailerStageOpts) {
    this.trailer.stage(o);
  }

  trailerZoom(z: number) {
    this.trailer.zoom(z);
  }

  trailerSpawnEnemy(name: EnemyName, x: number, y: number, affixId?: string) {
    this.trailer.spawnEnemy(name, x, y, affixId);
  }

  trailerSetInput(provider: (() => TrailerInputs) | null) {
    this.trailer.setInput(provider);
  }

  trailerTick(steps: number) {
    this.trailer.tick(steps);
  }

  trailerFreeze(seconds: number) {
    this.trailer.freeze(seconds);
  }

  trailerMods(m: Partial<RunMods>) {
    this.trailer.mods(m);
  }

  trailerBanner(text: string, ms: number) {
    this.trailer.banner(text, ms);
  }

  trailerWorld() {
    return this.trailer.world();
  }
}
