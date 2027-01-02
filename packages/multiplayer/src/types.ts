/** A JSON-parseable wire value — everything a multiplayer message can carry. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

/** A JSON object map — the shape of shared/player state and their patches. */
export interface JsonRecord {
  [key: string]: JsonValue;
}

/** A key into an object, or an index into an array. */
export type PatchSegment = string | number;

/** Set the value at a path, or — with no value — delete the key there. */
export type PatchOp = [path: PatchSegment[], value: JsonValue] | [path: PatchSegment[]];

export interface MultiplayerOptions {
  /** The party server. Omit for the Vibedgames one; pass it only to run your own. */
  host?: string;
  /** The room worker on that server. Omit unless your own server names it differently. */
  party?: string;
  room: string;
  /**
   * Start offline: never dial, and play a local room of one (see
   * `MultiplayerClient.goOffline`). For a game offline by intent, such as a
   * trailer or a single-player mode, running the same code paths as online
   * play. A page opened with `?offline=1` starts offline without it.
   */
  offline?: boolean;
  /**
   * Go offline when no room has admitted this client within this long (ms),
   * so a game still plays when the server is out of reach. Counted in
   * rendered frames from the first one after the client is created, each
   * worth at most 100 ms, so time the page spends loading, hidden or stalled
   * doesn't count. Once a room has admitted the client, a drop is a
   * reconnect, never a fallback. Omit to keep trying for good.
   */
  fallbackMs?: number;
  /**
   * The frame clock the heartbeat and `fallbackMs` count on. Defaults to the
   * page's `requestAnimationFrame`; without one the client falls back to timers.
   */
  frames?: FrameClock;
  /**
   * Maximum number of players allowed in a single room instance. When a room
   * is at capacity, additional players overflow into a sibling room
   * (`{room}~2`, `{room}~3`, …) automatically — the SDK transparently
   * reconnects the overflowing client to the next room. Omit for no cap
   * (unlimited, the historical behaviour). The server clamps this to
   * `MAX_ROOM_CAP` regardless of what the client requests.
   */
  maxPlayers?: number;
  /**
   * Hold this player's seat through a page reload. The room keeps the seat for
   * `SEAT_HOLD_MS` after the page goes away, and the same tab, back in the same
   * room in time, gets its player id, color, state and claims back (`resumed`
   * says so). A seat belongs to one match: `startMatch()` frees the seats of
   * pages that are away. Turn it on once the game picks a returning player up
   * from `players[playerId].state`; without it, a reload leaves the room.
   */
  keepSeat?: boolean;
  /**
   * Everything players send each other also takes a second path, which a lost
   * packet can't hold up. It opens by itself when the server offers it and needs
   * nothing from the game. Set `false` to use the room's socket alone.
   */
  relay?: boolean;
  /**
   * List the room in this lobby: `listRooms` shows it, and `quickMatch` sends
   * players to it while it has room. A room takes its lobby from its first
   * admitted client and keeps it until it empties, like its other rules, so
   * omit it to make a private room, which only its id reaches. Letters,
   * digits, `-` and `_`, up to 64 (`isLobbyName`).
   */
  lobby?: string;
  /**
   * Run the room on a server tick (Hz, clamped to 1–MAX_TICK_RATE): the server
   * stamps every `sendInput` into a numbered tick and broadcasts each tick's
   * input changes to everyone, in order — all a deterministic lockstep or
   * rollback game needs from a server. Omit for no tick.
   */
  tickRate?: number;
  /**
   * Interest management: players farther apart than `radius` (in the units of
   * the player-state keys `x`/`y`, default "x"/"y") stop receiving each
   * other's player state; such a player reads `visible: false`. The host always
   * receives everyone. Omit for no filtering.
   */
  interest?: InterestRule;
  /**
   * Bounds the server enforces on numeric player-state keys: a patch setting a
   * listed key outside its range is dropped before anyone sees it.
   */
  limits?: Record<string, PlayerLimit>;
  onEvent?: (event: string, payload: JsonValue, from: string) => void;
  /**
   * A claim's owner was set — granted (`owner` is the claimer), released
   * (`owner` null), or the server's answer to your own refused claim (`owner`
   * is whoever already holds it). A sync reports every key whose owner it
   * changed: all live claims on joining, whatever moved during a drop on
   * reconnecting. See `MultiplayerClient.claim`.
   */
  onClaim?: (key: string, owner: string | null) => void;
  /** A server tick (tick rooms only). See `TickInfo`. */
  onTick?: (tick: TickInfo) => void;
}

/** The interest rule a room filters player state by. */
export interface InterestRule {
  radius: number;
  x?: string;
  y?: string;
}

/** Inclusive bounds for one numeric player-state key. */
export interface PlayerLimit {
  min?: number;
  max?: number;
}

/**
 * The rules a room runs by. A room adopts them from its first admitted client
 * and keeps them until it empties, so every client should pass the same ones
 * (ship them in shared config, like `maxPlayers`).
 */
export interface RoomRules {
  tickRate?: number;
  interest?: InterestRule;
  limits?: Record<string, PlayerLimit>;
  lobby?: string;
}

/** What a room's host publishes about it (see `MultiplayerClient.setRoomInfo`). */
export interface RoomInfo {
  /** No new players join: they go on to an overflow sibling, as from a full room. */
  locked: boolean;
  /** What a lobby should show about the room: a mode, a map, a round. */
  meta: JsonRecord;
}

/** A room as its lobby lists it (see `listRooms`). */
export interface RoomListing {
  room: string;
  /** Seats in use, held seats of dropped players included. */
  players: number;
  /** The room's player cap, or null for none. */
  capacity: number | null;
  locked: boolean;
  meta: JsonRecord;
}

/** Who holds each claimed key, and until when (server time, ms) for a claim with a TTL. */
export interface ClaimInfo {
  owner: string;
  until?: number;
}

export type ClaimMap = Record<string, ClaimInfo>;

/** One server tick, as `onTick` receives it. */
export interface TickInfo {
  /** Tick number; ticks arrive in order with no gaps. */
  n: number;
  /** Every player's held input as of this tick (the last one each sent). */
  inputs: Record<string, JsonValue>;
  /** Just the players whose input changed on this tick (null = cleared: the player left). */
  changed: Record<string, JsonValue>;
}

/**
 * Wire form of a room's tick clock, sent in `sync`: the clock, plus the
 * recent input history — every held input as of tick `base` and each change
 * since — so a client can replay ticks it missed or start from any of them.
 */
export interface TickSync {
  /** Server time (ms) of tick 0. */
  epoch: number;
  /** Tick length (ms). */
  ms: number;
  /** The last tick broadcast. */
  n: number;
  /** The tick the history starts at. */
  base: number;
  /** Every player's held input as of tick `base`. */
  held: Record<string, JsonValue>;
  /** Each tick after `base` whose inputs changed, oldest first, with its changes. */
  log: [number, Record<string, JsonValue>][];
}

/** Highest player cap a room may have, whatever `maxPlayers` asks for. */
export const MAX_ROOM_CAP = 64;

/** Largest room meta (JSON characters): every lobby listing carries it. */
export const MAX_ROOM_META_CHARS = 1024;

/** The party that serves lobbies: `/parties/vg-lobby/:lobby`. */
export const LOBBY_PARTY = "vg-lobby";

/** Highest tick rate a room may run at. */
export const MAX_TICK_RATE = 60;

/** Ticks of input history a room keeps (and sends in `sync`) for replay. */
export const MAX_TICK_HISTORY = 600;

/** How far ahead of the server's next tick an input may be scheduled. */
export const MAX_INPUT_LEAD_TICKS = 32;

/** Largest input (JSON characters): inputs are held and re-sent in every sync, so keep them to a few fields. */
export const MAX_INPUT_BYTES = 1024;

/** Claims a room holds at most; past it new keys are refused. */
export const MAX_CLAIMS = 10_000;

/** Longest claim key (characters). */
export const MAX_CLAIM_KEY_LENGTH = 128;

/** Longest claim time-to-live (ms). */
export const MAX_CLAIM_TTL_MS = 3_600_000;

/** Keys no claim may use: a plain-object claim map can't hold them as its own entries. */
export const RESERVED_CLAIM_KEYS: readonly string[] = ["__proto__", "constructor", "prototype"];

/** How often the SDK re-measures the server clock (ms). */
export const TIME_PROBE_INTERVAL_MS = 5000;

/**
 * Query-string key carrying the room rules (`RoomRules` as JSON). A room
 * adopts the first admitted client's rules and keeps them until it empties.
 */
export const ROOM_RULES_QUERY_PARAM = "_room";

/**
 * Query-string key the SDK uses to advertise a room's player cap to the
 * PartyServer on connect. Shared so the server reads the same key the client
 * writes — do not hardcode this string in either place.
 */
export const ROOM_CAP_QUERY_PARAM = "_maxPlayers";

/**
 * Query-string key carrying the client's reconnection token. The token is a
 * secret generated once per client instance and never broadcast to peers —
 * unlike the connection id, which every player in the room can see. Presenting
 * the same token within the grace window reclaims the seat (and its state)
 * held after a transport drop, so a network blip is a "reconnecting…" pause
 * instead of a leave + rejoin that wipes per-player state.
 */
export const RECONNECT_TOKEN_QUERY_PARAM = "_reconnectToken";

/**
 * How long the server holds a dropped player's seat (identity, per-player
 * state, room-cap slot) waiting for the same reconnection token to return
 * (ms). Peers see the player with `connected: false` during the window; only
 * after it lapses does the player actually leave the room.
 */
export const RECONNECT_GRACE_MS = 30_000;

/**
 * How long the server holds the seat of a player whose client set `keepSeat`
 * (ms), whether its page reloaded or its connection dropped.
 */
export const SEAT_HOLD_MS = 60_000;

/** Query-string key a `keepSeat` client sets: its page going away is not a leave. */
export const KEEP_SEAT_QUERY_PARAM = "_keepSeat";

/**
 * Query-string key carrying a random id this browser keeps for the game. It is
 * sent to the server alone, and a ban holds it, so a reload or a new tab
 * doesn't undo one.
 */
export const BROWSER_ID_QUERY_PARAM = "_browserId";

/** Close code of a player the host removed, and of a banned one turned away. */
export const REMOVED_CLOSE_CODE = 4003;

/** Longest reason a host can give for removing a player (characters). */
export const MAX_KICK_REASON_CHARS = 200;

/** Bans a room holds at most; past it the oldest lapses. */
export const MAX_BANS = 256;

/** Who reads a relay channel: every player, or the host alone. */
export type RelayAudience = "all" | "host";

/** A relay channel to open: another player's, or one of this player's own (`from` null). */
export interface RelayChannel {
  from: string | null;
  id: number;
  audience: RelayAudience;
}

/** How a relay channel delivers; the server and both ends of it must agree. */
export const RELAY_DELIVERY = { maxRetransmits: 0, ordered: false } as const;

/** Largest message the relay carries (characters of JSON); a bigger one takes the socket alone. */
export const MAX_RELAY_ITEM_CHARS = 12_000;

/** What one player may send another through the relay each second, packed and unpacked together, before it is muted there. */
export const MAX_RELAY_BYTES_PER_S = 768_000;

/** Players past this many in a room trade relay channels with the host only. */
export const MAX_RELAY_PEERS = 16;

/** Why this client is out of its room (see `MultiplayerClient.kick`). */
export interface Removal {
  /** The room won't admit this browser again until it empties. */
  banned: boolean;
  reason: string | null;
}

/** A frame clock: `requestAnimationFrame` and `cancelAnimationFrame`, or a stand-in for them. */
export interface FrameClock {
  request: (draw: (time: number) => void) => number;
  cancel: (handle: number) => void;
}

/**
 * Where this client stands with its room:
 * - `connecting`: no room has admitted this client yet (the first dial,
 *   retries, an overflow redirect).
 * - `connected`: in the room.
 * - `reconnecting`: a room admitted this client before, and it is out of it
 *   now: the transport dropped, and the client redials on its own. The seat
 *   is held (`RECONNECT_GRACE_MS`); past that, it rejoins as a new player.
 * - `offline`: a local room of one (`offline`, `fallbackMs`, `goOffline`).
 * - `removed`: the host kicked or banned this player, and the client stays out;
 *   `removal` says why. Create a new client to try again.
 */
export type MultiplayerConnectionStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "offline"
  | "removed";

/** This client's player id, and the host's, in an offline room. */
export const OFFLINE_PLAYER_ID = "solo";

type PlayerState<T = JsonRecord> = T;

export interface Player {
  id: string;
  color?: string;
  hue?: string;
  state?: PlayerState;
  /**
   * False while the player's transport is down but their seat is being held
   * for a reconnect (see RECONNECT_GRACE_MS) — render a "reconnecting…"
   * treatment instead of removing them.
   */
  connected?: boolean;
  /**
   * False while the player is outside this client's interest radius (see
   * `MultiplayerOptions.interest`): their `state` is the last seen and no
   * longer updates — hide them. Absent means visible.
   */
  visible?: boolean;
}

export type PlayerMap = Record<string, Player>;

/**
 * Options for `MultiplayerClient.sendEvent`. Omit for the default: an
 * immediate broadcast to every player in the room (including the sender).
 *
 * - `to`: deliver only to these player ids. The sender is included only if its
 *   own id is listed.
 * - `except`: exclude these player ids (applied after `to`, if both given).
 * - `coalesce`: collapse rapid events sharing an event type AND target into a
 *   single wire message carrying the latest payload, flushed on the next
 *   microtask. Ordering is preserved: pending coalesced events are flushed
 *   before any outgoing state patch or non-coalesced event, so a coalesced
 *   event never overtakes — nor lags behind — a state update sent around it.
 *   Use for high-frequency annotations (damage numbers, cursor pings) where
 *   only the latest value matters.
 *
 * Targeting is enforced by the party server; coalescing is client-side.
 */
export interface SendEventOptions {
  to?: string | string[];
  except?: string | string[];
  coalesce?: boolean;
}

/** What a player sends the others: the messages the relay carries too. */
export type RelayedMessage =
  | { type: "state_patch"; data: JsonValue[] }
  | { type: "player_state_patch"; data: JsonRecord }
  | { type: "emit"; data: JsonRecord };

/** `n` numbers what this player sends the others, so a receiver can match the relay's copy. */
export type ClientMessage =
  | { type: "state_patch"; data: PatchOp[]; n?: number }
  | { type: "player_state_patch"; data: JsonRecord; n?: number }
  | {
      type: "emit";
      data: { event: string; payload: JsonValue; to?: string[]; except?: string[] };
      n?: number;
    }
  | { type: "heartbeat" }
  | { type: "pong" }
  | { type: "time"; data: { c: number } }
  | { type: "claim"; data: { key: string; ttl?: number } }
  | { type: "release"; data: { key: string } }
  | { type: "clear_claims"; data: { prefix: string } }
  | { type: "input"; data: { v: JsonValue; n?: number } }
  | { type: "room_info"; data: Partial<RoomInfo> }
  | { type: "kick"; data: { id: string; ban: boolean; reason?: string } }
  | { type: "start_match" }
  | { type: "relay_offer"; data: { sdp: string } }
  | { type: "relay_ready" }
  | { type: "relay_drop"; data: { id: number } };

/** How often the SDK sends a heartbeat (ms). */
export const HEARTBEAT_INTERVAL_MS = 2000;

/** Server migrates host if it hasn't heard from the host within this window (ms). */
export const HOST_LIVENESS_TIMEOUT_MS = 6000;

/**
 * `heartbeat` and `pong` answer two different questions, which is why both exist.
 *
 * `heartbeat` is rAF-driven, so it stops the moment a tab is hidden. That is
 * deliberate: a backgrounded host has a stalled game loop and should lose the
 * host role within HOST_LIVENESS_TIMEOUT_MS. But "hidden" is not "gone", so that
 * same silence must never be grounds for removing the player from the room.
 *
 * Eviction therefore needs a signal that survives a hidden tab. WebSocket
 * `message` events still fire when a tab is backgrounded (unlike rAF, and unlike
 * timers, which browsers throttle hard), so the server pings and the client
 * pongs from its message handler. A peer that stops answering that is genuinely
 * unreachable, not merely in another tab.
 */
export const PING_INTERVAL_MS = 30_000;

/** Server evicts a connection it has not heard *anything* from within this window (ms). */
export const EVICTION_TIMEOUT_MS = 75_000;

export type ServerMessage =
  | {
      type: "sync";
      data: {
        players: PlayerMap;
        state: JsonRecord;
        hostId: string;
        /**
         * Names the current host's unbroken time as host: a new one each time the
         * role moves, null while nobody but the room's first host has held it.
         * Absent from servers that predate it.
         */
        hostTerm?: string | null;
        claims: ClaimMap;
        tick: TickSync | null;
        /** Server time (ms) when the sync was sent. */
        time: number;
        info: RoomInfo;
        /** This connection took back a seat the room was holding. */
        resumed?: boolean;
        /** The server can open the relay. */
        relay?: boolean;
      };
    }
  | { type: "player_joined"; data: Player }
  | { type: "player_left"; data: { id: string } }
  | { type: "host"; data: { id: string; term?: string | null } }
  | { type: "state_patch"; data: PatchOp[]; n?: number }
  | { type: "player_state"; data: { id: string; state: JsonRecord; whole?: boolean }; n?: number }
  | { type: "player_connection"; data: { id: string; connected: boolean } }
  | { type: "player_visibility"; data: { id: string; visible: boolean } }
  | { type: "event"; data: { event: string; payload: JsonValue; from: string }; n?: number }
  | { type: "room_full"; data: { room: string; capacity: number; locked?: boolean } }
  | { type: "room_info"; data: RoomInfo }
  | { type: "removed"; data: Removal }
  | { type: "relay_answer"; data: { sdp: string } }
  | { type: "relay_open"; data: RelayChannel[] }
  | { type: "relay_close" }
  | { type: "ping" }
  | { type: "time"; data: { c: number; s: number } }
  | { type: "claim"; data: { key: string; owner: string | null; until?: number } }
  | { type: "claims_cleared"; data: { prefix: string } }
  | { type: "tick"; data: { n: number; i: Record<string, JsonValue> } };
