import { notifyGameStarted } from "@repo/embed";
import { FixedRate } from "@vibedgames/multiplayer";
import type {
  Interpolator,
  JsonRecord,
  JsonValue,
  MultiplayerClient,
} from "@vibedgames/multiplayer";
import type { NetDiagnostics } from "@vibedgames/playtest";
import * as THREE from "three";

import { driveAudio, idleAudio, setWorldLevel, sfx } from "../audio/sfx.ts";
import type { Input } from "../input/input.ts";
import { encodeHit, readHit } from "../net/blow.ts";
import {
  RemoteTrack,
  adoptCar,
  encodeCar,
  ghostOf,
  readPose,
  shotOf,
  swingOf,
  viewOf,
} from "../net/pose.ts";
import type { CarView, PoseReport, ShotPose, ShotRow } from "../net/pose.ts";
import { isJsonNumber, isJsonObject, isJsonString, numberOr } from "../net/wire.ts";
import { BASE, CAR_RAMPS, RAMP, rampCss, tone } from "../pixel/palette.ts";
import { PX_PER_UNIT, PixelStage } from "../pixel/stage.ts";
import type { StageView } from "../pixel/stage.ts";
import { Board, TABLE_Y } from "../render/board.ts";
import { CarMesh } from "../render/car-mesh.ts";
import { GlowGrid, SKID_SLOT } from "../render/glow-grid.ts";
import { specialHint, specialName } from "../render/hud.ts";
import type { Hud, HudRow, HudTag, TitleScreen } from "../render/hud.ts";
import { LightMap } from "../render/light-map.ts";
import {
  ARROW,
  BEAM,
  OIL_SLOT,
  CONE,
  PODIUM,
  Props,
  SPECIAL_RAMP,
  drawCube,
  drawShot,
} from "../render/props.ts";
import type { Blip } from "../render/radar.ts";
import {
  BOOST_MIN,
  BOTS,
  BOT_SEND_HZ,
  BUMPER_THROW,
  COUNTDOWN_MS,
  DAMAGE_GAIN,
  GRID_SIZE,
  MAX_SPEED,
  MAX_STEPS,
  PISTON_THROW,
  RAM_THROW,
  RESPAWN_SECONDS,
  RESULTS_MS,
  ROUND_MS,
  SAFE_SECONDS,
  SEND_HZ,
  SHRINK_MS,
  THROW_SCALE,
  STEP,
  SWEEPER_THROW,
} from "../shared/constants.ts";
import { arenaFor, edgeDistance, onBoard } from "../sim/arena.ts";
import type { Arena } from "../sim/arena.ts";
import { botInput, makeBrain, makeDirector, releaseBot } from "../sim/bot.ts";
import type { BotBrain, BotView } from "../sim/bot.ts";
import {
  attackReady,
  clash,
  gridCar,
  hitter,
  launchOf,
  makeCar,
  refund,
  stickInput,
  swingAt,
  wrapAngle,
} from "../sim/car.ts";
import type { Car, CarInput, CarMode, Hit, HitHow } from "../sim/car.ts";
import { cubesAt } from "../sim/cubes.ts";
import { deliver, makeField, moveField } from "../sim/field.ts";
import type { Field, FieldEvent } from "../sim/field.ts";
import { hazardGone, hazardThreat, pistonAt, shrinkAt } from "../sim/hazards.ts";
import { CAR_KINDS, KINDS } from "../sim/kinds.ts";
import type { CarKind } from "../sim/kinds.ts";
import { moveShot, shotLife } from "../sim/shots.ts";
import type { Shot } from "../sim/shots.ts";
import {
  GIANT_SCALE,
  GIANT_WEIGHT,
  MINE_THROW,
  ROCKET_THROW,
  SEEKER_THROW,
  SHOCK_THROW,
  STOMP_THROW,
  ZAP_RADIUS,
  specialFor,
} from "../sim/specials.ts";
import type { ModKind, SpecialKind } from "../sim/specials.ts";
import { grant, reward, stepField } from "../sim/step.ts";
import { headingQuat } from "../sim/vehicle.ts";
import { Effects } from "./effects.ts";
import type { Impact } from "./effects.ts";
import { TAPE_HZ, Tape, cutReel, reelFrame, wind } from "./replay.ts";
import type { Reel, TapeCar } from "./replay.ts";

type Who = "me" | "bot" | "human";

interface Predicted {
  id: string;
  dx: number;
  dz: number;
  reach: number;
  tau: number;
  t0: number;
  t1: number;
}

interface Racer {
  key: string;
  who: Who;
  name: string;
  css: string;
  rgb: number;
  ramp: number;
  colour: number;
  slot: number;
  mesh: CarMesh;
  track: RemoteTrack | null;
  view: CarView;
  seen: boolean;
  fresh: boolean;
  launches: number;
  rebounds: number;
  attacks: number;
  uses: number;
  mode: CarMode;
  mod: ModKind;
  special: SpecialKind | "";
  slipping: boolean;
  air: boolean;
  attackT: number;
  flash: number;
  puffT: number;
  dust: number;
  swing: number;
  x: number;
  z: number;
  predicted: Predicted | null;
  safeUntil: number;
  laidAt: number;
}

interface RoundState {
  round: number;
  startAt: number;
  phase: "play" | "results";
  nextAt: number;
}

export interface GameDiagnostics {
  phase: "title" | "countdown" | "play" | "out" | "results";
  frame: number;
  entities: number;
  score: number;
  place: number;
  complete: boolean;
  player: { x: number; y: number };
  /** Seconds left in the round. */
  timeLeft: number;
  /** Distance to the nearest edge or hole, world units: under 2 is close. */
  edge: number;
  /** 0–1: something on the board is about to hit where the car stands. */
  threat: number;
  attackReady: boolean;
  /** How far the car's own attack reaches. */
  range: number;
  boost: number;
  /** The special in hand, or "". */
  special: string;
  /** Damage on the car: the more, the further a blow throws it. */
  damage: number;
  /**
   * The nearest rival that can be hit, as the driver sees it: `ahead` of the
   * nose (negative: behind), `side` to the right (negative: left).
   */
  rival: { ahead: number; side: number; distance: number; edge: number; damage: number };
  /** The way to the nearest safe ground (a spot cars drop back in on), the same way. */
  home: { ahead: number; side: number };
  /** The nearest power cube on its pad, the same way: distance 99 if there is none. */
  cube: { ahead: number; side: number; distance: number };
  falls: number;
  knockOffs: number;
  car: string;
  net: NetDiagnostics | null;
}

const BOARD_WARM_MS = 1500;
const FRESH_START = "fresh-start";
const HIT_EVENT = "hit";
const CLASH_EVENT = "clash";
const KO_EVENT = "ko";
const PARTY = [RAMP.yellow, RAMP.pink, RAMP.cyan, RAMP.lime, RAMP.white] as const;
const MIN_ZOOM = 9;
const PITCH = (42 * Math.PI) / 180;
const EYE_DISTANCE = 200;
const NORTH = -Math.PI / 2;
const CAM_TURN = 5;
const CAM_SPIN = 4.2;
const TRAIL_EVERY = 0.03;
const CAM_LEAD = 5;
const REEL_BEAT = 0.3;
const REEL_ZOOM = 3;
const REEL_LEAN = 0.4;
const REEL_EASE = 9;
const SKIP_AFTER = 0.45;
const SHOW_SCALE = 1.7;
const LAUNCH_SURGE = 9;
const LAUNCH_PACE = 11;
const BRAKE_SURGE = 14;
const CORNER_LOAD = 18;
const CORNER_PACE = 8;
const SMOKE_EVERY = 0.5;
const SMOKE_PACE = 7;
const SIDES = [-1, 1] as const;
const SHOW_Z = 13;
const SHOW_WIDE = 200;
const SHOW_HIGH = 215;
const SHOW_MOST = 1.9;

const SHOW_CONES = [
  [-5.6, -3.4],
  [5.6, -3.4],
  [-5.6, 3.4],
  [5.6, 3.4],
] as const;

const TITLE_STATES = new Map<string, readonly [TitleScreen, "car" | "paint"]>([
  ["controls", ["controls", "car"]],
  ["garage", ["garage", "car"]],
  ["paint", ["garage", "paint"]],
  ["title", ["menu", "car"]],
]);

const TAG_LIFT = 3.9;
const GIANT_TAG_LIFT = 5.2;
const OWN_TAG_LIFT = 1;
const AWAY_MS = 2500;
const LATE_FALL_MS = 1200;
const FALL_GAP = 2;
const SHOVE_GAP = 1;
const LAID_GAP = 2.5;
const LAID_REACH = 9;
const SAFE_SLACK = 0.4;
const LAST_MS = 5000;

const REACH_GUESS = {
  bumper: BUMPER_THROW,
  dash: KINDS.dart.throw,
  land: 2.6,
  magnet: 5,
  mine: MINE_THROW,
  oil: 0,
  piston: PISTON_THROW,
  punch: KINDS.bumper.throw,
  ram: RAM_THROW,
  rocket: ROCKET_THROW,
  scoop: KINDS.scoop.throw,
  seeker: SEEKER_THROW,
  shock: SHOCK_THROW,
  shot: KINDS.popper.throw,
  slam: KINDS.brick.throw,
  spin: KINDS.twister.throw,
  stomp: STOMP_THROW,
  sweeper: SWEEPER_THROW,
  zap: 0.5,
} as const satisfies Record<HitHow, number>;

const FIXED = new Set<HitHow>(["land", "magnet", "zap"]);

const TEST_SKIPS = new Map([
  ["active-play", 0],
  ["cubes", 9500],
  ["finale", ROUND_MS - 6000],
  ["shrink", ROUND_MS - SHRINK_MS - 1500],
]);

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const isBotKey = (key: string) => /^b\d$/u.test(key);
const botKey = (index: number) => `b${index}`;
const cubeKey = (round: number, id: number) => `cube:${round}:${id}`;
const rampOf = (colour: number) => CAR_RAMPS[colour % CAR_RAMPS.length] ?? CAR_RAMPS[0];
const round1 = (v: number) => Math.round(v * 10) / 10;

const botKind = (index: number, round: number) =>
  CAR_KINDS[(index + Math.max(0, round)) % CAR_KINDS.length] ?? "bumper";

const reachOf = (kind: CarKind) => {
  const { attack } = KINDS[kind];

  if (attack === "shot") {
    return 16;
  }

  if (attack === "dash") {
    return 7;
  }

  return attack === "punch" ? 4.6 : 3.4;
};

const phaseOf = (playing: boolean, ms: number, mode: CarMode) => {
  if (!playing) {
    return "results";
  }

  if (ms < 0) {
    return "countdown";
  }

  return mode === "drive" ? "play" : "out";
};

const netText = (status: string, humans: number) => {
  if (status === "offline") {
    return "SOLO";
  }

  return status === "connected" ? `ONLINE ${humans}` : "...";
};

const countText = (seconds: number) => {
  if (seconds < 0) {
    return String(Math.min(3, Math.ceil(-seconds)));
  }

  if (seconds < 0.8) {
    return "GO";
  }

  return "";
};

const throwOf = (view: CarView, hit: Hit) => {
  if (FIXED.has(hit.how)) {
    return hit.reach;
  }

  const weight = KINDS[view.kind].weight * (view.mod === "giant" ? GIANT_WEIGHT : 1);

  return launchOf(hit.reach, view.damage, weight);
};

/* oxlint-disable no-bitwise, unicorn/prefer-code-point -- FNV-1a is defined over
   UTF-16 code units and 32-bit wraparound; every peer must derive the same tag. */
const tagFor = (id: string) => {
  let h = 2_166_136_261;

  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16_777_619);
  }

  return ((h >>> 0) % 1296).toString(36).toUpperCase().padStart(2, "0");
};
/* oxlint-enable no-bitwise, unicorn/prefer-code-point */

const readRound: (shared: JsonRecord) => RoundState | null = (shared) => {
  const { nextAt, phase, round, startAt } = shared;

  if (!isJsonNumber(round) || !isJsonNumber(startAt)) {
    return null;
  }

  return {
    nextAt: isJsonNumber(nextAt) ? nextAt : 0,
    phase: phase === "results" ? "results" : "play",
    round,
    startAt,
  };
};

export class GameScene {
  private readonly client: MultiplayerClient;
  private readonly input: Input;
  private readonly hud: Hud;
  private readonly stage: PixelStage;
  private readonly lights = new LightMap();
  private readonly glow = new GlowGrid();
  private arena: Arena = arenaFor(0);
  private board: Board;
  private readonly boards = new Map<string, Board>();
  private readonly props: Props;
  private readonly fx: Effects;
  private readonly field: Field;
  private readonly brains = new Map<string, BotBrain>();
  private director = makeDirector();
  private readonly racers = new Map<string, Racer>();
  private readonly slots = new Map<string, number>();
  private readonly sendClock = new FixedRate(SEND_HZ);
  private readonly botSend = new FixedRate(BOT_SEND_HZ);
  private readonly inputs = new Map<string, CarInput>();
  private readonly pending = new Map<number, { key: string; at: number }>();
  private readonly foretold = new Set<string>();
  private readonly shoved = new Map<string, number>();
  private readonly fellAt = new Map<string, number>();
  private readonly heard = new Map<string, PoseReport>();
  private readonly seekers = new Map<string, Interpolator<ShotPose>>();
  private readonly landed = new Set<number>();
  private readonly shown = new Map<number, { x: number; z: number }>();
  private readonly botColours: number[] = [];
  private readonly worn = new Map<string, number>();
  private wearing = 0;
  private readonly tags: HudTag[] = [];
  private readonly blips: Blip[] = [];
  private readonly showcars = new Map<CarKind, CarMesh>();
  private showSize = 1;
  private readonly aim = new THREE.Vector3();
  private readonly view: StageView = {
    eye: new THREE.Vector3(),
    target: new THREE.Vector3(0, 0, 1),
    zoom: PX_PER_UNIT,
  };

  private state: RoundState = { nextAt: 0, phase: "play", round: 0, startAt: 0 };
  private me: Car | null = null;
  private kind: CarKind = "bumper";
  private colour = 0;
  private started = false;
  private firstRound = 0;
  private paused = false;
  private pausedAt = 0;
  private lastNow = 0;
  private clock = 0;
  private frame = 0;
  private readonly floorAt = (x: number, z: number) => onBoard(this.arena, x, z, this.dropped);
  private acc = 0;
  private sentAt = 0;
  private yaw = NORTH;
  private attackQueued = false;
  private specialQueued = false;
  private wasHost = false;
  private lastCount = "";
  private roundTitle = "";
  private lastTick = 0;
  private warned = false;
  private taught = false;
  private trailT = 0;
  private dropped = false;
  private wasReady = true;
  private wasBoosting = false;
  private resultsShown = false;
  private knockOffs = 0;
  private myPlace = 1;
  private readonly tape = new Tape();
  private readonly cubeIds: number[] = [];
  private reel: Reel | null = null;
  private reelDue = -1;
  private reelT = 0;
  private reelCut = false;
  private hitAt = -1;
  private edgeAt = -1;
  private skipped = false;

  constructor(
    client: MultiplayerClient,
    input: Input,
    hud: Hud,
    renderer: THREE.WebGLRenderer,
    shadows: number,
  ) {
    this.client = client;
    this.input = input;
    this.hud = hud;
    this.stage = new PixelStage(renderer, shadows, this.lights.bytes);
    this.board = this.boardFor(this.arena);
    this.props = new Props(this.arena);
    this.fx = new Effects(this.stage, hud, this.lights, this.props);
    this.field = makeField(this.arena);
    this.stage.setWorld(this.board.solids);
    this.stage.setBoard(this.board.map);
    this.stage.setSlotRamp(OIL_SLOT, RAMP.purple);
    hud.onSkip(() => {
      this.skipped = true;
    });
  }

  /** Whether the player is off the title and on the board. */
  get playing() {
    return this.started;
  }

  resize(width: number, height: number) {
    this.stage.resize(width, height);
    this.hud.fit(this.stage.unit, width, height);
  }

  render() {
    this.stage.render(this.view);
    this.tagCars();
  }

  /** The car the player will drive, and which of the car colours it wears. */
  setLoadout(kind: CarKind, colour: number) {
    this.kind = kind;
    this.colour = ((colour % CAR_RAMPS.length) + CAR_RAMPS.length) % CAR_RAMPS.length;
    this.wearing = this.colour;
    this.hud.setTint(rampCss(rampOf(this.colour), BASE + 1));
  }

  /** Off the title and onto the board. */
  start() {
    if (this.started) {
      return;
    }

    this.started = true;
    const others = [...this.racers.values()].some((racer) => racer.who === "human");
    this.firstRound = this.state.round - (others ? 1 : 0);
    this.hud.showTitle(false);
    this.hud.showHud(true);
    setWorldLevel(1);
    notifyGameStarted();
    const car = makeCar(this.myKey(), false, this.kind);
    car.modeT = RESPAWN_SECONDS;
    this.me = car;
    this.field.cars.set(car.key, car);
    this.yaw = NORTH;
    this.client.sendToHost(FRESH_START, null);
  }

  /** Back to the title to pick another car. The room plays on without this one. */
  leave() {
    const { me } = this;

    if (!this.started || !me) {
      return;
    }

    this.started = false;
    this.me = null;
    this.field.cars.delete(me.key);
    this.racers.delete(me.key);
    this.client.updateMyState({ t: 0 });
    this.resultsShown = false;
    this.hud.showResults(false);
    this.hud.showHud(false);
    this.hud.showTitle(true);
    this.hud.setTags([]);
    this.input.clear();
    setWorldLevel(0.25);
    idleAudio();
  }

  /** Room events. The host's own intents loop back here too. */
  onRoomEvent(event: string, payload: JsonValue, from: string) {
    if (event === HIT_EVENT) {
      this.onHit(payload, from);
    } else if (event === CLASH_EVENT) {
      this.onClash(payload);
    } else if (event === KO_EVENT) {
      this.onKo(payload);
    } else if (event === FRESH_START && this.client.isHost) {
      const asker = from === this.client.playerId ? this.myKey() : from;

      const others = [...this.racers.values()].some(
        (racer) => racer.who !== "bot" && racer.key !== asker,
      );

      if (!others) {
        this.newRound(this.state.round + 1);
      }
    }
  }

  /** Offline a pause freezes the round; online the room runs on and the car sits still. */
  setPaused(paused: boolean) {
    if (paused === this.paused) {
      return;
    }

    this.paused = paused;
    const solo = this.client.connectionStatus === "offline";

    if (paused) {
      this.pausedAt = this.client.serverNow();
      this.input.clear();
      this.attackQueued = false;
      this.specialQueued = false;
      idleAudio();
    } else if (solo) {
      const held = this.client.serverNow() - this.pausedAt;
      this.lastNow = this.client.serverNow();
      this.client.updateSharedState({
        nextAt: this.state.nextAt > 0 ? this.state.nextAt + held : 0,
        startAt: this.state.startAt + held,
      });
    }
  }

  /** Playtest hook: a new round, now. */
  restart() {
    if (this.client.isHost) {
      this.newRound(this.state.round + 1);
    }
  }

  private showTitleScreen(screen: TitleScreen, tab: "car" | "paint") {
    if (!this.started) {
      this.hud.openScreen(screen, tab);
    }

    return !this.started;
  }

  /** Playtest hook: jump to a named moment of a round, or hand the car a special. */
  setTestState(name: string) {
    const screen = TITLE_STATES.get(name);

    if (screen) {
      return this.showTitleScreen(screen[0], screen[1]);
    }

    if (name === "sun" || name === "sun-off") {
      this.stage.setSun(name === "sun");

      return true;
    }

    if (name === "next-map") {
      this.restart();

      return this.client.isHost;
    }

    if (name === "hurt" && this.me) {
      this.me.damage = 87;

      return true;
    }

    const struck = this.racers.get(this.myKey());

    if (name === "bonk" && struck) {
      this.impact(struck, "punch", "", 9, Math.cos(struck.view.a + 2), Math.sin(struck.view.a + 2));

      return true;
    }

    if (name === "replay") {
      return this.knockMeOff();
    }

    const special = name.startsWith("special-") ? name.slice(8) : "";

    if (Object.hasOwn(SPECIAL_RAMP, special) && this.me) {
      Object.assign(this.me, { special });

      return true;
    }

    const skip = TEST_SKIPS.get(name) ?? null;

    if (skip === null && name !== "results") {
      return false;
    }

    this.start();

    if (this.client.isHost) {
      const now = this.client.serverNow();
      this.client.updateSharedState({
        startAt: Math.round(now - (skip ?? ROUND_MS - 100)),
      });
    }

    return true;
  }

  private knockMeOff() {
    const { field, me } = this;

    if (me?.mode !== "drive") {
      return false;
    }

    const far = Math.hypot(me.x, me.z) || 1;
    const foe = [...field.cars.values()].find((car) => car !== me && car.mode === "drive");
    deliver(field, me, {
      by: foe?.key ?? "",
      damage: 20,
      dx: me.x / far,
      dz: me.z / far,
      how: "punch",
      id: `test:${this.frame}`,
      lift: 1,
      reach: 70,
      stun: 0,
    });

    for (const event of field.events) {
      this.onFieldEvent(event);
    }

    field.events.length = 0;

    return true;
  }

  update(dt: number) {
    const solo = this.client.connectionStatus === "offline";

    if (this.paused && solo) {
      return;
    }

    this.clock += dt;
    this.frame += 1;
    this.input.update();
    this.hud.tick();

    if (!this.started) {
      const pick = this.input.pick();
      this.hud.nudge(pick.across, pick.down);

      if (this.input.anyStart()) {
        this.hud.press();
      }
    }

    const now = this.client.serverNow();
    this.rekey();
    this.wake(now);
    this.syncRoom(now);
    const known = this.state.round > 0;
    const seconds = known ? (now - this.state.startAt) / 1000 : -COUNTDOWN_MS / 1000;
    this.gather(dt, now);
    this.direct();

    if (this.hosting()) {
      this.staffBots(seconds, now);
    }

    if (known) {
      this.simulate(dt, seconds);
    }

    this.settleClaims(seconds);
    this.publish(now);

    if (this.hosting()) {
      this.hostTick(now);
    }

    this.present(dt, seconds);
    this.updateHud(now, seconds);
  }

  writeDiagnostics(out: GameDiagnostics) {
    const { me } = this;
    const now = this.client.serverNow();
    const ms = now - this.state.startAt;
    const playing = this.state.phase === "play";
    out.frame = this.frame;
    out.entities = this.racers.size;
    out.complete = this.started && !playing;
    out.timeLeft = Math.max(0, Math.round((ROUND_MS - ms) / 100) / 10);
    out.score = this.scoreOf(this.myKey());
    out.place = this.myPlace;
    out.knockOffs = this.knockOffs;
    out.car = this.kind;
    out.net = this.netDiagnostics();

    if (!this.started || !me) {
      out.phase = "title";

      return;
    }

    out.phase = phaseOf(playing, ms, me.mode);
    const spot = this.stage.project(me.x, 0, me.z);
    out.player.x = Math.round(spot.x);
    out.player.y = Math.round(spot.y);
    const shrink = shrinkAt(ms);
    const late = shrink.late || shrink.warn;
    out.edge = round1(edgeDistance(this.arena, me.x, me.z, late));
    out.threat = round1(hazardThreat(this.arena, ms / 1000, me.x, me.z, shrink.late));
    out.attackReady = me.cooldown <= 0 && me.mode === "drive";
    out.range = reachOf(me.kind);
    out.boost = round1(me.meter);
    out.special = me.special;
    out.damage = Math.round(me.damage);
    out.falls = me.falls;
    const cos = Math.cos(me.a);
    const sin = Math.sin(me.a);

    const seen = (x: number, z: number) => ({
      ahead: round1((x - me.x) * cos + (z - me.z) * sin),
      side: round1(-(x - me.x) * sin + (z - me.z) * cos),
    });

    let near = Number.POSITIVE_INFINITY;

    for (const spawn of this.arena.def.spawns) {
      const gap = Math.hypot(spawn.x - me.x, spawn.z - me.z);

      if (gap < near) {
        near = gap;
        Object.assign(out.home, seen(spawn.x, spawn.z));
      }
    }

    let best = Number.POSITIVE_INFINITY;
    out.rival.distance = 99;

    for (const racer of this.racers.values()) {
      const gap = Math.hypot(racer.view.x - me.x, racer.view.z - me.z);

      if (racer.who !== "me" && racer.view.mode === "drive" && !racer.view.safe && gap < best) {
        best = gap;
        Object.assign(out.rival, seen(racer.view.x, racer.view.z), {
          damage: Math.round(racer.view.damage),
          distance: round1(gap),
          edge: round1(edgeDistance(this.arena, racer.view.x, racer.view.z, late)),
        });
      }
    }

    out.cube.distance = 99;

    for (const cube of this.shown.values()) {
      const gap = Math.hypot(cube.x - me.x, cube.z - me.z);

      if (gap < out.cube.distance) {
        Object.assign(out.cube, seen(cube.x, cube.z), { distance: round1(gap) });
      }
    }
  }

  private netDiagnostics() {
    const id = this.client.playerId;

    if (id === null) {
      return null;
    }

    const drawn: NetDiagnostics["drawn"] = {};
    let self: NetDiagnostics["self"] = null;

    for (const racer of this.racers.values()) {
      if (racer.seen && racer.view.mode !== "out") {
        const pose = { x: racer.x, y: racer.view.y, z: racer.z };

        if (racer.who === "me") {
          self = pose;
        } else if (racer.who === "human") {
          drawn[racer.key] = pose;
        }
      }
    }

    const net: NetDiagnostics = { drawn, id, self };

    return net;
  }

  private myKey() {
    return this.client.playerId ?? "me";
  }

  private rekey() {
    const { me } = this;
    const key = this.myKey();

    if (me && me.key !== key) {
      this.field.cars.delete(me.key);
      this.racers.delete(me.key);
      me.key = key;
      me.falls = 0;
      this.field.cars.set(key, me);
    }
  }

  private hosting() {
    const { client } = this;

    return client.isHost && (client.connectionStatus === "offline" || client.serverClock.synced);
  }

  private wake(now: number) {
    const { me } = this;

    if (me && this.lastNow > 0 && now - this.lastNow > AWAY_MS) {
      Object.assign(me, {
        lockAny: 0,
        stagger: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        warp: true,
      } satisfies Partial<Car>);
    }

    this.lastNow = now;
  }

  private humans(now: number) {
    const { client } = this;
    const ids: string[] = [];

    for (const player of Object.values(client.players)) {
      if (player.id === client.playerId) {
        if (this.started) {
          ids.push(player.id);
        }
      } else if (player.connected !== false) {
        const report = readPose(player.state);

        if (report && now - report.t < AWAY_MS) {
          ids.push(player.id);
        }
      }
    }

    return ids.toSorted();
  }

  private mySlot() {
    const ids = this.humans(this.client.serverNow());

    return Math.max(0, ids.indexOf(this.client.playerId ?? "")) % GRID_SIZE;
  }

  private scoreOf(key: string) {
    const { scores } = this.client.sharedState;

    return isJsonObject(scores) ? numberOr(scores[key], 0) : 0;
  }

  private newRound(round: number) {
    this.client.clearClaims("cube:");
    this.client.updateSharedState({
      counted: {},
      nextAt: 0,
      phase: "play",
      round,
      scores: {},
      startAt: Math.round(this.client.serverNow() + COUNTDOWN_MS),
    });
    this.syncRoom(this.client.serverNow());
  }

  private syncRoom(now: number) {
    const { client } = this;
    const next = readRound(client.sharedState);

    if (!next) {
      if (this.hosting()) {
        this.newRound(1);
      }

      return;
    }

    if (next.round !== this.state.round) {
      this.applyRound(next);
    }

    this.state = next;

    if (client.isHost && !this.wasHost && now > 0) {
      this.adoptBots();
    } else if (!client.isHost && this.wasHost) {
      this.dropBots();
    }

    this.wasHost = client.isHost;
  }

  private boardFor(arena: Arena) {
    let board = this.boards.get(arena.def.id);

    if (!board) {
      board = new Board(arena);
      this.boards.set(arena.def.id, board);
    }

    return board;
  }

  private useArena(round: number) {
    const next = arenaFor(Math.max(0, round - 1));

    if (next.def.id === this.arena.def.id) {
      return;
    }

    this.arena = next;
    this.board = this.boardFor(next);
    this.props.reset(next);
    moveField(this.field, next);
    this.stage.setWorld(this.board.solids);
    this.stage.setBoard(this.board.map);
  }

  private applyRound(next: RoundState) {
    const { field, me } = this;
    this.state = next;
    this.useArena(next.round);
    field.round = next.round;
    field.seq = 0;
    field.taken.clear();
    field.shots.length = 0;
    field.events.length = 0;
    this.pending.clear();
    this.fellAt.clear();
    this.shoved.clear();
    this.foretold.clear();
    this.seekers.clear();
    this.landed.clear();
    this.shown.clear();
    this.glow.clear();
    this.director = makeDirector();
    this.warned = false;
    this.dropped = false;
    this.resultsShown = false;
    this.knockOffs = 0;
    this.hud.showResults(false);
    const { grid, name } = this.arena.def;

    this.roundTitle = `${name.toUpperCase()} · ROUND ${Math.max(1, next.round - this.firstRound)}`;

    if (me) {
      gridCar(me, grid[this.mySlot()] ?? { a: 0, x: 0, z: 0 });

      if (this.client.serverNow() >= next.startAt) {
        Object.assign(me, { mode: "out", modeT: RESPAWN_SECONDS } satisfies Partial<Car>);
      }
    }

    for (const [key, car] of field.cars) {
      if (car.bot) {
        const index = Number(key.slice(1));
        car.kind = botKind(index, next.round);
        car.cooldownOf = KINDS[car.kind].cooldown;
        gridCar(car, grid[GRID_SIZE - 1 - index] ?? { a: 0, x: 0, z: 0 });
        this.brains.set(key, makeBrain(index, next.round));
      }
    }

    for (const racer of this.racers.values()) {
      Object.assign(racer, { attacks: 0, launches: 0, predicted: null, rebounds: 0, uses: 0 });
      racer.view = {
        ...racer.view,
        attacks: 0,
        falls: 0,
        lastBy: "",
        launches: 0,
        outBy: "",
        rebounds: 0,
        uses: 0,
      };
    }
  }

  private adoptBots() {
    const rows = this.client.sharedState.bots;

    if (!isJsonObject(rows)) {
      return;
    }

    for (const [key, row] of Object.entries(rows)) {
      const report = readPose(row);

      if (report && report.round === this.state.round && !this.field.cars.has(key)) {
        const car = makeCar(key, true, report.kind);
        adoptCar(car, report);
        this.field.cars.set(key, car);
        this.brains.set(key, makeBrain(Number(key.slice(1)), this.state.round));
      }
    }

    for (const shot of this.field.shots) {
      shot.own ||= this.field.cars.get(shot.by)?.bot === true;
    }
  }

  private dropBots() {
    for (const [key, car] of this.field.cars) {
      if (car.bot) {
        this.field.cars.delete(key);
      }
    }

    this.dropShotsOf((shot) => isBotKey(shot.by));
    this.director = makeDirector();
  }

  private dropShotsOf(gone: (shot: Shot) => boolean) {
    const { shots } = this.field;

    for (let i = shots.length - 1; i >= 0; i -= 1) {
      const shot = shots[i];

      if (shot && gone(shot)) {
        shots.splice(i, 1);
      }
    }
  }

  private staffBots(seconds: number, now: number) {
    const count = Math.min(BOTS.length, GRID_SIZE - this.humans(now).length);
    this.paintBots();

    for (const [index] of BOTS.entries()) {
      const key = botKey(index);
      const car = this.field.cars.get(key);

      if (index < count && !car) {
        const fresh = makeCar(key, true, botKind(index, this.state.round));
        fresh.modeT = RESPAWN_SECONDS;

        if (seconds < 0) {
          gridCar(fresh, this.arena.def.grid[GRID_SIZE - 1 - index] ?? { a: 0, x: 0, z: 0 });
        }

        this.field.cars.set(key, fresh);
        this.brains.set(key, makeBrain(index, this.state.round));
      } else if (index >= count && car) {
        this.field.cars.delete(key);
        releaseBot(this.director, key);
        this.dropShotsOf((shot) => shot.by === key);
      }
    }
  }

  private paintBots() {
    const taken = new Set<number>(this.worn.values());

    for (const [index] of BOTS.entries()) {
      const worn = this.botColours[index];

      if (worn !== undefined && !taken.has(worn)) {
        taken.add(worn);
      } else {
        this.botColours[index] = -1;
      }
    }

    const free = CAR_RAMPS.map((_ramp, index) => index).filter((index) => !taken.has(index));

    for (const [index] of BOTS.entries()) {
      if (this.botColours[index] === -1) {
        this.botColours[index] = free.shift() ?? index % CAR_RAMPS.length;
      }
    }
  }

  private dress(now: number) {
    const { client, worn } = this;
    const taken = new Set<number>();
    worn.clear();

    for (const id of this.humans(now)) {
      const mine = id === client.playerId;
      const pick = mine ? this.colour : (readPose(client.players[id]?.state)?.colour ?? 0);
      let colour = pick % CAR_RAMPS.length;

      while (taken.has(colour) && taken.size < CAR_RAMPS.length) {
        colour = (colour + 1) % CAR_RAMPS.length;
      }

      taken.add(colour);
      worn.set(id, colour);
    }

    const wearing = worn.get(client.playerId ?? "") ?? this.colour;

    if (wearing !== this.wearing) {
      this.wearing = wearing;
      const css = rampCss(rampOf(wearing), BASE + 1);
      this.hud.setTint(css);
    }
  }

  private hostTick(now: number) {
    const { state } = this;

    if (state.phase === "results") {
      if (now < state.startAt + ROUND_MS + LATE_FALL_MS) {
        this.scoreFalls(true);
      }

      if (now >= state.nextAt) {
        this.newRound(state.round + 1);
      }

      return;
    }

    this.scoreFalls(false);

    if (now >= state.startAt + ROUND_MS) {
      this.client.updateSharedState({ nextAt: Math.round(now + RESULTS_MS), phase: "results" });
    }
  }

  private tallies() {
    const rows: { key: string; falls: number; outBy: string }[] = [];

    for (const car of this.field.cars.values()) {
      rows.push({ falls: car.falls, key: car.key, outBy: car.outBy });
    }

    for (const racer of this.racers.values()) {
      const said = this.heard.get(racer.key);

      if (said && !this.field.cars.has(racer.key)) {
        rows.push({ falls: said.falls, key: racer.key, outBy: said.outBy });
      }
    }

    return rows;
  }

  private scoreFalls(creditedOnly: boolean) {
    const shared = this.client.sharedState;
    const counted: JsonRecord = isJsonObject(shared.counted) ? { ...shared.counted } : {};
    const scores: JsonRecord = isJsonObject(shared.scores) ? { ...shared.scores } : {};
    let changed = false;

    for (const row of this.tallies()) {
      const seen = numberOr(counted[row.key], 0);
      const last = this.fellAt.get(row.key) ?? -FALL_GAP;

      if (row.falls === 0 && seen !== 0) {
        counted[row.key] = 0;
        changed = true;
      } else if (row.falls > seen && this.clock - last >= FALL_GAP) {
        counted[row.key] = seen + 1;
        changed = true;
        this.fellAt.set(row.key, this.clock);
        this.scoreFall(row.key, row.outBy, scores, creditedOnly);
      }
    }

    if (changed) {
      this.client.updateSharedState({ counted, scores });
    }
  }

  private scoreFall(key: string, by: string, scores: JsonRecord, creditedOnly: boolean) {
    const alone = by === "" || by === key;

    if (alone && !creditedOnly) {
      const had = numberOr(scores[key], 0);
      scores[key] = Math.max(0, had - 1);
      this.client.sendEvent(KO_EVENT, { b: "", n: Math.min(1, had), v: key });
    } else if (!alone && this.racers.has(by)) {
      scores[by] = numberOr(scores[by], 0) + 1;
      this.client.sendEvent(KO_EVENT, { b: by, n: 1, v: key });
    }
  }

  private onKo(payload: JsonValue) {
    if (!isJsonObject(payload) || !isJsonString(payload.v) || !isJsonString(payload.b)) {
      return;
    }

    const victim = this.racers.get(payload.v);
    const by = this.racers.get(payload.b) ?? null;
    const mine = this.myKey();
    const lost = numberOr(payload.n, 0) > 0;

    if (victim && this.started) {
      this.hud.feed(by ? this.rowOf(by) : null, this.rowOf(victim));
    }

    if (by) {
      reward(this.field, by.key);

      if (this.started) {
        const { css, x, z } = by;
        this.cue(() => {
          this.fx.say("+1", x, 2.5, z, css);
        });
      }
    }

    if (by?.key === mine) {
      this.knockOffs += 1;
      this.hud.banner("KNOCK-OFF  +1", "good", 1300);
      sfx.knockOff();
    } else if (victim?.key === mine) {
      const fell = lost ? "YOU FELL OFF  -1" : "YOU FELL OFF";
      this.hud.banner(by ? `KNOCKED OFF BY ${by.name}` : fell, "bad", 1500);
      sfx.knockedOut();
    }
  }

  private onHit(payload: JsonValue, from: string) {
    if (from === this.client.playerId || !isJsonObject(payload) || !isJsonString(payload.to)) {
      return;
    }

    const hit = readHit(payload.h);
    const car = this.field.cars.get(payload.to);

    if (!hit || !car || this.field.cars.has(hit.by) || !this.vouched(hit, from, car.key)) {
      return;
    }

    deliver(this.field, car, hit);

    for (const event of this.field.events) {
      this.onFieldEvent(event);
    }

    this.field.events.length = 0;
  }

  private vouched(hit: Hit, from: string, to: string) {
    if (hit.how !== "land") {
      return hit.by === from || (isBotKey(hit.by) && from === this.client.hostId);
    }

    const pair = `${from}>${to}`;
    const last = this.shoved.get(pair) ?? -SHOVE_GAP;

    if (hit.by !== "" || this.clock - last < SHOVE_GAP) {
      return false;
    }

    this.shoved.set(pair, this.clock);

    return true;
  }

  private onClash(payload: JsonValue) {
    if (!isJsonObject(payload) || !isJsonString(payload.a)) {
      return;
    }

    const car = this.field.cars.get(payload.a);
    const { dx, dz } = payload;
    const out = car?.mode === "drive" && (car.phase === "strike" || car.phase === "hold");

    if (car && out && isJsonNumber(dx) && isJsonNumber(dz)) {
      const length = Math.hypot(dx, dz) || 1;
      clash(car, dx / length, dz / length);
      const at = { x: car.x - dx / length, z: car.z - dz / length };
      const involved = car.key === this.myKey();
      this.cue(() => {
        this.fx.clash(at.x, at.z, involved);
      });
    }
  }

  private gather(dt: number, now: number) {
    const { client, field } = this;

    for (const racer of this.racers.values()) {
      racer.seen = false;
    }

    field.ghosts.clear();
    this.heard.clear();
    this.dress(now);

    for (const player of Object.values(client.players)) {
      const away = player.id === client.playerId || player.connected === false;
      const report = away ? null : readPose(player.state);

      if (report && now - report.t < AWAY_MS) {
        this.hear(player.id, "human", report);
      }
    }

    const rows = client.isHost ? null : client.sharedState.bots;

    for (const [key, row] of Object.entries(isJsonObject(rows) ? rows : {})) {
      const report = readPose(row);

      if (report) {
        this.hear(key, "bot", report);
      }
    }

    this.hearShots();
    this.dropShots();

    for (const racer of this.racers.values()) {
      if (racer.seen && racer.track) {
        const predicted = this.predict(racer, dt);
        const ghost = ghostOf(racer.key, racer.view);
        ghost.safe &&= this.clock < racer.safeUntil;
        ghost.x += predicted.x;
        ghost.z += predicted.z;
        ghost.solid = racer.predicted === null;
        field.ghosts.set(racer.key, ghost);
      }
    }
  }

  private hear(key: string, who: Who, report: PoseReport) {
    if (this.field.cars.has(key)) {
      return;
    }

    const known = this.racers.get(key);

    if (report.round !== this.state.round) {
      if (known) {
        known.seen = true;
      }

      return;
    }

    const colour = who === "human" ? (this.worn.get(key) ?? report.colour) : report.colour;
    const racer = this.ensure(key, who, colour);
    this.paint(racer, colour);
    racer.track?.push(report);
    const view = racer.track?.sample();

    if (view) {
      racer.view = view;
      racer.seen = true;
      this.heard.set(key, report);
    }
  }

  private hearShots() {
    const { shots } = this.field;

    for (const [owner, report] of this.heard) {
      for (const row of report.shots) {
        const id = `${owner}:${report.round}:${row.seq}`;
        let shot = shots.find((other) => other.id === id);

        if (!shot && this.believed(owner, row)) {
          shot = shotOf(owner, report.round, row);
          shots.push(shot);
        }

        const track = this.racers.get(owner)?.track;

        if (shot && row.kind === "seeker" && track) {
          let flight = this.seekers.get(id);

          if (!flight) {
            flight = track.follower();
            this.seekers.set(id, flight);
          }

          flight.push(report.t, { a: row.a, x: row.x, z: row.z });
          shot.target = row.target;
        }
      }
    }
  }

  private placeShot(shot: Shot) {
    const track = shot.own ? null : this.racers.get(shot.by)?.track;

    if (!track) {
      return true;
    }

    if (shot.kind === "seeker") {
      const pose = this.seekers.get(shot.id)?.sample();

      if (pose) {
        Object.assign(shot, pose);
      }

      return true;
    }

    const at = (track.renderTime() - this.state.startAt) / 1000;

    if (shot.kind !== "puck" && shot.kind !== "rocket") {
      return at >= shot.t0;
    }

    if (at < shot.t0) {
      return false;
    }

    moveShot(shot, at, 0, null);

    return true;
  }

  private believed(owner: string, row: ShotRow) {
    const racer = this.racers.get(owner);

    if (row.kind !== "mine" && row.kind !== "oil") {
      return true;
    }

    const near = racer && Math.hypot(row.x - racer.x, row.z - racer.z) < LAID_REACH;

    if (!racer || near !== true || this.clock - racer.laidAt < LAID_GAP) {
      return false;
    }

    racer.laidAt = this.clock;

    return true;
  }

  private dropShots() {
    const { shots } = this.field;

    for (let i = shots.length - 1; i >= 0; i -= 1) {
      const shot = shots[i];
      const report = shot ? this.heard.get(shot.by) : undefined;
      const seq = shot ? Number(shot.id.slice(shot.id.lastIndexOf(":") + 1)) : 0;

      if (shot && !shot.own && report?.shots.some((row) => row.seq === seq) !== true) {
        shots.splice(i, 1);
        this.seekers.delete(shot.id);
        const early = this.field.time - shot.t0 < shotLife(shot.kind) - 0.05;
        this.popShot(shot, early || shot.kind === "rocket");
      }
    }

    for (const id of this.seekers.keys()) {
      if (!shots.some((shot) => shot.id === id)) {
        this.seekers.delete(id);
      }
    }
  }

  private popShot(shot: Shot, burst: boolean) {
    const ramp = this.racers.get(shot.by)?.ramp ?? RAMP.white;
    const mine = shot.by === this.myKey();
    const spent = { ...shot };
    this.cue(() => {
      this.fx.pop(spent, burst, ramp, mine);
    });
  }

  private predict(racer: Racer, dt: number) {
    const guess = racer.predicted;

    if (!guess) {
      return { x: 0, z: 0 };
    }

    if (guess.t1 < 0 && racer.view.hitId === guess.id) {
      guess.t1 = this.clock;
    }

    const travelled = (since: number) =>
      guess.reach * (1 - Math.exp(-Math.max(0, since) / guess.tau));

    const age = this.clock - guess.t0;
    let offset = travelled(age);

    if (guess.t1 >= 0) {
      offset -= travelled(this.clock - guess.t1);
    } else if (age > 0.5) {
      offset *= Math.max(0, 1 - (age - 0.5) / 0.2);
    }

    if ((guess.t1 >= 0 && this.clock - guess.t1 > 1.4) || (guess.t1 < 0 && age > 0.7 + dt)) {
      racer.predicted = null;
    }

    return { x: guess.dx * offset, z: guess.dz * offset };
  }

  private simulate(dt: number, seconds: number) {
    const { field, fx } = this;
    const pressed = this.started && !this.paused ? this.input.read() : null;
    this.queue(pressed?.attack === true, pressed?.special === true);
    const solo = this.client.connectionStatus === "offline";

    if (fx.hitstop > 0) {
      fx.hitstop -= dt;

      if (solo) {
        this.acc = 0;
        field.time = seconds;

        return;
      }
    }

    this.acc += dt;
    const steps = Math.min(MAX_STEPS, Math.floor(this.acc / STEP));
    this.acc = steps === MAX_STEPS ? 0 : this.acc - steps * STEP;
    field.time = seconds - steps * STEP;

    for (let i = 0; i < steps; i += 1) {
      this.inputs.clear();

      if (this.me && pressed) {
        this.inputs.set(this.me.key, {
          ...stickInput(pressed.sx, pressed.sy),
          attack: this.attackQueued,
          boost: pressed.boost,
          special: this.specialQueued,
        });
        this.attackQueued = false;
        this.specialQueued = false;
      }

      if (this.brains.size > 0 && this.client.isHost) {
        this.thinkBots();
      }

      stepField(field, this.inputs, STEP);

      for (const event of field.events) {
        this.onFieldEvent(event);
      }

      field.events.length = 0;
    }
  }

  private queue(attack: boolean, special: boolean) {
    this.attackQueued ||= attack;
    this.specialQueued ||= special;
    this.skipped ||= this.reelT > SKIP_AFTER && (attack || special);
  }

  private thinkBots() {
    const { field } = this;
    const views: BotView[] = [];

    for (const car of field.cars.values()) {
      views.push({
        alive: car.mode === "drive",
        damage: car.damage,
        human: !car.bot,
        key: car.key,
        safe: car.safe > 0,
        vx: car.vx,
        vz: car.vz,
        x: car.x,
        z: car.z,
      });
    }

    for (const ghost of field.ghosts.values()) {
      views.push({
        ...ghost,
        damage: this.racers.get(ghost.key)?.view.damage ?? 0,
        human: !isBotKey(ghost.key),
      });
    }

    const { late } = shrinkAt(field.time * 1000);
    const cubes = cubesAt(this.arena, field.time, late).filter((cube) => !field.taken.has(cube.id));

    for (const car of field.cars.values()) {
      const brain = car.bot ? this.brains.get(car.key) : null;

      if (brain) {
        this.inputs.set(
          car.key,
          botInput(brain, car, this.arena, field.time, views, cubes, this.director, STEP),
        );
      }
    }
  }

  private onFieldEvent(event: FieldEvent) {
    const mine = this.myKey();

    if (event.kind === "send") {
      this.sendHit(event.to, event.hit);
    } else if (event.kind === "hit") {
      const racer = this.racers.get(event.to);

      if (racer) {
        this.foretold.add(event.hit.id);
        this.impact(racer, event.hit.how, event.hit.by, event.reach, event.hit.dx, event.hit.dz);
      }

      if (event.to === mine && event.hit.damage > 0 && !this.taught && this.started) {
        this.taught = true;
        this.hud.banner("DAMAGE UP", "bad", 2600, "THE MORE DAMAGE, THE FURTHER YOU FLY");
      }
    } else if (event.kind === "block") {
      this.cue(() => {
        this.fx.block(event.x, event.z, event.key === mine);
      });
    } else if (event.kind === "clash") {
      this.onClashEvent(event.a, event.b, event.x, event.z, event.remote);
    } else if (event.kind === "whiff" && event.key === mine) {
      sfx.whiff();
    } else if (event.kind === "reach") {
      this.reachCube(event.key, event.cube);
    } else if (event.kind === "pop") {
      this.popShot(event.shot, event.burst);
    } else if (event.kind === "rebound") {
      this.cue(() => {
        this.fx.rebound(event.x, event.z, event.paid && event.by === mine);
      });
    }
  }

  private sendHit(to: string, hit: Hit) {
    this.client.sendEvent(HIT_EVENT, { h: encodeHit(hit), to });
    const racer = this.racers.get(to);

    if (!racer) {
      return;
    }

    if (racer.view.mod === "shield" && hit.how !== "land") {
      const { x, z } = racer;
      const involved = hit.by === this.myKey();
      this.cue(() => {
        this.fx.block(x, z, involved);
      });

      return;
    }

    const reach = throwOf(racer.view, hit);
    racer.predicted = {
      dx: hit.dx,
      dz: hit.dz,
      id: hit.id,
      reach: reach * THROW_SCALE * 0.85,
      t0: this.clock,
      t1: -1,
      tau: 0.3,
    };
    this.foretold.add(hit.id);
    this.impact(racer, hit.how, hit.by, reach, hit.dx, hit.dz);
  }

  private onClashEvent(a: string, b: string, x: number, z: number, remote: boolean) {
    const mine = this.myKey();
    this.cue(() => {
      this.fx.clash(x, z, a === mine || b === mine);
    });

    if (remote) {
      const car = this.field.cars.get(b);
      const other = this.racers.get(a);

      if (car && other) {
        const gap = Math.hypot(car.x - other.x, car.z - other.z) || 1;
        this.client.sendEvent(CLASH_EVENT, {
          a,
          dx: (other.x - car.x) / gap,
          dz: (other.z - car.z) / gap,
        });
      }
    }
  }

  private reachCube(key: string, cube: number) {
    const name = cubeKey(this.field.round, cube);
    const waiting = this.pending.get(cube);

    if (this.client.ownerOf(name) === null && (!waiting || this.clock - waiting.at > 1)) {
      this.pending.set(cube, { at: this.clock, key });
      this.client.claim(name);
    }
  }

  private placeOf(key: string) {
    const mine = this.scoreOf(key);
    let place = 1;

    for (const racer of this.racers.values()) {
      if (racer.key !== key && this.scoreOf(racer.key) > mine) {
        place += 1;
      }
    }

    return place;
  }

  private settleClaims(seconds: number) {
    const { client, field } = this;

    for (const [cube, want] of this.pending) {
      const owner = client.ownerOf(cubeKey(field.round, cube));

      if (owner !== null) {
        this.pending.delete(cube);

        if (owner === client.playerId) {
          const special = specialFor(field.round, cube, this.placeOf(want.key), this.racers.size);
          grant(field, want.key, cube, special);
        }
      }
    }

    for (const cube of cubesAt(this.arena, seconds, false)) {
      if (client.ownerOf(cubeKey(field.round, cube.id)) !== null) {
        field.taken.add(cube.id);
      }
    }
  }

  private publish(now: number) {
    const { client, field, me } = this;
    const { round } = this.state;
    const wall = performance.now();
    const elapsed = this.sentAt > 0 ? wall - this.sentAt : 0;
    this.sentAt = wall;

    if (client.connectionStatus !== "offline" && !client.serverClock.synced) {
      return;
    }

    if (me && this.sendClock.due(elapsed)) {
      client.updateMyState(encodeCar(me, now, round, this.colour, field.shots));
    }

    if (client.isHost && this.botSend.due(elapsed)) {
      const rows: JsonRecord = {};

      for (const car of field.cars.values()) {
        if (car.bot) {
          const colour = this.botColours[Number(car.key.slice(1))] ?? 0;
          rows[car.key] = encodeCar(car, now, round, colour, field.shots);
        }
      }

      client.updateSharedState({ bots: rows });
    }
  }

  private slotFor(key: string) {
    let slot = this.slots.get(key);

    if (slot === undefined) {
      slot = (this.slots.size % (OIL_SLOT - 1)) + 1;
      this.slots.set(key, slot);
    }

    return slot;
  }

  private ensure(key: string, who: Who, colour: number) {
    const known = this.racers.get(key);

    if (known) {
      return known;
    }

    const bot = who === "bot" ? BOTS[Number(key.slice(1))] : null;
    const ramp = rampOf(colour);
    const slot = this.slotFor(key);
    const css = rampCss(ramp, BASE + 1);
    this.stage.setSlotRamp(slot, ramp);
    const view = viewOf(makeCar(key, who === "bot"));

    const racer: Racer = {
      air: false,
      attackT: 9,
      attacks: 0,
      colour,
      css,
      flash: 0,
      fresh: true,
      key,
      launches: 0,
      mesh: new CarMesh(view.kind),
      mod: "",
      mode: "out",
      name: bot ?? (who === "me" ? "YOU" : `P-${tagFor(key)}`),
      predicted: null,
      ramp,
      rgb: Number.parseInt(css.slice(1), 16),
      seen: true,
      slipping: false,
      slot,
      dust: 0,
      puffT: 0,
      rebounds: 0,
      special: "",
      swing: 0,
      track:
        who === "me" ? null : new RemoteTrack(who === "bot" ? this.client.hostClock : undefined),
      uses: 0,
      laidAt: -LAID_GAP,
      safeUntil: this.clock + SAFE_SECONDS + SAFE_SLACK,
      view,
      who,
      x: 0,
      z: 0,
    };

    this.racers.set(key, racer);

    if (who === "human" && this.started) {
      this.hud.banner(`${racer.name} JOINED`, "plain", 1400);
    }

    return racer;
  }

  private paint(racer: Racer, colour: number) {
    if (racer.colour !== colour) {
      const ramp = rampOf(colour);
      const css = rampCss(ramp, BASE + 1);
      Object.assign(racer, { colour, css, ramp, rgb: Number.parseInt(css.slice(1), 16) });
      this.stage.setSlotRamp(racer.slot, ramp);
    }
  }

  private rowOf(racer: Racer) {
    return {
      css: racer.css,
      key: racer.key,
      me: racer.who === "me",
      name: racer.name,
      out: racer.view.mode !== "drive",
      score: this.scoreOf(racer.key),
    } satisfies HudRow;
  }

  private present(dt: number, seconds: number) {
    const { field, fx, stage } = this;
    stage.begin();
    this.lights.reset();
    this.showOwn();
    const shrink = shrinkAt(seconds * 1000);
    const live = this.state.phase === "play" && seconds > 0.5;

    for (const [key, racer] of this.racers) {
      if (racer.seen) {
        if (!field.cars.has(key) && !racer.track) {
          racer.track = new RemoteTrack(racer.who === "bot" ? this.client.hostClock : undefined);
        }

        this.follow(racer, dt);

        if (!this.reel) {
          this.drawRacer(racer, dt, shrink.late);
        }
      } else {
        this.racers.delete(key);

        if (live && racer.mode === "drive") {
          const { ramp, x, z } = racer;
          this.cue(() => {
            fx.poof(x, z, ramp);
          });
        }
      }
    }

    if (!this.reel) {
      this.shrinkFx(shrink);
    }

    const pace = this.reel ? this.screen(this.reel, dt) : this.stageLive(dt, seconds);
    this.updateCamera(dt);
    this.showroom(dt);
    fx.draw(pace, this.floorAt);
    this.glow.decay(pace, 7);

    if (this.frame % 2 === 0) {
      stage.uploadPaint(this.glow.owner, this.glow.strength);
    }

    if (this.lights.changed) {
      stage.uploadLight();
    }

    this.sweepRadar(shrink);
    this.drive();
  }

  private stageLive(dt: number, seconds: number) {
    const { field, fx, stage } = this;
    const shrink = shrinkAt(seconds * 1000);
    this.board.drawEnds(stage, shrink.drop, shrink.warn && Math.floor(this.clock * 7) % 2 === 0);
    this.props.draw(stage, this.lights, seconds, this.clock, dt, shrink.drop);
    this.pistonFx(seconds, dt, shrink.late);
    this.showCubes(seconds, shrink.late);
    this.trailT -= dt;

    for (const shot of field.shots) {
      if (!this.placeShot(shot)) {
        continue;
      }

      const ramp = this.racers.get(shot.by)?.ramp ?? RAMP.white;
      drawShot(stage, this.lights, this.glow, shot, seconds, this.clock, ramp);

      if (this.trailT <= 0) {
        fx.trail(shot, ramp);
      }
    }

    this.trailT = this.trailT <= 0 ? TRAIL_EVERY : this.trailT;
    this.record(seconds);

    return fx.hitstop > 0 ? 0 : dt;
  }

  private showOwn() {
    const mine = this.myKey();

    for (const car of this.field.cars.values()) {
      const isMine = car.key === mine;
      const colour = isMine ? this.wearing : (this.botColours[Number(car.key.slice(1))] ?? 0);
      const racer = this.ensure(car.key, isMine ? "me" : "bot", colour);
      this.paint(racer, colour);

      if (racer.track && car.bot) {
        racer.track = null;
      }

      racer.view = viewOf(car);
      racer.seen = true;
      racer.swing = swingOf(car);
    }
  }

  private showCubes(seconds: number, late: boolean) {
    const { field, fx, stage } = this;
    const playing = this.state.phase === "play";
    const cubes = playing ? cubesAt(this.arena, seconds, late) : [];
    const before = new Map(this.shown);
    this.shown.clear();
    this.cubeIds.length = 0;

    for (const cube of cubes) {
      if (!field.taken.has(cube.id)) {
        this.cubeIds.push(cube.id);
        drawCube(stage, this.lights, cube, seconds, this.clock);

        if (seconds >= cube.landAt) {
          this.shown.set(cube.id, cube);
        }

        if (seconds >= cube.landAt && !this.landed.has(cube.id)) {
          this.landed.add(cube.id);

          if (seconds - cube.landAt < 0.5) {
            fx.sparks.ring(cube.x, cube.z, RAMP.yellow, 7, 16);

            if (fx.hears(cube.x, cube.z)) {
              sfx.cube();
            }
          }
        }
      }
    }

    for (const [id, at] of before) {
      if (field.taken.has(id)) {
        this.cue(() => {
          fx.sparkle(at.x, at.z, RAMP.yellow);
        });
      }
    }
  }

  private follow(racer: Racer, dt: number) {
    const { view } = racer;
    const offset = racer.track ? this.predict(racer, 0) : { x: 0, z: 0 };
    racer.x = view.x + offset.x;
    racer.z = view.z + offset.z;
    racer.flash = Math.max(0, racer.flash - dt);

    if (racer.mesh.kind !== view.kind) {
      racer.mesh = new CarMesh(view.kind);
    }

    if (racer.fresh) {
      Object.assign(racer, {
        air: view.wheels === 0 && view.y > 0.3 && view.mode === "drive",
        attacks: view.attacks,
        fresh: false,
        launches: view.launches,
        mod: view.mod,
        mode: view.mode,
        rebounds: view.rebounds,
        slipping: view.slipping,
        special: view.special,
        uses: view.uses,
      });
    }

    this.followBlows(racer);
    this.followActs(racer);

    if (racer.track) {
      racer.attackT += dt;
      racer.swing = swingAt(view.kind, racer.attackT);
    }

    if (view.mode !== racer.mode) {
      this.onMode(racer, racer.mode, view.mode);
      racer.mode = view.mode;
    }

    this.followAir(racer);
    this.followGear(racer);
  }

  private followBlows(racer: Racer) {
    const { view } = racer;

    if (view.launches > racer.launches && !this.foretold.delete(view.hitId)) {
      const speed = Math.hypot(view.vx, view.vz) || 1;
      const by = hitter(view.hitId);
      const gain = FIXED.has(view.hitHow) ? 1 : 1 + view.damage * DAMAGE_GAIN;
      this.impact(
        racer,
        view.hitHow,
        by,
        REACH_GUESS[view.hitHow] * gain,
        view.vx / speed,
        view.vz / speed,
      );
    }

    racer.launches = view.launches;

    if (view.rebounds > racer.rebounds && racer.track) {
      const by = this.field.cars.get(view.reboundBy);
      const mine = view.reboundBy === this.myKey();

      if (by) {
        refund(by, view.chain);
      }

      const { x, z } = racer;
      this.cue(() => {
        this.fx.rebound(x, z, mine);
      });
    }

    racer.rebounds = view.rebounds;
  }

  private followActs(racer: Racer) {
    const { view } = racer;
    const mine = racer.who === "me";
    const spot = { a: view.a, ramp: racer.ramp, x: racer.x, z: racer.z };

    if (view.attacks > racer.attacks) {
      racer.attackT = 0;
      this.cue(() => {
        this.fx.swing(KINDS[view.kind].attack, spot, mine);
      });
    }

    racer.attacks = view.attacks;

    if (view.uses > racer.uses && view.usedKind !== "") {
      const used = view.usedKind;
      this.cue(() => {
        this.fx.use(used, spot, mine);
      });

      if (view.usedKind === "zap") {
        this.zapFrom(racer);
      }
    }

    racer.uses = view.uses;
  }

  private zapFrom(racer: Racer) {
    for (const other of this.racers.values()) {
      const gap = Math.hypot(other.x - racer.x, other.z - racer.z);

      if (other !== racer && other.view.mode === "drive" && !other.view.safe && gap < ZAP_RADIUS) {
        const line = [racer.x, racer.z, other.x, other.z] as const;
        this.cue(() => {
          this.fx.bolt(...line);
        });
      }
    }
  }

  private followGear(racer: Racer) {
    const { view } = racer;
    const mine = racer.who === "me";
    const spot = { a: view.a, ramp: racer.ramp, x: racer.x, z: racer.z };

    if (view.special !== "" && view.special !== racer.special) {
      const got = view.special;
      this.cue(() => {
        this.fx.sparkle(spot.x, spot.z, SPECIAL_RAMP[got]);
      });

      if (mine) {
        sfx.pickup();
        this.hud.banner(specialName(view.special), "warn", 1800, specialHint(view.special));
      }
    }

    racer.special = view.special;

    if (view.slipping && !racer.slipping) {
      this.cue(() => {
        this.fx.slip(spot, mine);
      });
    }

    racer.slipping = view.slipping;
    racer.mod = view.mod;
  }

  private followAir(racer: Racer) {
    const { view } = racer;
    const air = view.wheels === 0 && view.y > 0.3 && view.mode === "drive";
    const mine = racer.who === "me";

    if (racer.air && !air && view.mode === "drive") {
      const { x, z } = racer;
      this.cue(() => {
        racer.mesh.thump();

        if (mine || this.fx.hears(x, z)) {
          sfx.land(mine);
        }

        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          this.fx.sparks.puff(x + Math.cos(a) * 1.2, 0.3, z + Math.sin(a) * 1.2, RAMP.white, 0.4);
        }
      });
    }

    racer.air = air;
  }

  private onMode(racer: Racer, from: CarMode, to: CarMode) {
    const mine = racer.who === "me";
    const { fx } = this;
    const { ramp, x, z } = racer;
    const near = () => mine || fx.hears(x, z);

    if (to === "fall") {
      this.edgeAt = mine ? this.clock : this.edgeAt;
      this.cue(() => {
        if (near()) {
          sfx.fall(mine);
        }

        for (let i = 0; i < 10; i += 1) {
          const px = x + (Math.random() - 0.5) * 2;
          fx.sparks.puff(px, 0.3, z + (Math.random() - 0.5) * 2, RAMP.cream, 0.5);
        }
      });
    } else if (to === "out" && from === "fall") {
      this.cue(() => {
        if (near()) {
          sfx.out();
        }

        fx.sparks.confetti(x, 0.5, z, [ramp, RAMP.white], 22);
        fx.flash(x, z, 6, 0.8, 0.3);
      });

      if (mine) {
        this.planReplay();
      }
    } else if (to === "drive" && from === "drop") {
      racer.safeUntil = this.clock + SAFE_SECONDS + SAFE_SLACK;
      this.cue(() => {
        racer.mesh.thump();

        if (near()) {
          sfx.land(mine);
        }

        fx.sparks.ring(x, z, RAMP.cream, 10, 22);
        fx.flash(x, z, 6, 0.7, 0.3);
        fx.shake = Math.max(fx.shake, mine ? 0.5 : 0);
      });
    }
  }

  private impact(racer: Racer, how: HitHow, by: string, reach: number, dx: number, dz: number) {
    const mine = this.myKey();
    const attacker = this.racers.get(by);
    const power = clamp(reach / 14, 0.15, 1);
    racer.flash = 0.2 + power * 0.12;

    const blow = {
      combo: by === mine ? (this.me?.combo ?? 0) : 0,
      dx,
      dz,
      how,
      involved: racer.key === mine || by === mine,
      mine: by === mine,
      damage: racer.view.damage,
      paint: racer.ramp,
      ramp: attacker?.ramp ?? (how === "bumper" ? RAMP.pink : RAMP.hazard),
      reach,
      vx: racer.view.vx,
      vz: racer.view.vz,
      x: racer.x,
      y: Math.max(0, racer.view.y),
      z: racer.z,
    } satisfies Impact;

    const stomped =
      how === "stomp" && attacker
        ? { a: 0, ramp: attacker.ramp, x: attacker.x, z: attacker.z }
        : null;

    if (racer.key === mine && !this.reel) {
      this.hitAt = this.clock;
    }

    this.cue(() => {
      racer.mesh.thump(power);
      this.fx.impact(blow);

      if (stomped) {
        this.fx.stomp(stomped, by === mine);
      }
    });
  }

  private cue(run: () => void) {
    if (this.reel) {
      return;
    }

    if (this.started && this.state.phase === "play") {
      this.tape.cue(this.clock, run);
    }

    run();
  }

  private planReplay() {
    const { me } = this;

    if (me && this.state.phase === "play" && !this.reel) {
      me.held = true;
      this.reelDue = this.clock + REEL_BEAT;
    }
  }

  private direct() {
    const { me, reel } = this;

    if (!reel && this.reelDue < 0) {
      return;
    }

    const out = this.started && me?.mode === "out" && this.state.phase === "play";

    if (!out || this.skipped || (reel && reel.at >= reel.to)) {
      this.endReplay();
    } else if (!reel && this.clock >= this.reelDue) {
      this.startReplay(me.outBy);
    }
  }

  private startReplay(by: string) {
    const reel = cutReel(this.tape, { by, fellAt: this.edgeAt, hitAt: this.hitAt });
    this.reelDue = -1;
    this.skipped = false;

    if (!reel) {
      this.endReplay();

      return;
    }

    const foe = this.racers.get(by);
    this.reel = reel;
    this.reelT = 0;
    this.reelCut = true;
    this.fx.clear();
    this.hud.showReplay(true, foe ? `${foe.name} KNOCKED YOU OFF` : "YOU FELL OFF", foe?.css ?? "");
    sfx.rewind();
  }

  private endReplay() {
    const { me } = this;

    if (me) {
      me.held = false;
    }

    if (this.reel) {
      this.tape.clear();
      this.fx.clear();
      this.hud.showReplay(false);
      sfx.resume();
    }

    this.reel = null;
    this.reelDue = -1;
    this.reelT = 0;
    this.skipped = false;
  }

  private record(seconds: number) {
    const due = this.clock - this.tape.last >= 1 / TAPE_HZ - 1e-4;

    if (!this.started || this.state.phase !== "play" || !due) {
      return;
    }

    const cars: TapeCar[] = [];

    for (const racer of this.racers.values()) {
      const { flash, key, swing, view, x, z } = racer;

      if (racer.seen && view.mode !== "out") {
        const [qx, qy, qz, qw] = view.q;
        cars.push({ flash, key, swing, view: { ...view, q: [qx, qy, qz, qw] }, x, z });
      }
    }

    this.tape.record({
      cars,
      cubes: [...this.cubeIds],
      seconds,
      shots: this.field.shots.map((shot) => ({ ...shot })),
      t: this.clock,
    });
  }

  private screen(reel: Reel, dt: number) {
    const { fx, stage } = this;
    this.reelT += dt;
    const step = wind(reel, dt);
    reel.hold = Math.max(reel.hold, fx.hitstop);
    fx.hitstop = 0;
    const frame = reelFrame(reel);

    if (!frame) {
      return 0;
    }

    const { seconds } = frame;
    const shrink = shrinkAt(seconds * 1000);
    this.board.drawEnds(stage, shrink.drop, false);
    this.props.draw(stage, this.lights, seconds, this.clock, step, shrink.drop);
    this.pistonFx(seconds, step, shrink.late);

    for (const car of frame.cars) {
      this.drawTaped(car, step, shrink.late);
    }

    for (const cube of cubesAt(this.arena, seconds, shrink.late)) {
      if (frame.cubes.includes(cube.id)) {
        drawCube(stage, this.lights, cube, seconds, this.clock);
      }
    }

    for (const shot of frame.shots) {
      const ramp = this.racers.get(shot.by)?.ramp ?? RAMP.white;
      drawShot(stage, this.lights, this.glow, shot, seconds, this.clock, ramp);
    }

    this.hud.setReplay(reel.at - reel.to, (reel.at - reel.from) / (reel.to - reel.from));

    return step;
  }

  private drawTaped(car: TapeCar, dt: number, late: boolean) {
    const racer = this.racers.get(car.key);

    if (!racer || racer.mesh.kind !== car.view.kind) {
      return;
    }

    const live = {
      flash: racer.flash,
      swing: racer.swing,
      view: racer.view,
      x: racer.x,
      z: racer.z,
    };

    Object.assign(racer, car);
    this.drawRacer(racer, dt, late);
    Object.assign(racer, live);
  }

  private replayCamera(reel: Reel, dt: number) {
    const { aim, view } = this;
    const frame = reelFrame(reel);
    const mine = frame?.cars.find((car) => car.key === this.myKey());
    const foe = frame?.cars.find((car) => car.key === reel.by);
    view.zoom = Math.min(PX_PER_UNIT, this.zoomFor() + REEL_ZOOM);

    if (!mine) {
      return;
    }

    const lean = foe && reel.at < reel.focus ? REEL_LEAN : 0;
    const x = mine.x + ((foe?.x ?? mine.x) - mine.x) * lean;
    const z = mine.z + ((foe?.z ?? mine.z) - mine.z) * lean;
    const ease = this.reelCut ? 1 : Math.min(1, dt * REEL_EASE);
    this.reelCut = false;
    aim.set(aim.x + (x - aim.x) * ease, 0, aim.z + (z - aim.z) * ease);
    this.fx.listen(aim.x, aim.z);
  }

  private shrinkFx(shrink: { warn: boolean; late: boolean }) {
    if (this.state.phase !== "play") {
      return;
    }

    if (shrink.warn && !this.warned) {
      this.warned = true;

      if (this.started) {
        sfx.warn();
        this.hud.banner("THE RIM DROPS", "warn", 2800);
      }
    }

    if (shrink.late && !this.dropped) {
      this.dropped = true;

      if (this.started) {
        sfx.drop();
        this.fx.shake = Math.max(this.fx.shake, 1);
      }

      const { halfX, halfZ } = this.arena;

      for (let i = 0; i < 70; i += 1) {
        const x = (Math.random() - 0.5) * halfX * 2;
        const z = (Math.random() - 0.5) * halfZ * 2;
        const rim = edgeDistance(this.arena, x, z, true);

        if (rim < 0 && rim > -5 && edgeDistance(this.arena, x, z) > 0) {
          this.fx.sparks.puff(x, 0.4, z, RAMP.cream, 0.7);
        }
      }
    }
  }

  private pistonFx(seconds: number, dt: number, late: boolean) {
    if (seconds < 0 || this.state.phase !== "play") {
      return;
    }

    for (const hazard of this.arena.def.hazards) {
      if (hazard.kind === "piston" && !hazardGone(this.arena, hazard, late)) {
        const before = pistonAt(hazard, seconds - dt);
        const state = pistonAt(hazard, seconds);

        if (state.firing && !before.firing) {
          const x = hazard.x + Math.cos(hazard.a) * 4;
          const z = hazard.z + Math.sin(hazard.a) * 4;
          this.fx.flash(x, z, 8, 0.9, 0.3);

          if (this.fx.hears(x, z)) {
            sfx.piston();
          }
        }
      }
    }
  }

  private drawRacer(racer: Racer, dt: number, late: boolean) {
    const { view } = racer;
    const { stage } = this;

    if (view.mode === "out") {
      return;
    }

    const grounded = edgeDistance(this.arena, racer.x, racer.z, late) > 0;
    racer.mesh.update(
      {
        boosting: view.boosting,
        flash: racer.flash,
        ghost: view.safe && view.mode === "drive",
        grounded,
        heading: view.a,
        planted: view.wheels >= 2 && view.mode === "drive",
        q: view.q,
        ready: view.ready,
        shield: view.mod === "shield",
        size: view.mod === "giant" ? GIANT_SCALE : 1,
        swing: racer.swing,
        vx: view.vx,
        vz: view.vz,
        x: racer.x,
        y: Math.max(view.y, TABLE_Y),
        z: racer.z,
      },
      dt,
    );
    racer.mesh.draw(stage, racer.ramp);

    if (view.mode === "drop") {
      stage.draw(BEAM, { ramp: racer.ramp, sheer: true, x: racer.x, y: 0, yaw: 0, z: racer.z });
      this.lights.pool(racer.x, racer.z, 3.4, 0.6);

      return;
    }

    if (view.mode !== "drive") {
      return;
    }

    if (racer.who === "me") {
      this.drawMarker(racer, view);
    }

    this.drawTrail(racer, dt);
  }

  private drawTrail(racer: Racer, dt: number) {
    const { view } = racer;
    const { sparks } = this.fx;
    const cos = Math.cos(view.a);
    const sin = Math.sin(view.a);
    racer.puffT -= dt;
    const sideways = Math.abs(-view.vx * sin + view.vz * cos);
    const skid = view.staggered || view.slipping || sideways > 4.5;

    if (view.wheels >= 2 && (view.boosting || skid)) {
      const slot = view.boosting ? racer.slot : SKID_SLOT;

      for (const side of [-0.8, 0.8]) {
        for (const along of [-0.85, 0.85]) {
          this.glow.stamp(
            racer.x + cos * along - sin * side,
            racer.z + sin * along + cos * side,
            0.2,
            slot,
            view.boosting ? 1 : 0.9,
          );
        }
      }
    }

    this.tyreSmoke(racer, dt, skid);

    if (racer.puffT > 0) {
      return;
    }

    racer.puffT = 0.09;

    if (view.mod === "turbo") {
      this.fx.flame(racer.x - cos * 1.5, racer.z - sin * 1.5, cos, sin);
    }

    if (view.damage >= 60) {
      sparks.puff(racer.x, 1.6, racer.z, view.damage >= 120 ? RAMP.black : RAMP.white, 0.4);
    }

    if (view.damage >= 120 && Math.random() < 0.5) {
      sparks.burst(racer.x, 1.3, racer.z, RAMP.hazard, 2, 5);
    }
  }

  private tyreSmoke(racer: Racer, dt: number, skid: boolean) {
    const { view } = racer;
    const cos = Math.cos(view.a);
    const sin = Math.sin(view.a);
    const pace = view.vx * cos + view.vz * sin;
    const { load, surge } = racer.mesh;
    const launch = surge > LAUNCH_SURGE && pace > 0.2 && pace < LAUNCH_PACE;
    const braking = surge * pace < 0 && Math.abs(surge) > BRAKE_SURGE && Math.abs(pace) > 4;
    const cornering = Math.abs(load) > CORNER_LOAD && pace > CORNER_PACE;
    const both = view.boosting || skid || launch || braking;

    if (view.wheels < 2 || !(both || cornering)) {
      racer.dust = 0;

      return;
    }

    const scale = view.mod === "giant" ? GIANT_SCALE : 1;
    const size = (view.boosting || skid ? 0.5 : 0.4) * scale;
    const y = Math.max(0, view.y) + 0.35;
    const speed = Math.hypot(view.vx, view.vz);
    racer.dust += (launch ? Math.max(SMOKE_PACE, speed) : speed) * dt;

    for (; racer.dust >= SMOKE_EVERY; racer.dust -= SMOKE_EVERY) {
      for (const side of SIDES) {
        if (both || side * load < 0) {
          const across = side * 0.7 * scale;
          const back = 0.95 * scale;
          this.fx.sparks.smoke(
            racer.x - cos * back - sin * across,
            y,
            racer.z - sin * back + cos * across,
            size,
            view.vx * 0.1,
            view.vz * 0.1,
          );
        }
      }
    }
  }

  private drawMarker(racer: Racer, view: CarView) {
    const car = this.me;
    const bob = Math.floor(this.clock * 4) % 2 === 0 ? 0 : 0.25;
    const big = view.mod === "giant";
    this.stage.draw(ARROW, {
      aloft: true,
      ramp: racer.ramp,
      x: racer.x,
      y: Math.max(0, view.y) + (big ? 4.7 : 3.5) + bob,
      yaw: this.yaw + Math.PI / 2,
      z: racer.z,
    });
    const ready = car && !this.reel ? attackReady(car) : Number(view.ready);
    const lit = Math.round(ready * 16);
    const radius = 2.05 * (big ? 1.3 : 1);

    for (let i = 0; i < 16; i += 1) {
      const a = view.a + Math.PI + (i / 16) * Math.PI * 2;
      const on = i < lit;
      const full = tone(racer.ramp, BASE + 2);
      this.stage.dabs.push(
        racer.x + Math.cos(a) * radius,
        0.07,
        racer.z + Math.sin(a) * radius,
        on ? 0.16 : 0.08,
        ready >= 1 ? full : tone(on ? racer.ramp : RAMP.iron, on ? BASE : BASE + 1),
        true,
      );
    }
  }

  private showroom(dt: number) {
    if (this.started) {
      return;
    }

    const { stage } = this;
    const z = this.arena.halfZ + SHOW_Z;
    const scale = this.showSize;
    let mesh = this.showcars.get(this.kind);

    if (!mesh) {
      mesh = new CarMesh(this.kind);
      this.showcars.set(this.kind, mesh);
    }

    const beat = (this.clock % 3.2) - 2.2;
    const swing = swingAt(this.kind, beat);
    stage.draw(PODIUM, { catches: true, scale, x: 0, y: TABLE_Y, yaw: this.clock * 0.6, z });

    for (const [dx, dz] of SHOW_CONES) {
      stage.draw(CONE, {
        catches: true,
        scale,
        x: dx * scale,
        y: TABLE_Y,
        yaw: 0,
        z: z + dz * scale,
      });
    }

    mesh.update(
      {
        boosting: false,
        flash: 0,
        ghost: false,
        grounded: false,
        heading: this.clock * 0.6 + 0.6,
        planted: false,
        q: headingQuat(this.clock * 0.6 + 0.6),
        ready: beat < 0,
        shield: false,
        size: SHOW_SCALE * scale,
        swing,
        vx: 0,
        vz: 0,
        x: 0,
        y: TABLE_Y + 0.8 * scale,
        z,
      },
      dt,
    );
    mesh.draw(stage, rampOf(this.colour));
    this.lights.pool(0, z, 8 * scale, 0.2);
  }

  private zoomFor() {
    const { stage } = this;

    return clamp(Math.round(Math.sqrt((stage.columns * stage.rows) / 1250)), MIN_ZOOM, PX_PER_UNIT);
  }

  private showCamera() {
    const { aim, stage, view } = this;
    const at = this.hud.showcaseAt();
    const right = (at.x - 0.5) * stage.columns;
    const up = (0.5 - at.y) * stage.rows;
    this.showSize = clamp(Math.min(at.wide / SHOW_WIDE, at.high / SHOW_HIGH), 0.8, SHOW_MOST);
    this.yaw = NORTH;
    view.zoom = PX_PER_UNIT;
    aim.set(
      -right / view.zoom,
      TABLE_Y + 2.4 * this.showSize,
      this.arena.halfZ + SHOW_Z + up / view.zoom / Math.sin(PITCH),
    );
    this.fx.listen(0, 0);
  }

  private chaseCamera(dt: number) {
    const { aim, me, view } = this;
    const lead = me && me.mode !== "out" ? me : null;
    const level = lead !== null && lead.up > 0.85 && Math.abs(lead.wy) < CAM_SPIN;
    const driving = lead?.mode === "drive" && lead.stagger <= 0 && lead.slip <= 0 && level;
    const steady = driving || lead?.mode === "drop";

    if (lead && steady) {
      const turn = wrapAngle(lead.a - this.yaw);
      this.yaw = wrapAngle(this.yaw + turn * Math.min(1, dt * CAM_TURN));
    }

    const ahead = lead && steady ? lead.a : this.yaw;
    const x = lead ? lead.x + Math.cos(ahead) * CAM_LEAD : aim.x;
    const z = lead ? lead.z + Math.sin(ahead) * CAM_LEAD : aim.z;
    const ease = Math.min(1, dt * 6);
    view.zoom = this.zoomFor();
    aim.set(aim.x + (x - aim.x) * ease, aim.y * (1 - ease), aim.z + (z - aim.z) * ease);
    this.fx.listen(aim.x, aim.z);
  }

  private updateCamera(dt: number) {
    const { aim, fx, view } = this;
    fx.shake = Math.max(0, fx.shake - dt * 4);

    if (this.reel) {
      this.replayCamera(this.reel, dt);
    } else if (this.started) {
      this.chaseCamera(dt);
    } else {
      this.showCamera();
    }

    const jolt = this.started ? fx.shake * fx.shake * 0.5 : 0;
    const kick = () => Math.round((Math.random() - 0.5) * jolt * view.zoom) / view.zoom;
    const flat = Math.cos(PITCH);
    view.target.set(aim.x + kick(), aim.y, aim.z + kick());
    view.eye.set(
      view.target.x - Math.cos(this.yaw) * flat * EYE_DISTANCE,
      view.target.y + Math.sin(PITCH) * EYE_DISTANCE,
      view.target.z - Math.sin(this.yaw) * flat * EYE_DISTANCE,
    );
  }

  private tagCars() {
    const { tags } = this;
    tags.length = 0;

    if (!this.started || this.reel) {
      this.hud.setTags(tags);

      return;
    }

    const wide = window.innerWidth;
    const high = window.innerHeight;

    for (const racer of this.racers.values()) {
      const { view } = racer;

      if (racer.seen && view.mode === "drive" && tags.length < 8) {
        const mine = racer.who === "me";
        const tall = view.mod === "giant" ? GIANT_TAG_LIFT : TAG_LIFT;
        const lift = tall + (mine ? OWN_TAG_LIFT : 0) + Math.max(0, view.y);
        const spot = this.stage.project(racer.x, lift, racer.z);
        const worth = racer.who === "human" || view.damage >= 0.5;

        if (worth && spot.x > 0 && spot.x < wide && spot.y > 0 && spot.y < high) {
          tags.push({
            css: racer.css,
            damage: view.damage,
            me: mine,
            name: racer.who === "human" ? racer.name : "",
            x: spot.x,
            y: spot.y,
          });
        }
      }
    }

    this.hud.setTags(tags);
  }

  private sweepRadar(shrink: { warn: boolean; late: boolean }) {
    const { blips, me } = this;

    if (!this.started || !me) {
      return;
    }

    blips.length = 0;

    for (const cube of this.shown.values()) {
      blips.push({ big: false, rgb: 0xff_e0_66, x: cube.x, z: cube.z });
    }

    for (const racer of this.racers.values()) {
      if (racer.who !== "me" && racer.seen && racer.view.mode === "drive") {
        blips.push({ big: true, rgb: racer.rgb, x: racer.x, z: racer.z });
      }
    }

    const at = me.mode === "out" ? this.aim : me;
    this.hud.radar.draw(this.arena, at, this.yaw, shrink.late, shrink.warn, blips);
  }

  private drive() {
    const { me } = this;
    const playing = this.state.phase === "play";

    if (!me || !this.started || me.mode !== "drive" || !playing) {
      idleAudio();

      return;
    }

    driveAudio(Math.min(1, Math.hypot(me.vx, me.vz) / MAX_SPEED), me.boosting);

    if (me.boosting && !this.wasBoosting) {
      sfx.boost();
    }

    this.wasBoosting = me.boosting;
    const ready = me.cooldown <= 0;

    if (ready && !this.wasReady) {
      sfx.ready();
    }

    this.wasReady = ready;
  }

  private standings() {
    const rows = [...this.racers.values()].map((racer) => this.rowOf(racer));

    return rows.toSorted((p, q) => q.score - p.score || p.name.localeCompare(q.name));
  }

  private updateHud(now: number, seconds: number) {
    const { hud, me, state } = this;
    const rows = this.standings();
    const mine = this.myKey();
    this.myPlace = Math.max(1, rows.findIndex((row) => row.key === mine) + 1);
    const humans = rows.filter((row) => !isBotKey(row.key)).length;
    hud.setNet(netText(this.client.connectionStatus, humans));

    if (!this.started) {
      return;
    }

    const left = ROUND_MS - seconds * 1000;
    const playing = state.phase === "play";
    const last = playing && left > 0 && left <= LAST_MS ? Math.ceil(left / 1000) : 0;
    hud.setClock(clamp(left, 0, ROUND_MS), left < SHRINK_MS && playing, last > 0);
    hud.setBoard(rows);

    if (me) {
      hud.setPad({
        attack: me.mode === "drive" ? attackReady(me) : 0,
        attackKind: KINDS[me.kind].attack,
        boost: me.meter,
        boosting: me.boosting,
        canBoost: me.meter >= BOOST_MIN || me.boosting,
        held: this.input.held(),
        layout: this.input.layout(),
        special: me.special,
      });
    }

    const count = playing ? countText(seconds) : "";
    hud.count(count, playing && seconds < 0 && this.started ? this.roundTitle : "");

    if (count !== this.lastCount) {
      this.lastCount = count;

      if (count !== "") {
        sfx.countdown(count === "GO");
      }
    }

    if (last !== this.lastTick) {
      this.lastTick = last;

      if (last > 0) {
        sfx.countdown(false);
      }
    }

    this.updateResults(now, rows);
  }

  private updateResults(now: number, rows: readonly HudRow[]) {
    const { hud, state } = this;

    if (state.phase !== "results") {
      if (this.resultsShown) {
        this.resultsShown = false;
        hud.showResults(false);
      }

      return;
    }

    const won = rows[0]?.key === this.myKey() && (rows[0]?.score ?? 0) > 0;

    if (!this.resultsShown) {
      this.resultsShown = true;
      sfx.results(won);

      for (const racer of won ? this.racers.values() : []) {
        this.fx.sparks.confetti(racer.x, 2, racer.z, PARTY, 18);
      }
    }

    const wait = Math.max(0, Math.ceil((state.nextAt - now) / 1000));
    hud.showResults(true, rows, won, `Next round in ${wait}`);

    if (now > state.nextAt - RESULTS_MS + BOARD_WARM_MS) {
      this.boardFor(arenaFor(state.round));
    }
  }
}
