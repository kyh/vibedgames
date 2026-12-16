import type { BrawlerId } from "../config.ts";

export const PARTY = "vg-server";

/** Frames stamped with server time make these rooms incompatible with earlier clients. */
export const ROOM_PREFIX = "showdown-v6-";
export const INTENT_EVENT = "intent";

/** Every client advances the sim in steps of exactly this long (ms), on wall-clock time. */
export const SIM_STEP_MS = 1000 / 60;

/** Host snapshot rate. */
export const SNAPSHOT_HZ = 30;

/** Most input messages a guest sends per second. */
export const INPUT_HZ = 30;

/**
 * Remote bodies render at least this far behind the newest frame that could
 * have arrived by now: one snapshot interval plus arrival jitter. The relay's
 * own latency is learned from arrivals (`client.hostClock`), not budgeted here, and
 * a jitterier stream is rendered as far back as its arrivals show it needs.
 */
export const INTERP_DELAY_MS = 100;

/** Seats per room: the host's roster (bots + 1); overflow rooms are automatic. */
export const MAX_PLAYERS = 8;

/** Longest a name travels on the wire. */
export const MAX_NAME_LENGTH = 12;

/** Build the PartyServer room id from a short lobby code. */
export const roomId = (code: string) =>
  ROOM_PREFIX +
  (code || "public")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]/gu, "")
    .slice(0, 12);

/** Net id of a human's seat (`p:<playerId>`) — the same on every client. */
export const seatId = (playerId: string) => `p:${playerId}`;

/**
 * An action the host must play on the sender's body; `dir`/`look` are
 * quantized (see input-intent.ts). `tick` is the sender's sim step when it
 * acted: the host replays intents spaced as the sender's steps were.
 */
export type Intent =
  | { kind: "join"; kit: BrawlerId; name: string }
  | { kind: "input"; seq: number; tick: number; dir: number; look: number | null }
  | { kind: "attack"; seq: number; tick: number; dx: number; dz: number; x: number; z: number }
  | { kind: "super"; seq: number; tick: number; dx: number; dz: number; x: number; z: number }
  | { kind: "evade"; seq: number; tick: number; dx: number; dz: number };

export type SequencedIntent = Exclude<Intent, { kind: "join" }>;
