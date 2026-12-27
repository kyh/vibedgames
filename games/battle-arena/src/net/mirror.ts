import { Interpolator, RemoteClock, lerp, lerpAngle } from "@vibedgames/multiplayer";
import type { SenderClock } from "@vibedgames/multiplayer";
import { INTERP_DELAY_MS } from "../data/config.ts";
import { isJsonNumber, isJsonObject, isJsonString } from "../data/json.ts";
import type { JsonObject, JsonValue } from "../data/json.ts";
import { firstCover } from "../sim/cover.ts";
import { ALL_ABILITY_KEYS } from "../sim/types.ts";
import type { PendingStrike, Projectile, Unit, World } from "../sim/types.ts";
import { isFxEvent } from "./fx-wire.ts";
import { applySnapshot, blankUnit } from "./snapshot.ts";
import type { Frame, Snapshot } from "./snapshot.ts";

interface Pose {
  x: number;
  y: number;
  yaw: number;
  life: number;
}

const TELEPORT_DIST = 6;
const MAX_AHEAD_MS = 100;
const MAX_SHOT_AHEAD_MS = 150;

const lerpPose = (a: Pose, b: Pose, k: number) => {
  const jump = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 > TELEPORT_DIST * TELEPORT_DIST;

  if (jump || a.life !== b.life) {
    return k < 1 ? a : b;
  }

  return {
    life: b.life,
    x: lerp(a.x, b.x, k),
    y: lerp(a.y, b.y, k),
    yaw: lerpAngle(a.yaw, b.yaw, k),
  };
};

const readOnly: (clock: RemoteClock) => SenderClock = (clock) => ({
  hold: (localNow, floor) => clock.hold(localNow, floor),
  now: (localNow) => clock.now(localNow),
  get synced() {
    return clock.synced;
  },
});

/** What the host last said about the guest's own hero. */
export interface OwnReport {
  x: number;
  y: number;
  alive: boolean;
  /** The newest input the host applied, and World.now when it did. */
  ack: number | null;
  ackAt: number | null;
  /** World.now of the frame this report comes from. */
  n: number;
  /** Host-side motion, for the predictor to adopt what it did not predict. */
  dashUntil: number;
  dashVx: number;
  dashVy: number;
  jumpUntil: number;
}

interface RemoteBody {
  interp: Interpolator<Pose>;
  pose: Pose;
  aimX: number;
  aimY: number;
  alive: boolean;
}

interface Due {
  t: number;
  n: number;
  gt: number;
  frame: Frame | null;
  snap: Snapshot | null;
}

interface Mark {
  t: number;
  n: number;
  gt: number;
}

interface ShotBase {
  x: number;
  y: number;
  n: number;
}

const REMOTE_SKIP = new Set(["x", "y", "aimX", "aimY"]);

const OWN_SKIP = new Set([
  "x",
  "y",
  "vx",
  "vy",
  "steerVx",
  "steerVy",
  "facing",
  "aimX",
  "aimY",
  "moveX",
  "moveY",
  "attackHeld",
  "jumpUntil",
  "dashUntil",
  "dashVx",
  "dashVy",
  "kbUntil",
]);

const NO_SKIP = new Set<string>();

const UNIT_TEMPLATE: JsonObject = { ...blankUnit(), campId: "", homeX: 0, homeY: 0 };
const PHASES: World["phase"][] = ["lobby", "playing", "ended"];

const fits = (proto: JsonValue | undefined, value: JsonValue) => {
  if (proto === undefined) {
    return false;
  }

  if (isJsonNumber(proto)) {
    return isJsonNumber(value);
  }

  if (isJsonString(proto)) {
    return isJsonString(value);
  }

  if (proto === true || proto === false) {
    return value === true || value === false;
  }

  return true;
};

const assignRow = (
  target: JsonObject,
  row: JsonObject,
  template: JsonObject,
  skip: ReadonlySet<string>,
) => {
  for (const [key, value] of Object.entries(row)) {
    if (!skip.has(key) && fits(template[key], value)) {
      target[key] = value;
    }
  }
};

const isRowMap = (v: JsonValue | undefined): v is Record<string, JsonObject> =>
  isJsonObject(v) && Object.values(v).every((row) => isJsonObject(row));

const idList = (v: JsonValue | undefined) =>
  Array.isArray(v) ? v.filter((id): id is string => isJsonString(id)) : [];

/** Validate a frame event's envelope. The fields inside rows are checked as
 *  they are applied. */
export const parseFrame = (payload: JsonValue) => {
  if (!isJsonObject(payload)) {
    return null;
  }

  const { t, n, gt, u, p, g, c, d, w, b, fx } = payload;

  if (!isJsonNumber(t) || !isJsonNumber(n) || !isJsonNumber(gt)) {
    return null;
  }

  const frame: Frame = { gt, n, t };

  if (isRowMap(u)) {
    frame.u = u;
  }

  if (isRowMap(p)) {
    frame.p = p;
  }

  if (isRowMap(g)) {
    frame.g = g;
  }

  if (isRowMap(c)) {
    frame.c = c;
  }

  if (isRowMap(d)) {
    frame.d = d;
  }

  frame.ug = idList(payload.ug);
  frame.pg = idList(payload.pg);
  frame.gg = idList(payload.gg);
  frame.cg = idList(payload.cg);
  frame.dg = idList(payload.dg);

  if (isJsonObject(w)) {
    frame.w = w;
  }

  if (isJsonObject(b)) {
    frame.b = b;
  }

  if (Array.isArray(fx)) {
    frame.fx = fx.filter((e) => isFxEvent(e));
  }

  return frame;
};

const blankProjectile: () => Projectile = () => ({
  damage: 0,
  dtype: "physical",
  hitIds: [],
  hitRadius: 0,
  id: "",
  isAttack: false,
  kind: "",
  launchH: 0,
  onHit: { tag: "none" },
  ownerId: "",
  pierce: false,
  radius: 0,
  range: 0,
  speed: 0,
  targetId: null,
  team: "",
  traveled: 0,
  vx: 0,
  vy: 0,
  x: 0,
  y: 0,
});

const PROJECTILE_TEMPLATE: JsonObject = { ...blankProjectile(), burstAtEnd: false };

const blankGround = () => ({
  effect: "",
  id: "",
  nextTick: Number.POSITIVE_INFINITY,
  ownerId: "",
  radius: 0,
  team: "",
  tickInterval: 0,
  until: 0,
  x: 0,
  y: 0,
});

const GROUND_TEMPLATE: JsonObject = {
  ...blankGround(),
  allyHps: 0,
  detonateAt: 0,
  detonateDmg: 0,
  detonateDtype: "",
  dtype: "",
  enemyDps: 0,
  hexMs: 0,
  rootMs: 0,
  slowMs: 0,
  slowPct: 0,
  stunMs: 0,
  telegraph: false,
};

const blankCoin = () => ({
  expireAt: 0,
  fromX: 0,
  fromY: 0,
  gold: 0,
  id: "",
  landAt: 0,
  x: 0,
  y: 0,
});

const COIN_TEMPLATE: JsonObject = { ...blankCoin(), loot: false };

const blankDelivery = () => ({ expireAt: 0, id: "", x: 0, y: 0 });
const DELIVERY_TEMPLATE: JsonObject = blankDelivery();

const applyListRows = <T extends JsonObject & { id: string }>(
  list: T[],
  rows: Record<string, JsonObject> | undefined,
  gone: string[] | undefined,
  make: () => T,
  template: JsonObject,
  required: string,
) => {
  let out = list;

  if (gone && gone.length > 0) {
    const drop = new Set(gone);
    out = out.filter((item) => !drop.has(item.id));
  }

  for (const [id, row] of Object.entries(rows ?? {})) {
    let item = out.find((candidate) => candidate.id === id);

    if (!item) {
      if (row[required] === undefined) {
        continue;
      }

      item = make();
      item.id = id;
      out.push(item);
    }

    assignRow(item, row, template, NO_SKIP);
  }

  return out;
};

const parseStrike = (v: JsonValue) => {
  if (!isJsonObject(v)) {
    return null;
  }

  const { at, casterId, key, dx, dy, px, py, ox, oy, targetId } = v;
  const known = ALL_ABILITY_KEYS.find((k) => k === key);

  if (
    !known ||
    !isJsonString(casterId) ||
    !isJsonNumber(at) ||
    !isJsonNumber(dx) ||
    !isJsonNumber(dy) ||
    !isJsonNumber(px) ||
    !isJsonNumber(py) ||
    !isJsonNumber(ox) ||
    !isJsonNumber(oy)
  ) {
    return null;
  }

  const strike: PendingStrike = { at, casterId, dx, dy, key: known, ox, oy, px, py };

  if (isJsonString(targetId)) {
    strike.targetId = targetId;
  }

  return strike;
};

const applyBookkeeping = (world: World, row: JsonObject) => {
  const { seq, rngState, campRespawnAt, strikes } = row;

  if (isJsonNumber(seq)) {
    world.seq = seq;
  }

  if (isJsonNumber(rngState)) {
    world.rngState = rngState;
  }

  if (isJsonObject(campRespawnAt)) {
    const camps: Record<string, number> = {};

    for (const [id, at] of Object.entries(campRespawnAt)) {
      if (isJsonNumber(at)) {
        camps[id] = at;
      }
    }

    world.campRespawnAt = camps;
  }

  if (Array.isArray(strikes)) {
    world.strikes = strikes.flatMap((v) => parseStrike(v) ?? []);
  }
};

const applyScalars = (world: World, frame: Frame) => {
  const { w: row, b: boss } = frame;

  if (row) {
    const { phase, winner, leaderId, killGoal, matchTime, suddenDeath, nextCoinAt } = row;
    const known = PHASES.find((p) => p === phase);

    if (known) {
      world.phase = known;
    }

    if (winner === null || isJsonString(winner)) {
      world.winner = winner;
    }

    if (leaderId === null || isJsonString(leaderId)) {
      world.leaderId = leaderId;
    }

    if (isJsonNumber(killGoal)) {
      world.killGoal = killGoal;
    }

    if (isJsonNumber(matchTime)) {
      world.matchTime = matchTime;
    }

    if (suddenDeath === true || suddenDeath === false) {
      world.suddenDeath = suddenDeath;
    }

    if (isJsonNumber(nextCoinAt)) {
      world.nextCoinAt = nextCoinAt;
    }

    if (isJsonNumber(row.nextDeliveryAt)) {
      world.nextDeliveryAt = row.nextDeliveryAt;
    }

    applyBookkeeping(world, row);
  }

  if (boss) {
    const target: JsonObject = world.boss;
    assignRow(target, boss, { ...world.boss }, NO_SKIP);
  }
};

const updatePose = (body: RemoteBody, row: JsonObject) => {
  const { x, y, aimX, aimY, alive } = row;
  const pose = { ...body.pose };

  if (alive === true || alive === false) {
    if (alive && !body.alive) {
      pose.life += 1;
    }

    body.alive = alive;
  }

  if (isJsonNumber(x)) {
    pose.x = x;
  }

  if (isJsonNumber(y)) {
    pose.y = y;
  }

  if (isJsonNumber(aimX) || isJsonNumber(aimY)) {
    body.aimX = isJsonNumber(aimX) ? aimX : body.aimX;
    body.aimY = isJsonNumber(aimY) ? aimY : body.aimY;
    pose.yaw = Math.atan2(body.aimY, body.aimX);
  }

  body.pose = pose;
};

const markOf = (frame: Frame) => ({ gt: frame.gt, n: frame.n, t: frame.t });

const ownBase: (x: number, y: number) => OwnReport = (x, y) => ({
  ack: null,
  ackAt: null,
  alive: true,
  dashUntil: 0,
  dashVx: 0,
  dashVy: 0,
  jumpUntil: 0,
  n: 0,
  x,
  y,
});

export class NetMirror {
  /**
   * The host stream's clock: the stamp (the room's server time) a frame
   * landing now by the fastest route of the last few seconds would carry. The
   * game passes `client.hostClock`, which relearns itself when the host or
   * this page's connection changes. Frames alone teach it.
   */
  readonly clock: RemoteClock;
  /** Id of the guest's own hero (predicted, never interpolated). */
  ownId = "";
  private readonly bodyClock: SenderClock;
  private readonly timeline: Interpolator<number>;
  private readonly bodies = new Map<string, RemoteBody>();
  private readonly props = new Set<string>();
  private readonly shots = new Map<string, ShotBase>();
  private readonly due: Due[] = [];
  private head: Mark | null = null;
  private shown: Mark | null = null;
  private floorNow = Number.NEGATIVE_INFINITY;
  private renderedAt: number | null = null;
  private own: OwnReport | null = null;
  private whole = false;

  constructor(clock = new RemoteClock()) {
    this.clock = clock;
    this.bodyClock = readOnly(clock);
    this.timeline = this.interpolator();
  }

  /**
   * The host → server → guest trip the mirror renders behind (ms): `server`
   * time (`client.serverClock`) less the mirror's clock, both read at the local
   * time the newest render used; 0 before a frame has rendered or while
   * `server` is unmeasured.
   */
  trip(server: SenderClock) {
    const at = this.renderedAt;

    if (at === null || !this.clock.synced || !server.synced) {
      return 0;
    }

    return Math.round(server.now(at) - this.clock.now(at));
  }

  /** The host's time the world is drawn at (local time `localNow`): every body,
   *  shot, effect and state change from the host is shown on it. */
  renderTime(localNow: number) {
    return this.timeline.renderTime(localNow);
  }

  /** Forget interpolation, timing and waiting updates: a new match or a new
   *  world (positions restart). The clock stays: every host stamps the server's time. */
  reset() {
    this.bodies.clear();
    this.props.clear();
    this.shots.clear();
    this.due.length = 0;
    this.head = null;
    this.shown = null;
    this.floorNow = Number.NEGATIVE_INFINITY;
    this.own = null;
    this.whole = false;
  }

  /**
   * Make this copy the host's world as of the newest frame, ready to step:
   * every update still waiting applied, the clock on that frame's tick, and
   * remote bodies and projectiles back where the host last put them. The own
   * hero stays as prediction drew it. False, with nothing touched, unless the
   * copy is whole — a snapshot that arrived live and every frame since; the
   * one found on joining misses whatever changed before we arrived.
   */
  takeOver(world: World) {
    if (!this.whole || !this.head) {
      return false;
    }

    this.applyDue(world, Number.POSITIVE_INFINITY);
    const { head } = this;
    world.now = head.n;
    world.gameTime = head.gt;

    for (const [id, body] of this.bodies) {
      const u = world.units.get(id);

      if (u && id !== this.ownId) {
        u.x = body.pose.x;
        u.y = body.pose.y;
        u.aimX = body.aimX;
        u.aimY = body.aimY;
      }
    }

    for (const [id, base] of this.shots) {
      const p = world.projectiles.get(id);

      if (p) {
        p.x = base.x;
        p.y = base.y;
      }
    }

    return true;
  }

  /** Take one frame: bodies learn their newest pose now, everything else waits
   *  for render time to reach the frame's stamp. Returns the host's view of the
   *  own hero, if present, at once (prediction reconciles against it). */
  applyFrame(world: World, frame: Frame, receivedAt: number) {
    this.clock.observe(frame.t, receivedAt);

    for (const id of frame.ug ?? []) {
      this.props.delete(id);
    }

    for (const [id, row] of Object.entries(frame.u ?? {})) {
      this.takeRow(world, id, row);
    }

    this.pushPoses(frame.t, receivedAt);

    if (!this.shown || frame.t > this.shown.t) {
      this.enqueue({ ...markOf(frame), frame, snap: null });
    }

    if (!this.head || frame.t > this.head.t) {
      this.head = markOf(frame);
    }

    return this.ownReport(frame.n);
  }

  /** Adopt a full snapshot (the ~1 Hz resync, a late join, a new match).
   *  `live` is false for the one found on joining, which frames sent before
   *  we arrived have already moved past. A resync during play waits its turn
   *  on the timeline; any other is taken at once. */
  applySnapshot(world: World, snap: Snapshot, t: number | null, receivedAt: number, live: boolean) {
    if (this.head && snap.now < this.head.n) {
      this.reset();
    }

    this.whole = live;

    if (t !== null && this.shown && live) {
      this.enqueue({ frame: null, gt: snap.gameTime, n: snap.now, snap: structuredClone(snap), t });

      return;
    }

    const newer = t === null ? [] : this.due.filter((entry) => entry.t > t);
    this.due.splice(0, this.due.length, ...newer);
    this.adoptSnapshot(world, snap);
    this.bodies.clear();

    for (const u of world.units.values()) {
      if (u.id === this.ownId) {
        this.own = this.reportOf(u, snap.now);
      } else if (u.kind === "prop") {
        this.props.add(u.id);
      } else {
        const body = this.body(u.id, u.x, u.y);
        body.aimX = u.aimX;
        body.aimY = u.aimY;
        body.alive = u.alive;
        body.pose = { life: 0, x: u.x, y: u.y, yaw: Math.atan2(u.aimY, u.aimX) };
      }
    }

    if (t !== null) {
      const mark = { gt: snap.gameTime, n: snap.now, t };
      this.shown = mark;

      if (!this.head || t > this.head.t) {
        this.head = mark;
      }

      this.pushPoses(t, receivedAt);
    }
  }

  /** Bring the world to this render frame: the host's updates due by render
   *  time applied, the sim clock on render time, every remote body at its
   *  interpolated pose, every projectile at its extrapolated spot. */
  render(world: World, localNow: number) {
    if (!this.head) {
      return;
    }

    this.renderedAt = localNow;
    const renderAt = this.renderTime(localNow);
    this.applyDue(world, renderAt);
    const { shown } = this;

    if (!shown) {
      return;
    }

    const [next] = this.due;
    let { n, gt } = shown;

    if (next && next.t > shown.t) {
      const k = Math.min(1, Math.max(0, (renderAt - shown.t) / (next.t - shown.t)));
      n += (next.n - shown.n) * k;
      gt += (next.gt - shown.gt) * k;
    } else if (world.phase === "playing") {
      const ahead = Math.min(MAX_AHEAD_MS, Math.max(0, renderAt - shown.t));
      n += ahead;
      gt += ahead / 1000;
    }

    world.now = Math.max(this.floorNow, n);
    world.gameTime = gt + (world.now - n) / 1000;
    this.floorNow = world.now;

    for (const [id, body] of this.bodies) {
      const u = world.units.get(id);
      const pose = body.interp.sample(localNow);

      if (u && pose) {
        u.x = pose.x;
        u.y = pose.y;
        u.aimX = Math.cos(pose.yaw);
        u.aimY = Math.sin(pose.yaw);
      }
    }

    for (const [id, base] of this.shots) {
      const p = world.projectiles.get(id);

      if (p) {
        const dt = Math.min(MAX_SHOT_AHEAD_MS, Math.max(0, world.now - base.n)) / 1000;
        const x = base.x + p.vx * dt;
        const y = base.y + p.vy * dt;
        const stop = firstCover(base.x, base.y, x, y);
        p.x = stop?.x ?? x;
        p.y = stop?.y ?? y;
      }
    }
  }

  private interpolator<T>(lerpFn: (a: T, b: T, k: number) => T = (a) => a) {
    return new Interpolator<T>({ clock: this.bodyClock, delayMs: INTERP_DELAY_MS, lerp: lerpFn });
  }

  private enqueue(entry: Due) {
    let at = this.due.length;

    while (at > 0 && (this.due[at - 1]?.t ?? 0) > entry.t) {
      at -= 1;
    }

    this.due.splice(at, 0, entry);
  }

  private applyDue(world: World, renderAt: number) {
    let applied = 0;

    for (const entry of this.due) {
      if (entry.t > renderAt) {
        break;
      }

      if (entry.frame) {
        this.applyFrameNow(world, entry.frame);
      } else if (entry.snap) {
        this.adoptSnapshot(world, entry.snap);
      }

      this.shown = { gt: entry.gt, n: entry.n, t: entry.t };
      applied += 1;
    }

    if (applied > 0) {
      this.due.splice(0, applied);
    }
  }

  private adoptSnapshot(world: World, snap: Snapshot) {
    applySnapshot(world, snap);
    this.shots.clear();

    for (const p of world.projectiles.values()) {
      this.shots.set(p.id, { n: snap.now, x: p.x, y: p.y });
    }
  }

  private applyFrameNow(world: World, frame: Frame) {
    applyScalars(world, frame);
    this.applyUnits(world, frame);
    this.applyProjectiles(world, frame);
    world.grounds = applyListRows(
      world.grounds,
      frame.g,
      frame.gg,
      blankGround,
      GROUND_TEMPLATE,
      "effect",
    );
    world.coins = applyListRows(world.coins, frame.c, frame.cg, blankCoin, COIN_TEMPLATE, "landAt");
    world.deliveries = applyListRows(
      world.deliveries,
      frame.d,
      frame.dg,
      blankDelivery,
      DELIVERY_TEMPLATE,
      "expireAt",
    );

    if (frame.fx) {
      world.fx.push(...frame.fx);
    }
  }

  private takeRow(world: World, id: string, row: JsonObject) {
    if (id === this.ownId) {
      this.updateOwn(row);

      return;
    }

    if (row.kind === "prop") {
      this.props.add(id);
    }

    if (this.props.has(id) || world.units.get(id)?.kind === "prop") {
      return;
    }

    const { x, y } = row;
    let body = this.bodies.get(id);

    if (!body && isJsonNumber(x) && isJsonNumber(y)) {
      body = this.body(id, x, y);
    }

    if (body) {
      updatePose(body, row);
    }
  }

  private applyUnits(world: World, frame: Frame) {
    for (const id of frame.ug ?? []) {
      world.units.delete(id);
      this.bodies.delete(id);
    }

    for (const [id, row] of Object.entries(frame.u ?? {})) {
      let u = world.units.get(id);
      const created = !u;

      if (!u) {
        if (!isJsonString(row.kind)) {
          continue;
        }

        u = blankUnit();
        u.id = id;
        world.units.set(id, u);
      }

      const fields: JsonObject = u;

      if (id === this.ownId) {
        assignRow(fields, row, UNIT_TEMPLATE, created ? NO_SKIP : OWN_SKIP);
      } else if (u.kind === "prop" || row.kind === "prop" || !this.bodies.has(id)) {
        assignRow(fields, row, UNIT_TEMPLATE, NO_SKIP);
      } else {
        assignRow(fields, row, UNIT_TEMPLATE, REMOTE_SKIP);
      }
    }
  }

  private applyProjectiles(world: World, frame: Frame) {
    for (const id of frame.pg ?? []) {
      world.projectiles.delete(id);
      this.shots.delete(id);
    }

    for (const [id, row] of Object.entries(frame.p ?? {})) {
      let p = world.projectiles.get(id);

      if (!p) {
        if (!isJsonString(row.kind)) {
          continue;
        }

        p = blankProjectile();
        p.id = id;
        world.projectiles.set(id, p);
      }

      const base = this.shots.get(id) ?? { n: frame.n, x: p.x, y: p.y };
      p.x = base.x;
      p.y = base.y;
      const fields: JsonObject = p;
      assignRow(fields, row, PROJECTILE_TEMPLATE, NO_SKIP);

      if (row.x !== undefined || row.y !== undefined) {
        this.shots.set(id, { n: frame.n, x: p.x, y: p.y });
      } else {
        this.shots.set(id, base);
      }
    }
  }

  private body(id: string, x: number, y: number) {
    let body = this.bodies.get(id);

    if (!body) {
      body = {
        aimX: 0,
        aimY: 1,
        alive: true,
        interp: this.interpolator(lerpPose),
        pose: { life: 0, x, y, yaw: Math.atan2(1, 0) },
      };
      this.bodies.set(id, body);
    }

    return body;
  }

  private pushPoses(t: number, receivedAt: number) {
    for (const body of this.bodies.values()) {
      body.interp.push(t, body.pose, receivedAt);
    }
  }

  private updateOwn(row: JsonObject) {
    const { x, y, alive, ack, ackAt, dashUntil, dashVx, dashVy, jumpUntil } = row;

    if (!this.own && !(isJsonNumber(x) && isJsonNumber(y))) {
      return;
    }

    const own = this.own ?? ownBase(isJsonNumber(x) ? x : 0, isJsonNumber(y) ? y : 0);

    if (isJsonNumber(x)) {
      own.x = x;
    }

    if (isJsonNumber(y)) {
      own.y = y;
    }

    if (alive === true || alive === false) {
      own.alive = alive;
    }

    if (isJsonNumber(ack)) {
      own.ack = ack;
    }

    if (isJsonNumber(ackAt)) {
      own.ackAt = ackAt;
    }

    if (isJsonNumber(dashUntil)) {
      own.dashUntil = dashUntil;
    }

    if (isJsonNumber(dashVx)) {
      own.dashVx = dashVx;
    }

    if (isJsonNumber(dashVy)) {
      own.dashVy = dashVy;
    }

    if (isJsonNumber(jumpUntil)) {
      own.jumpUntil = jumpUntil;
    }

    this.own = own;
  }

  private reportOf(u: Unit, n: number) {
    return {
      ack: this.own?.ack ?? null,
      ackAt: this.own?.ackAt ?? null,
      alive: u.alive,
      dashUntil: u.dashUntil,
      dashVx: u.dashVx,
      dashVy: u.dashVy,
      jumpUntil: u.jumpUntil,
      n,
      x: u.x,
      y: u.y,
    };
  }

  private ownReport(n: number) {
    const { own } = this;

    if (!own) {
      return null;
    }

    own.n = n;

    return { ...own };
  }
}
