import {
  isJsonNumber,
  isJsonObject,
  isJsonString,
  isOfflineRequested,
  MultiplayerClient,
  quickMatch,
  RECONNECT_GRACE_MS,
} from "@vibedgames/multiplayer";
import type { JsonRecord, JsonValue, Player } from "@vibedgames/multiplayer";
import { isPlaytestRequested } from "@vibedgames/playtest";
import { roster } from "./roster.ts";

const LOBBY = "skybreak-rift-v1";

const PARTY = {
  host: import.meta.env === undefined ? "http://localhost:8787" : undefined,
  maxPlayers: 2,
};

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const FIGHTERS = new Set(roster);
const DIAL_MS = 10_000;
const LOADING_MS = 120_000;

export const DUEL_UNAVAILABLE = new Error(
  "Could not reach the duel server. Check your connection and try again.",
);

export const duelsDisabled = () => isPlaytestRequested() || isOfflineRequested();

interface Choice {
  fighter: string;
  stage: number;
  kind: "create" | "join" | "quick";
  code?: string;
}

interface Match {
  fighters: [string, string];
  stage: number;
  round: number;
}

type Status = "connecting" | "waiting" | "preparing" | "playing" | "finished" | "error";

const validStage = (stage: JsonValue | undefined): stage is number =>
  isJsonNumber(stage) && Number.isInteger(stage) && stage >= 2 && stage <= 9;

const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) =>
    ALPHABET.charAt(n % ALPHABET.length),
  ).join("");

const validPacket = (data: JsonValue | undefined): data is number[] =>
  Array.isArray(data) &&
  data.length > 0 &&
  data.length <= 1024 &&
  data.every((byte) => isJsonNumber(byte) && Number.isInteger(byte) && byte >= 0 && byte <= 255);

const reserve = async (signal: AbortSignal) => {
  const cancelled = Promise.withResolvers<never>();

  const stop = () => {
    cancelled.reject(DUEL_UNAVAILABLE);
  };

  const timeout = setTimeout(stop, DIAL_MS);
  signal.addEventListener("abort", stop, { once: true });

  try {
    return await Promise.race([quickMatch({ ...PARTY, lobby: LOBBY }), cancelled.promise]);
  } catch {
    signal.throwIfAborted();
    throw DUEL_UNAVAILABLE;
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", stop);
  }
};

/**
 * The lobby assigns seats once. Both players run the same simulation and send
 * its rollback input packets directly to each other via the VibedGames room.
 * Ready and rematch votes live in durable player state, keyed by round, so a
 * transient disconnect or a host change can't swap the players or lose a vote.
 */
export class RiftRoom {
  readonly code: string;
  status: Status = "connecting";
  match: Match | null = null;
  message = "";
  unavailable = false;
  rivalVoted = false;
  voted = false;
  private readonly client: MultiplayerClient;
  private readonly room: string;
  private readonly choice: Choice;
  private readonly signal: AbortSignal;
  private readonly queue: Uint8Array[] = [];
  private readonly cancel = () => {
    this.close();
  };
  private seat: 0 | 1 = 0;
  private opponent = "";
  private closed = false;
  private prepared = false;
  private deadline = 0;
  private packetsReceived = 0;
  private lastSeen = performance.now();

  static async open(opts: Choice, signal: AbortSignal) {
    signal.throwIfAborted();

    if (duelsDisabled()) {
      throw new Error("Online play is disabled. Choose a local mode.");
    }

    if (!FIGHTERS.has(opts.fighter) || !validStage(opts.stage)) {
      throw new Error("Choose a fighter and stage.");
    }

    const joining = opts.kind === "join";
    const code = joining ? (opts.code ?? "").trim().toUpperCase() : newCode();

    if (joining && !/^[A-Z0-9]{6}$/u.test(code)) {
      throw new Error("Enter the six characters of your friend's room code.");
    }

    const quick = opts.kind === "quick";
    const room = quick ? await reserve(signal) : `${LOBBY}-private-${code.toLowerCase()}`;
    signal.throwIfAborted();

    if (
      quick &&
      (!room.startsWith(`${LOBBY}-`) || !/^[a-f0-9]{8}$/u.test(room.slice(LOBBY.length + 1)))
    ) {
      throw new Error("Invalid room from the duel server.");
    }

    return new RiftRoom(opts, signal, room, quick ? "" : code);
  }

  private constructor(opts: Choice, signal: AbortSignal, room: string, code: string) {
    this.choice = { ...opts };
    this.room = room;
    this.code = code;
    this.signal = signal;
    this.client = new MultiplayerClient({
      ...PARTY,
      fallbackMs: DIAL_MS,
      lobby: opts.kind === "quick" ? LOBBY : undefined,
      room,
      onEvent: (name, data, from) => {
        this.receive(name, data, from);
      },
    });
    signal.addEventListener("abort", this.cancel, { once: true });
  }

  get side() {
    return this.seat;
  }

  get playerId() {
    return this.closed ? null : this.client.playerId;
  }

  get rivalId() {
    return this.opponent || null;
  }

  get reconnecting() {
    return this.deadline > 0;
  }

  close() {
    if (this.closed) {
      return;
    }

    this.closed = true;
    this.deadline = 0;
    this.signal.removeEventListener("abort", this.cancel);
    this.queue.length = 0;
    this.opponent = "";
    this.client.destroy();
  }

  private fail(message: string) {
    this.status = "error";
    this.message = message;
    this.close();
  }

  private admit() {
    const { isHost } = this.client;
    const { fighter, kind, stage } = this.choice;

    if (kind !== "quick" && isHost !== (kind === "create")) {
      this.fail("Room not found. Check the code and try again.");

      return;
    }

    this.seat = isHost ? 0 : 1;
    this.status = "waiting";
    this.lastSeen = performance.now();
    this.client.updateMyState({ fighter, stage, seat: this.seat });
  }

  private prepare(peer: JsonRecord) {
    const { fighter, stage, seat } = peer;

    if (
      !isJsonString(fighter) ||
      !FIGHTERS.has(fighter) ||
      !validStage(stage) ||
      seat !== 1 - this.seat
    ) {
      return;
    }

    const mine = this.choice.fighter;
    this.match = {
      fighters: this.seat === 0 ? [mine, fighter] : [fighter, mine],
      round: (this.match?.round ?? 0) + 1,
      stage: this.seat === 0 ? this.choice.stage : stage,
    };

    if (this.match.round === 1 && this.choice.kind === "quick" && this.client.isHost) {
      this.client.setRoomInfo({ locked: true });
    }

    this.status = "preparing";
    this.packetsReceived = 0;
    this.queue.length = 0;
    this.rivalVoted = false;
    this.voted = false;
    this.prepared = false;
    this.lastSeen = performance.now();
  }

  ready() {
    if (!this.closed && this.match && this.status === "preparing" && !this.prepared) {
      this.prepared = true;
      this.client.updateMyState({ ready: this.match.round });
    }
  }

  finish() {
    if (!this.closed && this.match && this.status === "playing") {
      this.status = "finished";
      this.client.updateMyState({ finished: this.match.round });
    }
  }

  rematch() {
    if (!this.closed && this.match && this.status === "finished" && !this.voted) {
      this.voted = true;
      this.client.updateMyState({ vote: this.match.round });
    }
  }

  private receive(name: string, data: JsonValue, from: string) {
    if (
      this.closed ||
      !this.prepared ||
      from !== this.opponent ||
      name !== "input" ||
      !isJsonObject(data) ||
      data.round !== this.match?.round ||
      !validPacket(data.bytes)
    ) {
      return;
    }

    if (this.queue.length >= 120) {
      this.queue.shift();
    }

    this.lastSeen = performance.now();
    this.packetsReceived += 1;
    this.queue.push(Uint8Array.from(data.bytes));
  }

  send(data: Uint8Array) {
    if (
      !this.closed &&
      !this.reconnecting &&
      this.match &&
      this.client.connectionStatus === "connected" &&
      (this.status === "playing" || this.status === "finished") &&
      data.length &&
      data.length <= 1024
    ) {
      this.client.sendEvent(
        "input",
        { bytes: [...data], round: this.match.round },
        { to: this.opponent },
      );
    }
  }

  drain() {
    return this.queue.splice(0);
  }

  private sync(peer: JsonRecord, now: number) {
    const round = this.match?.round;
    const inputTimeout = this.packetsReceived < 60 ? LOADING_MS : RECONNECT_GRACE_MS;
    this.rivalVoted = round !== undefined && peer.vote === round;

    if (this.status === "waiting" || (this.voted && this.rivalVoted)) {
      this.prepare(peer);
    } else if (this.status === "preparing" && this.prepared && peer.ready === round) {
      this.status = "playing";
      this.lastSeen = now;
    } else if (this.status === "playing" && now - this.lastSeen > inputTimeout) {
      this.fail("Your rival stopped responding. Start another duel.");
    }
  }

  private checkPeer(now: number, peer: Player | undefined) {
    if (this.opponent && this.opponent !== peer?.id) {
      this.fail("Your rival disconnected. Start another duel.");

      return;
    }

    if (!peer) {
      return;
    }

    if (!this.opponent) {
      this.opponent = peer.id;
      this.lastSeen = now;
    }

    this.sync(peer.state ?? {}, now);

    if (this.status === "waiting" && now - this.lastSeen > DIAL_MS) {
      this.fail("Your rival could not join. Start another duel.");
    }

    if (this.status === "preparing" && now - this.lastSeen > LOADING_MS) {
      this.fail("Fighter loading timed out. Start another duel.");
    }
  }

  poll() {
    if (this.closed) {
      return;
    }

    const now = performance.now();
    const { connectionStatus, players, playerId } = this.client;

    if (this.reconnecting && now >= this.deadline) {
      this.fail("Reconnection timed out. Start another duel.");

      return;
    }

    if (this.client.room !== this.room) {
      this.fail("That room already has two players.");

      return;
    }

    if (connectionStatus === "offline") {
      this.unavailable = this.status === "connecting";
      this.fail(DUEL_UNAVAILABLE.message);

      return;
    }

    if (connectionStatus === "connecting") {
      return;
    }

    const peer = Object.values(players).find((p) => p.id !== playerId);

    if (connectionStatus === "reconnecting" || peer?.connected === false) {
      this.deadline ||= now + RECONNECT_GRACE_MS;

      return;
    }

    if (this.reconnecting) {
      this.deadline = 0;
      this.lastSeen = now;
    }

    if (this.status === "connecting") {
      this.admit();
    }

    if (!this.closed) {
      this.checkPeer(now, peer);
    }
  }
}
