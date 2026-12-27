import {
  createSoundToggle,
  isOfflineRequested,
  notifyGameStarted,
  sealPointerEvents,
  setPauseHandlers,
  watchControlContext,
} from "@repo/embed";
import { PhysicalGamepad, attachVirtualGamepad, safeAreaInset } from "@vibedgames/gamepad/phaser";
import type { PhaserGamepad } from "@vibedgames/gamepad/phaser";
import { isPlaytestRequested } from "@vibedgames/playtest";
import { Input, Math as PhaserMath, Scale, Scene, Scenes } from "phaser";
import type Phaser from "phaser";
import { sfx } from "../audio/sfx.ts";
import { installDevHooks } from "../dev/dev-hooks.ts";
import { AttractBattle } from "../fx/attract-battle.ts";
import { HostCombat } from "../net/host-combat.ts";
import { HostDirector } from "../net/host-director.ts";
import { HostIntents, LEFT_EVENT, leftWire } from "../net/intents.ts";
import { PeerRoster } from "../net/peer-roster.ts";
import { PlayerNet } from "../net/player-net.ts";
import { emptyShared } from "../net/shared-world.ts";
import { SIM_STEP_S, SimStepper } from "../net/sim-step.ts";
import { WorldSync } from "../net/world-sync.ts";
import {
  buildControls,
  createStarfallPauseOverlay,
  ensureStyle as ensureControlsStyle,
} from "../pause-overlay.ts";
import { REDUCED_MOTION } from "../render/battle-fx.ts";
import { EnergyBarrier } from "../render/energy-barrier.ts";
import { FxPool } from "../render/fx-pool.ts";
import { Hud } from "../render/hud.ts";
import { createLayers } from "../render/layers.ts";
import type { Layers } from "../render/layers.ts";
import { SHOP_PAD_KEYS, ShopPanel } from "../render/shop-panel.ts";
import { WreckView } from "../render/wreck-view.ts";
import { ShopView } from "../render/shop-view.ts";
import { ShipView } from "../render/ship-view.ts";
import { Starfield } from "../render/starfield.ts";
import { TerrainView } from "../render/terrain-view.ts";
import { TraumaCamera } from "../render/trauma-camera.ts";
import { enemyHullPoints, shipHullPoints } from "../render/vector-shapes.ts";
import { WorldView } from "../render/world-view.ts";
import { now as simNow, pauseClock, resumeClock } from "../shared/clock.ts";
import {
  INVULNERABLE_MS,
  JOYSTICK_DEAD_ZONE,
  JOYSTICK_KNOB_RADIUS,
  JOYSTICK_RADIUS,
  NITRO_ACCEL_MULT,
  NITRO_MAX_SPEED_MULT,
  RESPAWN_ASTEROID_MIN_R,
  RESPAWN_ATTEMPTS,
  RESPAWN_CLEARANCE,
  RESPAWN_RING_MAX,
  RESPAWN_RING_MIN,
  SHIP_ACCEL,
  SHIP_BRAKE_DRAG,
  SHIP_DEAD_ZONE,
  SHIP_DRAG,
  SHIP_MAX_SPEED,
  SHIP_RADIUS,
  SHIP_THRUST_RAMP,
  OPENING_ROCK_COUNT,
  spawnOpeningAsteroid,
  WORLD_BLEED_PX,
  WORLD_H,
  WORLD_W,
  PAUSE_FIGHT_MS,
  RESPAWN_DELAY_MS,
} from "../shared/constants.ts";
import type { SharedState, Vec, PlayerNetState } from "../shared/constants.ts";
import { PLAYTEST_SURFACE, diag, installTestHooks } from "../shared/diag.ts";
import { holdTotal } from "../shared/ore.ts";
import { rand, reseed } from "../shared/rng.ts";
import { downTree, speedMult } from "../shared/upgrades.ts";
import { Link } from "../state/link.ts";
import { newPilot } from "../state/pilot.ts";
import type { Pilot } from "../state/pilot.ts";
import { BeaconClient } from "../sys/beacon-client.ts";
import { BeamSim } from "../sys/beam-sim.ts";
import { Cargo } from "../sys/cargo.ts";
import { EnemyAi } from "../sys/enemy-ai.ts";
import { Perks } from "../sys/perks.ts";
import { Pickups } from "../sys/pickups.ts";
import { publishStarfallPlaytest } from "../sys/playtest-manifest.ts";
import { senseSurroundings } from "../sys/playtest-sense.ts";
import { Progression } from "../sys/progression.ts";
import { RemoteFire } from "../sys/remote-fire.ts";
import { Rocks } from "../sys/rocks.ts";
import { Shield } from "../sys/shield.ts";
import { ShooterHits } from "../sys/shooter-hits.ts";
import { DOCK_SPEED, Shops } from "../sys/shops.ts";
import { Weapons } from "../sys/weapons.ts";
import { installTrailerStage } from "../trailer/trailer-stage.ts";

const MULTIPLAYER_HOST = import.meta.env.DEV
  ? "http://localhost:8787"
  : "https://party.vibedgames.com";

const ROOM_DEFAULT = "starfall-arena-v12";

const ROOM_PARAM = import.meta.env.DEV ? new URLSearchParams(location.search).get("room") : null;
const ROOM = ROOM_PARAM === null || ROOM_PARAM === "" ? ROOM_DEFAULT : ROOM_PARAM;

const STARFALL_MAX_PLAYERS = 32;

const MASK_PAD = WORLD_BLEED_PX + 4000;

const IS_COARSE_POINTER =
  window.matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;

const PAD_STICK_DEAD_ZONE = 0.15;
const CAMERA_REF_WIDTH = 1100;
const CAMERA_MIN_ZOOM = 0.9;

const HULL_STEP = 6;

const NO_SHOPS: readonly Vec[] = [];

const SPAWN_ROOM = 90;
const DOCK_DRAG = 5;

const SHOP_HUD_H = 40;
const RAM_RIM = [-1.2, -0.6, 0, 0.6, 1.2] as const;
const RAM_REACH = SHIP_RADIUS + 2;
const RAM_CUT = { keep: 0.98, power: 62, radius: 44 };

const TRAILER = new URLSearchParams(location.search).has("trailer");

/** Everything the DEV harness (dev/dev-hooks.ts) and the trailer stage
 *  (trailer/trailer-stage.ts) drive. Gameplay code never reads this; it is
 *  the one sanctioned way past the scene's private fields. */
export interface SceneInternals {
  world: SharedState;
  pilot: Pilot;
  link: Link;
  intents: HostIntents;
  fx: FxPool;
  hud: Hud;
  view: WorldView;
  shipView: ShipView;
  net: PlayerNet;
  beacon: BeaconClient;
  pickups: Pickups;
  shield: Shield;
  hits: ShooterHits;
  progress: Progression;
  cargo: Cargo;
  weapons: Weapons;
  remoteFire: RemoteFire;
  hostCombat: HostCombat;
  ai: EnemyAi;
  host: HostDirector;
  sync: WorldSync;
  rocks: Rocks;
  shops: Shops;
  cameras: Phaser.Cameras.Scene2D.CameraManager;
  tweens: Phaser.Tweens.TweenManager;
  forceOfflineSolo: () => void;
}

export class GameScene extends Scene {
  private readonly world = emptyShared();
  private readonly pilot = newPilot();
  private readonly link = new Link({
    inbox: (event, payload, from) => {
      this.net.handleEvent(event, payload, from);
    },
    onClaim: (key, owner) => {
      this.pickups.onClaim(key, owner);
      this.rocks.onClaim(key, owner);
    },
  });
  private readonly roster = new PeerRoster(this.link, (id, last) => {
    this.dropLeftHold(id, last);
  });
  private readonly stepper = new SimStepper();
  private lastFrameAt = Number.NaN;
  private readonly intents = new HostIntents();
  private readonly trauma = new TraumaCamera();
  private wreckView!: WreckView;
  private hud!: Hud;
  private view!: WorldView;
  private shipView!: ShipView;
  private net!: PlayerNet;
  private beacon!: BeaconClient;
  private pickups!: Pickups;
  private shield!: Shield;
  private hits!: ShooterHits;
  private progress!: Progression;
  private cargo!: Cargo;
  private sim!: BeamSim;
  private weapons!: Weapons;
  private remoteFire!: RemoteFire;
  private hostCombat!: HostCombat;
  private ai!: EnemyAi;
  private host!: HostDirector;
  private sync!: WorldSync;
  private rocks!: Rocks;
  private shops!: Shops;
  private shopView!: ShopView;
  private perks!: Perks;

  private lift = 0;

  private shopPanel!: ShopPanel;
  private terrainView!: TerrainView;
  private starfield!: Starfield;
  private barrier!: EnergyBarrier;
  private fx!: FxPool;
  private layers!: Layers;
  private pointerSeen = false;
  private fireKey: Phaser.Input.Keyboard.Key | null = null;
  private openingRocksSeeded = false;
  private gamepad!: PhaserGamepad;
  private readonly pad = new PhysicalGamepad({ stickDeadZone: PAD_STICK_DEAD_ZONE });
  private unwatchControls: (() => void) | null = null;

  private camRollDeg = 0;
  private readonly camBase = { x: 0, y: 0 };

  private startEl: HTMLElement | null = null;
  private attract: AttractBattle | null = null;

  constructor() {
    super("Game");
  }

  create() {
    installTestHooks({
      activePlay: () => {
        this.forceOfflineSolo();
      },
      restart: (seed) => {
        this.restartSolo(seed);
      },
      setPaused: (paused) => {
        if (paused) {
          this.freezeSim();
        } else {
          this.unfreezeSim();
        }
      },
    });
    this.starfield = new Starfield(this);
    this.fx = new FxPool(this);

    this.barrier?.destroy();
    this.barrier = new EnergyBarrier(this);

    const edges: readonly (readonly [number, number, number, number])[] = [
      [-MASK_PAD, -MASK_PAD, WORLD_W + MASK_PAD * 2, MASK_PAD - WORLD_BLEED_PX],
      [-MASK_PAD, WORLD_H + WORLD_BLEED_PX, WORLD_W + MASK_PAD * 2, MASK_PAD - WORLD_BLEED_PX],
      [-MASK_PAD, -WORLD_BLEED_PX, MASK_PAD - WORLD_BLEED_PX, WORLD_H + WORLD_BLEED_PX * 2],
      [
        WORLD_W + WORLD_BLEED_PX,
        -WORLD_BLEED_PX,
        MASK_PAD - WORLD_BLEED_PX,
        WORLD_H + WORLD_BLEED_PX * 2,
      ],
    ];

    for (const [x, y, w, h] of edges) {
      this.add.rectangle(x, y, w, h, 0x02_06_17).setOrigin(0).setDepth(50);
    }

    this.layers = createLayers(this);
    this.wireCollaborators();
    this.hud.bind();
    this.link.bareStage = TRAILER;
    this.link.connect({
      host: MULTIPLAYER_HOST,
      maxPlayers: STARFALL_MAX_PLAYERS,
      offline: isOfflineRequested() || isPlaytestRequested() || TRAILER,
      onUpdate: () => {
        const perfNow = performance.now();
        this.roster.ingest(perfNow);
        this.sync.ingest(perfNow);
      },
      room: ROOM,
    });
    this.sync.ensureSeeded();

    this.input.on(Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      if (!p.wasTouch) {
        this.pointerSeen = true;
      }
    });
    this.input.on(Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      if (!p.wasTouch) {
        this.pointerSeen = true;
      }

      sfx.unlock();
    });

    this.input.keyboard?.on("keydown", (e: KeyboardEvent) => {
      if (!e.repeat || e.key.startsWith("Arrow")) {
        this.shopKey(e.key);
      }
    });
    this.fireKey = this.input.keyboard?.addKey(Input.Keyboard.KeyCodes.SPACE) ?? null;

    this.gamepad = attachVirtualGamepad(this, {
      buttons: [{ id: "fire" }],
      onFirstTouch: () => {
        this.enterTouchMode();
      },
      stick: {
        deadZone: JOYSTICK_DEAD_ZONE,
        knobRadius: JOYSTICK_KNOB_RADIUS,
        radius: JOYSTICK_RADIUS,
      },
    });

    if (IS_COARSE_POINTER) {
      this.enterTouchMode();
    }

    this.buildStartScreen();

    this.attract = new AttractBattle(this, {
      enemyHull: (kind) => enemyHullPoints(kind),
      fx: this.fx,
      hullPoints: (level) => shipHullPoints(level),
      makeEnemy: (kind) => this.view.makeEnemyGfx(kind).setDepth(9),
      makeShip: (tint, level) => this.shipView.makeShipGfx(tint, downTree("gunner", level)),
    });

    const pauseOverlay = createStarfallPauseOverlay({
      get: () => sfx.muted,
      set: (next) => {
        sfx.setMuted(next);
      },
    });

    setPauseHandlers({
      onPause: () => {
        pauseOverlay.show();

        if (this.link.offline) {
          this.freezeSim();
        } else {
          this.pauseToSpectator();
        }
      },
      onResume: () => {
        pauseOverlay.hide();

        if (this.link.frozen) {
          this.unfreezeSim();
        } else {
          this.resumeFromSpectator();
        }
      },
    });

    this.scale.on(Scale.Events.RESIZE, this.onViewportChange, this);
    this.onViewportChange();
    this.centerCamera(this.world.playW / 2, this.world.playH / 2);

    this.events.once(Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Scale.Events.RESIZE, this.onViewportChange, this);
      this.gamepad.destroy();
      this.link.destroy();
    });

    installDevHooks(this.internals());

    if (PLAYTEST_SURFACE) {
      publishStarfallPlaytest();
    }
  }

  private wireCollaborators() {
    const { world, pilot, link, roster, intents, fx, layers, trauma } = this;
    this.progress = new Progression({
      clock: this.time,
      fx,
      hooks: {
        myTint: () => this.myTint(),
        popCombo: () => {
          this.hud.popCombo();
        },
        shield: () => this.shield,
      },
      pilot,
      trauma,
    });
    this.cargo = new Cargo({ intents, pilot, progress: this.progress });
    this.rocks = new Rocks({ cargo: this.cargo, fx, link, pilot, roster, trauma, world });
    this.terrainView = new TerrainView(this, this.rocks, this.cargo);
    this.ai = new EnemyAi({ rocks: this.rocks, world });
    this.hostCombat = new HostCombat({
      ai: this.ai,
      hooks: {
        onBossKilled: (now) => {
          this.host.noteBossKilled(now);
        },
      },
      world,
    });
    this.host = new HostDirector({
      ai: this.ai,
      hooks: {
        phasedUntil: () => this.shield.phasedUntil,
        prepareHost: () => this.sync.prepareHost(),
      },
      hostCombat: this.hostCombat,
      link,
      pilot,
      progress: this.progress,
      rocks: this.rocks,
      roster,
      world,
    });
    this.view = new WorldView({
      fx,
      hooks: { remoteFire: () => this.remoteFire, weapons: () => this.weapons },
      host: this.host,
      layers,
      link,
      pilot,
      rocks: this.rocks,
      scene: this,
      trauma,
      world,
    });
    this.sim = new BeamSim({
      fx,
      hooks: { phasedUntil: () => this.shield.phasedUntil },
      intents,
      link,
      pilot,
      rocks: this.rocks,
      trauma,
      view: this.view,
      world,
    });
    this.weapons = new Weapons({
      clock: this.time,
      fx,
      hooks: {
        docked: () => this.shops.dock !== null,
        hits: () => this.hits,
        isFiring: () => this.isFiring(),
        shield: () => this.shield,
      },
      intents,
      link,
      pilot,
      progress: this.progress,
      rocks: this.rocks,
      sim: this.sim,
      trauma,
      view: this.view,
      world,
    });
    this.hits = new ShooterHits({
      fx,
      intents,
      perks: () => this.perks,
      pilot,
      progress: this.progress,
      sim: this.sim,
      weapons: this.weapons,
      world,
    });
    this.perks = new Perks({ cargo: this.cargo, fx, pilot, weapons: this.weapons });
    this.remoteFire = new RemoteFire({ hits: this.hits, link, roster, sim: this.sim });
    this.shield = new Shield({
      cargo: this.cargo,
      fx,
      hits: this.hits,
      hooks: {
        myTint: () => this.myTint(),
        onRam: (now) => {
          this.perks.onRam(now);
        },
        pushMyState: (now) => {
          this.net.pushMyState(now);
        },
      },
      intents,
      layers,
      link,
      pilot,
      progress: this.progress,
      remoteFire: this.remoteFire,
      scale: this.scale,
      trauma,
      tweens: this.tweens,
      view: this.view,
      weapons: this.weapons,
      world,
    });
    this.shops = new Shops({
      pilot,
      progress: this.progress,
      rocks: this.rocks,
      shield: this.shield,
    });
    this.shopView = new ShopView(this, this.shops, this.layers.edgeLane);
    this.wreckView = new WreckView(this, this.cargo, this.world, this.layers.edgeLane);
    this.shopPanel = new ShopPanel({
      buy: (skill) => this.shops.buy(skill, simNow()),
      strip: () => this.shops.strip(simNow()),
    });
    this.shipView = new ShipView({
      fx,
      layers,
      link,
      pilot,
      remoteFire: this.remoteFire,
      scene: this,
      shield: this.shield,
      trauma,
      view: this.view,
      weapons: this.weapons,
    });
    this.pickups = new Pickups({
      cargo: this.cargo,
      fx,
      link,
      pilot,
      shield: this.shield,
      weapons: this.weapons,
      world,
    });
    this.beacon = new BeaconClient({
      fx,
      link,
      pilot,
      progress: this.progress,
      trauma,
      world,
    });
    this.hud = new Hud({
      cargo: this.cargo,
      layers,
      link,
      pilot,
      progress: this.progress,
      rocks: this.rocks,
      scale: this.scale,
      scene: this,
      shield: this.shield,
      shipView: this.shipView,
      world,
    });
    this.sync = new WorldSync({
      ai: this.ai,
      host: this.host,
      hud: this.hud,
      link,
      pickups: this.pickups,
      shield: this.shield,
      world,
    });
    this.net = new PlayerNet({
      hostCombat: this.hostCombat,
      link,
      perks: this.perks,
      pilot,
      progress: this.progress,
      remoteFire: this.remoteFire,
      rocks: this.rocks,
      roster: this.roster,
      shield: this.shield,
      sync: this.sync,
      weapons: this.weapons,
      world,
    });
  }

  private internals() {
    return {
      ai: this.ai,
      beacon: this.beacon,
      cameras: this.cameras,
      cargo: this.cargo,
      forceOfflineSolo: () => {
        this.forceOfflineSolo();
      },
      fx: this.fx,
      hits: this.hits,
      host: this.host,
      hostCombat: this.hostCombat,
      hud: this.hud,
      intents: this.intents,
      link: this.link,
      net: this.net,
      pickups: this.pickups,
      pilot: this.pilot,
      progress: this.progress,
      remoteFire: this.remoteFire,
      rocks: this.rocks,
      shield: this.shield,
      shipView: this.shipView,
      shops: this.shops,
      sync: this.sync,
      tweens: this.tweens,
      view: this.view,
      weapons: this.weapons,
      world: this.world,
    } satisfies SceneInternals;
  }

  /** Trailer director entry (?trailer=1): see trailer/trailer-stage.ts. */
  trailerStage() {
    return installTrailerStage(this.internals());
  }

  override update(time: number, delta: number) {
    const perfNow = performance.now();
    const elapsedMs = Number.isFinite(this.lastFrameAt) ? perfNow - this.lastFrameAt : 0;
    this.lastFrameAt = perfNow;
    const dt = Math.min(delta, 100) / 1000;
    this.pad.update();

    if (!this.link.started && ["a", "b", "x", "y", "start"].some((b) => this.pad.justPressed(b))) {
      this.beginPlay();
    }

    this.starfield.update(dt, time);
    this.barrier.update(time, this.world.playW, this.world.playH);
    this.sync.ensureSeeded();

    if (this.rocks.sync(simNow()) && this.link.started) {
      this.startRound(simNow());
    }

    if (!this.link.started) {
      this.attract?.update(dt, this.time.now);
    }

    if (!this.link.live) {
      this.hud.updateBattlePresentation(simNow());
      this.fx.update(dt, this.time.now);
      this.terrainView.update(simNow(), this.hull());
      this.syncScreenUi();
      this.publishDiag();

      return;
    }

    const now = simNow();
    this.roster.refresh(perfNow);

    this.ensureSpawned();
    this.tickRespawn(now);
    this.seedOpeningRocks();
    this.gamepad.setTint(this.myTint());
    this.gamepad.update();
    this.steerShip(dt);
    this.shops.tick(now);
    this.padShopping();
    this.weapons.handleShooting(delta, now);
    this.weapons.updateBeams(dt, now);
    this.weapons.tickMines(now);
    this.weapons.tickSentry(now);
    const stepped = this.stepWorld(now, perfNow, elapsedMs, dt);
    this.remoteFire.update(perfNow);

    this.hits.detectMyHits(now);

    if (!this.shops.safe) {
      this.shield.detectIncomingDamage(now, dt);
    }

    this.pickups.pickupItems(now);
    this.pickups.collectShards(now);
    this.rocks.scoop(now);
    this.cargo.tick(now);
    this.beacon.tickBeaconClient(now);
    this.shield.tickShield(now, dt);

    if (this.pilot.weaponUntil !== 0 && now >= this.pilot.weaponUntil) {
      this.progress.applyBaseLoadout(now);
    }

    this.pilot.mastery.advance(now, this.pilot.alive, this.pilot.weapon.name);

    if (this.progress.streak > 0 && now >= this.progress.comboExpiresAt) {
      this.progress.streak = 0;
      this.progress.comboTier = 1;
    }

    this.hud.tickRound(now);
    this.intents.flush(this.link, this.rocks.round);
    this.net.netSend(elapsedMs, now);
    this.rocks.share(elapsedMs, now);

    if (stepped) {
      this.stepper.drawBetween(this.world);
    }

    this.shipView.syncShips(now);
    this.view.syncAsteroids(now);
    this.view.syncUfo(now);
    this.view.syncItems();
    this.view.drawShards(now);
    this.view.syncEnemies(now);
    this.view.drawEnemyTelegraphs(now);
    this.view.drawPulls(now);
    this.view.drawBeacon(now);
    this.layers.edgeLane.clear();
    this.updateShops(now);
    this.wreckView.update(now, this.pilot.spawned && !this.link.trailer);
    this.view.drawEdgePips(now);
    this.fx.battle.beginWeapons();
    this.view.drawEnemyShots();
    this.view.drawBeams(now);
    this.view.updateSplinters(dt, now);
    this.fx.update(dt, this.time.now);
    this.hud.drawMinimap(now, this.shops.dock === null);
    this.link.trailer?.frame?.();
    this.updateCamera(dt, time);
    this.terrainView.update(now, this.hull());
    this.syncScreenUi();
    this.hud.updateBattlePresentation(now);
    this.hud.updateHud(now);
    this.stepper.restore();
    this.publishDiag();
  }

  private startRound(now: number) {
    this.hud.turnRound(now);
    this.freshShip();
    this.progress.turnRound();

    if (this.link.amHost) {
      this.host.turnRound(now);
    }

    if (this.pilot.spawned) {
      this.pilot.alive = false;
      this.pilot.respawnAt = now;
    }
  }

  private freshShip() {
    const { alive, spawned } = this.pilot;
    Object.assign(this.pilot, newPilot(), { alive, spawned });
    this.cargo.restart();
    this.shield.restart();
    this.pickups.clear();
    this.weapons.beams = [];
    this.weapons.sentry = null;
    this.weapons.dropCharge();
    this.openingRocksSeeded = false;
  }

  private shopKey(key: string) {
    if (this.shops.dock && !this.link.paused && !this.link.frozen) {
      this.shopPanel.key(key);
    }
  }

  private padShopping() {
    for (const [button, key] of SHOP_PAD_KEYS) {
      if (this.pad.justPressed(button)) {
        this.shopKey(key);
      }
    }
  }

  private updateShops(now: number) {
    const { pilot } = this;
    const inFlight = pilot.alive && pilot.spawned && !this.link.trailer;
    const hints = IS_COARSE_POINTER || this.gamepad.isTouch ? "touch" : "keys";
    this.shopView.update(this.link.started ? this.rocks.terrain.shops : NO_SHOPS, now, inFlight);
    this.shopPanel.update(
      inFlight ? this.shops : null,
      pilot.skills,
      pilot.hold,
      this.pad.connected ? "pad" : hints,
    );
  }

  private hull() {
    return { x: this.pilot.shipX, y: this.pilot.shipY } satisfies Vec;
  }

  private stepWorld(now: number, perfNow: number, elapsedMs: number, dt: number) {
    if (!this.link.amHost) {
      this.stepper.idle();
      this.sync.reconcile(now, perfNow, dt);

      return false;
    }

    const steps = this.stepper.advance(perfNow);

    for (let i = 0; i < steps; i += 1) {
      this.stepper.remember(this.world);
      this.sync.advanceWorld(SIM_STEP_S);
      this.host.hostTick(now - this.stepper.behindMs(i, steps), SIM_STEP_S);
    }

    this.host.hostShare(elapsedMs, now - this.stepper.behindMs(steps - 1, steps));

    if (this.sync.roomHasWorld()) {
      this.hud.observeBossEncounters(this.world);
    }

    return true;
  }

  private readonly onViewportChange = () => {
    this.layers.safeInset = safeAreaInset();

    if (this.link.trailer) {
      return;
    }

    const zoom = PhaserMath.Clamp(this.scale.width / CAMERA_REF_WIDTH, CAMERA_MIN_ZOOM, 1);
    this.cameras.main.setZoom(zoom);
  };

  private buildStartScreen() {
    this.startEl = document.querySelector("#start");
    this.writeStartCopy();
    this.unwatchControls?.();
    this.unwatchControls = watchControlContext(() => {
      if (!this.link.started) {
        this.writeStartCopy();
      }
    });
    this.input.keyboard?.once("keyup", () => {
      this.beginPlay();
    });

    if (this.startEl) {
      createSoundToggle(this.startEl, {
        className: "sf-sound",
        mute: {
          get: () => sfx.muted,
          set: (next) => {
            sfx.setMuted(next);
          },
        },
      });
      sealPointerEvents(this.startEl);
      this.startEl.addEventListener(
        "pointerup",
        () => {
          this.beginPlay();
        },
        { once: true },
      );
    }
  }

  private writeStartCopy() {
    const touch = IS_COARSE_POINTER || this.gamepad.isTouch;
    const controls = document.querySelector("#start-controls");
    const go = document.querySelector("#start-go");

    if (controls) {
      ensureControlsStyle();
      const card = buildControls(touch);
      controls.replaceChildren(...(card ? [card] : []));
    }

    if (go) {
      go.textContent = touch ? "tap to start" : "press any key to start";
    }

    this.startEl?.classList.add("ready");
  }

  private beginPlay() {
    if (this.link.started) {
      return;
    }

    this.link.started = true;
    sfx.unlock();

    if (this.link.offline) {
      this.world.arenaEpoch = simNow();

      if (this.rocks.round !== 0) {
        this.rocks.restart();
      }
    }

    this.unwatchControls?.();
    this.unwatchControls = null;
    notifyGameStarted();
    this.attract?.destroy();
    this.attract = null;
    this.startEl?.classList.add("hide");
    this.time.delayedCall(320, () => this.startEl?.remove());
  }

  private forceOfflineSolo() {
    this.link.goOffline();
    this.sync.ensureSeeded();
    this.beginPlay();
  }

  private restartSolo(seed: number) {
    reseed(seed);
    this.link.goOffline();
    this.sync.offlineSeeded = false;
    this.rocks.restart();
    this.sync.ensureSeeded();
    this.host.restart();
    this.progress.restart();
    this.freshShip();
    Object.assign(this.pilot, { alive: true, spawned: false });
  }

  private publishDiag() {
    diag.frame += 1;
    diag.score = this.progress.runPoints;
    diag.player.x = this.pilot.shipX;
    diag.player.y = this.pilot.shipY;
    diag.player.speed = Math.hypot(this.pilot.shipVX, this.pilot.shipVY);
    diag.entities = this.world.enemies.length + this.world.asteroids.length;
    diag.beams = this.weapons.beams.length;
    diag.ore = holdTotal(this.pilot.hold);
    this.publishNet();

    if (PLAYTEST_SURFACE) {
      this.publishSenses();
    }

    const b = this.world.beacon;
    const bnow = simNow();
    diag.beacon =
      b && bnow < b.diesAt
        ? {
            contested: b.contested,
            controllerId: b.controllerId,
            phase: bnow < b.activeAt ? "charge" : "active",
            x: b.x,
            y: b.y,
          }
        : null;
  }

  private publishNet() {
    const { myId, offline, peerStates } = this.link;

    if (offline || myId === null || myId === "") {
      diag.net = null;

      return;
    }

    const net = diag.net ?? { drawn: {}, id: myId, self: null };
    net.id = myId;
    const { pilot } = this;
    net.self = pilot.spawned && pilot.alive ? { x: pilot.shipX, y: pilot.shipY } : null;
    const drawn: Record<string, Vec> = {};

    for (const [id, st] of peerStates) {
      if (st?.present === true && st.alive) {
        drawn[id] = { x: st.x, y: st.y };
      }
    }

    net.drawn = drawn;
    diag.net = net;
  }

  private publishSenses() {
    const now = simNow();
    const { pilot } = this;
    const live = pilot.spawned && pilot.alive;
    diag.alive = live;
    diag.respawnInMs = pilot.respawnAt === 0 ? 0 : Math.max(0, Math.round(pilot.respawnAt - now));
    diag.invulnerable = now < pilot.invulnUntil;
    diag.shield = Math.round(this.shield.shieldHp + this.shield.overHp);
    diag.shieldMax = this.shield.max;
    diag.skills = [...pilot.skills];
    diag.weapon = pilot.weapon.name;
    diag.firing = this.isFiring();
    const cam = this.cameras.main;
    diag.view.w = cam.width;
    diag.view.h = cam.height;
    diag.view.zoom = cam.zoom;
    senseSurroundings(diag, { now, pilot, terrain: this.rocks.terrain, world: this.world });
  }

  private freezeSim() {
    if (this.link.frozen || !this.link.offline) {
      return;
    }

    this.link.frozen = true;
    pauseClock();
    sfx.setSuspended(true);
    this.game.loop.sleep();
  }

  private unfreezeSim() {
    if (!this.link.frozen) {
      return;
    }

    this.link.frozen = false;
    resumeClock();
    sfx.setSuspended(false);
    this.game.loop.wake();
  }

  private dropLeftHold(id: string, last: PlayerNetState) {
    if (last.alive && last.present && holdTotal(last.hold) > 0) {
      this.link.toHost(LEFT_EVENT, leftWire(id, last));
    }
  }

  private pauseToSpectator() {
    if (this.link.paused) {
      return;
    }

    const { pilot } = this;
    const now = simNow();
    this.link.paused = true;

    if (pilot.alive && pilot.spawned) {
      const fled = pilot.foughtAt !== 0 && now - pilot.foughtAt < PAUSE_FIGHT_MS;
      pilot.respawnAt = fled ? now + RESPAWN_DELAY_MS : now;
      pilot.returnTo = fled ? null : this.hull();

      if (fled) {
        this.cargo.spill(now);
        this.intents.flush(this.link, this.rocks.round);
      }
    }

    pilot.spawned = false;
    pilot.alive = false;
    this.weapons.beams = [];
    this.weapons.sentry = null;
    this.shield.impactArcs = [];
    this.progress.streak = 0;
    this.progress.comboTier = 1;

    if (this.link.started && this.link.myId !== null && this.link.myId !== "") {
      this.net.pushMyState(simNow());
    }

    sfx.setSuspended(true);
  }

  private resumeFromSpectator() {
    if (!this.link.paused) {
      return;
    }

    this.link.paused = false;
    sfx.setSuspended(false);

    if (!this.link.started) {
      return;
    }

    this.pilot.spawned = true;
    this.pilot.alive = false;
    this.pilot.respawnAt = Math.max(simNow(), this.pilot.respawnAt);
  }

  private ensureSpawned() {
    if (
      !this.link.started ||
      this.link.paused ||
      this.pilot.spawned ||
      this.link.myId === null ||
      this.link.myId === "" ||
      !this.rocks.terrain.ready
    ) {
      return;
    }

    const pos = this.pickRespawnPoint();
    this.pilot.shipX = pos.x;
    this.pilot.shipY = pos.y;
    this.pilot.spawned = true;
    this.centerCamera(pos.x, pos.y);
    this.spawnInFx(pos.x, pos.y);
    this.net.pushMyState(simNow());
  }

  private seedOpeningRocks() {
    if (this.openingRocksSeeded || !this.pilot.spawned || !this.pilot.alive) {
      return;
    }

    if (!this.link.offline && !this.link.amHost) {
      this.openingRocksSeeded = true;

      return;
    }

    const cam = this.cameras.main;
    const maxDist = PhaserMath.Clamp(Math.min(cam.width, cam.height) / 2 / cam.zoom - 60, 160, 320);
    const base = rand() * Math.PI * 2;

    for (let i = 0; i < OPENING_ROCK_COUNT; i += 1) {
      const ang = base + (i * Math.PI * 2) / OPENING_ROCK_COUNT + (rand() - 0.5) * 0.6;
      const dist = 140 + rand() * Math.max(20, maxDist - 140);

      const x = PhaserMath.Clamp(
        this.pilot.shipX + Math.cos(ang) * dist,
        40,
        this.world.playW - 40,
      );

      const y = PhaserMath.Clamp(
        this.pilot.shipY + Math.sin(ang) * dist,
        40,
        this.world.playH - 40,
      );

      if (this.rocks.terrain.openAround(x, y, 40)) {
        this.world.asteroids.push(spawnOpeningAsteroid(x, y));
      }
    }

    this.openingRocksSeeded = true;
  }

  private tickRespawn(now: number) {
    const { alive, respawnAt, spawned } = this.pilot;

    if (alive || !spawned || respawnAt === 0 || now < respawnAt) {
      return;
    }

    const pos = this.pilot.returnTo ?? this.pickRespawnPoint();
    this.pilot.returnTo = null;
    this.pilot.foughtAt = 0;
    this.pilot.shipX = pos.x;
    this.pilot.shipY = pos.y;
    this.pilot.shipVX = 0;
    this.pilot.shipVY = 0;
    this.pilot.alive = true;
    this.pilot.respawnAt = 0;
    this.pilot.invulnUntil = now + INVULNERABLE_MS;
    this.shield.shieldHp = this.shield.max;
    this.shield.overHp = 0;
    this.shield.lastDamageAt = 0;
    this.shield.regenActive = false;
    this.pilot.weaponUntil = 0;
    this.progress.applyBaseLoadout(now);
    this.pilot.kickX = 0;
    this.pilot.kickY = 0;
    this.centerCamera(pos.x, pos.y);
    this.spawnInFx(pos.x, pos.y);
    sfx.play("respawn");
    this.net.pushMyState(now);
  }

  private pickRespawnPoint() {
    const mid: Vec = { x: this.world.playW / 2, y: this.world.playH / 2 };
    let best = mid;
    let bestClearance = -1;

    for (let i = 0; i < RESPAWN_ATTEMPTS; i += 1) {
      const p =
        this.rocks.openRing(mid, RESPAWN_RING_MIN, RESPAWN_RING_MAX, SPAWN_ROOM, rand) ?? mid;

      let minD = Infinity;

      for (const e of this.world.enemies) {
        minD = Math.min(minD, Math.hypot(e.x - p.x, e.y - p.y));
      }

      for (const s of this.world.shards) {
        minD = Math.min(minD, Math.hypot(s.x - p.x, s.y - p.y));
      }

      for (const a of this.world.asteroids) {
        if (a.radius >= RESPAWN_ASTEROID_MIN_R) {
          minD = Math.min(minD, Math.hypot(a.x - p.x, a.y - p.y));
        }
      }

      if (minD >= RESPAWN_CLEARANCE) {
        return p satisfies Vec;
      }

      if (minD > bestClearance) {
        bestClearance = minD;
        best = p;
      }
    }

    return best satisfies Vec;
  }

  private spawnInFx(x: number, y: number) {
    const tint = this.myTint();
    this.fx.converge(x, y, 12, 60, 300, tint, "important");
    this.time.delayedCall(300, () => {
      this.fx.ring(x, y, 6, 30, 200, tint, 0.7, "important");
    });
  }

  private steerShip(dt: number) {
    if (!this.pilot.alive || !this.pilot.spawned) {
      return;
    }

    const nitro = this.pilot.boosts.has("nitro");
    const quick = speedMult(this.pilot.skills);
    const accel = SHIP_ACCEL * quick * (nitro ? NITRO_ACCEL_MULT : 1);
    const maxSpeed = SHIP_MAX_SPEED * quick * (nitro ? NITRO_MAX_SPEED_MULT : 1);
    let drag = SHIP_BRAKE_DRAG;
    this.pilot.thrust = 0;
    const steer = this.steerVector();

    if (steer) {
      if (steer.aim) {
        this.pilot.shipAngle = steer.angle;
      }

      this.pilot.thrust = steer.thrust;

      if (this.pilot.thrust > 0) {
        this.pilot.shipVX += Math.cos(steer.angle) * accel * this.pilot.thrust * dt;
        this.pilot.shipVY += Math.sin(steer.angle) * accel * this.pilot.thrust * dt;
      }

      drag = steer.dist > steer.deadZone ? SHIP_DRAG : SHIP_BRAKE_DRAG;
    }

    const decay = Math.exp(-drag * dt);
    this.pilot.shipVX *= decay;
    this.pilot.shipVY *= decay;
    const speed = Math.hypot(this.pilot.shipVX, this.pilot.shipVY);

    if (this.shops.dock && speed > DOCK_SPEED) {
      const ease = Math.max(DOCK_SPEED / speed, Math.exp(-DOCK_DRAG * dt));
      this.pilot.shipVX *= ease;
      this.pilot.shipVY *= ease;
    } else if (speed > maxSpeed) {
      const k = maxSpeed / speed;
      this.pilot.shipVX *= k;
      this.pilot.shipVY *= k;
    }

    this.moveHull(dt);

    if (this.pilot.shipX < 0 || this.pilot.shipX > this.world.playW) {
      this.pilot.shipX = PhaserMath.Clamp(this.pilot.shipX, 0, this.world.playW);
      this.pilot.shipVX = 0;
    }

    if (this.pilot.shipY < 0 || this.pilot.shipY > this.world.playH) {
      this.pilot.shipY = PhaserMath.Clamp(this.pilot.shipY, 0, this.world.playH);
      this.pilot.shipVY = 0;
    }
  }

  private moveHull(dt: number) {
    const { pilot } = this;
    const { terrain } = this.rocks;
    const dist = Math.hypot(pilot.shipVX, pilot.shipVY) * dt;
    const steps = Math.max(1, Math.ceil(dist / HULL_STEP));
    const body = this.hull();

    for (let i = 0; i < steps; i += 1) {
      body.x += (pilot.shipVX * dt) / steps;
      body.y += (pilot.shipVY * dt) / steps;
      this.ramRock(body);
      const n = terrain.pushOut(body, SHIP_RADIUS);
      const into = n ? pilot.shipVX * n.x + pilot.shipVY * n.y : 0;

      if (n && into < 0) {
        pilot.shipVX -= n.x * into;
        pilot.shipVY -= n.y * into;
      }
    }

    pilot.shipX = body.x;
    pilot.shipY = body.y;
  }

  private ramRock(body: Vec) {
    const { pilot } = this;

    if (!this.shield.ramsRock(pilot.thrust > 0)) {
      return;
    }

    const heading = pilot.thrust > 0 ? pilot.shipAngle : Math.atan2(pilot.shipVY, pilot.shipVX);
    const { terrain } = this.rocks;

    const blocked = RAM_RIM.some((side) => {
      const at = heading + side;
      const x = body.x + Math.cos(at) * RAM_REACH;

      return terrain.solidAt(x, body.y + Math.sin(at) * RAM_REACH);
    });

    if (!blocked) {
      return;
    }

    const x = body.x + Math.cos(heading) * SHIP_RADIUS;
    const y = body.y + Math.sin(heading) * SHIP_RADIUS;

    if (this.rocks.cut(x, y, RAM_CUT.radius, RAM_CUT.power, simNow()) > 0) {
      pilot.shipVX *= RAM_CUT.keep;
      pilot.shipVY *= RAM_CUT.keep;
    }
  }

  private steerVector() {
    const { trailer } = this.link;

    if (trailer) {
      const s = trailer.steer;

      if (!s) {
        return null;
      }

      return {
        aim: true,
        angle: s.angle,
        deadZone: SHIP_DEAD_ZONE,
        dist: s.thrust > 0 ? SHIP_DEAD_ZONE + SHIP_THRUST_RAMP * s.thrust : 0,
        thrust: s.thrust,
      };
    }

    if (this.pad.connected) {
      const stick = this.pad.getStick();

      if (!stick.inDeadZone) {
        return {
          aim: true,
          angle: stick.angle,
          deadZone: PAD_STICK_DEAD_ZONE,
          dist: stick.distance,
          thrust: stick.magnitude,
        };
      }
    }

    if (this.gamepad.isTouch) {
      const stick = this.gamepad.getStick();

      if (!stick.active) {
        return null;
      }

      return {
        aim: !stick.inDeadZone,
        angle: stick.angle,
        deadZone: JOYSTICK_DEAD_ZONE,
        dist: stick.distance,
        thrust: stick.magnitude,
      };
    }

    if (!this.pointerSeen || this.shopPanel.hovered) {
      return null;
    }

    const p = this.input.activePointer;
    const cam = this.cameras.main;
    const dx = this.camBase.x + (p.x - cam.x - cam.width / 2) / cam.zoom - this.pilot.shipX;
    const dy = this.camBase.y + (p.y - cam.y - cam.height / 2) / cam.zoom - this.pilot.shipY;
    const dist = Math.hypot(dx, dy);
    const thrust = Math.min(1, Math.max(0, (dist - SHIP_DEAD_ZONE) / SHIP_THRUST_RAMP));

    return { aim: dist > 0.001, angle: Math.atan2(dy, dx), deadZone: SHIP_DEAD_ZONE, dist, thrust };
  }

  private enterTouchMode() {
    this.writeStartCopy();
  }

  private isFiring() {
    if (this.link.trailer) {
      return this.link.trailer.fire;
    }

    if (this.shops.dock) {
      return false;
    }

    if (this.pad.connected && (this.pad.isButtonDown("rt") || this.pad.isButtonDown("a"))) {
      return true;
    }

    if (this.fireKey?.isDown === true) {
      return true;
    }

    if (!this.gamepad.isTouch) {
      return this.input.activePointer.isDown;
    }

    return (
      this.gamepad.isButtonDown("fire") ||
      (this.gamepad.getStick().active && (!this.savesFire() || this.weapons.preyAhead()))
    );
  }

  private savesFire() {
    const { skills } = this.pilot;

    return skills.has("cloak") || skills.has("charge");
  }

  private myTint() {
    const { myId } = this.link;

    return (
      (myId !== null && myId !== "" ? this.shipView.ships.get(myId)?.tint : undefined) ?? 0xff_ff_ff
    );
  }

  private updateCamera(dt: number, timeMs: number) {
    const lock = this.link.trailer?.camPos ?? null;

    if (!this.pilot.spawned && !lock) {
      return;
    }

    if (REDUCED_MOTION.matches) {
      this.pilot.kickX = 0;
      this.pilot.kickY = 0;
      this.trauma.reset();
      this.tweens.killTweensOf(this.layers.flashRect);
      this.layers.flashRect.setAlpha(0);
      this.centerCamera(
        lock ? lock.x : this.pilot.shipX,
        lock ? lock.y : this.pilot.shipY - this.shopLift(1),
      );
      this.cameras.main.setAngle(0);
      this.camRollDeg = 0;

      return;
    }

    const decay = Math.exp(-8 * dt);
    this.pilot.kickX *= decay;
    this.pilot.kickY *= decay;
    const s = this.trauma.update(dt, timeMs / 1000);
    const cx = lock ? lock.x : this.pilot.shipX + this.pilot.kickX;
    const cy = lock ? lock.y : this.pilot.shipY + this.pilot.kickY - this.shopLift(dt);
    this.camBase.x = cx;
    this.camBase.y = cy;
    this.cameras.main.centerOn(cx + s.ox, cy + s.oy);
    this.cameras.main.setAngle(s.rot);
    this.camRollDeg = s.rot;
  }

  private shopLift(dt: number) {
    const { height } = this.scale;
    const { covers } = this.shopPanel;
    const view = document.documentElement.clientHeight;
    let target = 0;

    if (covers) {
      const above = covers.top - SHOP_HUD_H;
      const below = view - covers.bottom;
      const middle = above >= below ? SHOP_HUD_H + above / 2 : covers.bottom + below / 2;
      target = ((middle / view - 0.5) * height) / this.cameras.main.zoom;
    }

    this.lift += (target - this.lift) * (1 - Math.exp(-6 * dt));

    return this.lift;
  }

  private centerCamera(x: number, y: number) {
    this.camBase.x = x;
    this.camBase.y = y;
    this.cameras.main.centerOn(x, y);
  }

  private syncScreenUi() {
    const { zoom } = this.cameras.main;
    const rot = PhaserMath.DegToRad(this.camRollDeg);
    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const x = cx - (cx * cos + cy * sin) / zoom;
    const y = cy + (cx * sin - cy * cos) / zoom;

    for (const obj of [
      this.hud.minimapRock.image,
      this.layers.minimapGfx,
      this.layers.flashRect,
      this.barrier.vignette,
    ]) {
      obj
        .setPosition(x, y)
        .setRotation(-rot)
        .setScale(1 / zoom);
    }
  }
}
