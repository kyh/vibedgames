import { FixedRate, Interpolator, lerp, lerpAngle, parseJson } from "@vibedgames/multiplayer";
import type { JsonRecord, JsonValue, MultiplayerClient } from "@vibedgames/multiplayer";
import type * as THREE from "three";

import { play, setDrone } from "./audio/sfx.ts";
import {
  TAU,
  V,
  bearing,
  clamp,
  damp,
  forward,
  mix,
  nearest,
  round1,
  round2,
  smooth,
} from "./core/math.ts";
import type { Frame, Input } from "./input.ts";
import {
  arr,
  hasFlag,
  num,
  packFoe,
  packRun,
  rec,
  str,
  unpackFoe,
  unpackPilot,
  unpackRun,
} from "./net/wire.ts";
import type { FoeFrame, PilotFrame } from "./net/wire.ts";
import { drawPlane } from "./render/scene.ts";
import type { PlanePose, Stage } from "./render/scene.ts";
import { weatherFor } from "./render/sky.ts";
import { uniforms } from "./render/materials.ts";
import { closestCover } from "./sim/arena.ts";
import { Director, LAUNCH_TIME, STEPS, hullOf, newRun, patrolTotal } from "./sim/mission.ts";
import type { Reward, Run } from "./sim/mission.ts";
import type { Foe, FoeShot, Prey } from "./sim/foes.ts";
import {
  RECOVER_TIME,
  chooseTarget,
  createPilot,
  place,
  respawnPoint,
  stepPilot,
  stepShots,
} from "./sim/pilot.ts";
import type { Pilot, PilotHooks, PilotWorld } from "./sim/pilot.ts";
import { HANGAR, SPECIALS, levelAt, roleAt } from "./sim/planes.ts";
import { CORE_MOUNT, ENGINE_MOUNTS, mountPoint } from "./sim/ship.ts";
import { kindNamed, shot } from "./sim/types.ts";
import type { FoeKind, FoeView, HitKind, Shot } from "./sim/types.ts";
import type { Blip, Bracket, Caption, HudState, Results, Tag } from "./ui/hud.ts";

const STEP = 1 / 60;
const HOST_HZ = 15;
const PILOT_HZ = 20;
const CLOCK_SANE = 1e9;
const GUEST_LEAD = 0.32;
const QUIET_MS = 2500;

interface HostFrame {
  foes: Map<string, FoeFrame>;
  acks: Record<string, number>;
}

type PilotPose = PilotFrame;

interface Remote {
  id: string;
  interp: Interpolator<PilotPose>;
  life: number;
  drawn: PilotPose | null;
  shots: number;
  p: THREE.Vector3;
  v: THREE.Vector3;
  plasma: { ids: string[]; age: number } | null;
  flame: number;
  tether: { id: string; age: number } | null;
  queue: { t: number; k: number; ids: string[] }[];
  gadget: { at: number; kind: number; last: number; run: number } | null;
  downSince: number;
  stageSnap: number;
  aliveAt: number;
  track: { p: THREE.Vector3; at: number; snapAt: number } | null;
}

interface Queued {
  t: number;
  shots: Shot[];
}

const lerpFoe = (a: FoeFrame, b: FoeFrame, t: number) => ({
  ...(t < 1 ? a : b),
  bank: lerpAngle(a.bank, b.bank, t),
  pitch: lerp(a.pitch, b.pitch, t),
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  yaw: lerpAngle(a.yaw, b.yaw, t),
  z: lerp(a.z, b.z, t),
});

const lerpHost = (a: HostFrame, b: HostFrame, t: number) => {
  const foes = new Map<string, FoeFrame>();

  for (const [id, fb] of b.foes) {
    const fa = a.foes.get(id);
    foes.set(id, fa ? lerpFoe(fa, fb, t) : fb);
  }

  return { acks: t < 1 ? a.acks : b.acks, foes };
};

const lerpPilot = (a: PilotPose, b: PilotPose, t: number) => ({
  ...(t < 1 ? a : b),
  bank: lerpAngle(a.bank, b.bank, t),
  pitch: lerp(a.pitch, b.pitch, t),
  spin: lerp(a.spin, b.spin, t),
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  yaw: lerpAngle(a.yaw, b.yaw, t),
  z: lerp(a.z, b.z, t),
});

const emptyView = (id: string, f: FoeFrame) => {
  const view: FoeView = {
    bank: f.bank,
    dist: 0,
    dot: 0,
    evade: 0,
    hidden: false,
    hp: f.hp,
    hurt: 0,
    id,
    kind: f.kind,
    leader: false,
    max: f.max,
    objective: false,
    p: V(f.x, f.y, f.z),
    pitch: f.pitch,
    r: f.kind === "fighter" ? roleAt(f.role).r : FOE_RADIUS[f.kind],
    ram: false,
    role: f.role,
    stun: 0,
    v: V(),
    yaw: f.yaw,
  };

  return view;
};

export interface GameOptions {
  name: string;
  plane: number;
  special: number;
  level: number;
  sky: number;
  sensitivity: number;
}

export interface Diagnostics {
  mode: string;
  phase: string;
  stage: number;
  host: boolean;
  crew: number;
  score: number;
  hp: number;
  lives: number;
  foes: number;
  me: { x: number; y: number; z: number; alive: boolean } | null;
  target: { x: number; y: number; z: number; dist: number; kind: string } | null;
  net: {
    id: string;
    self: { x: number; z: number } | null;
    drawn: Record<string, { x: number; z: number }>;
  } | null;
}

const kindOf = (k: string) => {
  const kinds: readonly HitKind[] = ["gun", "rocket", "zap", "fire", "burn", "hook", "ram", "mine"];

  return kinds.find((x) => x === k) ?? "gun";
};

const poseOf = (p: Pilot) => {
  const pose: PlanePose = {
    bank: p.bank,
    boost: p.boost,
    p: p.p,
    pitch: p.pitch,
    shotAge: p.shotAge,
    shots: p.n,
    special: p.special,
    spin: p.spin,
    steer: p.steer,
    yaw: p.yaw,
  };

  return pose;
};

const remotePose = (r: Remote) => {
  const d = r.drawn;

  if (!d) {
    return null;
  }

  const pose: PlanePose = {
    bank: d.bank,
    boost: d.boost,
    p: V(d.x, d.y, d.z),
    pitch: d.pitch,
    shotAge: 10,
    shots: d.shots,
    special: d.special,
    spin: d.spin,
    steer: clamp(-d.bank / 0.619, -1, 1),
    yaw: d.yaw,
  };

  return pose;
};

const isTouch = () => window.matchMedia("(pointer: coarse)").matches;

const autoFrame = (p: Pilot, frame: Frame) => {
  const target = p.aiming ?? p.marker;
  const out: Frame = { ...frame, mouse: { ...frame.mouse, active: false } };

  if (!target) {
    return out;
  }

  const d = target.p.clone().sub(p.p);
  const yawErr = Math.atan2(Math.sin(bearing(d) - p.yaw), Math.cos(bearing(d) - p.yaw));
  out.stickX = clamp(yawErr * 1.6, -1, 1);
  out.stickY = clamp((Math.atan2(d.y, Math.hypot(d.x, d.z)) - p.pitch) * 2, -1, 1);

  if (closestCover(p.p, p.p.clone().addScaledVector(p.f, 150), 12)) {
    out.stickY = 1;
  }

  out.fire = !!p.aiming && p.aiming.dist < 420;
  out.special = !!p.aiming && p.aiming.dist < 300 && Math.random() < 0.02;
  out.pursue = d.length() > 250 && !p.rest;

  return out;
};

const FOE_RADIUS = {
  core: 16.4,
  engine: 13.2,
  fighter: 0,
  mine: 5.724,
  turret: 14.581,
} satisfies Record<FoeKind, number>;

const FOE_LABEL = {
  core: "CORE",
  engine: "ENGINE",
  fighter: "",
  mine: "SKYMINE",
  turret: "FLAK",
} satisfies Record<FoeKind, string>;

const BLAST_SIZE = {
  core: 6.53,
  engine: 4.152,
  fighter: 1.923,
  mine: 1.541,
  turret: 4.152,
} satisfies Record<FoeKind, number>;

const blipKind = (e: FoeView) => {
  if (e.objective) {
    return "objective";
  }

  return e.kind === "mine" ? "mine" : "foe";
};

const pursuitLabel = (p: Pilot, timed: number) => {
  if (p.rest > 0) {
    return `${(Math.ceil(p.rest * 10) / 10).toFixed(1)}s`;
  }

  return p.focus && p.lock !== null && timed > 0 ? `RELEASE  ${p.assistLeft.toFixed(1)}s` : "CHASE";
};

const trackRemote = (r: Remote, f: PilotPose, dt: number) => {
  const old = r.p.clone();
  r.p.set(f.x, f.y, f.z);

  if (r.drawn && dt > 0 && old.distanceToSquared(r.p) < 900) {
    r.v.lerp(r.p.clone().sub(old).divideScalar(dt), damp(10, dt));
  } else {
    r.v.copy(forward(f.yaw, f.pitch).multiplyScalar(f.speed));
  }

  const fired = f.shots - r.shots;
  r.shots = f.shots;
  r.drawn = f;

  return fired;
};

const pilotHud = (p: Pilot | null, timed: number, special: number) => {
  if (!p) {
    return {
      boost: 100,
      boosting: false,
      cooldowns: [0, 0, 0, 0],
      empty: false,
      heat: 0,
      hp: 0,
      jam: false,
      lives: 0,
      max: 100,
      out: false,
      pursuit: "CHASE",
      red: 0,
      side: 0,
      special,
      speed: 0,
      wrecked: false,
    };
  }

  return {
    boost: p.charge,
    boosting: p.boost,
    cooldowns: p.cooldowns.map((cd, i) => cd / (SPECIALS[i]?.wait ?? 1)),
    empty: p.empty,
    heat: p.heat,
    hp: p.hp,
    jam: p.jam > 0,
    lives: p.lives,
    max: p.kit.armor,
    out: p.out,
    pursuit: pursuitLabel(p, timed),
    red: p.red,
    side: p.side,
    special: p.special,
    speed: Math.round(p.speed * 1.94),
    wrecked: p.recover > 0,
  };
};

const REACH: Record<HitKind, number> = {
  burn: 220,
  fire: 220,
  gun: 580,
  hook: 330,
  mine: 90,
  ram: 90,
  rocket: 620,
  zap: 900,
};

const AIMED = new Set<HitKind>(["gun", "fire", "hook"]);

const GADGET_OF = { burn: 2, fire: 2, hook: 3, rocket: 0, zap: 1 } as const;

const ownsWeapon = (r: Remote, kind: HitKind, run: number) => {
  if (kind === "gun" || kind === "ram" || kind === "mine") {
    return true;
  }

  const g = r.gadget;

  if (g?.run !== run) {
    return false;
  }

  const want = GADGET_OF[kind];

  return g.kind === want || (g.last === want && performance.now() - g.at < SALVO_GRACE_MS);
};

const AIM_COS = 0.6;

const TOP_SPEED = 170;

const RESPAWN_GAP_MS = 2500;

const DOWN_BEFORE_RESPAWN_MS = RECOVER_TIME * 800;

const SWAP_GAP_MS = 1500;

const SALVO_GRACE_MS = 4000;

const RESPAWN_SLACK = 180;

const nearestHome = (at: THREE.Vector3, homes: readonly THREE.Vector3[]) => {
  let best = at;
  let gap = Infinity;

  for (const h of homes) {
    const d = h.distanceTo(at);

    if (d < gap) {
      gap = d;
      best = h;
    }
  }

  return best;
};

const trackPose = (
  r: Remote,
  f: PilotFrame,
  respawned: boolean,
  homes: readonly THREE.Vector3[],
) => {
  const now = performance.now();
  const at = V(f.x, f.y, f.z);
  const t = r.track;
  const home = nearestHome(at, homes);

  if (!t) {
    r.track = { at: now, p: (homes[0] ?? home).clone(), snapAt: now };

    return;
  }

  if (respawned && now - t.snapAt > RESPAWN_GAP_MS) {
    r.track = { at: now, p: at.distanceTo(home) < RESPAWN_SLACK ? at : home.clone(), snapAt: now };

    return;
  }

  const step = (TOP_SPEED * (now - t.at)) / 1000;
  const gap = at.sub(t.p);
  t.p.addScaledVector(gap, Math.min(1, step / Math.max(gap.length(), 1e-6)));
  t.at = now;
};

const observe = (
  r: Remote,
  f: PilotFrame,
  run: number,
  homes: readonly THREE.Vector3[],
  stageAt: number | null,
) => {
  const now = performance.now();

  if (f.run === run && r.gadget?.run !== run) {
    r.gadget = { at: now, kind: f.special, last: f.special, run };
  } else if (r.gadget && f.special !== r.gadget.kind && now - r.gadget.at > SWAP_GAP_MS) {
    r.gadget = { at: now, kind: f.special, last: r.gadget.kind, run };
  }

  const wasDown = r.downSince > 0 && now - r.downSince > DOWN_BEFORE_RESPAWN_MS;
  const sector = stageAt !== null && r.stageSnap !== stageAt;
  const respawned = f.life !== r.life && (wasDown || sector);

  if (respawned && sector) {
    r.stageSnap = stageAt;
  }

  trackPose(r, f, respawned, homes);

  if (f.alive) {
    r.aliveAt = now;
    r.downSince = 0;
  } else if (r.downSince === 0) {
    r.downSince = now;
  }
};

const eventKind = (event: string) => (event === "tow" ? "hook" : "zap") satisfies HitKind;

const SEAT_KEY = "skyreavers:seat";

const HIDDEN_GRACE_MS = 60_000;

const RAID_KEY = "skyreavers:raid";

const readStored = (key: string) => {
  try {
    const raw = localStorage.getItem(key);
    localStorage.removeItem(key);

    return raw;
  } catch {
    return null;
  }
};

const takeSavedRaid = (level: number) => {
  const raw = readStored(RAID_KEY);

  if (raw === null) {
    return null;
  }

  try {
    const saved = rec(parseJson(raw));

    return num(saved.level) === level && Date.now() - num(saved.at) < 30_000
      ? { clock: num(saved.clock), start: num(saved.start), state: rec(saved.state) }
      : null;
  } catch {
    return null;
  }
};

const shiftRun = (run: Run, by: number) => {
  run.stageAt += by;
  run.phaseAt += by;
  run.chainUntil += by;
  run.startAt += by;

  if (run.ship) {
    run.ship.arrival += by;
  }
};

const reseat = (from: number, to: number) => {
  try {
    const seat = (localStorage.getItem(SEAT_KEY) ?? "").split(":");

    if (seat[1] === String(from)) {
      seat[1] = String(to);
      localStorage.setItem(SEAT_KEY, seat.join(":"));
    }
  } catch {
    // WARNING: storage can be refused; a reload then starts with full planes.
  }
};

const restoreSeat = (run: Run, p: Pilot) => {
  let raw = "";

  try {
    raw = localStorage.getItem(SEAT_KEY) ?? "";
    localStorage.removeItem(SEAT_KEY);
  } catch {
    return;
  }

  const [id, start, stage, lives, out, hp, at] = raw.split(":").map(Number);
  const same = id === run.id && Math.abs((start ?? -9) - run.startAt) <= 1 && stage === run.stage;

  if (!same || !(Date.now() - (at ?? 0) < 600_000)) {
    return;
  }

  p.lives = Math.min(p.lives, Math.max(0, lives ?? 0));
  p.out = out === 1 || p.lives <= 0;
  p.hp = p.out ? 0 : Math.min(p.hp, Math.max(1, hp ?? p.hp));
};

const inbound = (b: Shot, p: Pilot) => {
  const rel = p.p.clone().sub(b.p);
  const closing = b.v.clone().sub(p.v);
  const speed = closing.lengthSq();

  if (speed < 1) {
    return false;
  }

  const t = rel.dot(closing) / speed;

  return t > 0 && t < 1.1 && rel.addScaledVector(closing, -t).length() < 15;
};

/** One page of the raid: its own plane, every other pilot drawn, and the foes run here or mirrored from the host. */
export class Game {
  private readonly stage: Stage;
  private readonly input: Input;
  readonly options: GameOptions;
  client: MultiplayerClient | null = null;
  mode: "title" | "flying" | "results" = "title";
  run: Run | null = null;
  private director: Director | null = null;
  pilot: Pilot | null = null;
  private runId = -1;
  private readonly shots: Shot[] = [];
  private readonly views = new Map<string, FoeView>();
  private viewList: FoeView[] = [];
  private hostInterp: Interpolator<HostFrame> | null = null;
  private readonly remotes = new Map<string, Remote>();
  private hits: { seq: number; id: string; damage: number }[] = [];
  private seq = 0;
  private readonly efire: Queued[] = [];
  private simAt = 0;
  private readonly hostRate = new FixedRate(HOST_HZ);
  private readonly pilotRate = new FixedRate(PILOT_HZ);
  private readonly acks: Record<string, number> = {};
  private lastWall = performance.now();
  private titleT = 0;
  private callout = "";
  private calloutAt = -10;
  private calloutTime = 1.3;
  private captions: Caption[] = [];
  private readonly deadSeen = new Set<string>();
  private lastStage = -1;
  private lastPhase = "";
  private lastWave = 0;
  private countdownBeat = -1;
  private resultsAt = 0;
  private best = 0;
  private finished = false;
  private spectate = "";
  autopilot = false;
  private tipShown = 0;
  private readonly flares = new Map<string, number>();
  private frozenAt = 0;
  private frozenMs = 0;
  private parked = false;

  constructor(stage: Stage, input: Input, options: GameOptions) {
    this.stage = stage;
    this.input = input;
    this.options = options;

    try {
      this.best = Number(window.localStorage.getItem("skyreavers:best") ?? 0) || 0;
    } catch {
      this.best = 0;
    }
  }

  private id() {
    return this.client?.playerId ?? "";
  }

  /** Server seconds; offline it is the page clock, less any time spent paused. */
  now() {
    const c = this.client;

    if (!c || c.connectionStatus === "offline") {
      return ((this.frozenAt || performance.now()) - this.frozenMs) / 1000;
    }

    return c.serverNow() / 1000;
  }

  private synced() {
    const c = this.client;

    return (
      !!c &&
      (c.connectionStatus === "offline" ||
        (c.serverClock.synced && c.serverNow() > CLOCK_SANE && c.playerId !== null))
    );
  }

  attach(client: MultiplayerClient) {
    this.client = client;
    this.hostInterp = new Interpolator<HostFrame>({
      clock: client.hostClock,
      delayMs: 120,
      lerp: lerpHost,
      maxExtrapolateMs: 120,
    });
    this.mode = "flying";
    this.run = null;
    this.runId = -1;
    this.director = null;
    this.finished = false;
    this.stage.hideTitle();
    client.subscribe(() => {
      this.onState();
    });
  }

  leave() {
    this.client?.destroy();
    this.client = null;
    this.mode = "title";
    this.run = null;
    this.director = null;
    this.pilot = null;
    this.runId = -1;
    this.shots.length = 0;
    this.views.clear();
    this.viewList = [];
    this.remotes.clear();
    this.hits = [];
    this.efire.length = 0;
    this.deadSeen.clear();
    this.stage.fx.clear();
    this.stage.dropHeroesExcept(new Set());
    this.input.setFlying(false);
    setDrone(false, 0, false);
  }

  private onState() {
    const c = this.client;

    if (!c) {
      return;
    }

    const s = c.sharedState;

    if (!c.isHost && this.hostInterp) {
      const t = num(s.t);

      if (t > 0) {
        const foes = new Map<string, FoeFrame>();

        for (const [id, v] of Object.entries(rec(s.foes))) {
          foes.set(id, unpackFoe(v));
        }

        const acks: Record<string, number> = {};

        for (const [id, v] of Object.entries(rec(s.acks))) {
          acks[id] = num(v);
        }

        this.hostInterp.push(t, { acks, foes });
      }
    }

    const homes = this.homes();
    const { run: live } = this;
    const stageAt = live !== null && this.now() - live.stageAt < 4 ? live.stageAt : null;

    for (const [id, player] of Object.entries(c.players)) {
      if (id === this.id() || !player.state) {
        continue;
      }

      const f = unpackPilot(player.state);

      if (!f.t) {
        continue;
      }

      let r = this.remotes.get(id);

      if (!r) {
        r = {
          drawn: null,
          aliveAt: 0,
          flame: 0,
          downSince: 0,
          gadget: null,
          stageSnap: -1,
          id,
          interp: new Interpolator<PilotPose>({ delayMs: 100, lerp: lerpPilot }),
          life: f.life,
          p: V(),
          plasma: null,
          queue: [],
          shots: f.shots,
          tether: null,
          track: null,
          v: V(),
        };
        this.remotes.set(id, r);
      }

      const run = this.run?.id ?? -2;

      observe(r, f, run, homes, stageAt);

      if (f.life !== r.life) {
        r.life = f.life;
        r.interp.clear();
        r.shots = f.shots;
      }

      r.interp.push(f.t, f);
    }
  }

  onEvent(event: string, payload: JsonValue, from: string) {
    const c = this.client;

    if (!c) {
      return;
    }

    const p = rec(payload);

    if (c.isHost && this.director) {
      this.hostEvent(this.director, event, p, from);
    }

    if (event === "fx") {
      this.noteSeek(p);
      const r = this.remotes.get(from);

      if (r) {
        r.queue.push({ ids: arr(p.ids).map((v) => str(v)), k: num(p.k), t: num(p.t) });
      }
    } else if (event === "efire" && !c.isHost && from === c.hostId) {
      const shots = arr(p.s).map((v) => {
        const a = arr(v);

        return shot({
          bad: true,
          cause: str(p.c, "Enemy fire"),
          damage: num(a[6]),
          flak: num(a[7]) === 1,
          life: num(a[7]) === 1 ? 4.8 : 3.66,
          p: V(num(a[0]), num(a[1]), num(a[2])),
          v: V(num(a[3]), num(a[4]), num(a[5])),
        });
      });

      this.efire.push({ shots, t: num(p.t) });
    } else if (event === "kill" && from === c.hostId) {
      this.onKill(p);
    } else if (event === "info" && !c.isHost && from === c.hostId) {
      this.info(str(p.text), num(p.time, 1.3));
    } else if (event === "flare" && from === c.hostId) {
      this.onFlare(str(p.id));
    }
  }

  private hostEvent(d: Director, event: string, p: JsonRecord, from: string) {
    const clock = this.now();

    const kind = event === "hit" ? kindOf(str(p.k)) : eventKind(event);
    const inReach = this.inReach(from, str(p.id), kind);

    if (event === "hit") {
      if (inReach) {
        d.hit(str(p.id), num(p.d), from, kind, clock);
      }

      this.acks[from] = Math.max(this.acks[from] ?? 0, num(p.q));
    } else if (event === "stun" && inReach) {
      d.stun(str(p.id), num(p.s), from, clock);
    } else if (event === "tow" && inReach) {
      d.tow(str(p.id), from, num(p.s), clock);
    } else if (event === "again" && (d.run.phase === "won" || d.run.phase === "lost")) {
      this.again();
    }
  }

  private inReach(from: string, id: string, kind: HitKind) {
    const r = this.remotes.get(from);
    const e = this.director?.foes.find((f) => f.id === id);

    if (r === undefined || performance.now() - r.aliveAt > 1500 || e === undefined) {
      return false;
    }

    const to = e.p.clone().sub(r.track?.p ?? r.p);

    if (to.length() >= REACH[kind] || !ownsWeapon(r, kind, this.run?.id ?? -2)) {
      return false;
    }

    return !AIMED.has(kind) || to.normalize().dot(r.v.clone().normalize()) > AIM_COS;
  }

  /** Remembers this pilot's planes for the current sector so a reload cannot refill them. */
  saveSeat() {
    const p = this.pilot;

    if (!p || this.runId < 0) {
      return;
    }

    const seat = [
      this.runId,
      Math.round(this.run?.startAt ?? 0),
      this.lastStage,
      p.lives,
      p.out ? 1 : 0,
      Math.ceil(p.hp),
      Date.now(),
    ];

    const d = this.director;

    const raid =
      d && this.alone && d.run.phase !== "won" && d.run.phase !== "lost"
        ? JSON.stringify({
            at: Date.now(),
            clock: this.now(),
            level: this.options.level,
            start: Math.round(d.run.startAt),
            state: this.client?.sharedState,
          })
        : "";

    try {
      localStorage.setItem(SEAT_KEY, seat.join(":"));

      if (raid !== "") {
        localStorage.setItem(RAID_KEY, raid);
      }
    } catch {
      // WARNING: storage can be refused; a reload then starts with full planes.
    }
  }

  private noteSeek(p: JsonRecord) {
    if (this.director && num(p.k) === 0) {
      this.director.sought(
        arr(p.ids).map((v) => str(v)),
        this.now(),
      );
    }
  }

  private info(text: string, time = 1.3) {
    if (!text) {
      return;
    }

    this.callout = text;
    this.calloutAt = performance.now() / 1000;
    this.calloutTime = time;
  }

  private caption(text: string, color: string, side: number) {
    this.captions = this.captions.filter((c) => c.side !== side);
    this.captions.push({ age: 0, color, side, text });
  }

  private onKill(p: JsonRecord) {
    const kind = kindNamed(str(p.k));
    const by = str(p.by);
    const pts = num(p.pts);
    const mine = by === this.id();

    if (mine || kind !== "mine") {
      this.caption(`+${pts}`, mine ? "#ffc632" : "#9fe9ff", 1);
    }

    if (kind !== "mine" && mine) {
      const word =
        { core: "KA-BOOM!", engine: "BOOM!", fighter: "KRAKK!", turret: "WHAM!" }[kind] ?? "BOOM!";

      this.caption(word, "#ffd84a", -1);
      const { pilot } = this;

      if (pilot && !pilot.recover && !pilot.out) {
        pilot.hp = Math.min(pilot.kit.armor, pilot.hp + num(p.heal));
        pilot.kills += 1;
      }
    }

    const at = V(num(p.x), num(p.y), num(p.z));

    if (kind === "engine" || kind === "turret") {
      this.stage.quake = Math.max(this.stage.quake, 0.228);
    }

    if (!this.deadSeen.has(str(p.id))) {
      this.deadSeen.add(str(p.id));
      this.explode(kind, at);
    }
  }

  private onFlare(id: string) {
    const view = this.views.get(id);

    for (const b of this.shots) {
      if (b.rocket && b.aim === id) {
        b.aim = null;
        b.foiled = true;
        b.life = Math.min(b.life, b.age + 0.64);
        b.v.y -= 68;
      }
    }

    if (view) {
      const { fx } = this.stage;

      for (let i = 0; i < 8; i += 1) {
        const v = view.v
          .clone()
          .multiplyScalar(0.38)
          .add(V((i % 2 ? 1 : -1) * (27 + 5 * i), i * 9 - 31, 0));

        fx.particle(view.p, v, 0.82, 2.6, 0xff_e3_90, "spark");
        fx.particle(view.p, v.clone().multiplyScalar(0.65), 0.81, 1.46, 0xff_b3_3d, "smoke");
      }

      if (this.pilot && view.dist < 400) {
        this.info("FLARES   /   SWITCH TO GUNS", 1);
      }
    }
  }

  private explode(kind: FoeKind, at: THREE.Vector3) {
    const size = BLAST_SIZE[kind];
    this.stage.fx.blast(at, size);
    const eye = this.stage.camera.position;
    const right = V(1, 0, 0).applyQuaternion(this.stage.camera.quaternion);
    play(
      "boom",
      kind === "mine" ? 0.597 : 0.932 * clamp(1.4 - at.distanceTo(eye) / 700, 0.25, 1),
      clamp(at.clone().sub(eye).dot(right) / 180, -0.78, 0.78),
    );
  }

  /** The host's FLY AGAIN: a fresh run for everyone in the room. */
  again() {
    const c = this.client;

    if (!c) {
      return;
    }

    if (!c.isHost) {
      c.sendToHost("again", {});

      return;
    }

    this.director = null;
    this.startRun();
  }

  /** True when no other pilot is connected, so a hidden host has nobody to hand the raid to. */
  get alone() {
    return this.crew() === 1;
  }

  private crew() {
    const c = this.client;

    if (!c) {
      return 1;
    }

    return Math.max(1, Object.values(c.players).filter((p) => p.connected !== false).length);
  }

  private startRun() {
    const c = this.client;

    if (!c) {
      return;
    }

    const prev = this.run?.id ?? num(rec(c.sharedState.run).id, 0);
    const run = newRun(prev + 1, this.options.level, this.now(), this.crew());
    this.director = new Director(run, this.directorHooks());
    this.director.begin(this.now(), null);
    this.run = run;
    this.simAt = this.now();
    this.publishHost(true);
  }

  private directorHooks() {
    return {
      alarm: () => {
        play("alarm", 0.55);
      },
      fire: (e: Foe, shots: FoeShot[], at: THREE.Vector3) => {
        this.hostFire(e, shots, at);
      },
      info: (text: string, time: number) => {
        this.info(text, time);
        this.client?.sendEvent("info", { text, time }, { except: this.id() });
      },
      reward: (r: Reward) => {
        this.hostReward(r);
      },
    };
  }

  private hostFire(e: Foe, shots: FoeShot[], at: THREE.Vector3) {
    const t = Math.round(this.client?.serverNow() ?? 0);
    const flak = e.kind !== "fighter";

    const local = shots.map((s) =>
      shot({
        bad: true,
        cause: s.cause,
        damage: s.damage,
        flak: s.flak,
        life: s.flak ? 4.8 : 3.66,
        p: s.p.clone(),
        v: s.v.clone(),
      }),
    );

    this.shots.push(...local);
    const { pilot } = this;

    if (pilot) {
      const d = e.p.distanceTo(pilot.p);
      play(
        flak ? "cannon" : "guns",
        0.53 * clamp(1 - d / 526),
        clamp(e.p.clone().sub(pilot.p).dot(pilot.r) / 120, -0.83, 0.83),
      );
    }

    if (e.kind !== "fighter") {
      play("alarm", 0.12);
    }

    this.client?.sendEvent(
      "efire",
      {
        c: shots[0]?.cause ?? "",
        s: shots.map((s) => [
          round1(s.p.x),
          round1(s.p.y),
          round1(s.p.z),
          round1(s.v.x),
          round1(s.v.y),
          round1(s.v.z),
          s.damage,
          s.flak ? 1 : 0,
        ]),
        t,
        x: round1(at.x),
      },
      { except: this.id() },
    );
  }

  private hostReward(r: Reward) {
    const e = this.director?.foes.find((f) => f.hp <= 0 && f.p.distanceToSquared(r.at) < 1);

    const payload: JsonRecord = {
      by: r.by,
      heal: r.heal,
      id: e?.id ?? "",
      k: r.kind,
      pts: r.points,
      x: round1(r.at.x),
      y: round1(r.at.y),
      z: round1(r.at.z),
    };

    this.client?.sendEvent("kill", payload, { except: this.id() });
    this.onKill(payload);
  }

  private publishHost(force: boolean) {
    const c = this.client;
    const d = this.director;

    if (!c || !d) {
      return;
    }

    const foes: JsonRecord = {};

    for (const e of d.foes) {
      foes[e.id] = packFoe(e);
    }

    const acks: JsonRecord = {};

    for (const [id, q] of Object.entries(this.acks)) {
      if (c.players[id]) {
        acks[id] = q;
      }
    }

    c.updateSharedState({ acks, foes, run: packRun(d.run), t: Math.round(c.serverNow()) });

    if (force) {
      this.hostRate.reset();
    }
  }

  private hostTakeOver(state: JsonRecord) {
    const saved = state.run === undefined ? takeSavedRaid(this.options.level) : null;
    const run = unpackRun((saved?.state ?? state).run);

    if (!run) {
      this.startRun();

      return;
    }

    run.crew = this.crew();
    const d = new Director(run, this.directorHooks());
    const clock = this.now();

    if (saved) {
      shiftRun(run, clock - saved.clock);
      reseat(saved.start, Math.round(run.startAt));
    }

    const left = saved
      ? Object.entries(rec(saved.state.foes)).map(([id, v]) => {
          this.mirrorFoe(id, unpackFoe(v), 0);

          return this.views.get(id);
        })
      : this.viewList;

    for (const view of left) {
      if (!view) {
        continue;
      }

      if (view.hp <= 0) {
        continue;
      }

      d.adoptView(view, clock);
    }

    d.resume(clock);
    this.director = d;
    this.run = run;
    this.simAt = clock;
    this.publishHost(true);
  }

  private pilotHooks() {
    const { fx } = this.stage;

    const hooks: PilotHooks = {
      died: (cause) => {
        this.info(cause.toUpperCase(), 1.6);
        play("wham", 0.8);
      },
      fx,
      hit: (foe, damage, at, kind) => {
        this.myHit(foe, damage, at, kind);
      },
      info: (text, time) => {
        this.info(text, time);
      },
      quake: (amount) => {
        this.stage.quake = Math.max(this.stage.quake, amount);
      },
      sound: (name, volume, pan) => {
        play(name, volume, pan);
      },
      special: (kind, ids) => {
        const c = this.client;

        if (!c) {
          return;
        }

        const payload = { ids, k: kind, t: Math.round(c.serverNow()) };

        if (c.isHost) {
          this.noteSeek(payload);
        }

        c.sendEvent("fx", payload, { except: this.id() });
      },
      stun: (foe, seconds) => {
        if (this.director) {
          this.director.stun(foe.id, seconds, this.id(), this.now());
        } else {
          this.client?.sendToHost("stun", { id: foe.id, s: seconds });
        }

        foe.stun = seconds;
      },
      tow: (foe, seconds) => {
        if (this.director) {
          this.director.tow(foe.id, this.id(), seconds, this.now());
        } else {
          this.client?.sendToHost("tow", { id: foe.id, s: seconds });
        }
      },
    };

    return hooks;
  }

  private myHit(foe: FoeView, damage: number, at: THREE.Vector3, kind: HitKind) {
    if (foe.hp <= 0) {
      return;
    }

    const { pilot } = this;
    const pan = pilot ? clamp(at.clone().sub(pilot.p).dot(pilot.r) / 120, -0.8, 0.8) : 0;

    if (kind === "gun" || kind === "fire") {
      play("ping", 0.5, pan);
    }

    foe.hurt = 0.135;

    if (this.director) {
      this.director.hit(foe.id, damage, this.id(), kind, this.now());
      const e = this.director.foes.find((f) => f.id === foe.id);

      if (e) {
        foe.hp = e.hp;
      }
    } else {
      this.seq += 1;
      this.hits.push({ damage, id: foe.id, seq: this.seq });
      this.client?.sendToHost("hit", {
        d: Math.round(damage * 10) / 10,
        id: foe.id,
        k: kind,
        q: this.seq,
      });
      foe.hp = Math.max(0, foe.hp - damage);
    }
  }

  private homes() {
    const { run } = this;

    if (run?.stage === 0 && run.phase === "launch") {
      return [V(0, 48, 422)];
    }

    const marks = this.viewList.filter((v) => v.objective && v.hp > 0);

    return marks.length > 0 ? marks.map((v) => respawnPoint(v.p).at) : [respawnPoint(null).at];
  }

  private spawnPoint(run: Run) {
    const c = this.client;
    const ids = c ? Object.keys(c.players).toSorted() : [];
    const i = Math.max(0, ids.indexOf(this.id()));
    const n = Math.max(1, ids.length);
    const x = (i - (n - 1) / 2) * 26;

    if (run.stage === 0 && run.phase === "launch") {
      return { at: V(x, 48 + i * 4, 422 + Math.abs(x) * 0.3), look: V(x, 48, 0) };
    }

    const marker = this.viewList.find((v) => v.objective && v.hp > 0);

    return respawnPoint(marker?.p ?? null);
  }

  private joinRun(run: Run) {
    const lv = levelAt(run.level);

    const pilot = createPilot(
      this.options.plane,
      this.pilot?.special ?? this.options.special,
      lv.lives,
    );

    pilot.sensitivity = this.options.sensitivity;
    pilot.life = (this.pilot?.life ?? 0) + 1;
    const spawn = this.spawnPoint(run);
    place(pilot, spawn.at, spawn.look, run.phase === "launch" ? 1 : 3.36);
    restoreSeat(run, pilot);
    this.pilot = pilot;
    this.runId = run.id;
    this.shots.length = 0;
    this.hits = [];
    this.deadSeen.clear();
    this.finished = false;
    this.lastStage = run.stage;
    this.lastPhase = run.phase;
    this.lastWave = run.wave;
    this.countdownBeat = -1;
    this.stage.fx.clear();
    this.input.setFlying(true);
    this.input.clear();
    this.tipShown = 0;
    this.stage.follow(poseOf(pilot), 0, 0, 0, 0, true);
    play("count", 0.8);
  }

  private viewFor(id: string, f: FoeFrame) {
    const have = this.views.get(id);

    if (have) {
      return have;
    }

    const v = emptyView(id, f);
    this.views.set(id, v);

    return v;
  }

  private hostViews(director: Director, dt: number, seen: Set<string>) {
    const alpha = clamp((this.now() - this.simAt) / STEP + 1, 0, 1);

    for (const e of director.foes) {
      seen.add(e.id);
      const v = this.viewFor(e.id, unpackFoe(packFoe(e)));
      v.p.lerpVectors(e.prev.p, e.p, alpha);
      v.v.copy(e.v);
      v.yaw = e.prev.yaw + nearest(e.yaw - e.prev.yaw, TAU) * alpha;
      v.pitch = mix(e.prev.pitch, e.pitch, alpha);
      v.bank = mix(e.prev.bank, e.bank, alpha) + e.roll;
      v.hp = e.hp;
      v.max = e.max;
      v.objective = e.objective;
      v.leader = e.leader;
      v.ram = e.ram;
      v.stun = e.stun > 0 || e.tow !== null ? 1 : 0;
      v.evade = e.evade;
      v.hurt = Math.max(v.hurt - dt, e.hurt);
    }
  }

  private mirrorFoe(id: string, f: FoeFrame, dt: number) {
    const v = this.viewFor(id, f);
    const old = v.p.clone();
    v.p.set(f.x, f.y, f.z);

    if (dt > 0) {
      v.v.lerp(v.p.clone().sub(old).divideScalar(dt), damp(8, dt));
    }

    v.yaw = f.yaw;
    v.pitch = f.pitch;
    v.bank = f.bank;
    const pending = this.hits.reduce((n, h) => n + (h.id === id ? h.damage : 0), 0);
    v.hp = v.hp <= 0 && f.hp > 0 && pending > 0 ? 0 : Math.max(0, f.hp - pending);
    v.max = f.max;
    v.objective = hasFlag(f, "objective");
    v.leader = hasFlag(f, "leader");
    v.ram = hasFlag(f, "ram");
    v.stun = hasFlag(f, "stun") ? 1 : 0;
    v.evade = hasFlag(f, "evade") ? 1 : 0;
    v.hurt = Math.max(v.hurt - dt, hasFlag(f, "hurt") ? 0.1 : 0);
  }

  private guestViews(dt: number, seen: Set<string>) {
    const frame = this.hostInterp?.sample();

    if (!frame) {
      return;
    }

    const ack = frame.acks[this.id()] ?? 0;
    this.hits = this.hits.filter((h) => h.seq > ack);

    for (const [id, f] of frame.foes) {
      seen.add(id);
      this.mirrorFoe(id, f, dt);
    }
  }

  private pinMounts(run: Run) {
    const { ship } = run;

    if (!ship) {
      return;
    }

    const clock = this.now();

    for (const v of this.views.values()) {
      if (v.kind === "engine") {
        v.p.copy(mountPoint(ship, clock, ENGINE_MOUNTS[this.engineSlot(v)] ?? ENGINE_MOUNTS[0]));
        v.v.set(0, 0, 0);
      } else if (v.kind === "core") {
        v.p.copy(mountPoint(ship, run.phase === "finale" ? run.phaseAt : clock, CORE_MOUNT));
      }
    }
  }

  private updateViews(dt: number) {
    const seen = new Set<string>();

    if (this.director) {
      this.hostViews(this.director, dt, seen);
    } else {
      this.guestViews(dt, seen);
    }

    if (this.run) {
      this.pinMounts(this.run);
    }

    for (const [id, v] of this.views) {
      if (!seen.has(id)) {
        this.views.delete(id);
      } else if (v.hp <= 0 && !this.deadSeen.has(id)) {
        this.deadSeen.add(id);
        this.explode(v.kind, v.p);
      }
    }

    this.viewList = [...this.views.values()];
  }

  private engineSlot(v: FoeView) {
    const { run } = this;

    if (!run?.ship) {
      return 0;
    }

    let best = 0;
    let d = Number.POSITIVE_INFINITY;

    for (const [i, m] of ENGINE_MOUNTS.entries()) {
      const l = mountPoint(run.ship, this.now(), m).distanceToSquared(v.p);

      if (l < d) {
        d = l;
        best = i;
      }
    }

    return best;
  }

  private hull() {
    return hullOf(this.run, this.now());
  }

  private world() {
    const { run } = this;

    const world: PilotWorld = {
      armed: !!run && (run.phase === "fly" || run.phase === "clear"),
      byId: this.views,
      clock: this.now(),
      foes: this.viewList,
      hooks: this.pilotHooks(),
      hull: this.hull(),
      level: levelAt(run?.level ?? this.options.level),
      shots: this.shots,
    };

    return world;
  }

  private prey() {
    const out: Prey[] = [];
    const me = this.pilot;

    if (me) {
      out.push({
        alive: !me.recover && !me.out,
        f: me.f.clone(),
        id: this.id(),
        p: me.p.clone(),
        r: me.r.clone(),
        speed: me.speed,
        v: me.v.clone(),
      });
    }

    for (const r of this.remotes.values()) {
      const d = r.drawn;

      if (!d || d.run !== this.run?.id) {
        continue;
      }

      const f = forward(d.yaw, d.pitch);
      const quiet = (this.client?.serverNow() ?? 0) - d.t > QUIET_MS + 1000;
      out.push({
        alive: d.alive && !d.out && !quiet,
        f,
        id: r.id,
        p: r.p.clone().addScaledVector(r.v, GUEST_LEAD),
        r: V(Math.cos(d.yaw), 0, Math.sin(d.yaw)),
        speed: d.speed,
        v: r.v.clone(),
      });
    }

    return out;
  }

  private allOut() {
    const c = this.client;
    const { run } = this;

    if (!c || !run) {
      return false;
    }

    if (this.pilot && !this.pilot.out) {
      return false;
    }

    for (const [id, p] of Object.entries(c.players)) {
      if (id === this.id() || p.connected === false) {
        continue;
      }

      const f = unpackPilot(p.state);

      if (f.run === run.id && !f.out && c.serverNow() - f.t < HIDDEN_GRACE_MS) {
        return false;
      }
    }

    return true;
  }

  private stepHost() {
    const d = this.director;

    if (!d) {
      return;
    }

    const now = this.now();
    let t = Math.max(this.simAt, now - 1.6);
    const prey = this.prey();
    const out = this.allOut();

    while (t + STEP <= now) {
      t += STEP;
      d.run.crew = this.crew();
      d.step(STEP, t, prey, out);
    }

    this.simAt = t;
    this.run = d.run;

    for (const e of d.foes) {
      if (e.flare && (this.flares.get(e.id) ?? 0) < e.flare) {
        this.flares.set(e.id, e.flare);
        this.client?.sendEvent("flare", { id: e.id }, { except: this.id() });
        this.onFlare(e.id);
      }
    }
  }

  private sendMe(elapsedMs: number) {
    const c = this.client;
    const p = this.pilot;

    if (!c || !this.synced()) {
      return;
    }

    if (!this.pilotRate.due(elapsedMs)) {
      return;
    }

    const state: JsonRecord = {
      k: this.options.plane,
      n: this.options.name,
      r: this.runId,
      sp: p?.special ?? this.options.special,
      t: Math.round(c.serverNow()),
    };

    if (p) {
      Object.assign(state, {
        a: p.recover || p.out ? 0 : 1,
        b: p.boost ? 1 : 0,
        bk: round2(p.bank),
        g: p.n,
        hp: Math.ceil(p.hp),
        l: p.life,
        lv: p.lives,
        mx: p.kit.armor,
        o: p.out ? 1 : 0,
        pt: round2(p.pitch),
        sn: round2(p.spin),
        v: Math.round(p.speed),
        x: round1(p.p.x),
        y: round1(p.p.y),
        yw: round2(p.yaw),
        z: round1(p.p.z),
      });
    }

    c.updateMyState(state);
  }

  private remoteGuns(r: Remote, fired: number, fwd: THREE.Vector3, speed: number) {
    if (fired <= 0 || fired >= 6) {
      return;
    }

    for (let i = 0; i < Math.min(2, fired); i += 1) {
      const start = r.p.clone().addScaledVector(fwd, 4);
      this.shots.push(
        shot({ cosmetic: true, p: start, v: fwd.clone().multiplyScalar(433 + speed) }),
      );
    }
  }

  private drawRemote(r: Remote, f: PilotPose, dt: number, t: number) {
    const fired = trackRemote(r, f, dt);
    const model = this.stage.hero(r.id, f.plane);
    const pose = remotePose(r);

    if (!pose) {
      return;
    }

    const { f: fwd } = drawPlane(model, pose, t);
    this.remoteGuns(r, fired, fwd, f.speed);
    const renderAt = r.interp.renderTime();

    while (r.queue.length && (r.queue[0]?.t ?? 0) <= renderAt) {
      const q = r.queue.shift();

      if (q) {
        this.remoteSpecial(r, q.k, q.ids, fwd);
      }
    }

    this.remoteEffects(r, fwd, dt);

    if (f.hp / Math.max(1, f.max) < 0.42) {
      this.stage.fx.burning(model.root, 1, f.plane === 2 ? 1.77 : 1.53, t);
    }
  }

  private drawRemotes(dt: number, t: number) {
    const keep = new Set<string>();

    if (this.pilot) {
      keep.add(this.id());
    }

    for (const [id, r] of this.remotes) {
      if (!this.client?.players[id]) {
        this.remotes.delete(id);
        continue;
      }

      const f = r.interp.sample();

      if (!f || f.run !== this.run?.id || !f.alive) {
        r.drawn = f ?? null;
        continue;
      }

      keep.add(id);
      this.drawRemote(r, f, dt, t);
    }

    this.stage.dropHeroesExcept(keep);
  }

  private remoteSpecial(r: Remote, k: number, ids: string[], fwd: THREE.Vector3) {
    if (k === 0) {
      for (let j = 0; j < 6; j += 1) {
        const side = j % 2 ? -1 : 1;

        const dir = fwd
          .clone()
          .add(V(side * 0.3, 0.1 * j - 0.2, 0))
          .normalize();

        this.shots.push(
          shot({
            aim: ids[j % Math.max(1, ids.length)] ?? null,
            cosmetic: true,
            life: 3.45,
            p: r.p.clone(),
            rocket: true,
            speed: 128,
            v: dir.multiplyScalar(128),
          }),
        );
      }

      play("salvo", 0.4);
    } else if (k === 1) {
      r.plasma = { age: 0, ids };
      play("zap", 0.4);
    } else if (k === 2) {
      r.flame = 1.379;
      play("inferno", 0.35);
    } else if (k === 3 && ids[0] !== undefined) {
      r.tether = { age: 0, id: ids[0] };
      play("harpoon", 0.4);
    }
  }

  private remoteEffects(r: Remote, fwd: THREE.Vector3, dt: number) {
    const { fx } = this.stage;

    if (r.plasma) {
      r.plasma.age += dt;
      let from = r.p.clone().addScaledVector(fwd, 4);

      for (const id of r.plasma.ids) {
        const v = this.views.get(id);

        if (v) {
          fx.bolt(from, v.p, 0.9, 3);
          from = v.p;
        }
      }

      if (r.plasma.age > 0.322) {
        r.plasma = null;
      }
    }

    if (r.flame > 0) {
      r.flame -= dt;
      fx.flame(
        r.p.clone().addScaledVector(fwd, 5),
        fwd.clone().multiplyScalar(150 + (r.drawn?.speed ?? 60)),
      );
    }

    if (r.tether) {
      r.tether.age += dt;
      const v = this.views.get(r.tether.id);

      if (!v || v.hp <= 0 || r.tether.age > 1.6) {
        r.tether = null;
      } else {
        const to = r.p.clone().lerp(v.p, Math.min(1, r.tether.age / 0.3));
        fx.shaft(r.p, to, 0.25, 0x26_25_39);
        fx.shine(to, 20, 0x66_ff_bb);
      }
    }
  }

  private drawSpecials(p: Pilot) {
    const { fx } = this.stage;

    const point = (side: number) =>
      p.p
        .clone()
        .addScaledVector(p.r, 4.41 * side)
        .addScaledVector(p.f, 1.75);

    if (p.podTime) {
      fx.shine(point(p.podSide), p.podTime * 94, 0xff_83_2e);
    }

    if (p.plasma) {
      const hits = p.plasma.ids.map((id) => this.views.get(id)).filter((v): v is FoeView => !!v);
      const scale = 1.12 - 0.63 * (p.plasma.age / 0.322);
      const [first] = hits;

      if (first) {
        for (const j of [-1, 1]) {
          fx.bolt(point(j), first.p, 0.657 * scale, 2 * j);
        }
      }

      for (let i = 1; i < hits.length; i += 1) {
        const a = hits[i - 1];
        const b = hits[i];

        if (a && b) {
          fx.bolt(a.p, b.p, scale * 1.53, i * 3);
        }
      }
    }

    if (p.tether) {
      const c = p.tether;
      const target = this.views.get(c.target);

      if (target) {
        const from = point(1);
        const to = from.clone().lerp(target.p, Math.min(1, c.age / c.flight));
        const dim = from.distanceTo(to);
        const vec = to.clone().sub(from).normalize();
        const r = 0.149 + dim * 0.00075;
        fx.shaft(from, to, r * 1.56, 0x26_25_39);
        const count = Math.ceil(dim / 4.15);
        const now = this.now();

        for (let j = 0; j < count; j += 1) {
          const u = (j + (((now * (c.live ? -12 : 24)) % 1) + 1)) / count;
          const a = from.clone().lerp(to, u % 1);
          fx.shaft(
            a,
            a.clone().addScaledVector(vec, -2.47),
            r * 1.82,
            j % 4 ? 0xdc_a2_53 : 0x67_ff_e1,
          );
        }

        for (const d of [-1, 1]) {
          fx.beam(
            to
              .clone()
              .addScaledVector(vec, -7.3)
              .addScaledVector(p.r, d * 3.32),
            to,
            2.15,
            0x6c_ff_a5,
          );
        }

        fx.shine(to, 26, 0x66_ff_bb);
      }
    }

    for (const e of this.viewList) {
      if (e.hp <= 0) {
        continue;
      }

      if (e.ram) {
        fx.shine(e.p, 29, 0xff_35_16);
      }

      if (e.stun > 0 && e.kind === "fighter") {
        fx.bolt(
          e.p.clone().addScaledVector(p.r, -8),
          e.p.clone().addScaledVector(p.r, 8),
          0.762,
          e.p.x,
        );
      }

      if (p.burns.has(e.id)) {
        fx.shine(e.p, 19, 0xff_71_12);
      }
    }
  }

  private foeTrails(dt: number) {
    const { fx } = this.stage;

    for (const e of this.viewList) {
      if (e.hp <= 0 || e.kind !== "fighter") {
        continue;
      }

      const tail = e.p.clone().addScaledVector(forward(e.yaw, e.pitch), -3.197);
      const from = tail.clone().addScaledVector(e.v, -dt * 2.2);

      if (e.ram) {
        fx.trail(from, tail, 1.6, 0xff_51_1a, 0.71);
      } else {
        fx.trail(from, tail, 0.58, roleAt(e.role).trail, 0.42);
      }

      if (e.hp < e.max * 0.4 && Math.random() < dt * 14) {
        fx.smoke(e.p, 1.4, Math.random() < 0.5);
      }
    }
  }

  private wingTrails(p: Pilot, dt: number) {
    const { fx } = this.stage;

    if (p.recover || p.out || !(p.boost || Math.abs(p.steer) > 0.27 || p.rollAge)) {
      return;
    }

    for (const s of [-1, 1]) {
      const reach = ([6.4, 5.9, 6.7][p.plane] ?? 6.4) * s;
      const a = p.bank + p.spin;

      const tip = p.p
        .clone()
        .addScaledVector(p.r, reach * Math.cos(a))
        .addScaledVector(p.up, reach * Math.sin(a))
        .addScaledVector(p.f, -0.61);

      const from = tip.clone().addScaledVector(p.v, -dt * 1.8);
      fx.trail(from, tip, p.boost ? 0.234 : 0.139, p.boost ? 0x8f_f7_ff : 0xff_f3_d1, 0.377);
    }
  }

  private engineSmoke(dt: number) {
    const ship = this.run?.ship;

    if (!ship || (this.run?.stage ?? 0) < 2) {
      return;
    }

    for (const [i, m] of ENGINE_MOUNTS.entries()) {
      const alive = this.viewList.some(
        (v) => v.kind === "engine" && v.hp > 0 && this.engineSlot(v) === i,
      );

      if (alive) {
        continue;
      }

      const at = mountPoint(ship, this.now(), m);

      if (Math.random() < dt * 22) {
        const puff = at.clone().add(V(0, Math.random() * 6, 0));
        this.stage.fx.smoke(puff, Math.random() < 0.6 ? 8.5 : 10.5, Math.random() < 0.3);
      }

      if (Math.random() < dt * 26) {
        const a = Math.random() * Math.PI * 2;
        const lick = at.clone().add(V(Math.cos(a) * 12, 4 + Math.random() * 7, Math.sin(a) * 12));
        this.stage.fx.flame(lick, V(0, 14, 0), 2.6);
      }
    }
  }

  private trails(dt: number) {
    this.foeTrails(dt);

    if (this.run?.phase === "finale" && this.stage.finaleBurn(dt)) {
      play("boom", 0.55);
    }

    if (this.pilot) {
      this.wingTrails(this.pilot, dt);
    }

    this.engineSmoke(dt);
  }

  private releaseEnemyFire() {
    const interp = this.hostInterp;

    if (!interp || this.director) {
      for (const q of this.efire.splice(0)) {
        this.shots.push(...q.shots);
      }

      return;
    }

    const at = interp.renderTime();

    while (this.efire.length && (this.efire[0]?.t ?? 0) <= at) {
      const q = this.efire.shift();

      if (!q) {
        break;
      }

      const ahead = clamp((at - q.t) / 1000, 0, 0.5);

      for (const s of q.shots) {
        s.p.addScaledVector(s.v, ahead);
        s.age = ahead;
      }

      this.shots.push(...q.shots);
      const p = this.pilot;
      const [from] = q.shots;

      if (p && from) {
        const d = from.p.distanceTo(p.p);
        play(
          from.flak ? "cannon" : "guns",
          0.53 * clamp(1 - d / 526),
          clamp(from.p.clone().sub(p.p).dot(p.r) / 120, -0.83, 0.83),
        );
      }
    }
  }

  private stageEvents(run: Run) {
    const p = this.pilot;

    if (run.stage !== this.lastStage) {
      this.lastStage = run.stage;

      if (p) {
        const lv = levelAt(run.level);

        if (p.out || p.lives <= 0) {
          p.lives = Math.max(1, p.lives);
          p.out = false;
          const spawn = this.spawnPoint(run);
          place(p, spawn.at, spawn.look, 3);
          this.info("BACK IN THE FIGHT", 1.4);
        } else if (!p.recover) {
          p.hp = Math.min(p.kit.armor, p.hp + Math.ceil(p.kit.armor * lv.repair));
          p.heat = 0;
          p.jam = 0;
          p.safe = run.level === 0 ? 2.48 : 1.05;
        }
      }

      if (run.stage === 2) {
        play("roar", 0.6);
      }

      if (run.stage === 3) {
        play("go", 0.7);
        this.stage.fx.blast(this.viewList.find((v) => v.kind === "core")?.p ?? V(0, 100, 0), 2.742);
        play("wham");
      }
    }

    if (run.phase !== this.lastPhase) {
      if (run.phase === "clear") {
        play("ready");
      } else if (run.phase === "fly" && this.lastPhase === "launch") {
        play("go", 0.8);
      } else if (run.phase === "finale") {
        play("roar", 0.8);
        this.stage.quake = 0.355;
      } else if (run.phase === "won") {
        play("win");
      } else if (run.phase === "lost") {
        play("lose");
      }

      this.lastPhase = run.phase;
    }

    if (run.wave !== this.lastWave) {
      this.lastWave = run.wave;
    }
  }

  private finishRun(run: Run) {
    if (this.finished) {
      return;
    }

    this.finished = true;
    this.resultsAt = performance.now() / 1000;
    this.best = Math.max(this.best, run.score);

    try {
      window.localStorage.setItem("skyreavers:best", String(this.best));
    } catch {
      this.best = Math.max(this.best, run.score);
    }

    this.input.setFlying(false);
  }

  private afterWreck(p: Pilot) {
    if (p.recover > 0 || p.out) {
      return;
    }

    if (p.hp > 0) {
      return;
    }

    if (p.lives <= 0) {
      p.out = true;
      this.info("OUT OF PLANES  /  BACK NEXT SECTOR", 2.4);

      return;
    }

    const spawn = respawnPoint(p.marker?.p ?? null);
    place(p, spawn.at, spawn.look, 3.36);
    this.info("BACK IN THE FIGHT", 1.28);
  }

  private idle(dt: number, title: boolean) {
    const { stage } = this;
    this.titleT += dt;
    this.weather(false, 0, 0, this.titleT);

    if (title) {
      stage.titleShot(this.options.plane, this.titleT);
    } else {
      stage.orbit(this.titleT);
      stage.fx.begin([]);
      stage.fx.end();
    }

    stage.render(this.titleT);
  }

  private follow(c: MultiplayerClient) {
    if (c.isHost && !this.director) {
      this.hostTakeOver(c.sharedState);
    } else if (!c.isHost && this.director) {
      this.director = null;
    }

    if (this.director) {
      this.stepHost();
    } else {
      this.run = unpackRun(c.sharedState.run);
    }

    if (this.run && this.run.id !== this.runId) {
      this.joinRun(this.run);
    }
  }

  private controls(run: Run, p: Pilot, frame: Frame) {
    const live = run.phase === "fly" || run.phase === "clear" || run.phase === "launch";
    const steer = this.autopilot && !this.parked ? autoFrame(p, frame) : frame;

    const input =
      live && !this.finished ? steer : { ...frame, boost: false, fire: false, special: false };

    if (run.phase !== "launch" && !this.parked) {
      return input;
    }

    const beat = Math.ceil(LAUNCH_TIME - (this.now() - run.phaseAt));

    if (beat !== this.countdownBeat && beat > 0) {
      this.countdownBeat = beat;
      play("count", 0.8);
    }

    const held = this.parked ? { boost: false, pursue: false, roll: 0, swap: 0 } : {};

    return {
      ...input,
      ...held,
      fire: false,
      keyX: 0,
      keyY: 0,
      mouse: { ...input.mouse, active: false },
      special: false,
      stickX: 0,
      stickY: 0,
    };
  }

  private fly(run: Run, p: Pilot, frame: Frame, dt: number) {
    this.stageEvents(run);
    const w = this.world();
    chooseTarget(p, w);
    const input = this.controls(run, p, frame);
    const over = run.phase === "finale" || run.phase === "won" || run.phase === "lost";

    if (this.parked) {
      p.safe = Math.max(p.safe, dt + 0.05);
      p.impact = Math.max(p.impact, dt + 0.05);
    }

    if (run.phase !== "finale" && run.phase !== "won") {
      stepPilot(p, input, w, dt);
    }

    this.afterWreck(p);
    this.releaseEnemyFire();
    stepShots(p, w, dt);

    if (over && run.phase !== "lost") {
      this.shots.length = 0;
    }

    if (run.phase === "won" || run.phase === "lost") {
      this.finishRun(run);
    }

    if (this.tipShown === 0 && run.phase === "fly" && this.now() - run.phaseAt > 1.2) {
      this.tipShown = 1;
      this.info(
        this.input.flying && isTouch() ? "CHASE TRACKS THE TARGET" : "HOLD F TO CHASE THE TARGET",
        2.2,
      );
    }
  }

  frame(rawDt: number, frame: Frame) {
    const dt = Math.min(0.05, rawDt);
    const wall = performance.now();
    const elapsedMs = wall - this.lastWall;
    this.lastWall = wall;
    this.stage.quakeDecay(dt);
    const c = this.client;

    if (this.mode === "title" || !c || !this.synced()) {
      if (this.mode === "title" || c) {
        this.idle(dt, this.mode === "title");
      }

      return;
    }

    this.follow(c);
    this.updateViews(dt);
    const { pilot: p, run } = this;

    if (run && p) {
      this.fly(run, p, frame, dt);
    }

    if (this.director && this.hostRate.due(elapsedMs)) {
      this.publishHost(false);
    }

    this.sendMe(elapsedMs);
    this.captions = this.captions.filter((cap) => {
      cap.age += dt;

      return cap.age < 1.1;
    });
    this.draw(dt, run, p);
  }

  private weather(live: boolean, stageN: number, stageAge: number, t: number) {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const w = weatherFor(this.options.sky, live, stageN, stageAge, t, t, reduced);
    uniforms.climate.value.set(w.dusk, w.night, w.storm, w.flash);
    const bolt = w.index * 2.4;
    uniforms.flashDir.value
      .set(Math.sin(bolt), 0.12 + 0.06 * Math.sin(w.index * 1.7), -Math.cos(bolt))
      .normalize();
    this.stage.sky.sortie.value = live ? 1 : 0;
  }

  private drawShip(run: Run | null, clock: number) {
    const finaleAge =
      run?.phase === "finale" ? clock - run.phaseAt : Number(run?.phase === "won") * 9;

    const engines = ENGINE_MOUNTS.map((_, i) =>
      this.viewList.some((v) => v.kind === "engine" && v.hp > 0 && this.engineSlot(v) === i),
    );

    const coreUp = this.viewList.some((v) => v.kind === "core" && v.hp > 0);
    const live = run !== null && run.phase !== "won";
    const core = live && run.stage === 3 && (coreUp || run.phase === "finale");
    this.stage.drawShip(run?.ship ?? null, live && run.stage >= 2, clock, engines, core, finaleAge);
  }

  private drawPilot(run: Run | null, p: Pilot, t: number) {
    const { stage } = this;
    const model = stage.hero(this.id() || "me", p.plane);
    const gone = p.out || run?.phase === "finale" || run?.phase === "won";

    if (gone) {
      model.root.visible = false;
    } else if (p.recover > 0) {
      const age = RECOVER_TIME - p.recover;
      const pose = poseOf(p);
      pose.boost = false;
      pose.shotAge = 9;
      pose.spin = age * 5.2;
      pose.pitch = Math.max(-1.2, p.pitch - age * 0.9);
      pose.steer = 0;
      drawPlane(model, pose, t);
      stage.fx.burning(model.root, -1, 1.6, t);
      stage.fx.burning(model.root, 1, 1.6, t);
    } else {
      drawPlane(model, poseOf(p), t);
      const armor = p.hp / p.kit.armor;
      const sides = armor < 0.235 ? [-1, 1] : [p.side || 1];

      for (const s of armor < 0.42 ? sides : []) {
        stage.fx.burning(model.root, s, p.plane === 2 ? 1.77 : 1.53, t);
      }
    }

    this.drawSpecials(p);
    setDrone(
      !p.recover && !p.out && this.mode === "flying" && !this.finished,
      (p.speed - 50) / 80,
      p.boost,
    );
  }

  private aimCamera(dt: number, run: Run | null, p: Pilot | null, clock: number) {
    const { stage } = this;

    if (run?.phase === "finale" && run.ship) {
      stage.finale(run.ship, clock, clock - run.phaseAt);

      return;
    }

    if (p && p.recover > 0) {
      stage.wreck(p.p, p.yaw, p.pitch, RECOVER_TIME - p.recover);

      return;
    }

    if (p && !p.out && run?.phase !== "won") {
      const extra =
        run?.phase === "launch" ? smooth(0, 2.6, LAUNCH_TIME - (clock - run.phaseAt)) : 0;

      const recoil =
        p.shotAge < 0.09 ? Math.exp(-28 * p.shotAge) * (p.plane === 2 ? 0.214 : 0.091) : 0;

      stage.hull = this.hull();
      stage.celebrate = run?.phase === "clear";
      stage.follow(poseOf(p), dt, extra, p.kick, recoil);

      return;
    }

    const watch = this.watchTarget();

    if (watch) {
      stage.hull = this.hull();
      stage.celebrate = this.run?.phase === "clear";
      stage.follow(watch, dt, 0.6, 0, 0);
    } else {
      stage.orbit(clock);
    }
  }

  private draw(dt: number, run: Run | null, p: Pilot | null) {
    const { stage } = this;
    const clock = this.now();
    const t = clock % 10_000;

    if (run) {
      this.weather(true, run.stage, clock - run.stageAt, clock - run.startAt);
    } else {
      this.weather(false, 0, 0, t);
    }

    stage.fx.update(dt);
    stage.syncFoes(this.viewList, t, p?.p ?? stage.camera.position);
    this.drawShip(run, clock);
    stage.fx.begin(this.shots);
    this.trails(dt);
    this.drawRemotes(dt, t);

    if (p) {
      this.drawPilot(run, p, t);
    }

    stage.fx.end();
    this.aimCamera(dt, run, p, clock);
    stage.render(t);
  }

  private watchTarget() {
    for (const r of this.remotes.values()) {
      if (r.drawn?.alive === true && r.drawn.run === this.run?.id) {
        this.spectate = r.drawn.name;

        return remotePose(r);
      }
    }

    this.spectate = "";

    return null;
  }

  /** Keys a simple pilot would hold now: playtests drive with these. */
  advice() {
    const p = this.pilot;

    if (!p || p.recover || p.out) {
      return [];
    }

    const blank: Frame = {
      boost: false,
      fire: false,
      keyX: 0,
      keyY: 0,
      mouse: { active: false, h: 0, v: 0, x: 0, y: 0 },
      pick: -1,
      pursue: false,
      roll: 0,
      special: false,
      stickX: 0,
      stickY: 0,
      swap: 0,
    };

    const f = autoFrame(p, blank);
    const keys: string[] = [];

    if (f.stickX > 0.15) {
      keys.push("KeyD");
    } else if (f.stickX < -0.15) {
      keys.push("KeyA");
    }

    if (f.stickY > 0.15) {
      keys.push("KeyW");
    } else if (f.stickY < -0.15) {
      keys.push("KeyS");
    }

    if (f.fire) {
      keys.push("Space");
    }

    if (f.pursue) {
      keys.push("KeyF");
    }

    return keys;
  }

  /** Freeze a solo offline run behind the pause menu. Online the raid flies on, and the plane is shielded. */
  setFrozen(on: boolean) {
    if (this.client?.connectionStatus !== "offline") {
      this.parked = on;

      return;
    }

    if (on && !this.frozenAt) {
      this.frozenAt = performance.now();
    } else if (!on && this.frozenAt) {
      this.frozenMs += performance.now() - this.frozenAt;
      this.frozenAt = 0;
    }
  }

  get frozen() {
    return this.frozenAt > 0;
  }

  private progressLabel(run: Run) {
    const alive = (kind: FoeKind) =>
      this.viewList.filter((v) => v.kind === kind && v.hp > 0).length;

    if (run.stage === 0) {
      const total = patrolTotal(run.level);

      const left =
        this.viewList.filter((v) => v.objective && v.hp > 0 && v.kind === "fighter").length +
        run.pending;

      return `${Math.min(total, left)} LEFT`;
    }

    if (run.stage === 1) {
      return `${alive("turret")} LEFT`;
    }

    if (run.stage === 2) {
      return `${alive("engine")} LEFT`;
    }

    const core = this.viewList.find((v) => v.kind === "core");

    return core
      ? `HULL ${Math.round((100 * Math.max(0, core.hp)) / Math.max(1, core.max))}%`
      : "HULL 0%";
  }

  private bracketsFor(p: Pilot) {
    const { stage } = this;
    const brackets: Bracket[] = [];
    const locked = p.lock === null ? null : (this.views.get(p.lock) ?? null);

    for (const e of this.viewList) {
      const s = stage.project(e.p);
      const isAim = e === p.aiming;
      const isMark = e === p.marker;
      const near = e.kind !== "mine" && e.dist < 260;

      if (e.hp <= 0 || e.dist > 640 || !s.on || !(isAim || isMark || e === locked || near)) {
        continue;
      }

      brackets.push({
        aim: isAim,
        color: e.kind === "fighter" ? roleAt(e.role).color : "#ffb328",
        dist: Math.round(e.dist),
        hp: e.hp / Math.max(1, e.max),
        label: e.kind === "fighter" ? roleAt(e.role).tag : FOE_LABEL[e.kind],
        locked: e === locked,
        marker: isMark,
        size: clamp((e.r * 2.4 * stage.height) / Math.max(1, s.depth) / 1.1, 26, 150),
        x: s.x,
        y: s.y,
      });
    }

    return brackets;
  }

  private markerArrow(p: Pilot) {
    const { stage } = this;
    const m = p.marker;

    if (!m) {
      return null;
    }

    const s = stage.project(m.p);
    const margin = 60;

    const inside =
      s.on &&
      s.x >= margin &&
      s.y >= margin &&
      s.x <= stage.width - margin &&
      s.y <= stage.height - margin;

    if (inside) {
      return null;
    }

    const local = m.p.clone().applyMatrix4(stage.camera.matrixWorldInverse);

    return { angle: Math.atan2(-local.y, local.x), label: `${Math.round(m.dist)} m` };
  }

  private radarFor(p: Pilot) {
    const blips: Blip[] = [];
    const yaw = -p.yaw;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);

    const add = (at: THREE.Vector3, kind: Blip["kind"]) => {
      const d = at.clone().sub(p.p);
      blips.push({ h: d.y, kind, x: d.x * cos + d.z * sin, z: -d.x * sin + d.z * cos });
    };

    for (const e of this.viewList) {
      if (e.hp > 0) {
        add(e.p, blipKind(e));
      }
    }

    for (const r of this.alliesInRun()) {
      add(r.p, "ally");
    }

    return blips;
  }

  private alliesInRun() {
    const id = this.run?.id;

    return [...this.remotes.values()].filter((r) => r.drawn?.alive === true && r.drawn.run === id);
  }

  private warningsFor(p: Pilot) {
    const warnings: string[] = [];
    const rammer = this.viewList.find((e) => e.ram && e.hp > 0 && e.dist < 260);

    const incoming = this.shots.some((b) => b.bad && inbound(b, p));

    const six = this.viewList.some(
      (e) => e.kind === "fighter" && e.hp > 0 && e.dist < 160 && e.dot < -0.6,
    );

    if (rammer) {
      warnings.push(
        `BRUISER CLOSING ${rammer.p.clone().sub(p.p).dot(p.r) > 0 ? "RIGHT" : "LEFT"}  ·  ROLL`,
      );
    } else if (incoming) {
      warnings.push("TRACERS INBOUND  ·  BREAK");
    } else if (six) {
      warnings.push("BANDIT ON YOUR TAIL");
    }

    if (p.offCourse) {
      warnings.push("RETURNING TO THE BATTLE");
    }

    if (p.focus && p.marker?.hidden === true && this.hull()) {
      warnings.push("DIVE BELOW THE HULL");
    }

    if (p.cover && !warnings.length) {
      warnings.push("COLLISION RISK");
    }

    return warnings;
  }

  private allyTags() {
    const tags: Tag[] = [];

    for (const r of this.alliesInRun()) {
      const d = r.drawn;
      const s = this.stage.project(r.p.clone().add(V(0, 5, 0)));

      if (d && s.on) {
        tags.push({ hp: d.hp / Math.max(1, d.max), name: d.name, x: s.x, y: s.y });
      }
    }

    return tags;
  }

  private combatHud() {
    const p = this.pilot;

    if (!p || p.recover || p.out) {
      return { aim: null, arrow: null, blips: [], brackets: [], warnings: [] };
    }

    const sight = this.stage.project(p.p.clone().addScaledVector(p.f, 143));

    return {
      aim: sight.on ? { x: sight.x, y: sight.y } : null,
      arrow: this.markerArrow(p),
      blips: this.radarFor(p),
      brackets: this.bracketsFor(p),
      warnings: this.warningsFor(p),
    };
  }

  private runHud(clock: number) {
    const { run } = this;

    if (!run) {
      return {
        chain: 0,
        chainLeft: 0,
        countdown: 0,
        phase: "launch",
        progress: "",
        results: null,
        score: 0,
        stage: 0,
        wave: "",
      };
    }

    const results: Results | null = this.finished
      ? {
          best: this.best,
          kills: run.kills,
          score: run.score,
          time: run.phaseAt - run.startAt || 0,
          won: run.phase === "won",
        }
      : null;

    return {
      chain: clock < run.chainUntil ? run.chain : 0,
      chainLeft: clamp((run.chainUntil - clock) / 6.7),
      countdown: run.phase === "launch" ? Math.max(0, LAUNCH_TIME - (clock - run.phaseAt)) : 0,
      phase: run.phase,
      progress: this.progressLabel(run),
      results,
      score: run.score,
      stage: run.stage,
      wave: run.stage === 0 ? `FLIGHT ${Math.max(1, run.wave)} OF 3` : "",
    };
  }

  hudState() {
    const c = this.client;
    const level = this.run?.level ?? this.options.level;
    const lv = levelAt(level);
    const runHud = this.runHud(this.now());
    const step = STEPS[runHud.stage] ?? STEPS[0];
    const nowWall = performance.now() / 1000;

    const state: HudState = {
      ...runHud,
      ...this.combatHud(),
      ...pilotHud(this.pilot, lv.lock, this.options.special),
      callout: nowWall - this.calloutAt < this.calloutTime ? this.callout : "",
      calloutAge: nowWall - this.calloutAt,
      captions: this.captions,
      connecting: !this.synced(),
      crew: this.crew(),
      foes: this.viewList.filter((v) => v.hp > 0 && v.kind === "fighter").length,
      goal: step?.[1] ?? "",
      host: c?.isHost === true,
      level: lv.name,
      name: this.options.name,
      plane: HANGAR[this.options.plane]?.name ?? "",
      resultsAge: nowWall - this.resultsAt,
      room: c?.room ?? "",
      spectating: this.spectate,
      tags: this.allyTags(),
      title: step?.[0] ?? "",
    };

    return state;
  }

  private netReport() {
    const myId = this.client?.playerId ?? null;

    if (myId === null) {
      return null;
    }

    const drawn: Record<string, { x: number; z: number }> = {};

    for (const r of this.alliesInRun()) {
      drawn[r.id] = { x: round1(r.p.x), z: round1(r.p.z) };
    }

    const p = this.pilot;
    const flying = p !== null && !p.recover && !p.out;

    return { drawn, id: myId, self: flying ? { x: round1(p.p.x), z: round1(p.p.z) } : null };
  }

  diagnostics() {
    const { run } = this;
    const p = this.pilot;
    const target = p?.marker ?? null;

    const report: Diagnostics = {
      crew: this.crew(),
      foes: this.viewList.filter((v) => v.hp > 0).length,
      host: this.client?.isHost === true,
      hp: p?.hp ?? 0,
      lives: p?.lives ?? 0,
      me: p
        ? { alive: !p.recover && !p.out, x: round1(p.p.x), y: round1(p.p.y), z: round1(p.p.z) }
        : null,
      mode: this.mode,
      net: this.netReport(),
      phase: run?.phase ?? "none",
      score: run?.score ?? 0,
      stage: run?.stage ?? 0,
      target: target && {
        dist: Math.round(target.dist),
        kind: target.kind,
        x: round1(target.p.x),
        y: round1(target.p.y),
        z: round1(target.p.z),
      },
    };

    return report;
  }

  /** Test hook: jump the run to a stage (host only). */
  jumpTo(stageN: number) {
    const d = this.director;

    if (!d) {
      return false;
    }

    d.jump(stageN, this.now(), this.prey()[0] ?? null);
    this.publishHost(true);

    return true;
  }
}
