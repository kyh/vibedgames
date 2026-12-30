import { PhysicalGamepad, attachVirtualGamepad } from "@vibedgames/gamepad/phaser";
import type { AimState, PadButton, StickState } from "@vibedgames/gamepad/phaser";
import { isOfflineRequested } from "@repo/embed";
import { MultiplayerClient } from "@vibedgames/multiplayer";
import type { MultiplayerConnectionStatus } from "@vibedgames/multiplayer";
import type { NetDiagnostics } from "@vibedgames/playtest";
import type Phaser from "phaser";
import { Input, Math as PhaserMath, Scale, Scene, Scenes } from "phaser";

import { enemyOf, KEYFRAME_MS, SIM_DT, TEAMS } from "../data/config.ts";
import type { Team } from "../data/config.ts";
import { HEROES, HERO_BY_ID, valAt } from "../data/heroes.ts";
import type { AbilityDef, AbilityKey } from "../data/heroes.ts";
import { BASES, TOWERS, WORLD } from "../data/map.ts";
import { castAbility } from "../sim/abilities.ts";
import { DEPTH } from "../three/projection.ts";
import { dealDamage, isEnemy } from "../sim/combat.ts";
import { dist2 } from "../sim/math.ts";
import type { Vec2 } from "../sim/math.ts";
import { createWorld, dashHero, issueOrder, settleBody, spawnHero, step } from "../sim/world.ts";
import { buyUpgrade } from "../sim/siege.ts";
import { BOSS_NAME, SIEGE, TEAM_SIZE, UPGRADES } from "../data/siege.ts";
import type { UpgradeId } from "../data/siege.ts";
import type { FxEvent, Order, Unit, World } from "../sim/types.ts";
import { actionAvailability } from "../render/action-availability.ts";
import type { Action } from "../render/action-availability.ts";
import { resetSound, resumeAudio, sfx, updateSoundscape } from "../render/audio.ts";
import { readSoundscape } from "../render/score.ts";
import { structureAnnouncement } from "../render/objective-guidance.ts";
import {
  presentationSettings,
  watchPresentationSettings,
  reducedMotion,
} from "../render/presentation-settings.ts";
import { WorldView } from "../render/view.ts";
import type { AimGuide } from "../render/view.ts";
import { createPlaytestSense } from "../playtest/sense.ts";
import {
  INTENT_EVENT,
  PARTY,
  TICK_EVENT,
  multiplayerHost,
  parseIntent,
  roomFromLocation,
} from "../net/protocol.ts";
import type { Intent } from "../net/protocol.ts";
import { restoreHostState, seatsOf } from "../net/host-state.ts";
import type { OnlineSeat } from "../net/host-state.ts";
import { GuestInput } from "../net/guest-input.ts";
import { INPUT_KEEPALIVE_MS, INPUT_STARVED_MS, isTimed } from "../net/input.ts";
import type { TimedIntent } from "../net/input.ts";
import { GuestMirror, placeFollowers } from "../net/mirror.ts";
import { HeroPredictor } from "../net/predict.ts";
import { emptyGuestWorld, encodeWorld, sharedSnapAt, sharedSnapshot } from "../net/snapshot.ts";
import type { Snapshot } from "../net/snapshot.ts";
import { TickEncoder, parseTick } from "../net/stream.ts";
import type { JsonValue } from "../net/json.ts";

const DEFAULT_SEED = 1234;
const LANE_SKIP_MAX_S = 45;
const LANE_SKIP_CONTACT = 900;
const LANE_POST_OFFSET = 110;
const SIM_STEPS_MAX = 6;
const HOST_STALL_MS = 4000;
const ONLINE_FALLBACK_MS = 8000;
const TELEPORT_PX = 120;
const POSE_WINDOW_MS = 4000;
const POSE_MAX_PX = 600;
const TAKEOVER_EASE_PX = 400;
const EASE_MS = 150;

const ABILITY_KEYS: AbilityKey[] = ["Q", "W", "E", "R"];

const ABILITY_BIND: readonly (readonly [string, AbilityKey])[] = [
  ["Q", "Q"],
  ["E", "W"],
  ["F", "E"],
  ["R", "R"],
];

const MOUSE_AIM_HOLD_MS = 600_000;
const EARLY_PRESS_MS = 180;

const AIM_RESEND_MS = 45;
const AIM_RESEND_RAD = 0.035;

const AUTO_AIM_PAD = 220;

/** Ids of the touch aim buttons the HUD lays out. */
export const TOUCH_FIRE = "fire";
export const TOUCH_DASH = "dash";
const anyDown = (keys: Phaser.Input.Keyboard.Key[]) => keys.some((key) => key.isDown);

const aimVec = (a: AimState) => ({ x: Math.cos(a.angle), y: Math.sin(a.angle) });

export const touchAbilityId = (key: AbilityKey) => `ab-${key}`;

const PAD_CAST: readonly (readonly [PadButton, AbilityKey])[] = [
  ["x", "Q"],
  ["y", "W"],
  ["b", "E"],
  ["rb", "R"],
];

const stickDir16 = (s: StickState) => {
  if (!s.active || s.inDeadZone) {
    return null;
  }

  const a = (Math.round(s.angle / (Math.PI / 8)) * Math.PI) / 8;

  return {
    dx: Math.abs(Math.cos(a)) < 1e-6 ? 0 : Math.cos(a),
    dy: Math.abs(Math.sin(a)) < 1e-6 ? 0 : Math.sin(a),
  };
};

export interface ObjectiveNotice {
  kind: "notify";
  text: string;
  tone: "good" | "bad" | "neutral";
  priority: "objective" | "major" | "ending";
  at: number;
}

export type FeedEntry =
  | { kind: "kill"; killer: string; victim: string; team: Team; at: number }
  | ObjectiveNotice;

/** A notice the HUD holds up for as long as it applies, not for a few seconds. */
export type StatusNotice = Pick<ObjectiveNotice, "text" | "tone">;

const CONNECTION_NOTICE: Partial<Record<MultiplayerConnectionStatus, StatusNotice>> = {
  connecting: { text: "CONNECTING…", tone: "neutral" },
  reconnecting: { text: "RECONNECTING…", tone: "bad" },
};

/** Final primitives only: unassigned clients cannot imply a personal defeat or
 * borrow a teammate's stats. World winner and host authority remain unchanged. */
export type MatchResult = Readonly<
  { duration: number } & (
    | { kind: "unassigned"; winner: Team | null }
    | {
        kind: "assigned";
        outcome: "victory" | "defeat";
        winner: Team;
        team: Team;
        heroId: string;
        heroName: string;
        heroTitle: string;
        role: string;
        kills: number;
        deaths: number;
        assists: number;
        gold: number;
        armory: number;
      }
  )
>;

const pickRoster = (first: string, n: number) => {
  const ids = [first];

  for (const h of HEROES) {
    if (ids.length >= n) {
      break;
    }

    if (!ids.includes(h.id)) {
      ids.push(h.id);
    }
  }

  return ids;
};

export class GameScene extends Scene {
  private world!: World;
  private view!: WorldView;
  private playerId = "";
  private acc = 0;
  private hostClock: number | null = null;
  private cam!: Phaser.Cameras.Scene2D.Camera;
  private followGo = false;
  private heroChoice = "ironvow";
  private seed = DEFAULT_SEED;
  private skipToLane = false;
  private damageDealt = 0;
  private scoreBaseline = 0;
  private sense = createPlaytestSense();
  private ended = false;
  private result: MatchResult | null = null;
  private hitStopUntil = 0;
  hurt = { at: -Infinity, weight: 0 };
  private heldPress: { again: () => void; at: number } | null = null;
  private tap: { lastAttackAt: number; until: number } | null = null;
  private inputPaused = false;
  private needsPauseHold = false;
  private moveKeys: Record<"up" | "down" | "left" | "right", Phaser.Input.Keyboard.Key[]> | null =
    null;
  private pad: ReturnType<typeof attachVirtualGamepad> | null = null;
  readonly physPad = new PhysicalGamepad();
  private lastDir = { dx: 0, dy: 0 };
  private aimDir = { x: 1, y: 0 };
  private mouseAimUntil = 0;
  private mouseFire = false;
  private fireAim: Vec2 = { x: 1, y: 0 };
  private firing = false;
  private sentAim = { at: 0, firing: false, x: 1, y: 0 };
  /** Set by the HUD: where it drew the touch cluster. */
  touchLayout: {
    touchSpot: (id: string) => Vec2 | null;
    inTouchCluster: (p: Vec2) => boolean;
  } | null = null;
  private aimGuide: { key: AbilityKey | "fire" | "dash"; dir: Vec2; mag: number } | null = null;
  uiBlocking = false;
  readonly feed: FeedEntry[] = [];

  private online = false;
  private unreachable = false;
  net: MultiplayerClient | null = null;
  private picks: Record<string, string> = {};
  private assign: Record<string, OnlineSeat> = {};
  private joinedSelf = false;
  private netFx: FxEvent[] = [];
  private fxShipped = 0;
  private encoder = new TickEncoder();
  private readonly inputs = new Map<string, GuestInput>();
  private hostTick = 0;
  private adoptedAt = 0;
  private readonly restated = new Set<string>();
  private readonly easing = new Map<string, Vec2>();
  private lastSentAt = 0;
  private lastStamp = 0;
  private keyframeAt = 0;
  private keyframeStamp: number | null = null;
  private keyframePhase: World["phase"] | null = null;
  private rosterSig = "";
  private worldIsSim = false;
  private mirror: GuestMirror | null = null;
  private predictor: HeroPredictor | null = null;
  private seenSnap: Snapshot | null = null;
  private wasConnected = false;
  private hostSeen: string | null = null;
  private restateOrder = false;
  private stallShown = false;
  private adoptedHost = false;
  private joinResendAt = 0;
  private staleSnap: Snapshot | null = null;
  private readonly prevPos = new Map<string, Vec2>();

  constructor() {
    super("Game");
  }

  init(data: {
    heroId?: string;
    online?: boolean;
    seed?: number;
    skipToLane?: boolean;
    unreachable?: boolean;
  }) {
    if (data.heroId !== undefined && data.heroId !== "") {
      this.heroChoice = data.heroId;
    }

    this.seed = data?.seed ?? DEFAULT_SEED;
    this.skipToLane = data?.skipToLane === true;
    this.online = data?.online === true && !isOfflineRequested();
    this.unreachable = data?.unreachable === true;
  }

  private resetMatchState() {
    resetSound();
    this.result = null;
    this.damageDealt = 0;
    this.scoreBaseline = 0;
    this.sense = createPlaytestSense();
    this.playerId = "";
    this.acc = 0;
    this.hostClock = null;
    this.followGo = false;
    this.ended = false;
    this.hitStopUntil = 0;
    this.hurt = { at: -Infinity, weight: 0 };
    this.heldPress = null;
    this.tap = null;
    this.inputPaused = false;
    this.needsPauseHold = false;
    this.lastDir = { dx: 0, dy: 0 };
    this.aimDir = { x: 1, y: 0 };
    this.mouseAimUntil = 0;
    this.mouseFire = false;
    this.fireAim = { x: 1, y: 0 };
    this.firing = false;
    this.sentAim = { at: 0, firing: false, x: 1, y: 0 };
    this.aimGuide = null;
    this.uiBlocking = false;
    this.net = null;
    this.picks = {};
    this.assign = {};
    this.joinedSelf = false;
    this.netFx = [];
    this.fxShipped = 0;
    this.encoder = new TickEncoder();
    this.inputs.clear();
    this.restated.clear();
    this.easing.clear();
    this.lastSentAt = 0;
    this.lastStamp = 0;
    this.keyframeAt = 0;
    this.keyframeStamp = null;
    this.keyframePhase = null;
    this.rosterSig = "";
    this.worldIsSim = false;
    this.mirror = null;
    this.predictor = null;
    this.seenSnap = null;
    this.wasConnected = false;
    this.hostSeen = null;
    this.restateOrder = false;
    this.stallShown = false;
    this.adoptedHost = false;
    this.joinResendAt = 0;
    this.staleSnap = null;
    this.prevPos.clear();
    this.feed.length = 0;
    this.moveKeys = null;
  }

  create() {
    this.resetMatchState();

    this.view = new WorldView(this);
    this.view.poseOf = (id) => this.poseOf(id) ?? undefined;
    this.view.buildTerrain();

    this.cam = this.cameras.main;
    this.cam.roundPixels = true;
    this.applyZoom();

    const stopPresentationSettings = watchPresentationSettings(() => {
      this.applyZoom();
    });

    this.scale.on(Scale.Events.RESIZE, this.applyZoom, this);

    if (this.online) {
      this.startOnline();
    } else {
      this.startLocal();
    }

    if (this.unreachable) {
      this.feed.push({
        at: this.time.now,
        kind: "notify",
        priority: "major",
        text: "SERVER UNREACHABLE — PLAYING VS BOTS",
        tone: "neutral",
      });
    }

    this.bindInput();
    this.bindTouch();
    this.dropInputEdges();
    this.scene.launch("Hud", { game: this });

    if (import.meta.env.DEV) {
      this.installDebug();
      const at = new URLSearchParams(window.location.search).get("at");
      const me = this.player;

      if (at !== null && at !== "" && me) {
        const [ax, ay] = at.split(",").map(Number);

        if (Number.isFinite(ax) && Number.isFinite(ay)) {
          me.x = ax ?? me.x;
          me.y = ay ?? me.y;
        }
      }
    }

    this.events.once(Scenes.Events.SHUTDOWN, () => {
      stopPresentationSettings();
      resetSound();
      this.scale.off(Scale.Events.RESIZE, this.applyZoom, this);
      this.pad?.destroy();
      this.pad = null;
      this.physPad.destroy();
      this.net?.destroy();
      this.net = null;
    });

    const veil = document.querySelector("#veil");

    if (veil) {
      veil.classList.add("hidden");
      setTimeout(() => {
        veil.remove();
      }, 600);
    }
  }

  private startLocal() {
    this.world = createWorld(this.seed);
    const player = spawnHero(this.world, this.heroChoice, "radiant", "you", false, 0);
    this.playerId = player.id;
    this.view.playerHeroId = player.id;
    this.view.playerTeam = player.team;

    for (const [i, id] of pickRoster(this.heroChoice, TEAM_SIZE).slice(1).entries()) {
      spawnHero(this.world, id, "radiant", `botR${i}`, true, i + 1);
    }

    for (const [i, id] of pickRoster("emberhex", TEAM_SIZE).entries()) {
      spawnHero(this.world, id, "dire", `botD${i}`, true, i);
    }

    if (this.skipToLane) {
      this.walkToLane(player);
    }
  }

  private walkToLane(player: Unit) {
    const tower = TOWERS.find((t) => t.team === player.team && t.lane === "top" && t.tier === "t1");

    if (!tower) {
      return;
    }

    const post = { x: tower.x, y: tower.y + LANE_POST_OFFSET };
    issueOrder(this.world, player, { to: post, type: "attackMove" });

    const contact = () => {
      for (const u of this.world.units.values()) {
        if (
          u.kind === "creep" &&
          u.neutral !== true &&
          u.alive &&
          isEnemy(player, u) &&
          dist2(player, u) < LANE_SKIP_CONTACT * LANE_SKIP_CONTACT
        ) {
          return true;
        }
      }

      return false;
    };

    for (let t = 0; t < LANE_SKIP_MAX_S && !contact(); t += SIM_DT) {
      step(this.world, SIM_DT);
    }

    issueOrder(this.world, player, { type: "hold" });
    this.world.fx.length = 0;
    this.scoreBaseline = this.playScore();
  }

  private startOnline() {
    this.world = emptyGuestWorld();

    const net = new MultiplayerClient({
      fallbackMs: ONLINE_FALLBACK_MS,
      host: multiplayerHost(),
      maxPlayers: TEAM_SIZE * TEAMS.length,
      onEvent: (event, payload, from) => {
        this.onNetEvent(event, payload, from);
      },
      party: PARTY,
      room: roomFromLocation(),
    });

    this.net = net;
    this.mirror = new GuestMirror(this.world, net.hostClock);
    this.predictor = new HeroPredictor();
    net.subscribe(() => {
      this.onNetChange(net);
    });
  }

  private playVsBots(net: MultiplayerClient) {
    net.destroy();
    this.net = null;
    this.scene.stop("Hud");
    this.scene.start("Game", {
      heroId: this.heroChoice,
      online: false,
      unreachable: true,
    });
  }

  private onNetChange(net: MultiplayerClient) {
    if (net.connectionStatus === "offline") {
      this.playVsBots(net);

      return;
    }

    const connected = net.connectionStatus === "connected";

    if (!connected || !net.isHost) {
      this.adoptedHost = false;
    }

    if (!connected) {
      this.joinedSelf = false;
      this.staleSnap = sharedSnapshot(net.sharedState);
      this.wasConnected = false;
      this.mirror?.reset();

      return;
    }

    const joined = !this.wasConnected;
    this.wasConnected = true;

    if (net.hostId !== this.hostSeen) {
      this.hostSeen = net.hostId;

      if (!net.isHost) {
        this.mirror?.hostChanged();
        this.predictor?.hostChanged();
        this.restateOrder = true;
      }
    }

    if (!net.isHost) {
      this.takeKeyframe(net, !joined);
    }
  }

  private takeKeyframe(net: MultiplayerClient, live: boolean) {
    const snap = this.roomSnapshot(net);
    const at = sharedSnapAt(net.sharedState);

    if (!snap || at === null || snap === this.seenSnap) {
      return;
    }

    this.seenSnap = snap;

    if (this.mirror?.keyframe(snap, at, live) === true) {
      this.predictor?.reset();
    }
  }

  private get amHost() {
    return !this.online || (this.net?.connectionStatus === "connected" && this.net.isHost);
  }

  private get seated() {
    if (!this.online) {
      return true;
    }

    const { net } = this;

    return net?.connectionStatus === "connected" && this.playerId === `h-${net.playerId}`;
  }

  private roomSnapshot(net: MultiplayerClient) {
    const snap = sharedSnapshot(net.sharedState);

    return snap === this.staleSnap ? null : snap;
  }

  /**
   * True in online mode (a peer may be connected or join any moment) — used by
   * the wrapper's pause handler so it never freezes a session other players
   * are relying on.
   */
  isOnline() {
    return this.online;
  }

  /** What the HUD holds up while this client is out of its room, or null. */
  get connectionNotice() {
    const status = this.net?.connectionStatus;

    return (status && CONNECTION_NOTICE[status]) ?? null;
  }

  private onNetEvent(event: string, payload: JsonValue, from: string) {
    if (event === TICK_EVENT) {
      this.onHostTick(payload, from);

      return;
    }

    if (event !== INTENT_EVENT) {
      return;
    }

    const intent = parseIntent(payload);

    if (!intent) {
      return;
    }

    if (intent.kind === "join") {
      this.picks[from] = intent.defId;

      if (this.amHost && this.world.phase === "ended" && !this.world.units.has(`h-${from}`)) {
        this.rematch();
      }

      return;
    }

    if (!this.amHost) {
      return;
    }

    if (this.net) {
      this.prepareOnlineHost(this.net);
    }

    if (this.world.phase === "ended") {
      return;
    }

    if (isTimed(intent)) {
      this.inputOf(from).buffer.push(intent, this.firstTickFor());

      return;
    }

    const u = this.world.units.get(`h-${from}`);

    if (u && (u.alive || (intent.kind === "aim" && !intent.firing))) {
      this.applyIntent(u, intent);
    }
  }

  private inputOf(ownerId: string) {
    let input = this.inputs.get(ownerId);

    if (!input) {
      input = new GuestInput();
      this.inputs.set(ownerId, input);
    }

    return input;
  }

  private firstTickFor() {
    const since = this.hostClock === null ? 0 : Math.max(0, performance.now() - this.hostClock);

    return this.hostTick + 1 + Math.floor((this.acc * 1000 + since) / (SIM_DT * 1000));
  }

  private playGuestInputs() {
    const players = this.net?.players ?? {};
    const playing = this.world.phase === "playing";

    for (const [ownerId, input] of this.inputs) {
      if (!(ownerId in players)) {
        this.inputs.delete(ownerId);
        continue;
      }

      const hero = playing ? (this.world.units.get(`h-${ownerId}`) ?? null) : null;
      input.step(this.hostTick, this.world, hero, (u, p) => {
        this.playGuestInput(u, p, ownerId);
      });
    }
  }

  private playGuestInput(u: Unit, p: TimedIntent, ownerId: string) {
    if (p.kind === "pose") {
      this.takePose(u, p, ownerId);
    } else if (u.alive || (p.kind === "aim" && !p.firing)) {
      this.applyIntent(u, p);
    }
  }

  private takePose(u: Unit, p: Vec2, ownerId: string) {
    if (
      !u.alive ||
      this.restated.has(ownerId) ||
      performance.now() - this.adoptedAt > POSE_WINDOW_MS ||
      dist2(u, p) > POSE_MAX_PX * POSE_MAX_PX
    ) {
      return;
    }

    this.restated.add(ownerId);
    const drawn = this.poseOf(u.id) ?? { x: u.x, y: u.y };
    u.x = p.x;
    u.y = p.y;
    settleBody(this.world, u);
    this.easeFrom(u, drawn);
  }

  private easeFrom(u: Unit, drawn: Vec2) {
    const x = drawn.x - u.x;
    const y = drawn.y - u.y;

    if (Math.hypot(x, y) > TAKEOVER_EASE_PX) {
      this.easing.delete(u.id);

      return;
    }

    this.easing.set(u.id, { x, y });
    this.prevPos.set(u.id, { x: u.x, y: u.y });
  }

  private easeOff(deltaMs: number) {
    const k = Math.exp(-Math.max(0, deltaMs) / EASE_MS);

    for (const [id, off] of this.easing) {
      off.x *= k;
      off.y *= k;

      if (Math.hypot(off.x, off.y) < 0.25 || !this.world.units.has(id)) {
        this.easing.delete(id);
      }
    }
  }

  private onHostTick(payload: JsonValue, from: string) {
    const { net, mirror, predictor } = this;

    if (!net || !mirror || net.isHost || from !== net.hostId) {
      return;
    }

    const tick = parseTick(payload);

    if (!tick) {
      return;
    }

    mirror.tick(tick, performance.now());
    const me = mirror.latest?.units.get(this.playerId);

    if (me && predictor) {
      const ack = tick.k?.find(([id]) => id === this.playerId);
      predictor.reconcile(me, ack ? [ack[1], ack[2]] : null);
    }
  }

  private applyIntent(u: Unit, intent: Intent) {
    switch (intent.kind) {
      case "order": {
        issueOrder(this.world, u, intent.order);
        break;
      }

      case "cast": {
        castAbility(this.world, u, {
          key: intent.key,
          point: intent.point,
          targetId: intent.targetId,
        });
        break;
      }

      case "dash": {
        dashHero(this.world, u, intent.dx, intent.dy);
        break;
      }

      case "aim": {
        if (u.hero) {
          u.hero.aimX = intent.x;
          u.hero.aimY = intent.y;
          u.hero.firing = intent.firing;
        }

        break;
      }

      case "upgrade": {
        buyUpgrade(this.world, u, intent.id);
        break;
      }

      case "join":
      case "keep":
      case "pose": {
        break;
      }

      default: {
        break;
      }
    }
  }

  private reconcileOnlineHeroes() {
    if (!this.net) {
      return;
    }

    const ids = Object.keys(this.net.players);
    const want = new Set<string>();

    const occupied = {
      dire: new Set<number>(),
      radiant: new Set<number>(),
    } satisfies Record<Team, Set<number>>;

    this.assign = Object.fromEntries(
      Object.entries(this.assign).filter(([id]) => ids.includes(id)),
    );

    for (const id of ids) {
      this.assign[id] ??= this.seatNewcomer();
    }

    for (const id of ids) {
      const a = this.assign[id];

      if (!a) {
        continue;
      }

      occupied[a.team].add(a.slot);
      this.spawnHuman(id, a, want);
    }

    this.fillBots(occupied, want);

    for (const [id, u] of this.world.units) {
      if (u.kind === "hero" && !want.has(id)) {
        this.world.units.delete(id);
      }
    }
  }

  private seatNewcomer() {
    const counts = { dire: 0, radiant: 0 };

    for (const a of Object.values(this.assign)) {
      counts[a.team] += 1;
    }

    const team: Team = counts.radiant <= counts.dire ? "radiant" : "dire";

    const used = new Set(
      Object.values(this.assign)
        .filter((seat) => seat.team === team)
        .map((seat) => seat.slot),
    );

    let slot = 0;

    while (used.has(slot)) {
      slot += 1;
    }

    return { slot, team };
  }

  private spawnHuman(id: string, seat: OnlineSeat, want: Set<string>) {
    const hid = `h-${id}`;
    const pick = this.picks[id];

    if (pick === undefined || pick === "") {
      return;
    }

    want.add(hid);
    const existing = this.world.units.get(hid);

    if (!existing) {
      spawnHero(this.world, pick, seat.team, id, false, seat.slot);
    } else if (
      existing.hero &&
      existing.hero.defId !== pick &&
      existing.hero.kills === 0 &&
      existing.hero.deaths === 0 &&
      existing.alive &&
      this.world.gameTime < 60
    ) {
      this.world.units.delete(hid);
      spawnHero(this.world, pick, seat.team, id, false, seat.slot);
    }
  }

  private fillBots(occupied: Record<Team, Set<number>>, want: Set<string>) {
    for (const team of TEAMS) {
      for (let s = 0; s < TEAM_SIZE; s += 1) {
        if (occupied[team].has(s)) {
          continue;
        }

        const hid = `h-bot-${team}-${s}`;
        want.add(hid);

        if (!this.world.units.has(hid)) {
          const def =
            pickRoster(team === "radiant" ? "ironvow" : "emberhex", s + 1)[s] ?? "ironvow";

          spawnHero(this.world, def, team, `bot-${team}-${s}`, true, s);
        }
      }
    }
  }

  private prepareOnlineHost(net: MultiplayerClient) {
    if (this.adoptedHost || !this.amHost || !net.serverClock.synced) {
      return;
    }

    const ours =
      this.worldIsSim &&
      this.keyframeStamp !== null &&
      sharedSnapAt(net.sharedState) === this.keyframeStamp;

    const replica = this.mirror?.resumable ?? null;
    const held = this.predictor?.order ?? null;
    const pose = replica ? (this.predictor?.pose ?? null) : null;
    const drawn = replica ? this.drawnBodies() : new Map<string, Vec2>();

    const restored = ours
      ? seatsOf(this.world)
      : restoreHostState(this.world, replica ? encodeWorld(replica) : this.roomSnapshot(net));

    this.carryOwnHero(pose, held);
    this.assign = restored.seats;
    this.picks = { ...this.picks, ...restored.picks };
    this.adoptedHost = true;
    this.adoptedAt = performance.now();
    this.worldIsSim = true;
    this.mirror?.reset();
    this.predictor?.reset();
    this.netFx = [];
    this.fxShipped = this.world.fx.length;
    this.inputs.clear();
    this.restated.clear();
    this.prevPos.clear();
    this.easing.clear();
    this.easeAll(drawn);
    this.acc = 0;
    this.hostClock = null;
    this.lastStamp = Math.round(net.serverNow());
    this.publishKeyframe(net);
  }

  private drawnBodies() {
    const drawn = new Map<string, Vec2>();

    for (const u of this.world.units.values()) {
      if (u.kind !== "structure" && u.alive) {
        drawn.set(u.id, { x: u.x, y: u.y });
      }
    }

    return drawn;
  }

  private carryOwnHero(pose: Vec2 | null, held: Order | null) {
    const me = this.player;

    if (pose && me?.alive === true) {
      me.x = pose.x;
      me.y = pose.y;
    }

    if (held && me) {
      issueOrder(this.world, me, held);
    }
  }

  private easeAll(drawn: Map<string, Vec2>) {
    for (const [id, at] of drawn) {
      const u = this.world.units.get(id);

      if (u?.alive === true) {
        this.easeFrom(u, at);
      }
    }
  }

  private cmd(intent: Intent) {
    if (this.result) {
      return;
    }

    const releasing =
      (intent.kind === "order" && intent.order.type === "hold") ||
      (intent.kind === "aim" && !intent.firing);

    if (this.inputPaused && !releasing) {
      return;
    }

    if (!this.seated) {
      return;
    }

    if (this.amHost && this.net) {
      this.prepareOnlineHost(this.net);
    }

    if (this.world.phase === "ended") {
      return;
    }

    if (this.amHost) {
      const me = this.player;

      if (me) {
        this.applyIntent(me, intent);
      }

      return;
    }

    this.sendGuest(intent);
  }

  private sendGuest(intent: Intent) {
    const stamp = this.predictor?.input(intent);
    this.lastSentAt = performance.now();
    this.net?.sendToHost(INTENT_EVENT, stamp ? { ...intent, ...stamp } : intent);
  }

  get controlsPaused() {
    return this.inputPaused;
  }

  private dropInputEdges() {
    this.input.keyboard?.resetKeys();
    this.pad?.pad.reset();
    this.pad?.pad.nextFrame();
    this.pad?.pad.nextFrame();
    this.physPad.update();
    this.physPad.update();
  }

  clearHudInput() {
    this.dropInputEdges();
    this.needsPauseHold = true;
    this.flushPauseHold();
  }

  /** The online simulation continues under pause; only this player's input stops. */
  setControlsPaused(paused: boolean) {
    if (this.inputPaused === paused) {
      return;
    }

    this.inputPaused = paused;
    this.dropInputEdges();

    if (paused) {
      this.needsPauseHold = true;
    }

    this.flushPauseHold();
  }

  private flushPauseHold() {
    if (!this.needsPauseHold || !this.seated) {
      return;
    }

    this.cmd({ kind: "order", order: { type: "hold" } });
    this.lastDir = { dx: 0, dy: 0 };
    this.needsPauseHold = false;
  }

  get matchResult() {
    return this.result;
  }

  get worldRef() {
    return this.world;
  }
  get player() {
    return this.playerId ? this.world.units.get(this.playerId) : undefined;
  }
  /** The currently-visible world rectangle, for the minimap viewport box. */
  get cameraView() {
    const v = this.cam.worldView;

    return {
      x: v.x,
      y: v.y + (v.height * (1 - 1 / DEPTH)) / 2,
      width: v.width,
      height: v.height / DEPTH,
    };
  }
  /** Hand the HUD any feed entries collected since the last frame, then clear. */
  drainFeed() {
    if (this.feed.length === 0) {
      return [];
    }

    const out = [...this.feed];
    this.feed.length = 0;

    return out;
  }

  private readonly applyZoom = () => {
    const standard = PhaserMath.Clamp(
      Math.max(this.scale.width / 1450, this.scale.height / 830),
      0.55,
      1.65,
    );

    this.cam.setZoom(
      presentationSettings().view === "close" ? Math.max(0.82, standard * 1.15) : standard,
    );
  };

  private bindInput() {
    this.input.mouse?.disableContextMenu();
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (!p.wasTouch) {
        this.mouseAimUntil = this.time.now + MOUSE_AIM_HOLD_MS;
      }
    });
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      resumeAudio();

      if (p.wasTouch) {
        return;
      }

      this.mouseAimUntil = this.time.now + MOUSE_AIM_HOLD_MS;

      if (this.uiBlocking || this.overHud(p)) {
        return;
      }

      if (p.leftButtonDown()) {
        this.mouseFire = true;
        this.tap = {
          lastAttackAt: this.player?.lastAttackAt ?? 0,
          until: this.time.now + EARLY_PRESS_MS,
        };
      } else if (p.rightButtonDown()) {
        this.dashToward(this.cursorDir());
      }
    });

    const release = (p: Phaser.Input.Pointer) => {
      if (!p.wasTouch && !p.leftButtonDown()) {
        this.mouseFire = false;
      }
    };

    this.input.on("pointerup", release);
    this.input.on("pointerupoutside", release);
    this.game.events.on("blur", this.dropMouseFire, this);
    this.events.once(Scenes.Events.SHUTDOWN, () => {
      this.game.events.off("blur", this.dropMouseFire, this);
    });

    const kb = this.input.keyboard;

    if (!kb) {
      return;
    }

    for (const [code, key] of ABILITY_BIND) {
      kb.on(`keydown-${code}`, () => {
        this.castSlot(key);
      });
    }

    kb.on("keydown-SPACE", (e: KeyboardEvent) => {
      e.preventDefault?.();
      this.dash();
    });

    for (const code of ["B", "H"]) {
      kb.on(`keydown-${code}`, () => {
        this.recall();
      });
    }

    const KC = Input.Keyboard.KeyCodes;
    this.moveKeys = {
      down: [kb.addKey(KC.DOWN, true), kb.addKey(KC.S, true)],
      left: [kb.addKey(KC.LEFT, true), kb.addKey(KC.A, true)],
      right: [kb.addKey(KC.RIGHT, true), kb.addKey(KC.D, true)],
      up: [kb.addKey(KC.UP, true), kb.addKey(KC.W, true)],
    };
  }

  private readonly dropMouseFire = () => {
    this.mouseFire = false;
  };

  private overHud(p: Phaser.Input.Pointer) {
    const hud: Phaser.Scene | null = this.scene.get("Hud");
    const hudInput: Phaser.Input.InputPlugin | null = hud?.input ?? null;

    return hudInput !== null && hudInput.hitTestPointer(p).length > 0;
  }

  private bindTouch() {
    this.bindPad();
  }

  private touchSpot(id: string) {
    return this.touchLayout?.touchSpot(id) ?? { x: -9999, y: -9999 };
  }

  private inTouchCluster(p: Vec2) {
    return this.touchLayout?.inTouchCluster(p) ?? false;
  }

  private bindPad() {
    const abilityButtons = ABILITY_KEYS.map((key) => ({
      aim: { deadZone: 16, radius: 84 },
      id: touchAbilityId(key),
      position: () => this.touchSpot(touchAbilityId(key)),
      radius: 32,
    }));

    this.pad = attachVirtualGamepad(this, {
      buttons: [
        {
          aim: { deadZone: 12, radius: 70 },
          id: TOUCH_FIRE,
          position: () => this.touchSpot(TOUCH_FIRE),
          radius: 50,
        },
        ...abilityButtons,
        {
          aim: { deadZone: 16, radius: 70 },
          id: TOUCH_DASH,
          position: () => this.touchSpot(TOUCH_DASH),
          radius: 30,
        },
      ],
      onFirstTouch: () => {
        resumeAudio();
      },
      render: false,
      stick: { deadZone: 10, knobRadius: 26, radius: 64, region: (p) => !this.inTouchCluster(p) },
    });
  }

  /** The live pad, for the HUD's overlay renderer. */
  get touchPad() {
    return this.pad;
  }

  private pollMovement() {
    if (this.inputPaused || this.needsPauseHold) {
      return;
    }

    if (!this.seated) {
      return;
    }

    const me = this.player;

    if (!me || !me.alive || this.uiBlocking) {
      if (this.uiBlocking && (this.lastDir.dx !== 0 || this.lastDir.dy !== 0)) {
        this.cmd({ kind: "order", order: { type: "hold" } });
      }

      this.lastDir = { dx: 0, dy: 0 };

      return;
    }

    const { dx, dy } = this.heldDirection();

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      this.aimDir = { x: dx / len, y: dy / len };
    }

    if (dx === this.lastDir.dx && dy === this.lastDir.dy) {
      return;
    }

    this.lastDir = { dx, dy };

    if (dx === 0 && dy === 0) {
      this.cmd({ kind: "order", order: { type: "hold" } });
    } else {
      this.cmd({ kind: "order", order: { dx, dy, type: "moveDir" } });
    }
  }

  private heldDirection() {
    let { dx, dy } = this.keyDirection();

    if (dx === 0 && dy === 0 && this.physPad.connected) {
      ({ dx, dy } = this.dpadDirection());
    }

    if (dx === 0 && dy === 0) {
      const d =
        (this.pad ? stickDir16(this.pad.getStick()) : null) ?? stickDir16(this.physPad.getStick());

      if (d) {
        ({ dx, dy } = d);
      }
    }

    return { dx, dy };
  }

  private keyDirection() {
    const k = this.moveKeys;
    let dx = 0;
    let dy = 0;

    if (k) {
      if (anyDown(k.left)) {
        dx -= 1;
      }

      if (anyDown(k.right)) {
        dx += 1;
      }

      if (anyDown(k.up)) {
        dy -= 1;
      }

      if (anyDown(k.down)) {
        dy += 1;
      }
    }

    return { dx, dy };
  }

  private dpadDirection() {
    let dx = 0;
    let dy = 0;

    if (this.physPad.isButtonDown("left")) {
      dx -= 1;
    }

    if (this.physPad.isButtonDown("right")) {
      dx += 1;
    }

    if (this.physPad.isButtonDown("up")) {
      dy -= 1;
    }

    if (this.physPad.isButtonDown("down")) {
      dy += 1;
    }

    return { dx, dy };
  }

  private padAim() {
    if (!this.physPad.connected) {
      return null;
    }

    const rs = this.physPad.getStick("right");

    if (!rs.active || rs.inDeadZone || rs.magnitude < 0.3) {
      return null;
    }

    return { dir: { x: Math.cos(rs.angle), y: Math.sin(rs.angle) }, mag: rs.magnitude };
  }

  private pollPadButtons() {
    if (!this.physPad.connected) {
      return;
    }

    const aim = this.padAim();

    for (const [btn, key] of PAD_CAST) {
      if (this.physPad.justPressed(btn)) {
        if (aim) {
          this.castSlotAimed(key, aim.dir, Math.max(0.4, aim.mag));
        } else {
          this.castSlot(key, true);
        }
      }
    }

    if (this.physPad.justPressed("a") || this.physPad.justPressed("lb")) {
      this.dash();
    }
  }

  private pollTouchAbilities() {
    const { pad } = this;

    if (!pad) {
      return;
    }

    this.aimGuide = null;

    for (const key of ABILITY_KEYS) {
      const id = touchAbilityId(key);
      const released = pad.releasedAim(id);

      if (released) {
        if (released.inDeadZone) {
          this.castSlot(key, true);
        } else {
          this.castSlotAimed(key, aimVec(released), Math.max(0.2, released.magnitude));
        }
      }

      const live = pad.getAim(id);

      if (live.active && !live.inDeadZone) {
        this.aimGuide = { dir: aimVec(live), key, mag: Math.max(0.2, live.magnitude) };
      }
    }

    const dashRelease = pad.releasedAim(TOUCH_DASH);

    if (dashRelease) {
      if (dashRelease.inDeadZone) {
        this.dash();
      } else {
        this.dashToward(aimVec(dashRelease));
      }
    }

    const dashLive = pad.getAim(TOUCH_DASH);

    if (dashLive.active && !dashLive.inDeadZone) {
      this.aimGuide = { dir: aimVec(dashLive), key: "dash", mag: 1 };
    }
  }

  private cursorDir() {
    const me = this.player;

    if (!me) {
      return this.aimDir;
    }

    const p = this.input.activePointer;
    const at = this.view.cursor(p.x, p.y, 35);
    const dx = at.x - me.x;
    const dy = at.y - me.y;
    const d = Math.hypot(dx, dy);

    return d < 8 ? this.aimDir : { x: dx / d, y: dy / d };
  }

  private autoAimDir(me: Unit) {
    const reach = me.attackRange + AUTO_AIM_PAD;
    const foe = this.nearestEnemyHero(me, reach) ?? this.nearestEnemy(me, reach, true);

    if (!foe) {
      return this.aimDir;
    }

    const dx = foe.x - me.x;
    const dy = foe.y - me.y;
    const d = Math.hypot(dx, dy) || 1;

    return { x: dx / d, y: dy / d };
  }

  private pollAim() {
    const me = this.player;
    const able = me?.alive === true && !this.uiBlocking && !this.inputPaused && this.seated;
    const trigger = me && able ? this.readTrigger(me) : { dir: null, firing: false };

    if (trigger.dir) {
      this.fireAim = trigger.dir;
      this.aimDir = trigger.dir;
    }

    this.firing = trigger.firing;
    this.sendAim();
  }

  private touchTrigger() {
    const touch = this.pad?.getAim(TOUCH_FIRE);

    if (touch?.active !== true) {
      return null;
    }

    if (touch.inDeadZone) {
      return { auto: true, dir: null };
    }

    const dir = aimVec(touch);
    this.aimGuide ??= { dir, key: "fire", mag: 1 };

    return { auto: false, dir };
  }

  private padTrigger(padAim: { dir: Vec2 } | null) {
    if (!this.physPad.connected) {
      return null;
    }

    const rt = this.physPad.isButtonDown("rt") || this.physPad.buttonValue("rt") > 0.35;

    if (!rt) {
      return null;
    }

    return { auto: padAim === null, dir: padAim?.dir ?? null };
  }

  private readTrigger(me: Unit) {
    const padAim = this.padAim();
    let pull = this.touchTrigger() ?? this.padTrigger(padAim);

    const tapped = this.tap !== null && this.time.now < this.tap.until;

    if (tapped && me.lastAttackAt !== this.tap?.lastAttackAt) {
      this.tap = null;
    }

    if (!pull && (this.mouseFire || (tapped && this.tap !== null))) {
      pull = { auto: false, dir: this.cursorDir() };
    }

    const dir = pull?.auto === true ? this.autoAimDir(me) : (pull?.dir ?? null);

    return { dir: dir ?? padAim?.dir ?? null, firing: pull !== null };
  }

  private sendAim() {
    const { firing, fireAim, sentAim } = this;
    const { now } = this.time;

    const turned =
      Math.abs(Math.atan2(fireAim.y, fireAim.x) - Math.atan2(sentAim.y, sentAim.x)) % (Math.PI * 2);

    const moved = Math.min(turned, Math.PI * 2 - turned) > AIM_RESEND_RAD;

    if (firing === sentAim.firing && !(firing && moved && now - sentAim.at >= AIM_RESEND_MS)) {
      return;
    }

    if (!this.seated || (firing && this.player?.alive !== true)) {
      return;
    }

    this.sentAim = { at: now, firing, x: fireAim.x, y: fireAim.y };
    this.cmd({ firing, kind: "aim", x: fireAim.x, y: fireAim.y });
  }

  /** Quick dodge in the held/facing direction (host validates the cooldown).
   *  Public: the HUD dash box taps it too. */
  dash() {
    const moving = this.lastDir.dx !== 0 || this.lastDir.dy !== 0;
    this.dashToward(moving ? { x: this.lastDir.dx, y: this.lastDir.dy } : this.aimDir);
  }

  private dashToward(dir: Vec2) {
    const me = this.player;

    if (!me || !me.alive || this.uiBlocking) {
      return;
    }

    if (
      this.early(me, { kind: "dash" }, () => {
        this.dashToward(dir);
      })
    ) {
      return;
    }

    this.cmd({ dx: dir.x, dy: dir.y, kind: "dash" });
  }

  private collectFeed() {
    const { now } = this.time;
    const me = this.player;

    for (const fx of this.world.fx) {
      if (fx.t === "kill") {
        this.feed.push({
          at: now,
          killer: fx.killer,
          kind: "kill",
          team: fx.team,
          victim: fx.victim,
        });
      } else if (fx.t === "notify") {
        this.feed.push({
          at: now,
          kind: "notify",
          priority: "objective",
          text: fx.text,
          tone: fx.tone,
        });
      } else if (fx.t === "teamGold") {
        this.pushBossNotice(fx, now);
      } else if (fx.t === "structureDown") {
        this.feed.push({
          kind: "notify",
          ...structureAnnouncement(this.world, fx, me?.team ?? null),
          at: now,
        });
      } else if (fx.t === "hit") {
        this.noteHit(fx, now);
      } else if (
        fx.t === "death" &&
        fx.kind === "hero" &&
        !this.online &&
        me &&
        dist2(me, fx) < 900 * 900
      ) {
        this.hitStopUntil = now + 110;
      }
    }

    if (this.feed.length > 40) {
      this.feed.splice(0, this.feed.length - 40);
    }
  }

  private noteHit(fx: Extract<FxEvent, { t: "hit" }>, now: number) {
    const me = this.player;
    const target = this.world.units.get(fx.targetId);

    if (!me || !target) {
      return;
    }

    if (me.hero && fx.attackerHero === me.hero.defId && isEnemy(me, target)) {
      this.damageDealt += fx.amount;
    }

    const weight = target === me ? Math.min(1, (fx.amount / me.maxHp) * 7) : 0;

    if (weight > 0.1) {
      this.hurt = { at: now, weight: Math.max(weight, 0.25) };
    }
  }

  private pushBossNotice(fx: Extract<FxEvent, { t: "teamGold" }>, now: number) {
    if (fx.source !== "boss") {
      return;
    }

    const ours = this.player?.team === fx.team;
    const buff = SIEGE.bossBuffPct;

    if (ours) {
      this.feed.push({
        at: now,
        kind: "notify",
        priority: "major",
        text: `${BOSS_NAME} falls! +${fx.amount} gold each, +${buff}% might`,
        tone: "good",
      });

      return;
    }

    this.feed.push({
      at: now,
      kind: "notify",
      priority: "major",
      text: `Enemies slew ${BOSS_NAME}: they hit ${buff}% harder`,
      tone: "bad",
    });
  }

  /** HUD button: return to the fountain (same as the H key). */
  recall() {
    this.cmd({ kind: "order", order: { type: "fountain" } });
  }

  /** HUD minimap → world: order the hero to travel to a clicked map point. */
  moveToWorldPoint(x: number, y: number) {
    const me = this.player;

    if (!me || !me.alive) {
      return;
    }

    this.lastDir = { dx: 0, dy: 0 };
    this.cmd({ kind: "order", order: { to: { x, y }, type: "attackMove" } });
  }

  private early(me: Unit, action: Action, again: () => void) {
    this.heldPress = null;
    const { now } = this.world;
    const { hero } = me;

    if (!hero || !this.amHost || actionAvailability(me, now, action).kind === "available") {
      return false;
    }

    const readyAt = action.kind === "dash" ? hero.dashReadyAt : hero.abilities[action.key].readyAt;
    const wait = readyAt - now;

    if (wait > 0 && wait <= EARLY_PRESS_MS) {
      this.heldPress = { again, at: readyAt };
    } else {
      sfx.refuse();
    }

    return true;
  }

  private runHeldPress() {
    const held = this.heldPress;

    if (!held || this.world.now < held.at) {
      return;
    }

    this.heldPress = null;

    if (this.player?.alive === true && !this.inputPaused) {
      held.again();
    }
  }

  /** Cast an ability, aimed at the mouse cursor (any direction, incl. diagonals).
   *  Keyboard players who steer with the arrow keys free-aim along their facing.
   *  `fromHud` marks casts tapped on a HUD slot — there the pointer sits on the
   *  button, not the battlefield, so aim at the nearest enemy / along facing. */
  castSlot(key: AbilityKey, fromHud = false) {
    const me = this.player;

    if (!me || !me.alive || !me.hero || this.uiBlocking) {
      return;
    }

    if (
      this.early(me, { key, kind: "ability" }, () => {
        this.castSlot(key, fromHud);
      })
    ) {
      return;
    }

    const def = HERO_BY_ID[me.hero.defId]?.abilities[key];

    if (!def) {
      return;
    }

    const cursor = this.view.cursor(this.input.activePointer.x, this.input.activePointer.y);

    if (def.targeting === "unit") {
      const target = this.unitCastTarget(me, def, cursor, fromHud);

      if (target) {
        this.cmd({ key, kind: "cast", targetId: target.id });
      }
    } else if (def.targeting === "point") {
      this.cmd({ key, kind: "cast", point: this.pointCastAim(me, def.castRange, cursor, fromHud) });
    } else {
      this.cmd({ key, kind: "cast" });
    }
  }

  /** Cast along a dragged direction (touch aim stick, controller right stick):
   *  `mag` 0–1 is how far toward the ability's range. */
  castSlotAimed(key: AbilityKey, dir: Vec2, mag: number) {
    const me = this.player;

    if (!me || !me.alive || !me.hero || this.uiBlocking) {
      return;
    }

    if (
      this.early(me, { key, kind: "ability" }, () => {
        this.castSlotAimed(key, dir, mag);
      })
    ) {
      return;
    }

    const def = HERO_BY_ID[me.hero.defId]?.abilities[key];

    if (!def) {
      return;
    }

    if (def.targeting === "point") {
      const r = def.castRange * mag;
      this.cmd({ key, kind: "cast", point: { x: me.x + dir.x * r, y: me.y + dir.y * r } });
    } else if (def.targeting === "unit") {
      const target = this.unitAlong(me, def, dir) ?? this.unitCastTarget(me, def, me, true);

      if (target) {
        this.cmd({ key, kind: "cast", targetId: target.id });
      }
    } else {
      this.cmd({ key, kind: "cast" });
    }
  }

  private unitAlong(me: Unit, def: AbilityDef, dir: Vec2) {
    const wantAlly = def.effect === "brewkeeper:Q";
    let best: Unit | undefined;
    let bestScore = Infinity;
    const reach = def.castRange + 60;

    for (const u of this.world.units.values()) {
      const ok = wantAlly
        ? u.kind === "hero" && !isEnemy(me, u) && u !== me
        : isEnemy(me, u) && u.creep?.crystal === undefined;

      if (!ok || !u.alive || (u.kind === "structure" && u.structure?.attackable !== true)) {
        continue;
      }

      const dx = u.x - me.x;
      const dy = u.y - me.y;
      const along = dx * dir.x + dy * dir.y;
      const off = Math.abs(dx * dir.y - dy * dir.x);

      if (along < -20 || along > reach + u.radius || off > 90 + u.radius) {
        continue;
      }

      const score = off * 2 + along * 0.3 + (u.kind === "hero" ? 0 : 120);

      if (score < bestScore) {
        bestScore = score;
        best = u;
      }
    }

    return best;
  }

  private unitCastTarget(me: Unit, def: AbilityDef, cursor: Vec2, fromHud: boolean) {
    const wantAlly = def.effect === "brewkeeper:Q";

    const hovered = fromHud
      ? undefined
      : this.unitAt(cursor.x, cursor.y, (u) =>
          wantAlly ? !isEnemy(me, u) && u.kind === "hero" && u.alive : isEnemy(me, u) && u.alive,
        );

    if (hovered) {
      return hovered;
    }

    const dx = cursor.x - me.x;
    const dy = cursor.y - me.y;
    const len = Math.hypot(dx, dy);

    const along =
      fromHud || len < 1 ? undefined : this.unitAlong(me, def, { x: dx / len, y: dy / len });

    if (along) {
      return along;
    }

    return wantAlly
      ? (this.lowestAllyInRange(me, def.castRange) ?? me)
      : this.nearestEnemy(me, def.castRange);
  }

  private pointCastAim(me: Unit, r: number, cursor: Vec2, fromHud: boolean) {
    if (r <= 0) {
      return { x: me.x, y: me.y };
    }

    if (fromHud) {
      return this.touchAimPoint(me, r);
    }

    if (this.time.now > this.mouseAimUntil) {
      return { x: me.x + this.aimDir.x * r, y: me.y + this.aimDir.y * r };
    }

    const dx = cursor.x - me.x;
    const dy = cursor.y - me.y;
    const d = Math.hypot(dx, dy);

    return d > r && d > 0 ? { x: me.x + (dx / d) * r, y: me.y + (dy / d) * r } : cursor;
  }

  private aimDirection() {
    const me = this.player;

    if (me?.alive !== true) {
      return null;
    }

    if (this.firing || this.padAim()) {
      return this.fireAim;
    }

    if (this.time.now > this.mouseAimUntil) {
      return null;
    }

    return this.cursorDir();
  }

  private guideFor(g: GameScene["aimGuide"]) {
    const me = this.player;

    if (!g || me?.alive !== true || !me.hero) {
      return null;
    }

    if (g.key === "fire") {
      return { area: 0, dir: g.dir, kind: "line", len: me.attackRange + 80 } satisfies AimGuide;
    }

    if (g.key === "dash") {
      return { area: 0, dir: g.dir, kind: "line", len: 210 } satisfies AimGuide;
    }

    const def = HERO_BY_ID[me.hero.defId]?.abilities[g.key];

    if (!def) {
      return null;
    }

    const area = valAt(def.values.radius, me.hero.abilities[g.key].rank);

    if (def.targeting === "point") {
      const kind = area > 0 ? "area" : "line";

      return { area, dir: g.dir, kind, len: def.castRange * g.mag } satisfies AimGuide;
    }

    if (def.targeting === "unit") {
      return { area: 0, dir: g.dir, kind: "line", len: def.castRange } satisfies AimGuide;
    }

    return { area: area || 220, dir: g.dir, kind: "self", len: 0 } satisfies AimGuide;
  }

  private touchAimPoint(me: Unit, r: number) {
    const foe = this.nearestEnemyHero(me, r) ?? this.nearestEnemy(me, r);

    if (foe) {
      return { x: foe.x, y: foe.y };
    }

    return { x: me.x + this.aimDir.x * r, y: me.y + this.aimDir.y * r };
  }

  private nearestEnemyHero(me: Unit, range: number) {
    let best: Unit | undefined;
    let bestD = range * range;

    for (const u of this.world.units.values()) {
      if (!isEnemy(me, u) || !u.alive || u.kind !== "hero") {
        continue;
      }

      const d = dist2(me, u);

      if (d < bestD) {
        bestD = d;
        best = u;
      }
    }

    return best;
  }

  private lowestAllyInRange(me: Unit, range: number) {
    let best: Unit | undefined;
    let bestPct = 1.01;
    const r2 = range * range;

    for (const u of this.world.units.values()) {
      if (u.kind !== "hero" || !u.alive || isEnemy(me, u)) {
        continue;
      }

      if (dist2(me, u) > r2) {
        continue;
      }

      const pct = u.hp / u.maxHp;

      if (pct < bestPct) {
        bestPct = pct;
        best = u;
      }
    }

    return best;
  }

  /** Armory: buy the next tier of an upgrade (at the fountain). */
  buyUpgradeForPlayer(id: UpgradeId) {
    if (this.result || !this.seated) {
      return false;
    }

    if (this.amHost && this.net) {
      this.prepareOnlineHost(this.net);
    }

    if (this.world.phase === "ended") {
      return false;
    }

    const me = this.player;

    if (this.amHost && me) {
      return buyUpgrade(this.world, me, id);
    }

    this.cmd({ id, kind: "upgrade" });

    return true;
  }

  private unitAt(x: number, y: number, pred: (u: Unit) => boolean) {
    let best: Unit | undefined;
    let bestD = Infinity;

    for (const u of this.world.units.values()) {
      if (!pred(u)) {
        continue;
      }

      if (u.kind === "structure" && u.structure?.attackable !== true) {
        continue;
      }

      const r = (u.radius + 28) * (u.radius + 28);
      const ly = u.y - (u.structure ? 66 : 32);
      const d = dist2({ x, y }, { x: u.x, y: ly });

      if (d <= r && d < bestD) {
        bestD = d;
        best = u;
      }
    }

    return best;
  }

  private updateTargetReticle() {
    const me = this.player;

    if (!me || !me.alive) {
      this.view.setTarget("");

      return;
    }

    this.view.setTarget(this.reticleTarget(me)?.id ?? "");
  }

  private reticleTarget(me: Unit) {
    if (me.order.type === "attackUnit") {
      const t = this.world.units.get(me.order.targetId);

      if (t && t.alive && isEnemy(me, t)) {
        return t;
      }
    }

    if (me.pendingAttack) {
      const t = this.world.units.get(me.pendingAttack.targetId);

      if (t && t.alive && isEnemy(me, t)) {
        return t;
      }
    }

    if (me.order.type === "idle" || me.order.type === "hold" || me.order.type === "attackMove") {
      const t = this.engageTarget(me);

      if (t) {
        return t;
      }
    }

    const p = this.input.activePointer;
    const wp = this.view.cursor(p.x, p.y);

    return this.unitAt(wp.x, wp.y, (u) => isEnemy(me, u) && u.alive);
  }

  private engageTarget(me: Unit) {
    let best: Unit | undefined;
    let bestD = Infinity;

    for (const u of this.world.units.values()) {
      if (!isEnemy(me, u) || !u.alive) {
        continue;
      }

      if (u.kind === "structure" && u.structure?.attackable !== true) {
        continue;
      }

      if (u.statuses.some((s) => s.kind === "untargetable")) {
        continue;
      }

      const reach = me.attackRange + me.radius + u.radius + 30;
      const d = dist2(me, u);

      if (d <= reach * reach && d < bestD) {
        bestD = d;
        best = u;
      }
    }

    return best;
  }

  private nearestEnemy(me: Unit, range: number, anyTarget = false) {
    let best: Unit | undefined;
    let bestD = range * range;

    for (const u of this.world.units.values()) {
      if (!isEnemy(me, u) || !u.alive) {
        continue;
      }

      if (u.kind === "structure" && !(anyTarget && u.structure?.attackable === true)) {
        continue;
      }

      if (u.creep?.crystal !== undefined && !anyTarget) {
        continue;
      }

      const d = dist2(me, u);

      if (d < bestD) {
        bestD = d;
        best = u;
      }
    }

    return best;
  }

  override update(_t: number, deltaMs: number) {
    const dt = Math.min(0.05, deltaMs / 1000);
    this.pad?.update();
    this.flushPauseHold();
    this.physPad.update();

    if (!this.inputPaused) {
      this.pollPadButtons();
      this.pollTouchAbilities();
    }

    this.runHeldPress();
    this.pollMovement();
    this.pollAim();

    if (this.online) {
      this.tickOnline(deltaMs);
    } else {
      this.tickHost(deltaMs);
    }

    this.flushPauseHold();

    this.collectFeed();
    this.updateTargetReticle();
    this.view.setAim(this.aimDirection());
    this.view.setAimGuide(this.guideFor(this.aimGuide));
    this.updateCamera(dt);
    this.view.sync(this.world, dt);
    updateSoundscape(
      this.result
        ? { kind: "ended", time: this.world.now / 1000 }
        : readSoundscape(this.world, this.playerId),
    );

    if (this.world.phase === "ended" && !this.ended) {
      this.ended = true;
      this.showResult();
    }
  }

  private tickHost(deltaMs: number) {
    if (this.time.now < this.hitStopUntil) {
      return;
    }

    const now = performance.now();
    const elapsed = this.hostClock === null ? deltaMs : now - this.hostClock;
    this.hostClock = now;
    this.easeOff(elapsed);
    this.acc += Math.max(0, elapsed) / 1000;
    const stampNow = this.net?.serverNow(now) ?? now;
    let steps = 0;

    while (this.acc >= SIM_DT && steps < SIM_STEPS_MAX) {
      this.acc -= SIM_DT;
      steps += 1;
      this.hostTick += 1;
      this.playGuestInputs();
      this.rememberPositions();
      step(this.world, SIM_DT);
      this.shipStep(stampNow - this.acc * 1000);
    }

    if (this.acc >= SIM_DT) {
      const skipped = Math.floor(this.acc / SIM_DT);
      this.acc -= skipped * SIM_DT;
      this.hostTick += skipped;
    }
  }

  private rememberPositions() {
    this.prevPos.clear();

    for (const u of this.world.units.values()) {
      if (u.kind !== "structure") {
        this.prevPos.set(u.id, { x: u.x, y: u.y });
      }
    }

    for (const p of this.world.projectiles.values()) {
      this.prevPos.set(p.id, { x: p.x, y: p.y });
    }
  }

  private readonly poseOf = (id: string) => {
    if (!this.amHost) {
      return null;
    }

    const cur = this.world.units.get(id) ?? this.world.projectiles.get(id);

    if (!cur) {
      return null;
    }

    const off = this.easing.get(id);
    const prev = this.prevPos.get(id) ?? cur;
    const dx = cur.x - prev.x;
    const dy = cur.y - prev.y;

    const k =
      dx * dx + dy * dy > TELEPORT_PX * TELEPORT_PX ? 1 : PhaserMath.Clamp(this.acc / SIM_DT, 0, 1);

    if (!off && k === 1) {
      return null;
    }

    return { x: prev.x + dx * k + (off?.x ?? 0), y: prev.y + dy * k + (off?.y ?? 0) };
  };

  private shipStep(stamp: number) {
    this.lastStamp = Math.round(stamp);
    const { net } = this;

    if (
      !this.online ||
      net === null ||
      net.playerId === undefined ||
      net.playerId === null ||
      net.playerId === "" ||
      !this.amHost
    ) {
      return;
    }

    const fx = [...this.netFx, ...this.world.fx.slice(this.fxShipped)];
    this.netFx = [];
    this.fxShipped = this.world.fx.length;

    if (Object.keys(net.players).length < 2) {
      return;
    }

    const tick = this.encoder.encode(this.world, this.lastStamp, fx, this.ackRows(net));
    net.sendEvent(TICK_EVENT, tick, { except: net.playerId });
  }

  private ackRows(net: MultiplayerClient) {
    const rows: [string, number, number][] = [];

    for (const [ownerId, { buffer }] of this.inputs) {
      const heroId = `h-${ownerId}`;

      if (buffer.ack > 0 && ownerId in net.players && this.world.units.has(heroId)) {
        rows.push([heroId, buffer.ack, Math.round(this.world.now - buffer.ackAt)]);
      }
    }

    return rows;
  }

  private publishKeyframe(net: MultiplayerClient) {
    net.updateSharedState({
      snap: structuredClone(encodeWorld(this.world)),
      snapAt: this.lastStamp,
    });
    this.keyframeStamp = this.lastStamp;
    this.keyframeAt = performance.now();
    this.keyframePhase = this.world.phase;
    this.encoder.reset(this.world);
  }

  private rosterChanged(net: MultiplayerClient) {
    const sig = Object.entries(net.players)
      .map(([id, p]) => `${id}:${p.connected === false ? 0 : 1}`)
      .join(",");

    const changed = sig !== this.rosterSig;
    this.rosterSig = sig;

    return changed;
  }

  private tickOnline(deltaMs: number) {
    const { net } = this;

    if (!net || net.connectionStatus !== "connected") {
      return;
    }

    if (!this.joinedSelf && net.playerId !== null && net.playerId !== "") {
      this.joinedSelf = true;
      const playerId = `h-${net.playerId}`;

      if (this.playerId !== playerId) {
        this.lastDir = { dx: 0, dy: 0 };
      }

      this.playerId = playerId;
      this.view.playerHeroId = this.playerId;
      net.sendEvent(INTENT_EVENT, { defId: this.heroChoice, kind: "join" } satisfies Intent);
      this.joinResendAt = this.time.now + 3000;
    }

    if (this.joinedSelf && this.time.now >= this.joinResendAt) {
      this.joinResendAt = this.time.now + 3000;
      net.sendEvent(INTENT_EVENT, { defId: this.heroChoice, kind: "join" } satisfies Intent);
    }

    if (this.amHost) {
      if (!net.serverClock.synced) {
        return;
      }

      this.prepareOnlineHost(net);

      if (net.playerId !== null && net.playerId !== "" && (this.picks[net.playerId] ?? "") === "") {
        this.picks[net.playerId] = this.heroChoice;
      }

      if (this.world.phase !== "ended") {
        this.reconcileOnlineHeroes();
      }

      if (this.rosterChanged(net)) {
        this.publishKeyframe(net);
      }

      this.tickHost(deltaMs);
      this.netFx.push(...this.world.fx.slice(this.fxShipped));
      this.fxShipped = 0;

      if (
        this.world.phase !== this.keyframePhase ||
        performance.now() - this.keyframeAt >= KEYFRAME_MS
      ) {
        this.publishKeyframe(net);
      }

      const me = this.player;

      if (me) {
        this.view.playerTeam = me.team;
      }
    } else {
      this.followHost(net);
    }
  }

  private followHost(net: MultiplayerClient) {
    const { mirror, predictor } = this;

    if (!mirror || !predictor) {
      return;
    }

    this.worldIsSim = false;
    const now = performance.now();
    mirror.frame(now, this.playerId);
    const host = mirror.latest;

    if (this.restateOrder && host && net.hostId !== null && net.hostId !== "" && this.seated) {
      this.restate(predictor);
    }

    const silent = mirror.lastTickAt > 0 && now - mirror.lastTickAt > INPUT_STARVED_MS;
    predictor.frame(host?.units.get(this.playerId), host, now, silent);
    predictor.draw(this.world);
    placeFollowers(this.world);

    if (
      this.seated &&
      (predictor.walking || this.sentAim.firing) &&
      now - this.lastSentAt >= INPUT_KEEPALIVE_MS
    ) {
      this.sendGuest({ kind: "keep" });
    }

    this.watchHostStall(mirror.lastTickAt, now);

    if (this.ended && this.world.phase !== "ended") {
      this.resumeMatch();
    }

    const me = this.player;

    if (me) {
      this.view.playerTeam = me.team;
    }
  }

  private restate(predictor: HeroPredictor) {
    this.restateOrder = false;
    predictor.hostChanged();
    const { pose, order } = predictor;

    if (pose) {
      this.sendGuest({ kind: "pose", x: pose.x, y: pose.y });
    }

    if (order) {
      this.cmd({ kind: "order", order });
    }
  }

  private watchHostStall(lastTickAt: number, now: number) {
    if (lastTickAt === 0 || now - lastTickAt < HOST_STALL_MS || this.world.phase === "ended") {
      this.stallShown = false;

      return;
    }

    if (this.stallShown) {
      return;
    }

    this.stallShown = true;
    this.feed.push({
      at: this.time.now,
      kind: "notify",
      priority: "major",
      text: "HOST CONNECTION LOST — WAITING FOR A NEW HOST",
      tone: "bad",
    });
  }

  private updateCamera(dt: number) {
    const me = this.player;

    const fallback =
      this.world.units.get(`${me?.team === "dire" ? "d" : "r"}-ancient`) ??
      this.world.units.get("r-ancient");

    const { winner } = this.world;
    const fallen = winner && !reducedMotion() ? BASES[enemyOf(winner)].ancient : null;
    const target = fallen ?? (me && me.alive ? (this.poseOf(me.id) ?? me) : fallback);

    if (!target) {
      return;
    }

    const { cam } = this;
    const hw = cam.width / (2 * cam.zoom);
    const hh = cam.height / (2 * cam.zoom * DEPTH);
    const cx = PhaserMath.Clamp(target.x, hw, WORLD.width - hw);
    const cy = PhaserMath.Clamp(target.y, hh, WORLD.height - hh);
    const sx = cx - cam.width / 2;
    const sy = cy - cam.height / 2;

    if (this.followGo) {
      const k = 1 - (fallen ? 0.004 : 0.0001) ** dt;
      cam.setScroll(PhaserMath.Linear(cam.scrollX, sx, k), PhaserMath.Linear(cam.scrollY, sy, k));
    } else {
      cam.setScroll(sx, sy);
      this.followGo = true;
    }

    cam.setScroll(cam.scrollX + this.view.shakeX, cam.scrollY + this.view.shakeY);
    cam.setRotation(this.view.shakeRot);
  }

  private showResult() {
    const me = this.player;
    const h = me?.hero;
    const def = h ? HERO_BY_ID[h.defId] : undefined;
    const { winner } = this.world;
    const common = { duration: this.world.gameTime };

    if (me && h && def && winner) {
      const win = winner === me.team;
      this.result = {
        ...common,
        armory: UPGRADES.reduce((a, up) => a + h.upgrades[up.id], 0),
        assists: h.assists,
        deaths: h.deaths,
        gold: h.gold,
        heroId: h.defId,
        heroName: def.name,
        heroTitle: def.title,
        kills: h.kills,
        kind: "assigned",
        outcome: win ? "victory" : "defeat",
        role: def.role,
        team: me.team,
        winner,
      };
      sfx.victory(win);
    } else {
      this.result = { ...common, kind: "unassigned", winner };
    }

    this.uiBlocking = true;
    this.pad?.destroy();
    this.pad = null;
  }

  /** Only the simulating client can start the next match; a promoted guest
   *  earns the button while it sits on the result screen. */
  get canReplay() {
    return this.result !== null && this.amHost;
  }

  /** Result buttons share their existing once-click/40ms response in Hud. */
  leaveResult(action: "again" | "menu") {
    if (!this.result || (action === "again" && !this.canReplay)) {
      return;
    }

    if (action === "again") {
      if (this.online) {
        this.rematch();
      } else {
        this.scene.stop("Hud");
        this.scene.start("Game", { heroId: this.heroChoice, online: false });
      }
    } else {
      this.net?.destroy();
      this.scene.stop("Hud");
      this.scene.start("Menu");
    }
  }

  private rematch() {
    restoreHostState(this.world, null);
    this.assign = {};
    this.netFx = [];
    this.fxShipped = 0;
    this.inputs.clear();
    this.prevPos.clear();
    this.easing.clear();
    this.acc = 0;
    this.hostClock = null;

    if (this.net) {
      this.publishKeyframe(this.net);
    }

    this.resumeMatch();
  }

  private resumeMatch() {
    this.result = null;
    this.ended = false;
    this.uiBlocking = false;
    this.followGo = false;

    if (!this.pad) {
      this.bindPad();
    }

    this.scene.stop("Hud");
    this.scene.launch("Hud", { game: this });
  }

  private playScore() {
    const h = this.player?.hero;

    return h ? Math.round(this.damageDealt) + h.kills * 500 + h.assists * 200 : 0;
  }

  private netDiagnostics() {
    const id = this.net?.playerId;

    if (!this.online || id === undefined || id === null || id === "") {
      return null;
    }

    const drawn: NetDiagnostics["drawn"] = {};

    for (const u of this.world.units.values()) {
      const h = u.hero;

      if (h && !h.isBot && u.alive && u.id !== this.playerId) {
        const { x, y } = this.poseOf(u.id) ?? u;
        drawn[h.ownerId] = { x, y };
      }
    }

    const me = this.player;
    const self = me?.alive === true ? (this.poseOf(me.id) ?? me) : null;

    const net: NetDiagnostics = { drawn, id, self: self ? { x: self.x, y: self.y } : null };

    return net;
  }

  diagnostics() {
    const me = this.player;
    const h = me?.hero;

    return {
      complete: this.world.phase === "ended",
      entities: this.world.units.size,
      frame: this.game.loop.frame,
      fx: this.view.fxCounts(),
      net: this.netDiagnostics(),
      phase: this.world.phase,
      player: me
        ? {
            alive: me.alive,
            hp: Math.round(me.hp),
            hpPct: Math.round((me.hp / me.maxHp) * 100) / 100,
            respawnInSec: me.alive || !h ? 0 : Math.ceil((h.respawnAt - this.world.now) / 1000),
            x: Math.round(me.x),
            y: Math.round(me.y),
          }
        : undefined,
      score: this.playScore() - this.scoreBaseline,
      stats: h
        ? {
            assists: h.assists,
            damageDealt: Math.round(this.damageDealt),
            deaths: h.deaths,
            gold: Math.floor(h.gold),
            kills: h.kills,
          }
        : undefined,
      ...(me ? this.sense(this.world, me, this.cameraView) : undefined),
    };
  }

  /** The handle tools/two-client.mts drives as `window.__moba`. */
  debugHandle() {
    return {
      cast: (key: AbilityKey, point?: { x: number; y: number }, targetId?: string) => {
        const me = this.player;

        if (me) {
          castAbility(this.world, me, { key, point, targetId });
        }
      },
      encode: () => encodeWorld(this.world),
      kill: (id: string) => {
        const u = this.world.units.get(id);

        if (!u) {
          return;
        }

        if (u.structure) {
          u.structure.attackable = true;
        }

        dealDamage(this.world, this.player ?? null, u, 1e9, "pure", {});
      },
      netcode: () => ({
        correction: this.predictor?.correction ?? null,
        predicted: this.predictor?.hero
          ? { x: this.predictor.hero.x, y: this.predictor.hero.y }
          : null,
        synced: this.net?.serverClock.synced ?? false,
      }),
      online: () => {
        const { net } = this;

        return net
          ? {
              hostId: net.hostId,
              id: net.playerId,
              isHost: net.isHost,
              players: Object.keys(net.players),
              status: net.connectionStatus,
            }
          : null;
      },
      order: (o: Order) => {
        const me = this.player;

        if (me) {
          issueOrder(this.world, me, o);
        }
      },
      player: () => this.player,
      scene: this,
      step: (n: number) => {
        for (let i = 0; i < n; i += 1) {
          step(this.world, SIM_DT);
        }
      },
      world: this.world,
    };
  }

  private installDebug() {
    window.__moba = this.debugHandle();
  }
}

declare global {
  interface Window {
    /** DEV-only hook for headless verification. */
    __moba?: ReturnType<GameScene["debugHandle"]>;
  }
}
