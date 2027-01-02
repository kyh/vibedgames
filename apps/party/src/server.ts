import type { Connection, ConnectionContext } from "partyserver";
import { getServerByName, routePartykitRequest, Server } from "partyserver";
import { runInOrder } from "@repo/contract/run-in-order";

import type {
  ClaimMap,
  PlayerLimit,
  PlayerMap,
  RelayAudience,
  RelayChannel,
  Removal,
  RoomInfo,
  RoomRules,
  ServerMessage,
  TickSync,
} from "@vibedgames/multiplayer";
import {
  applyPatch,
  BROWSER_ID_QUERY_PARAM,
  EVICTION_TIMEOUT_MS,
  findStructuralIssue,
  HOST_LIVENESS_TIMEOUT_MS,
  isLobbyName,
  KEEP_SEAT_QUERY_PARAM,
  MAX_BANS,
  MAX_CLAIM_KEY_LENGTH,
  MAX_CLAIM_TTL_MS,
  MAX_CLAIMS,
  MAX_INPUT_BYTES,
  MAX_INPUT_LEAD_TICKS,
  MAX_KICK_REASON_CHARS,
  MAX_MESSAGE_BYTES,
  MAX_RELAY_ITEM_CHARS,
  MAX_RELAY_PEERS,
  MAX_ROOM_CAP,
  MAX_ROOM_META_CHARS,
  MAX_TICK_HISTORY,
  MAX_TICK_RATE,
  parseJson,
  PING_INTERVAL_MS,
  RECONNECT_GRACE_MS,
  readPatch,
  RECONNECT_TOKEN_QUERY_PARAM,
  REMOVED_CLOSE_CODE,
  RESERVED_CLAIM_KEYS,
  ROOM_CAP_QUERY_PARAM,
  ROOM_RULES_QUERY_PARAM,
  SEAT_HOLD_MS,
  withinLimits,
} from "@vibedgames/multiplayer";

import { getColorById } from "./color.ts";
import type { RoomReport } from "./lobby.ts";
import { openSession, RelaySwitch } from "./relay.ts";
import type { RelayApp, RelayPeer } from "./relay.ts";
import { gameOf, RELAY_METER } from "./relay-budget.ts";

export { VgLobby } from "./lobby.ts";

export { VgRelayMeter } from "./relay-meter.ts";

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

interface StateMap {
  [key: string]: JsonValue;
}

const isJsonString = (value: JsonValue | undefined): value is string =>
  Object.prototype.toString.call(value) === "[object String]";

const isJsonNumber = (value: JsonValue | undefined): value is number => Number.isFinite(value);

const asStateMap = (value: JsonValue | undefined) =>
  value instanceof Object && !Array.isArray(value) ? value : undefined;

const MAX_RELAY_ASKS = 256;
const RELAY_PACKET_OVERHEAD_BYTES = 120;

type RelayRequest =
  | { type: "relay_offer"; sdp: string }
  | { type: "relay_ready" }
  | { type: "relay_drop"; id: number };

type IncomingMessage =
  | { type: "state_patch"; data: JsonValue | undefined; n: number | undefined }
  | { type: "player_state_patch"; data: JsonValue | undefined; n: number | undefined }
  | {
      type: "emit";
      n: number | undefined;
      data: {
        event: string;
        payload: JsonValue;
        to: JsonValue | undefined;
        except: JsonValue | undefined;
      };
    }
  | { type: "heartbeat" }
  | { type: "pong" }
  | { type: "time"; c: number }
  | { type: "claim"; key: string; ttl: number | null }
  | { type: "release"; key: string }
  | { type: "clear_claims"; prefix: string }
  | { type: "input"; v: JsonValue; n: number | null }
  | { type: "room_info"; locked: boolean | null; meta: StateMap | null }
  | { type: "kick"; id: string; ban: boolean; reason: string | null }
  | { type: "start_match" }
  | { type: "relay"; request: RelayRequest }
  | { type: "unrecognized" };

const isClaimKey = (value: JsonValue | undefined): value is string =>
  isJsonString(value) &&
  value.length > 0 &&
  value.length <= MAX_CLAIM_KEY_LENGTH &&
  !RESERVED_CLAIM_KEYS.includes(value);

const decodeRoomInfo: (data: StateMap) => IncomingMessage = (data) => {
  const meta = asStateMap(data.meta) ?? null;

  if (
    meta !== null &&
    (findStructuralIssue(meta) !== null || JSON.stringify(meta).length > MAX_ROOM_META_CHARS)
  ) {
    return { type: "unrecognized" };
  }

  const { locked } = data;

  return { locked: locked === true || locked === false ? locked : null, meta, type: "room_info" };
};

const decodeRelayOffer: (data: StateMap) => IncomingMessage = ({ sdp }) =>
  isJsonString(sdp)
    ? { request: { sdp, type: "relay_offer" }, type: "relay" }
    : { type: "unrecognized" };

const decodeRelayDrop: (data: StateMap) => IncomingMessage = ({ id }) =>
  isJsonNumber(id)
    ? { request: { id, type: "relay_drop" }, type: "relay" }
    : { type: "unrecognized" };

const decodeKick: (data: StateMap) => IncomingMessage = ({ ban, id, reason }) => {
  if (!isJsonString(id)) {
    return { type: "unrecognized" };
  }

  const words = isJsonString(reason) ? reason.slice(0, MAX_KICK_REASON_CHARS) : null;

  return { ban: ban === true, id, reason: words, type: "kick" };
};

const decodeRoomMessage: (
  type: JsonValue | undefined,
  data: StateMap | undefined,
) => IncomingMessage = (type, data) => {
  if (!data || !isJsonString(type)) {
    return { type: "unrecognized" };
  }

  switch (type) {
    case "time": {
      return isJsonNumber(data.c) ? { c: data.c, type: "time" } : { type: "unrecognized" };
    }

    case "claim": {
      const { key, ttl } = data;

      if (!isClaimKey(key)) {
        return { type: "unrecognized" };
      }

      if (ttl === undefined) {
        return { key, ttl: null, type: "claim" };
      }

      return isJsonNumber(ttl) && ttl > 0
        ? { key, ttl: Math.min(ttl, MAX_CLAIM_TTL_MS), type: "claim" }
        : { type: "unrecognized" };
    }

    case "release": {
      return isClaimKey(data.key) ? { key: data.key, type: "release" } : { type: "unrecognized" };
    }

    case "clear_claims": {
      return isJsonString(data.prefix)
        ? { prefix: data.prefix, type: "clear_claims" }
        : { type: "unrecognized" };
    }

    case "input": {
      const { n } = data;

      return {
        n: isJsonNumber(n) && Number.isSafeInteger(n) ? n : null,
        type: "input",
        v: data.v ?? null,
      };
    }

    case "room_info": {
      return decodeRoomInfo(data);
    }

    case "kick": {
      return decodeKick(data);
    }

    default: {
      return { type: "unrecognized" };
    }
  }
};

const decodeIncoming: (raw: JsonValue) => IncomingMessage = (raw) => {
  const message = asStateMap(raw);

  if (!message) {
    return { type: "unrecognized" };
  }

  const data = asStateMap(message.data);
  const { type } = message;
  const n = isJsonNumber(message.n) ? message.n : undefined;

  if (!isJsonString(type)) {
    return { type: "unrecognized" };
  }

  switch (type) {
    case "state_patch":
    case "player_state_patch": {
      return { data: message.data, n, type };
    }

    case "emit": {
      if (!data || !isJsonString(data.event)) {
        return { type: "unrecognized" };
      }

      return {
        data: {
          event: data.event,
          except: data.except,
          payload: data.payload ?? null,
          to: data.to,
        },
        n,
        type: "emit",
      };
    }

    case "heartbeat":
    case "pong":
    case "start_match": {
      return { type };
    }

    case "relay_ready": {
      return { request: { type }, type: "relay" };
    }

    case "relay_offer": {
      return decodeRelayOffer(data ?? {});
    }

    case "relay_drop": {
      return decodeRelayDrop(data ?? {});
    }

    default: {
      return decodeRoomMessage(type, data);
    }
  }
};

/**
 * Durable presence: identity plus the two liveness clocks, kept in the
 * connection's attachment so it survives Cloudflare's WebSocket hibernation
 * (which evicts the Durable Object instance but keeps the sockets). Tiny and
 * bounded — deliberately NOT the per-frame game state, which would risk the 2KB
 * attachment cap and cost a serialize every tick.
 *
 * - `aliveAt`: last time we heard *anything* on the keepalive channel (heartbeat
 *   or pong) — drives eviction. A hidden tab still pongs, so backgrounding never
 *   removes a player.
 * - `seenAt`: last time we heard a *non-pong* keepalive (heartbeat) — drives
 *   host-liveness migration. A hidden tab's rAF heartbeat pauses while it still
 *   pongs, so a backgrounded host loses the host role but keeps its seat.
 * - `token`: the client's secret reconnection token (query param), kept so a
 *   transport drop can park the seat in the grace map keyed by something only
 *   the owner knows. Never sent to peers.
 * - `browser`: the random id the player's browser keeps, which a ban holds.
 *   Never sent to peers.
 * - `keep`: the client takes its seat back after a reload, so its page going
 *   away holds the seat rather than freeing it.
 */
interface Presence {
  id: string;
  color: string;
  hue: string;
  seenAt: number;
  aliveAt: number;
  token: string;
  browser: string | null;
  keep: boolean;
  /** Whose relay budget this player's traffic comes out of. */
  game: string;
  /** The player's session on the SFU, and whether it is connected (`relay.ts`). */
  relay?: { session: string; ready: boolean };
  /** Requests this connection has made of the SFU, each a call to Cloudflare. */
  relayAsks?: number;
}

interface GraceEntry {
  token: string;
  browser: string | null;
  page: boolean;
  id: string;
  color: string;
  hue: string;
  state: StateMap;
  disconnectedAt: number;
  expiresAt: number;
}

interface Claim {
  owner: string;
  until: number | null;
}

interface RoomSnapshot {
  shared: StateMap;
  claims: [string, Claim][];
}

interface TickEntry {
  n: number;
  changes: Record<string, JsonValue>;
  chars: number;
}

interface Ticker {
  epoch: number;
  ms: number;
  n: number;
  held: Map<string, JsonValue>;
  base: number;
  baseHeld: Map<string, JsonValue>;
  log: TickEntry[];
  logChars: number;
  pending: Map<number, Map<string, JsonValue>>;
  timer: ReturnType<typeof setInterval>;
}

const applyInputChanges = (held: Map<string, JsonValue>, changes: Record<string, JsonValue>) => {
  for (const [id, input] of Object.entries(changes)) {
    if (input === null) {
      held.delete(id);
    } else {
      held.set(id, input);
    }
  }
};

const HOST_ID_KEY = "hostId";
const HOST_TERM_KEY = "hostTerm";
const CAP_KEY = "cap";
const RULES_KEY = "rules";
const INFO_KEY = "info";
const ROOM_KEY = "room";
const BANS_KEY = "bans";
const MAX_BROWSER_ID_LENGTH = 64;
const GRACE_PREFIX = "grace:";

const graceKey = (token: string) => `${GRACE_PREFIX}${token}`;

const utf8 = new TextEncoder();

const PERSIST_DEBOUNCE_MS = 1000;
const MAX_PERSISTED_BYTES = 120_000;
const MAX_TICK_LOG_CHARS = 64_000;
const MAX_LIMITS = 32;
const MAX_RULE_KEY_LENGTH = 64;
const LOBBY_REPORT_DEBOUNCE_MS = 500;
const UNPUBLISHED: RoomInfo = { locked: false, meta: {} };

const OVERFLOW_SEP = "~";

const closeIdle = (connection: Connection<Presence>) => {
  try {
    connection.close(1001, "idle");

    return true;
  } catch {
    return false;
  }
};

const nextOverflowRoom = (room: string) => {
  const idx = room.lastIndexOf(OVERFLOW_SEP);

  if (idx !== -1) {
    const suffix = room.slice(idx + OVERFLOW_SEP.length);

    if (/^\d+$/u.test(suffix)) {
      return `${room.slice(0, idx)}${OVERFLOW_SEP}${Number(suffix) + 1}`;
    }
  }

  return `${room}${OVERFLOW_SEP}2`;
};

const readIdList = (value: JsonValue | undefined) => {
  if (!Array.isArray(value)) {
    return null;
  }

  return value.filter(isJsonString);
};

const searchParam = (ctx: ConnectionContext, key: string) =>
  new URL(ctx.request.url).searchParams.get(key);

const readRoomCap = (ctx: ConnectionContext) => {
  const raw = searchParam(ctx, ROOM_CAP_QUERY_PARAM);

  if (raw === null || raw === "") {
    return null;
  }

  const parsed = Number(/^\s*\+?\d+/u.exec(raw)?.[0]);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }

  return Math.min(parsed, MAX_ROOM_CAP);
};

const readReconnectToken = (ctx: ConnectionContext) => {
  const raw = searchParam(ctx, RECONNECT_TOKEN_QUERY_PARAM);

  return raw !== null && raw !== "" && raw.length > 0 ? raw : null;
};

const readBrowserId = (ctx: ConnectionContext) => {
  const raw = searchParam(ctx, BROWSER_ID_QUERY_PARAM);

  return raw !== null && raw !== "" && raw.length <= MAX_BROWSER_ID_LENGTH ? raw : null;
};

const isRuleKey = (value: JsonValue | undefined): value is string =>
  isJsonString(value) && value.length > 0 && value.length <= MAX_RULE_KEY_LENGTH;

const readInterest = (raw: JsonValue | undefined) => {
  const rule = asStateMap(raw);
  const radius = rule?.radius;

  if (!rule || !isJsonNumber(radius) || radius <= 0) {
    return null;
  }

  return {
    radius,
    x: isRuleKey(rule.x) ? rule.x : "x",
    y: isRuleKey(rule.y) ? rule.y : "y",
  };
};

const readLimits = (raw: JsonValue | undefined) => {
  const source = asStateMap(raw);

  if (!source) {
    return null;
  }

  const limits: Record<string, PlayerLimit> = {};

  for (const [key, value] of Object.entries(source).slice(0, MAX_LIMITS)) {
    const limit = asStateMap(value);

    if (!isRuleKey(key) || !limit) {
      continue;
    }

    const bounds: PlayerLimit = {};

    if (isJsonNumber(limit.min)) {
      bounds.min = limit.min;
    }

    if (isJsonNumber(limit.max)) {
      bounds.max = limit.max;
    }

    limits[key] = bounds;
  }

  return Object.keys(limits).length > 0 ? limits : null;
};

const readRoomRules = (ctx: ConnectionContext) => {
  const raw = searchParam(ctx, ROOM_RULES_QUERY_PARAM);

  if (raw === null || raw === "" || raw.length > 4096) {
    return null;
  }

  let parsed: JsonValue;

  try {
    parsed = parseJson(raw);
  } catch {
    return null;
  }

  const source = asStateMap(parsed);

  if (!source) {
    return null;
  }

  const rules: RoomRules = {};
  const { tickRate } = source;

  if (isJsonNumber(tickRate) && tickRate > 0) {
    rules.tickRate = Math.min(MAX_TICK_RATE, Math.max(1, tickRate));
  }

  const interest = readInterest(source.interest);

  if (interest) {
    rules.interest = interest;
  }

  const limits = readLimits(source.limits);

  if (limits) {
    rules.limits = limits;
  }

  const { lobby } = source;

  if (isJsonString(lobby) && isLobbyName(lobby)) {
    rules.lobby = lobby;
  }

  return Object.keys(rules).length > 0 ? rules : null;
};

export class VgServer extends Server {
  private shared: StateMap = {};
  private readonly snapshots = new Map<string, StateMap>();
  private readonly newest = new Map<string, number>();
  private readonly relay = new RelaySwitch();
  private readonly relaySpend = new Map<string, number>();
  private hostId: string | null = null;
  private hostTerm: string | null = null;
  private firstBackInherits = false;
  private cap: number | null = null;
  private rules: RoomRules | null = null;
  private info: RoomInfo = UNPUBLISHED;
  // WARNING: never use getConnections() here: partyserver drops a player when any socket of theirs closes, a replaced one included.
  private readonly seated = new Map<string, Connection<Presence>>();
  private grace = new Map<string, GraceEntry>();
  private bans: string[] = [];
  private claims = new Map<string, Claim>();
  private readonly positions = new Map<string, { x: number; y: number }>();
  private readonly views = new Map<string, Map<string, boolean>>();
  private ticker: Ticker | null = null;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private roomPersisted = false;
  private lobbyTimer: ReturnType<typeof setTimeout> | null = null;
  private lobbyReports: Promise<void> = Promise.resolve();

  /** Rehydrate durable room fields before any handler runs (partyserver awaits this). */
  async onStart() {
    this.hostId = (await this.ctx.storage.get<string | null>(HOST_ID_KEY)) ?? null;
    this.cap = (await this.ctx.storage.get<number | null>(CAP_KEY)) ?? null;
    this.rules = (await this.ctx.storage.get<RoomRules | null>(RULES_KEY)) ?? null;
    this.info = (await this.ctx.storage.get<RoomInfo>(INFO_KEY)) ?? UNPUBLISHED;
    this.bans = (await this.ctx.storage.get<string[]>(BANS_KEY)) ?? [];
    const room = await this.ctx.storage.get<RoomSnapshot>(ROOM_KEY);

    if (room) {
      this.shared = room.shared;
      this.claims = new Map(room.claims);
      this.roomPersisted = true;
      this.hostTerm = (await this.ctx.storage.get<string | null>(HOST_TERM_KEY)) ?? null;
    }

    this.grace = new Map<string, GraceEntry>();
    const held = await this.ctx.storage.list<GraceEntry>({ prefix: GRACE_PREFIX });

    for (const entry of held.values()) {
      this.grace.set(entry.token, entry);
    }

    this.firstBackInherits = !room || this.grace.size === 0;
  }

  private sockets() {
    return [...this.seated.values()].filter(
      (connection) => connection.readyState === WebSocket.OPEN,
    );
  }

  /** Sends to the newest socket of each player in the room, except the ids in `without`. */
  broadcast(message: string, without: string[] = []) {
    for (const connection of this.sockets()) {
      if (!without.includes(connection.id)) {
        VgServer.sendTo(connection, message);
      }
    }
  }

  private async setHostId(id: string | null) {
    const previous = this.hostId;
    this.hostId = id;

    if (previous !== null && id !== previous && !this.firstBackInherits) {
      this.hostTerm = crypto.randomUUID();
    }

    await this.ctx.storage.put({ [HOST_ID_KEY]: id, [HOST_TERM_KEY]: this.hostTerm });

    if (id !== null && id !== previous) {
      this.revealAllTo(id);
      this.ctx.waitUntil(this.openRelayToHost(id));
    }
  }

  private announceHost(id: string) {
    const message: ServerMessage = { data: { id, term: this.hostTerm }, type: "host" };
    this.broadcast(JSON.stringify(message));
  }

  private async setCap(cap: number | null) {
    this.cap = cap;
    await this.ctx.storage.put(CAP_KEY, cap);
  }

  private async setRules(rules: RoomRules | null) {
    this.rules = rules;
    await this.ctx.storage.put(RULES_KEY, rules);
  }

  private async setInfo(info: RoomInfo) {
    this.info = info;
    await this.ctx.storage.put(INFO_KEY, info);
  }

  private toPlayer(presence: Presence) {
    return {
      color: presence.color,
      connected: true,
      hue: presence.hue,
      id: presence.id,
      state: this.snapshots.get(presence.id) ?? {},
    };
  }

  private presenceOf(id: string) {
    return this.connectionOf(id)?.state ?? undefined;
  }

  private connectionOf(id: string) {
    return this.sockets().find((connection) => connection.id === id && connection.state !== null);
  }

  private graceById(id: string) {
    return [...this.grace.values()].find((entry) => entry.id === id);
  }

  private async consumeGrace(entry: GraceEntry) {
    this.grace.delete(entry.token);
    await this.ctx.storage.delete(graceKey(entry.token));
  }

  private players() {
    const players: PlayerMap = {};

    for (const connection of this.sockets()) {
      const presence = connection.state;

      if (presence) {
        players[connection.id] = this.toPlayer(presence);
      }
    }

    for (const entry of this.grace.values()) {
      if (entry.id in players) {
        continue;
      }

      players[entry.id] = {
        color: entry.color,
        connected: false,
        hue: entry.hue,
        id: entry.id,
        state: entry.state,
      };
    }

    return players;
  }

  private playerCount(excludeId?: string) {
    const seated = new Set<string>();

    for (const connection of this.sockets()) {
      if (connection.state) {
        seated.add(connection.id);
      }
    }

    for (const entry of this.grace.values()) {
      seated.add(entry.id);
    }

    if (excludeId !== undefined) {
      seated.delete(excludeId);
    }

    return seated.size;
  }

  private sendToEach(pick: (connection: Connection<Presence>) => string | null) {
    for (const connection of this.sockets()) {
      if (!connection.state) {
        continue;
      }

      const raw = pick(connection);

      if (raw === null) {
        continue;
      }

      VgServer.sendTo(connection, raw);
    }
  }

  private static sendTo(connection: Connection<Presence>, raw: string) {
    try {
      connection.send(raw);

      return true;
    } catch {
      return false;
    }
  }

  private static parsePatch(
    sender: Connection<Presence>,
    data: JsonValue | undefined,
    label: string,
  ) {
    const issue = findStructuralIssue(data ?? null);

    if (issue !== null) {
      console.warn(`Dropping ${label} from ${sender.id}: ${issue}`);

      return null;
    }

    return asStateMap(data) ?? null;
  }

  private static touch(connection: Connection<Presence>, seen: boolean) {
    const presence = connection.state;

    if (!presence) {
      return;
    }

    const now = Date.now();
    connection.setState({ ...presence, aliveAt: now, seenAt: seen ? now : presence.seenAt });
  }

  private async checkHostLiveness() {
    const host = this.hostId;

    if (host === null || host === "") {
      return;
    }

    const now = Date.now();
    const hostPresence = this.presenceOf(host);

    if (hostPresence && now - hostPresence.seenAt <= HOST_LIVENESS_TIMEOUT_MS) {
      return;
    }

    if (!hostPresence && !this.firstBackInherits) {
      const ghost = this.graceById(host);

      if (ghost && now - ghost.disconnectedAt <= HOST_LIVENESS_TIMEOUT_MS) {
        return;
      }
    }

    let next: Connection<Presence> | null = null;

    for (const connection of this.sockets()) {
      const presence = connection.state;

      if (!presence || connection.id === host) {
        continue;
      }

      if (now - presence.seenAt > HOST_LIVENESS_TIMEOUT_MS) {
        continue;
      }

      if (!next || connection.id < next.id) {
        next = connection;
      }
    }

    if (!next) {
      return;
    }

    const presence = next.state;

    if (presence) {
      next.setState({ ...presence, seenAt: now });
    }

    await this.setHostId(next.id);
    this.announceHost(next.id);
  }

  private turnAway(connection: Connection<Presence>, cap: number | null) {
    const full = cap !== null && this.playerCount(connection.id) >= cap;

    if (!full && !this.info.locked) {
      return false;
    }

    const room = nextOverflowRoom(this.name);

    const message: ServerMessage = {
      data: full ? { capacity: cap, room } : { capacity: cap ?? 0, locked: true, room },
      type: "room_full",
    };

    connection.send(JSON.stringify(message));
    connection.close(4001, full ? "room_full" : "room_locked");

    return true;
  }

  async onConnect(connection: Connection<Presence>, ctx: ConnectionContext) {
    const token = readReconnectToken(ctx);

    if (token === null || token === "") {
      connection.close(4002, "reconnect_token_required");

      return;
    }

    const browser = readBrowserId(ctx);

    if (this.isBanned(token, browser)) {
      VgServer.turnOut(connection, { banned: true, reason: null });

      return;
    }

    const reclaimed = this.grace.get(token);

    if (reclaimed) {
      await this.consumeGrace(reclaimed);
    } else if (this.sockets().length === 0 && [...this.grace.values()].every(({ page }) => page)) {
      await this.freeAwaySeats();
    }

    const requestedCap = readRoomCap(ctx);
    const cap = this.cap ?? requestedCap;

    if (!reclaimed && this.turnAway(connection, cap)) {
      return;
    }

    await this.adoptRoomOptions(ctx, requestedCap);

    this.ensureTicker();

    const now = Date.now();
    const { color, hue } = reclaimed ?? getColorById(connection.id);

    const presence: Presence = {
      aliveAt: now,
      browser,
      color,
      game: gameOf(ctx.request.headers.get("Origin")),
      hue,
      id: connection.id,
      keep: searchParam(ctx, KEEP_SEAT_QUERY_PARAM) === "1",
      seenAt: now,
      token,
    };

    connection.setState(presence);
    this.seated.set(connection.id, connection);
    this.snapshots.set(
      connection.id,
      reclaimed ? reclaimed.state : (this.snapshots.get(connection.id) ?? {}),
    );

    if (reclaimed && reclaimed.id !== connection.id) {
      await this.renameSeat(reclaimed.id, connection.id);
    }

    void this.scheduleSweep();

    if (this.hostId === null || this.hostId === "") {
      await this.setHostId(connection.id);
    }

    await this.checkHostLiveness();
    this.firstBackInherits = false;

    const syncMessage: ServerMessage = {
      data: {
        claims: this.claimMap(now),
        hostId: this.hostId ?? connection.id,
        hostTerm: this.hostTerm,
        info: this.info,
        players: this.players(),
        relay: this.relayApp() !== null,
        resumed: reclaimed !== undefined,
        state: this.shared,
        tick: this.tickSync(),
        time: now,
      },
      type: "sync",
    };

    connection.send(JSON.stringify(syncMessage));

    const joinedMessage: ServerMessage = {
      data: this.toPlayer(presence),
      type: "player_joined",
    };

    this.broadcast(JSON.stringify(joinedMessage), [connection.id]);
    this.markVisibleBothWays(connection.id);
    this.listSoon();
  }

  async onMessage(sender: Connection<Presence>, rawMessage: string) {
    try {
      const presence = sender.state;

      if (!presence) {
        return;
      }

      if (rawMessage.length > MAX_MESSAGE_BYTES) {
        console.warn(`Dropping oversized message (${rawMessage.length} units) from ${sender.id}`);

        return;
      }

      const message = decodeIncoming(parseJson(rawMessage));

      switch (message.type) {
        case "player_state_patch": {
          this.countRelay(sender, rawMessage.length);
          this.handlePlayerPatch(sender, message.data, message.n);
          break;
        }

        case "state_patch": {
          this.countRelay(sender, rawMessage.length);
          this.handleStatePatch(sender, message.data, message.n);
          break;
        }

        case "heartbeat": {
          VgServer.touch(sender, true);
          await this.checkHostLiveness();
          break;
        }

        case "pong": {
          VgServer.touch(sender, false);
          break;
        }

        case "time": {
          const reply: ServerMessage = { data: { c: message.c, s: Date.now() }, type: "time" };
          sender.send(JSON.stringify(reply));
          break;
        }

        case "claim": {
          this.handleClaim(sender, message.key, message.ttl);
          break;
        }

        case "release": {
          this.handleRelease(sender, message.key);
          break;
        }

        case "clear_claims": {
          this.handleClearClaims(sender, message.prefix);
          break;
        }

        case "input": {
          this.handleInput(sender, message.v, message.n);
          break;
        }

        case "room_info": {
          await this.handleRoomInfo(sender, message.locked, message.meta);
          break;
        }

        case "relay": {
          await this.handleRelay(sender, message.request);
          break;
        }

        case "kick": {
          await this.handleKick(sender, message);
          break;
        }

        case "start_match": {
          await this.handleStartMatch(sender);
          break;
        }

        case "emit": {
          VgServer.touch(sender, true);
          this.countRelay(sender, rawMessage.length, message.data.to !== undefined);
          this.relayEvent(sender, message);
          break;
        }

        case "unrecognized": {
          VgServer.touch(sender, true);
          break;
        }

        default: {
          const exhaustive: never = message;

          throw new Error(`Unhandled message ${JSON.stringify(exhaustive)}`);
        }
      }
    } catch (error) {
      console.error("Error handling message", error);
    }
  }

  private async adoptRoomOptions(ctx: ConnectionContext, requestedCap: number | null) {
    if (this.cap === null && requestedCap !== null) {
      await this.setCap(requestedCap);
    }

    if (this.rules === null) {
      await this.setRules(readRoomRules(ctx) ?? {});
    }
  }

  private isBanned(token: string, browser: string | null) {
    return this.bans.includes(token) || (browser !== null && this.bans.includes(browser));
  }

  private async renameSeat(from: string, to: string) {
    this.snapshots.delete(from);
    this.forgetPlayer(from);
    this.transferClaims(from, to);
    const leftMessage: ServerMessage = { data: { id: from }, type: "player_left" };
    this.broadcast(JSON.stringify(leftMessage), [to]);

    if (this.hostId === from) {
      await this.setHostId(to);
      this.announceHost(to);
    }
  }

  private relayApp() {
    const { REALTIME_APP_ID: id, REALTIME_APP_TOKEN: token } = this.env;

    return id && token ? ({ id, token } satisfies RelayApp) : null;
  }

  private static setRelay(connection: Connection<Presence>, relay: Presence["relay"]) {
    if (connection.state) {
      connection.setState({ ...connection.state, relay });
    }
  }

  private relayPeers(id: string) {
    return this.sockets().flatMap((connection) =>
      connection.id !== id && connection.state?.relay?.ready === true
        ? [{ player: connection.id, session: connection.state.relay.session } satisfies RelayPeer]
        : [],
    );
  }

  private relaySessionOf(id: string) {
    const relay = this.connectionOf(id)?.state?.relay;

    return relay?.ready === true ? relay.session : null;
  }

  private async openRelayTo(
    player: string,
    session: string,
    speakers: RelayPeer[],
    audiences: RelayAudience[] = player === this.hostId ? ["all", "host"] : ["all"],
  ) {
    const app = this.relayApp();

    if (app === null || speakers.length === 0) {
      return;
    }

    await runInOrder(audiences, async (audience) => {
      this.announceRelay(player, await this.relay.subscribe(app, session, speakers, audience));
    });
  }

  private announceRelay(player: string, data: RelayChannel[]) {
    const connection = this.connectionOf(player);

    if (connection && data.length > 0) {
      const message: ServerMessage = { data, type: "relay_open" };
      VgServer.sendTo(connection, JSON.stringify(message));
    }
  }

  private async handleRelay(sender: Connection<Presence>, request: RelayRequest) {
    const app = this.relayApp();
    const session = sender.state?.relay?.session;
    const asks = (sender.state?.relayAsks ?? 0) + 1;

    if (app === null || !sender.state || asks > MAX_RELAY_ASKS) {
      return;
    }

    sender.setState({ ...sender.state, relayAsks: asks });

    if (request.type === "relay_offer") {
      await this.handleRelayOffer(app, sender, request.sdp);
    } else if (request.type === "relay_ready") {
      await this.handleRelayReady(app, sender);
    } else if (session !== undefined) {
      await this.relay.drop(app, session, request.id);
    }
  }

  private countRelay(sender: Connection<Presence>, size: number, toHost = false) {
    if (sender.state?.relay?.ready !== true || size > MAX_RELAY_ITEM_CHARS) {
      return;
    }

    const peers = this.relayPeers(sender.id).length;
    const near = sender.id === this.hostId ? peers : Math.min(peers, MAX_RELAY_PEERS);
    const readers = toHost ? Math.min(near, 1) : near;
    const { game } = sender.state;
    const bytes = readers * (size + RELAY_PACKET_OVERHEAD_BYTES);
    this.relaySpend.set(game, (this.relaySpend.get(game) ?? 0) + bytes);
  }

  private async mayRelay(game: string, bytes: number) {
    return await this.env.VgRelayMeter.getByName(RELAY_METER).spend(game, bytes);
  }

  private async settleRelay() {
    const spent = [...this.relaySpend];
    this.relaySpend.clear();

    await runInOrder(spent, async ([game, bytes]) => {
      try {
        if (!(await this.mayRelay(game, bytes))) {
          this.closeRelayFor(game);
        }
      } catch (error) {
        console.warn("Relay traffic not counted yet", error);
        this.relaySpend.set(game, (this.relaySpend.get(game) ?? 0) + bytes);
      }
    });
  }

  private closeRelayFor(game: string) {
    const message = JSON.stringify({ type: "relay_close" } satisfies ServerMessage);

    for (const connection of this.sockets()) {
      if (connection.state?.relay !== undefined && connection.state.game === game) {
        VgServer.setRelay(connection, undefined);
        VgServer.sendTo(connection, message);
      }
    }
  }

  private async handleRelayOffer(app: RelayApp, sender: Connection<Presence>, offer: string) {
    if (!sender.state || !(await this.mayRelay(sender.state.game, 0))) {
      const refusal: ServerMessage = { type: "relay_close" };
      VgServer.sendTo(sender, JSON.stringify(refusal));

      return;
    }

    const { answer, session } = await openSession(app, offer);
    VgServer.setRelay(sender, { ready: false, session });
    const message: ServerMessage = { data: { sdp: answer }, type: "relay_answer" };
    VgServer.sendTo(sender, JSON.stringify(message));
  }

  private async handleRelayReady(app: RelayApp, sender: Connection<Presence>) {
    const relay = sender.state?.relay;

    if (relay === undefined || relay.ready) {
      return;
    }

    const { session } = relay;
    this.announceRelay(sender.id, await this.relay.publish(app, session));
    const peers = this.relayPeers(sender.id);
    VgServer.setRelay(sender, { ready: true, session });

    const near =
      peers.length < MAX_RELAY_PEERS || sender.id === this.hostId
        ? peers
        : peers.filter(({ player }) => player === this.hostId);

    await Promise.all([
      this.openRelayTo(sender.id, session, near),
      ...near.map(async (peer) => {
        await this.openRelayTo(peer.player, peer.session, [{ player: sender.id, session }]);
      }),
    ]);
  }

  private async openRelayToHost(host: string) {
    const session = this.relaySessionOf(host);

    try {
      if (session !== null) {
        const peers = this.relayPeers(host);
        const crowded = peers.length > MAX_RELAY_PEERS;

        await this.openRelayTo(host, session, peers, crowded ? ["all", "host"] : ["host"]);
      }
    } catch (error) {
      console.warn("Relay not opened to the new host", error);
    }
  }

  private async handleStartMatch(sender: Connection<Presence>) {
    if (sender.id === this.hostId) {
      await this.freeAwaySeats();
    }
  }

  private handlePlayerPatch(
    sender: Connection<Presence>,
    data: JsonValue | undefined,
    n: number | undefined,
  ) {
    const patch = VgServer.parsePatch(sender, data, "player_state_patch");

    if (patch === null) {
      return;
    }

    if (!withinLimits(patch, this.rules?.limits)) {
      console.warn(`Dropping out-of-bounds player_state_patch from ${sender.id}`);

      return;
    }

    const next = { ...this.snapshots.get(sender.id), ...patch };
    this.snapshots.set(sender.id, next);

    if (n !== undefined) {
      this.newest.set(sender.id, n);
    }

    this.relayPlayerState(sender, patch, next, n);
  }

  private handleStatePatch(
    sender: Connection<Presence>,
    data: JsonValue | undefined,
    n: number | undefined,
  ) {
    if (sender.id !== this.hostId) {
      const echo: ServerMessage = { data: [[[], this.shared]], type: "state_patch" };
      sender.send(JSON.stringify(echo));

      return;
    }

    const ops = readPatch(data ?? null);

    if (!Array.isArray(ops)) {
      console.warn(`Dropping state_patch from ${sender.id}: ${ops}`);

      return;
    }

    if (ops.length === 0) {
      return;
    }

    this.shared = applyPatch(this.shared, ops);
    const relayed: ServerMessage = { data: ops, n, type: "state_patch" };
    this.broadcast(JSON.stringify(relayed), [sender.id]);
    this.markRoomDirty();
  }

  private async handleRoomInfo(
    sender: Connection<Presence>,
    locked: boolean | null,
    meta: StateMap | null,
  ) {
    if (sender.id !== this.hostId) {
      return;
    }

    await this.setInfo({ locked: locked ?? this.info.locked, meta: meta ?? this.info.meta });
    const message: ServerMessage = { data: this.info, type: "room_info" };
    this.broadcast(JSON.stringify(message), []);
    this.listSoon();
  }

  private static turnOut(connection: Connection<Presence>, removal: Removal) {
    const message: ServerMessage = { data: removal, type: "removed" };
    VgServer.sendTo(connection, JSON.stringify(message));
    connection.close(REMOVED_CLOSE_CODE, removal.banned ? "banned" : "kicked");
  }

  private async handleKick(
    sender: Connection<Presence>,
    { ban, id, reason }: Extract<IncomingMessage, { type: "kick" }>,
  ) {
    if (sender.id !== this.hostId || id === sender.id) {
      return;
    }

    const connection = this.connectionOf(id);
    const held = this.graceById(id);
    const target = connection?.state ?? held;

    if (!target) {
      return;
    }

    if (ban) {
      // WARNING: two tabs of one browser share its id, so a ban must never hold the host's own.
      const browser = target.browser === sender.state?.browser ? null : target.browser;
      const added = browser === null ? [target.token] : [target.token, browser];
      this.bans = [...this.bans, ...added].slice(-MAX_BANS * 2);
      await this.ctx.storage.put(BANS_KEY, this.bans);
    }

    if (connection) {
      await this.removePlayer(connection);
      VgServer.turnOut(connection, { banned: ban, reason });
    } else if (held) {
      await this.freeSeat(held);
    }
  }

  private async freeSeat(entry: GraceEntry) {
    await this.consumeGrace(entry);
    await this.announceDeparture(entry.id);
  }

  private async freeAwaySeats() {
    await runInOrder(
      [...this.grace.values()].filter(({ page }) => page),
      async (entry) => {
        await this.freeSeat(entry);
      },
    );
  }

  private listSoon() {
    if (this.rules?.lobby === undefined || this.lobbyTimer !== null) {
      return;
    }

    this.lobbyTimer = setTimeout(() => {
      this.lobbyTimer = null;
      const lobby = this.rules?.lobby;

      if (lobby !== undefined) {
        const report = {
          capacity: this.cap,
          locked: this.info.locked,
          meta: this.info.meta,
          players: this.playerCount(),
        };

        this.tellLobby(lobby, this.sockets().length === 0 ? null : report);
      }
    }, LOBBY_REPORT_DEBOUNCE_MS);
  }

  private tellLobby(lobby: string, report: RoomReport | null) {
    const previous = this.lobbyReports;
    this.lobbyReports = (async () => {
      await previous;

      try {
        const stub = await getServerByName(this.env.VgLobby, lobby);
        await stub.report(this.name, report);
      } catch (error) {
        console.warn(`Lobby ${lobby} missed a report from ${this.name}`, error);
      }
    })();
  }

  private relayEvent(
    sender: Connection<Presence>,
    { data, n }: Extract<IncomingMessage, { type: "emit" }>,
  ) {
    const eventMessage: ServerMessage = {
      data: { event: data.event, from: sender.id, payload: data.payload },
      n,
      type: "event",
    };

    const raw = JSON.stringify(eventMessage);
    const to = readIdList(data.to);
    const except = readIdList(data.except);

    if (to === null) {
      this.broadcast(raw, except ?? []);

      return;
    }

    const targets = new Set(to);
    const excluded = new Set(except);
    this.sendToEach((connection) =>
      targets.has(connection.id) && !excluded.has(connection.id) ? raw : null,
    );
  }

  private updatePosition(id: string, state: StateMap) {
    const rule = this.rules?.interest;

    if (!rule) {
      return;
    }

    const x = state[rule.x ?? "x"];
    const y = state[rule.y ?? "y"];

    if (isJsonNumber(x) && isJsonNumber(y)) {
      this.positions.set(id, { x, y });
    }
  }

  private inRange(recipient: string, subject: string) {
    const rule = this.rules?.interest;

    if (!rule || recipient === this.hostId) {
      return true;
    }

    const a = this.positions.get(recipient);
    const b = this.positions.get(subject);

    if (!a || !b) {
      return true;
    }

    return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= rule.radius ** 2;
  }

  private viewOf(recipient: string) {
    let view = this.views.get(recipient);

    if (!view) {
      view = new Map();
      this.views.set(recipient, view);
    }

    return view;
  }

  private markVisibleBothWays(id: string) {
    if (!this.rules?.interest) {
      return;
    }

    const own = this.viewOf(id);

    for (const connection of this.sockets()) {
      if (connection.state && connection.id !== id) {
        own.set(connection.id, true);
        this.viewOf(connection.id).set(id, true);
      }
    }
  }

  private reveal(recipient: Connection<Presence>, subject: string) {
    this.viewOf(recipient.id).set(subject, true);

    const state: ServerMessage = {
      data: { id: subject, state: this.snapshots.get(subject) ?? {}, whole: true },
      n: this.newest.get(subject),
      type: "player_state",
    };

    const visible: ServerMessage = {
      data: { id: subject, visible: true },
      type: "player_visibility",
    };

    VgServer.sendTo(recipient, JSON.stringify(state));
    VgServer.sendTo(recipient, JSON.stringify(visible));
  }

  private conceal(recipient: Connection<Presence>, subject: string) {
    this.viewOf(recipient.id).set(subject, false);

    const message: ServerMessage = {
      data: { id: subject, visible: false },
      type: "player_visibility",
    };

    VgServer.sendTo(recipient, JSON.stringify(message));
  }

  private revealAllTo(id: string) {
    const view = this.views.get(id);
    const connection = this.connectionOf(id);

    if (!view || !connection) {
      return;
    }

    for (const [subject, visible] of view) {
      if (!visible) {
        this.reveal(connection, subject);
      }
    }
  }

  private relayPlayerState(
    sender: Connection<Presence>,
    patch: StateMap,
    next: StateMap,
    n: number | undefined,
  ) {
    const delta = JSON.stringify({
      data: { id: sender.id, state: patch },
      n,
      type: "player_state",
    } satisfies ServerMessage);

    if (!this.rules?.interest) {
      this.sendToEach((connection) => (connection.id === sender.id ? null : delta));

      return;
    }

    this.updatePosition(sender.id, next);
    const senderView = this.viewOf(sender.id);

    for (const connection of this.sockets()) {
      if (!connection.state || connection.id === sender.id) {
        continue;
      }

      const shown = this.viewOf(connection.id).get(sender.id);

      if (!this.inRange(connection.id, sender.id)) {
        if (shown !== false) {
          this.conceal(connection, sender.id);
        }
      } else if (shown === true) {
        VgServer.sendTo(connection, delta);
      } else {
        this.reveal(connection, sender.id);
      }

      const sees = this.inRange(sender.id, connection.id);
      const seen = senderView.get(connection.id);

      if (sees && seen !== true) {
        this.reveal(sender, connection.id);
      } else if (!sees && seen !== false) {
        this.conceal(sender, connection.id);
      }
    }
  }

  private forgetPlayer(id: string) {
    this.positions.delete(id);
    this.newest.delete(id);
    this.views.delete(id);

    for (const view of this.views.values()) {
      view.delete(id);
    }
  }

  private claimMap(now: number) {
    const map: ClaimMap = {};

    for (const [key, claim] of this.claims) {
      if (claim.until !== null && claim.until <= now) {
        continue;
      }

      map[key] =
        claim.until === null ? { owner: claim.owner } : { owner: claim.owner, until: claim.until };
    }

    return map;
  }

  private static claimMessage(key: string, claim: Claim | null) {
    const message: ServerMessage = {
      data:
        claim?.until === null || claim?.until === undefined
          ? { key, owner: claim?.owner ?? null }
          : { key, owner: claim.owner, until: claim.until },
      type: "claim",
    };

    return JSON.stringify(message);
  }

  private transferClaims(from: string, to: string) {
    for (const [key, claim] of this.claims) {
      if (claim.owner === from) {
        const moved: Claim = { owner: to, until: claim.until };
        this.claims.set(key, moved);
        this.broadcast(VgServer.claimMessage(key, moved), []);
        this.markRoomDirty();
      }
    }
  }

  private handleClaim(sender: Connection<Presence>, key: string, ttl: number | null) {
    const now = Date.now();
    const current = this.claims.get(key);
    const live = current && (current.until === null || current.until > now) ? current : null;

    if (live && live.owner !== sender.id) {
      VgServer.sendTo(sender, VgServer.claimMessage(key, live));

      return;
    }

    if (!current && this.claims.size >= MAX_CLAIMS) {
      VgServer.sendTo(sender, VgServer.claimMessage(key, null));

      return;
    }

    const claim: Claim = { owner: sender.id, until: ttl === null ? null : now + ttl };
    this.claims.set(key, claim);
    this.broadcast(VgServer.claimMessage(key, claim), []);
    this.markRoomDirty();

    if (claim.until !== null) {
      void this.scheduleSweep();
    }
  }

  private handleRelease(sender: Connection<Presence>, key: string) {
    const current = this.claims.get(key);

    if (!current || (current.owner !== sender.id && sender.id !== this.hostId)) {
      return;
    }

    this.claims.delete(key);
    this.broadcast(VgServer.claimMessage(key, null), []);
    this.markRoomDirty();
  }

  private handleClearClaims(sender: Connection<Presence>, prefix: string) {
    if (sender.id !== this.hostId) {
      return;
    }

    for (const key of this.claims.keys()) {
      if (key.startsWith(prefix)) {
        this.claims.delete(key);
      }
    }

    const message: ServerMessage = { data: { prefix }, type: "claims_cleared" };
    this.broadcast(JSON.stringify(message), []);
    this.markRoomDirty();
  }

  private expireClaims(now: number) {
    for (const [key, claim] of this.claims) {
      if (claim.until !== null && claim.until <= now) {
        this.claims.delete(key);
        this.broadcast(VgServer.claimMessage(key, null), []);
        this.markRoomDirty();
      }
    }
  }

  private ensureTicker() {
    const rate = this.rules?.tickRate;

    if (rate === undefined || rate === 0 || this.ticker) {
      return;
    }

    const ms = 1000 / rate;

    const ticker: Ticker = {
      base: 0,
      baseHeld: new Map(),
      epoch: Date.now(),
      held: new Map(),
      log: [],
      logChars: 0,
      ms,
      n: 0,
      pending: new Map(),
      timer: setInterval(() => {
        this.runTicks();
      }, ms / 2),
    };

    this.ticker = ticker;
  }

  private stopTicker() {
    if (this.ticker) {
      clearInterval(this.ticker.timer);
      this.ticker = null;
    }
  }

  private tickSync() {
    const { ticker } = this;

    if (!ticker) {
      return null satisfies TickSync | null;
    }

    return {
      base: ticker.base,
      epoch: ticker.epoch,
      held: Object.fromEntries(ticker.baseHeld),
      log: ticker.log.map((entry) => [entry.n, entry.changes]),
      ms: ticker.ms,
      n: ticker.n,
    } satisfies TickSync | null;
  }

  private runTicks() {
    const { ticker } = this;

    if (!ticker) {
      return;
    }

    const due = Math.floor((Date.now() - ticker.epoch) / ticker.ms);

    while (ticker.n < due) {
      ticker.n += 1;
      const changes = Object.fromEntries(ticker.pending.get(ticker.n) ?? []);
      ticker.pending.delete(ticker.n);
      applyInputChanges(ticker.held, changes);
      const message: ServerMessage = { data: { i: changes, n: ticker.n }, type: "tick" };
      const raw = JSON.stringify(message);

      if (Object.keys(changes).length > 0) {
        ticker.log.push({ changes, chars: raw.length, n: ticker.n });
        ticker.logChars += raw.length;
      }

      VgServer.trimTickLog(ticker);
      this.broadcast(raw, []);
    }
  }

  private static trimTickLog(ticker: Ticker) {
    const oldest = ticker.n - MAX_TICK_HISTORY;
    let [entry] = ticker.log;

    while (entry && (entry.n <= oldest || ticker.logChars > MAX_TICK_LOG_CHARS)) {
      ticker.log.shift();
      applyInputChanges(ticker.baseHeld, entry.changes);
      ticker.base = entry.n;
      ticker.logChars -= entry.chars;
      [entry] = ticker.log;
    }

    ticker.base = Math.max(ticker.base, oldest);
  }

  private schedule(id: string, input: JsonValue, n: number | null) {
    const { ticker } = this;

    if (!ticker) {
      return;
    }

    const next = ticker.n + 1;
    const target = n === null ? next : Math.min(Math.max(n, next), ticker.n + MAX_INPUT_LEAD_TICKS);
    let inputs = ticker.pending.get(target);

    if (!inputs) {
      inputs = new Map();
      ticker.pending.set(target, inputs);
    }

    inputs.set(id, input);
  }

  private clearInput(id: string) {
    const { ticker } = this;

    if (!ticker) {
      return;
    }

    for (const [n, inputs] of ticker.pending) {
      inputs.delete(id);

      if (inputs.size === 0) {
        ticker.pending.delete(n);
      }
    }

    this.schedule(id, null, null);
  }

  private handleInput(sender: Connection<Presence>, input: JsonValue, n: number | null) {
    if (
      findStructuralIssue({ v: input }) !== null ||
      JSON.stringify(input).length > MAX_INPUT_BYTES
    ) {
      console.warn(`Dropping malformed or oversized input from ${sender.id}`);

      return;
    }

    this.schedule(sender.id, input ?? false, n);
  }

  private markRoomDirty() {
    if (this.persistTimer !== null) {
      return;
    }

    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      void this.persistRoom();
    }, PERSIST_DEBOUNCE_MS);
  }

  private async persistRoom() {
    const snapshot: RoomSnapshot = { claims: [...this.claims], shared: this.shared };

    if (utf8.encode(JSON.stringify(snapshot)).byteLength > MAX_PERSISTED_BYTES) {
      await this.dropRoomSnapshot();

      return;
    }

    try {
      this.roomPersisted = true;
      await this.ctx.storage.put(ROOM_KEY, snapshot, { allowUnconfirmed: true });
    } catch (error) {
      console.warn("Room snapshot not persisted", error);
      await this.dropRoomSnapshot();
    }
  }

  private async dropRoomSnapshot() {
    if (!this.roomPersisted) {
      return;
    }

    this.roomPersisted = false;

    try {
      await this.ctx.storage.delete(ROOM_KEY);
    } catch (error) {
      console.warn("Stale room snapshot not deleted", error);
    }
  }

  async onClose(connection: Connection<Presence>, code: number) {
    await this.settleRelay();
    const pageGone = code === 1001;

    if (code === 1000 || (pageGone && connection.state?.keep !== true)) {
      await this.removePlayer(connection);

      return;
    }

    await this.departPlayer(connection, pageGone);
  }

  /**
   * partyserver routes a clean disconnect to `onClose`, but a mid-connection
   * transport failure (dropped wifi, slept laptop, lost radio) to `onError`.
   * Both tear the connection down, so both must process the departure —
   * otherwise the error path leaks a ghost that keeps occupying a slot against
   * the room cap. An errored transport is exactly what grace exists for.
   */
  async onError(connection: Connection<Presence>) {
    await this.departPlayer(connection, false);
  }

  private unseat(connection: Connection<Presence>) {
    return this.seated.get(connection.id) === connection && this.seated.delete(connection.id);
  }

  private async departPlayer(connection: Connection<Presence>, page: boolean) {
    const presence = connection.state;

    if (!presence || !this.unseat(connection)) {
      return;
    }

    const now = Date.now();
    const { token } = presence;

    const entry: GraceEntry = {
      browser: presence.browser,
      color: presence.color,
      disconnectedAt: now,
      expiresAt: now + (presence.keep ? SEAT_HOLD_MS : RECONNECT_GRACE_MS),
      hue: presence.hue,
      id: connection.id,
      page,
      state: this.snapshots.get(connection.id) ?? {},
      token,
    };

    this.grace.set(token, entry);
    this.snapshots.delete(connection.id);
    this.clearInput(connection.id);
    VgServer.detachPresence(connection);
    await this.ctx.storage.put(graceKey(token), entry);

    const droppedMessage: ServerMessage = {
      data: { connected: false, id: connection.id },
      type: "player_connection",
    };

    this.broadcast(JSON.stringify(droppedMessage), [connection.id]);

    const next = this.nextHost();

    if (page && this.hostId === connection.id && next !== null) {
      await this.setHostId(next);
      this.announceHost(next);
    }

    this.listSoon();
    await this.scheduleSweep();
  }

  /**
   * Pings live connections and evicts the ones that have gone silent past the
   * eviction window, then lapses any grace seats whose window ran out, and any
   * claims whose TTL did. Players are the connections themselves, so there is
   * no separate map to reconcile — a ghost with no socket cannot exist outside
   * the explicit grace map. Reschedules itself until the room has neither
   * connections nor held seats, at which point the alarm stops and the Durable
   * Object is free to shut down.
   */
  async onAlarm() {
    this.listSoon();
    await this.settleRelay();
    const now = Date.now();
    const pingMessage = JSON.stringify({ type: "ping" } satisfies ServerMessage);
    const stale: Connection<Presence>[] = [];

    for (const connection of this.sockets()) {
      const presence = connection.state;

      if (!presence) {
        continue;
      }

      if (now - presence.aliveAt > EVICTION_TIMEOUT_MS) {
        stale.push(connection);
        continue;
      }

      try {
        connection.send(pingMessage);
      } catch {
        stale.push(connection);
      }
    }

    await runInOrder(stale, async (connection) => {
      closeIdle(connection);
      await this.removePlayer(connection);
    });

    const lapsed = [...this.grace.values()].filter((entry) => entry.expiresAt <= now);

    await runInOrder(lapsed, async (entry) => {
      await this.freeSeat(entry);
    });

    this.expireClaims(now);
    await this.scheduleSweep();
  }

  private async scheduleSweep() {
    const hasConnections = this.sockets().length > 0;

    let target: number | null = hasConnections ? Date.now() + PING_INTERVAL_MS : null;

    for (const entry of this.grace.values()) {
      target = target === null ? entry.expiresAt : Math.min(target, entry.expiresAt);
    }

    if (target !== null) {
      for (const claim of this.claims.values()) {
        if (claim.until !== null) {
          target = Math.min(target, claim.until);
        }
      }
    }

    if (target === null) {
      return;
    }

    const pending = await this.ctx.storage.getAlarm();

    if (pending !== null && pending <= target) {
      return;
    }

    await this.ctx.storage.setAlarm(target);
  }

  /**
   * HTTP room inspection: `GET /parties/vg-server/:room` returns aggregate
   * stats for that room. Rooms are addressed by guessable slugs and games are
   * untrusted code, so this exposes counts only — never player ids, colors, or
   * game state. Inspecting a room wakes its Durable Object; with no open
   * connections it goes right back to sleep.
   */
  onRequest(request: Request) {
    if (request.method !== "GET") {
      return Response.json({ error: "method_not_allowed" }, { status: 405 });
    }

    return Response.json({
      capacity: this.cap,
      hasHost: this.hostId !== null,
      playerCount: this.playerCount(),
      room: this.name,
      rules: this.rules,
    });
  }

  private static detachPresence(connection: Connection<Presence>) {
    try {
      connection.setState(null);

      return true;
    } catch {
      return false;
    }
  }

  private async removePlayer(connection: Connection<Presence>) {
    const presence = connection.state;

    if (!presence || !this.unseat(connection)) {
      return;
    }

    VgServer.detachPresence(connection);
    const held = this.grace.get(presence.token);

    if (held) {
      await this.consumeGrace(held);
    }

    await this.announceDeparture(connection.id);
  }

  private nextHost() {
    let next: string | null = null;

    for (const { id, state } of this.sockets()) {
      if (state && (next === null || id < next)) {
        next = id;
      }
    }

    return next;
  }

  private async announceDeparture(id: string) {
    this.snapshots.delete(id);
    this.forgetPlayer(id);
    this.clearInput(id);

    const leftMessage: ServerMessage = {
      data: { id },
      type: "player_left",
    };

    this.broadcast(JSON.stringify(leftMessage), [id]);

    const next = this.nextHost();

    if (this.hostId === id) {
      await this.setHostId(next);

      if (next !== null) {
        this.announceHost(next);
      }
    }

    if (next === null && this.grace.size === 0) {
      const lobby = this.rules?.lobby;

      if (lobby !== undefined) {
        if (this.lobbyTimer !== null) {
          clearTimeout(this.lobbyTimer);
          this.lobbyTimer = null;
        }

        this.tellLobby(lobby, null);
      }

      await this.setCap(null);
      await this.setRules(null);
      await this.setInfo(UNPUBLISHED);
      this.shared = {};
      this.claims.clear();
      this.bans = [];
      this.positions.clear();
      this.views.clear();
      this.stopTicker();

      if (this.persistTimer !== null) {
        clearTimeout(this.persistTimer);
        this.persistTimer = null;
      }

      this.hostTerm = null;
      await this.ctx.storage.delete([ROOM_KEY, HOST_TERM_KEY, BANS_KEY]);
      this.roomPersisted = false;
    } else {
      this.listSoon();
    }
  }
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({ ok: true, service: "vibedgames-party" });
    }

    return (
      (await routePartykitRequest(request, env, { cors: true })) ??
      new Response("Not Found", { status: 404 })
    );
  },
} satisfies ExportedHandler<Env>;
