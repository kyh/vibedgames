import {
  Interpolator,
  lerp,
  MultiplayerClient,
  isJsonObject,
  isJsonNumber,
  isJsonBoolean,
  isOfflineRequested,
  quickMatch,
  RECONNECT_GRACE_MS,
} from "@vibedgames/multiplayer";
import type { JsonRecord, JsonValue } from "@vibedgames/multiplayer";

import { createMatch, step } from "./sim.ts";
import type { CombatEvent, Fighter, Hero, Input, Match, Player, Stage } from "./types.ts";
import { heroes, neutral } from "./types.ts";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_PATTERN = /^[A-Z0-9]{6}$/u;
const DISCONNECTED = "Your rival disconnected. Start another duel to play again.";
const OFFLINE = "Online play is disabled. Choose Solo Battle or Local Versus.";
const UNREACHABLE = "Could not reach the duel server. Check your connection and try again.";
const CONNECTION_MS = 10_000;

const PARTY = {
  host: import.meta.env === undefined ? "http://localhost:8787" : undefined,
  maxPlayers: 2,
};

const LOBBY = "skybreak-duel-v1";

const disabled = () =>
  isOfflineRequested() || new URLSearchParams(globalThis.location?.search).get("test") === "1";

const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) =>
    ALPHABET.charAt(n % ALPHABET.length),
  ).join("");

type Field = JsonValue | undefined;

const hero = (v: Field): v is Hero => heroes.some((h) => v === h);
const player = (v: Field): v is Player => v === 0 || v === 1;

const point = (v: Field): v is JsonRecord =>
  isJsonObject(v) && isJsonNumber(v.x) && isJsonNumber(v.y);

const moves = new Set<JsonValue>([
  "idle",
  "run",
  "jump",
  "fall",
  "hurt",
  "dodge",
  "shield",
  "grab",
  "smash",
  "attack",
  "up",
  "down",
  "special",
  "recovery",
  "ko",
]);

const effects = new Set<JsonValue>([
  "hit",
  "block",
  "break",
  "grab",
  "smash",
  "special",
  "swing",
  "jump",
  "land",
  "ko",
  "respawn",
  "dodge",
  "recovery",
]);

const validGuard = (v: Field) => isJsonNumber(v) && v >= 0 && v <= 100;

const validFighter = (v: Field) =>
  point(v) &&
  hero(v.hero) &&
  isJsonNumber(v.stocks) &&
  Number.isInteger(v.stocks) &&
  v.stocks >= 0 &&
  v.stocks <= 3 &&
  moves.has(v.action ?? null) &&
  (v.facing === 1 || v.facing === -1) &&
  [
    "vx",
    "vy",
    "frame",
    "damage",
    "invuln",
    "specialCooldown",
    "dodgeCooldown",
    "guardDelay",
    "queuedAttack",
    "jumps",
    "coyote",
    "stun",
    "held",
    "buffer",
  ].every((key) => isJsonNumber(v[key])) &&
  ["hit", "canRecover", "grounded", "fastFall", "jumpCut", "respawnHeld"].every((key) =>
    isJsonBoolean(v[key]),
  ) &&
  validGuard(v.guard) &&
  (v.smashDir === -1 || v.smashDir === 0 || v.smashDir === 1) &&
  (v.queued === null || moves.has(v.queued ?? null));

interface Commands extends Input {
  seq: number;
}

interface Sample extends Commands {
  changed: boolean;
}

interface Frame extends Match {
  ack: number;
  heldFor: number;
  sent: number;
  countdown: number;
  round: number;
}

const validFrame = (f: JsonRecord): f is Frame & JsonRecord =>
  ["ack", "heldFor", "sent", "countdown", "tick", "remaining", "freeze"].every((key) =>
    isJsonNumber(f[key]),
  ) &&
  isJsonNumber(f.round) &&
  f.round > 0 &&
  f.training === false &&
  (f.winner === null || f.winner === "draw" || player(f.winner)) &&
  (f.stage === "summit" || f.stage === "dusk" || f.stage === "moon") &&
  Array.isArray(f.fighters) &&
  f.fighters.length === 2 &&
  f.fighters.every(validFighter) &&
  Array.isArray(f.shots) &&
  f.shots.length <= 32 &&
  f.shots.every((s) => point(s) && player(s.player) && isJsonNumber(s.vx)) &&
  Array.isArray(f.events) &&
  f.events.length <= 32 &&
  f.events.every(
    (e) =>
      point(e) &&
      player(e.player) &&
      effects.has(e.type ?? null) &&
      isJsonNumber(e.dir) &&
      (e.power === undefined || isJsonNumber(e.power)),
  );

const buttons = Object.keys(neutral);

const validInput = (v: JsonRecord): v is Commands & JsonRecord =>
  isJsonNumber(v.seq) && buttons.every((key) => isJsonBoolean(v[key]));

const pose = (a: Fighter, b: Fighter, t: number) => {
  const sample = t < 0.5 ? a : b;

  if (a.stocks !== b.stocks || a.action === "ko" || b.action === "ko") {
    return sample;
  }

  return { ...sample, x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
};

const blend = (a: Frame, b: Frame, t: number) => {
  const sample = t < 0.5 ? a : b;

  return {
    ...sample,
    countdown: Math.round(lerp(a.countdown, b.countdown, t)),
    fighters: [pose(a.fighters[0], b.fighters[0], t), pose(a.fighters[1], b.fighters[1], t)],
    shots: sample.shots.map((shot, i) => {
      const start = a.shots[i];
      const end = b.shots[i];

      return start && end && start.player === end.player && Math.abs(start.x - end.x) < 80
        ? { ...shot, x: lerp(start.x, end.x, t) }
        : shot;
    }),
  } satisfies Frame;
};

const predict = (view: Frame, base: Frame, history: Sample[]) => {
  const [rival, self] = base.fighters;
  const [, shown] = view.fighters;

  if (
    view.countdown ||
    view.freeze ||
    base.freeze ||
    self.stun ||
    shown.stun ||
    shown.stocks !== self.stocks ||
    self.action === "ko" ||
    shown.action === "ko"
  ) {
    return view;
  }

  const future: Match = {
    ...base,
    events: [],
    fighters: [{ ...rival }, { ...self }],
    shots: base.shots.map((shot) => ({ ...shot })),
  };

  const covered = base.ack + base.heldFor;

  for (const input of history) {
    if (input.seq > covered || (input.seq > base.ack && input.changed)) {
      step(future, neutral, input);
    }
  }

  const [, projected] = future.fighters;

  if (projected.action === "ko" || projected.action === "hurt" || future.tick === base.tick) {
    return view;
  }

  const { action, facing, frame, grounded, smashDir, vx, vy, x, y } = projected;

  return {
    ...view,
    fighters: [
      view.fighters[0],
      { ...shown, action, facing, frame, grounded, smashDir, vx, vy, x, y },
    ],
  } satisfies Match;
};

type Status = "connecting" | "waiting" | "playing" | "finished" | "error";

/**
 * A room has exactly two seats. The creator simulates at 60 Hz; the guest
 * streams button changes and renders buffered 30 Hz snapshots. Call tick
 * for the entire lifetime of the room, including the lobby and results.
 * The SDK can promote a new room host during a disconnect. Simulation
 * authority stays with the original creator, so events target seat IDs.
 */
export class Duel {
  readonly code: string;
  readonly isPublic: boolean;
  status: Status = "connecting";
  message = "";
  state: Match | null = null;
  countdown = 0;
  voted = false;
  rivalVoted = false;

  private readonly client: MultiplayerClient;
  private readonly fighter: Hero;
  private readonly stage: Stage;
  private room: string;
  private seat: Player;
  private reconnectDeadline = 0;
  private opponent = "";
  private round = 0;
  private ticks = 0;
  private lastPacket = performance.now();
  private readonly frames = new Interpolator<Frame>({
    delayMs: 34,
    lerp: blend,
    maxExtrapolateMs: 0,
  });
  private readonly inputs: Commands[] = [];
  private readonly history: Sample[] = [];
  private held = { ...neutral, seq: 0 };
  private heldFor = 0;
  private sentInput = "";
  private readonly events: CombatEvent[] = [];
  private readonly pending: Frame[] = [];

  constructor(fighter: Hero, code?: string, stage: Stage = "summit", publicRoom?: string) {
    this.isPublic = publicRoom !== undefined;
    this.seat = code === undefined ? 0 : 1;
    this.code = this.isPublic ? "" : (code?.trim().toUpperCase() ?? newCode());
    this.fighter = fighter;
    this.stage = stage;
    this.room = publicRoom ?? `skybreak-${this.code.toLowerCase()}`;
    const valid = this.isPublic || CODE_PATTERN.test(this.code);

    this.client = new MultiplayerClient({
      ...PARTY,
      lobby: this.isPublic ? LOBBY : undefined,
      offline: !valid || disabled(),
      onEvent: (name, data, from) => {
        this.receive(name, data, from);
      },
      room: this.room,
    });

    if (!valid) {
      this.fail("Enter the six characters of your friend's room code.");
    }
  }

  get side() {
    return this.seat;
  }

  get reconnecting() {
    return this.reconnectDeadline > 0;
  }

  get reconnectSeconds() {
    return Math.max(0, Math.ceil((this.reconnectDeadline - performance.now()) / 1000));
  }

  close() {
    this.reconnectDeadline = 0;
    this.client.destroy();
  }

  private fail(message: string) {
    this.status = "error";
    this.message = message;
    this.close();
  }

  rematch() {
    if (this.status === "finished" && !this.voted) {
      this.voted = true;
      this.client.updateMyState({ vote: this.round });
    }
  }

  private receive(name: string, data: JsonValue, from: string) {
    if (
      this.client.connectionStatus !== "connected" ||
      from !== this.opponent ||
      !isJsonObject(data)
    ) {
      return;
    }

    if (this.side === 0 && name === "input" && data.round === this.round && validInput(data)) {
      this.lastPacket = performance.now();

      if (this.inputs.length < 8) {
        this.inputs.push(data);
      }
    } else if (
      this.side === 1 &&
      name === "frame" &&
      validFrame(data) &&
      data.fighters[1].hero === this.fighter
    ) {
      this.acceptFrame(data);
    }
  }

  private acceptFrame(frame: Frame) {
    if (frame.round < this.round) {
      return;
    }

    this.lastPacket = performance.now();

    if (frame.round > this.round) {
      this.resetRound(frame.round);
      this.state = frame;
    }

    this.frames.push(frame.sent, frame);

    if (frame.events.length > 0) {
      this.pending.push(frame);
    }

    if (frame.winner !== null) {
      this.state = frame;
      this.status = "finished";
    }
  }

  private resetRound(round: number) {
    this.round = round;
    this.status = "playing";
    this.countdown = 180;
    this.voted = false;
    this.rivalVoted = false;
    this.ticks = 0;
    this.clearBuffers();
  }

  private clearBuffers() {
    this.held = { ...neutral, seq: 0 };
    this.heldFor = 0;
    this.history.length = 0;
    this.inputs.length = 0;
    this.sentInput = "";
    this.frames.clear();
    this.frames.clock.reset?.();
    this.events.length = 0;
    this.pending.length = 0;
    this.lastPacket = performance.now();
  }

  private suspend() {
    if (!this.reconnecting) {
      this.reconnectDeadline = performance.now() + RECONNECT_GRACE_MS;
      this.clearBuffers();
    }
  }

  private connected() {
    const c = this.client;

    if (this.reconnecting && this.reconnectSeconds === 0) {
      this.fail("Reconnection timed out. Start another duel to play again.");
    } else if (c.connectionStatus === "offline") {
      this.fail(OFFLINE);
    } else if (c.connectionStatus === "reconnecting") {
      this.suspend();
    } else if (c.connectionStatus === "connecting") {
      if (performance.now() - this.lastPacket > CONNECTION_MS) {
        this.fail(UNREACHABLE);
      }
    } else {
      return this.admitted();
    }

    return false;
  }

  private admitted() {
    const c = this.client;

    if (this.status === "connecting" && this.isPublic) {
      this.room = c.room;
      this.seat = c.isHost ? 0 : 1;
    }

    if (c.room !== this.room) {
      this.fail("That room already has two players.");

      return false;
    }

    if (this.status === "connecting" && c.isHost !== (this.side === 0)) {
      this.fail("Room not found. Check the code and try again.");

      return false;
    }

    if (this.status === "connecting") {
      this.status = "waiting";
      c.updateMyState({ hero: this.fighter });
      this.lastPacket = performance.now();
    }

    return true;
  }

  private checkRoom() {
    const c = this.client;
    const peer = Object.values(c.players).find((p) => p.id !== c.playerId);

    if (this.opponent && peer?.id !== this.opponent) {
      this.fail(DISCONNECTED);

      return false;
    }

    if (peer && !this.opponent) {
      this.opponent = peer.id;
      this.lastPacket = performance.now();
    }

    if (peer?.connected === false) {
      this.suspend();

      return false;
    }

    if (this.reconnecting) {
      this.reconnectDeadline = 0;
      this.lastPacket = performance.now();

      if (this.side === 0 && this.state) {
        this.sendFrame(this.state);
      }
    }

    if (peer?.state) {
      this.checkReady(peer.state);
    }

    const awaitingPacket =
      this.status === "playing" ||
      (this.status === "waiting" && (this.side === 1 || peer !== undefined));

    if (awaitingPacket && performance.now() - this.lastPacket > CONNECTION_MS) {
      this.fail(DISCONNECTED);

      return false;
    }

    return true;
  }

  private checkReady(peer: JsonRecord) {
    this.rivalVoted = this.round > 0 && peer.vote === this.round;
    const rival = peer.hero;

    if (
      this.side === 0 &&
      hero(rival) &&
      (this.status === "waiting" || (this.voted && this.rivalVoted))
    ) {
      if (this.isPublic && this.round === 0) {
        this.client.setRoomInfo({ locked: true });
      }

      this.resetRound(this.round + 1);
      this.state = createMatch(this.fighter, rival, this.stage);
    }
  }

  private runHost(input: Input, state: Match) {
    const next = this.inputs.shift();
    this.held = next ?? this.held;
    this.heldFor = next ? 0 : this.heldFor + 1;

    if (this.countdown > 0) {
      this.countdown -= 1;
    } else {
      step(state, input, this.held);
      this.events.push(...state.events);
    }

    if (state.winner !== null) {
      this.status = "finished";
    }

    if (this.ticks % 2 === 0 || state.winner !== null) {
      this.sendFrame(state);
    }

    return state.events;
  }

  private sendFrame(state: Match) {
    this.client.sendEvent(
      "frame",
      {
        ...state,
        ack: this.held.seq,
        countdown: this.countdown,
        events: this.events.splice(0).map((e) => ({ ...e })),
        fighters: state.fighters.map((f) => ({ ...f })),
        heldFor: this.heldFor,
        round: this.round,
        sent: this.client.serverNow(),
        shots: state.shots.map((s) => ({ ...s })),
      },
      { to: this.opponent },
    );
  }

  private runGuest(input: Input) {
    const encoded = JSON.stringify(input);
    const changed = encoded !== this.sentInput;

    if (changed || this.ticks % 12 === 0) {
      this.client.sendEvent(
        "input",
        { ...input, round: this.round, seq: this.ticks },
        { to: this.opponent },
      );
      this.sentInput = encoded;
    }

    if (this.countdown === 0) {
      this.history.push({ ...input, changed, seq: this.ticks });

      if (this.history.length > 15) {
        this.history.shift();
      }
    }

    const frame = this.frames.sample();
    const { latest } = this.frames;

    if (frame && latest) {
      this.state = predict(frame, latest, this.history);
      this.countdown = frame.countdown;
    }
  }

  tick(input: Input) {
    if (this.status === "error" || !this.connected() || !this.checkRoom()) {
      return [];
    }

    if (this.status === "playing") {
      this.ticks += 1;

      if (this.side === 0 && this.state) {
        return this.runHost(input, this.state);
      }

      this.runGuest(input);
    }

    const events: CombatEvent[] = [];
    const stamp = this.status === "finished" ? Number.POSITIVE_INFINITY : this.frames.renderTime();

    while (this.pending[0] && this.pending[0].sent <= stamp) {
      events.push(...(this.pending.shift()?.events ?? []));
    }

    return events;
  }
}

/** Reserve a public two-player seat. Aborting a pending lookup never opens a socket. */
export const findDuel = async (fighter: Hero, stage: Stage, signal: AbortSignal) => {
  signal.throwIfAborted();

  if (disabled()) {
    throw new Error(OFFLINE);
  }

  const stopped = Promise.withResolvers<never>();

  const cancel = () => {
    stopped.reject(new Error(UNREACHABLE));
  };

  const timeout = setTimeout(cancel, CONNECTION_MS);
  signal.addEventListener("abort", cancel, { once: true });

  try {
    const room = await Promise.race([quickMatch({ ...PARTY, lobby: LOBBY }), stopped.promise]);
    signal.throwIfAborted();

    if (!room.startsWith(`${LOBBY}-`) || !/^[a-z0-9~-]{1,96}$/u.test(room)) {
      throw new Error("Unexpected duel room.");
    }

    return new Duel(fighter, undefined, stage, room);
  } catch (error) {
    signal.throwIfAborted();
    throw new Error(UNREACHABLE, { cause: error });
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", cancel);
  }
};
