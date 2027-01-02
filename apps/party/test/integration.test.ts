import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { setImmediate as nextTask, setTimeout as delay } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";

import { repeatWhile, runInOrder } from "@repo/contract/run-in-order";
import { Miniflare, MiniflareWorkerConfigBaseSchema } from "miniflare";
import { z } from "zod";

import type { MultiplayerClientOptions } from "@vibedgames/multiplayer";
import {
  HOST_LIVENESS_TIMEOUT_MS,
  listRooms,
  MAX_ROOM_META_CHARS,
  MAX_TICK_HISTORY,
  MAX_TICK_RATE,
  MultiplayerClient,
  parseJson,
  quickMatch,
} from "@vibedgames/multiplayer";

import {
  gameOf,
  RELAY_BUDGET_BYTES,
  RELAY_GAME_BUDGET_BYTES,
  RELAY_METER,
} from "../src/relay-budget.ts";

const OUTPUT = path.join(
  import.meta.dirname,
  "..",
  ".cloudflare",
  "output",
  "v1",
  "workers",
  "default",
);

const BuiltWorkerSchema = z.looseObject({
  env: z.looseObject({}),
  manifest: z.object({
    mainModule: z.string(),
    modules: z.record(z.string(), z.object({ type: z.string() })),
  }),
});

const built = BuiltWorkerSchema.parse(
  JSON.parse(await readFile(path.join(OUTPUT, "worker.config.json"), "utf-8")),
);

const modules = Object.fromEntries(
  await Promise.all(
    Object.entries(built.manifest.modules).map(
      async ([name, { type }]) =>
        [
          name,
          { contents: await readFile(path.join(OUTPUT, "bundle", name), "utf-8"), type },
        ] as const,
    ),
  ),
);

const workerOptions = {
  workers: [
    {
      config: MiniflareWorkerConfigBaseSchema.parse({
        ...built,
        manifest: { mainModule: built.manifest.mainModule, modules },
      }),
    },
  ],
};

let miniflare: Miniflare;
let worker: URL;

before(async () => {
  miniflare = new Miniflare(workerOptions);
  worker = await miniflare.ready;
});

after(async () => {
  await miniflare.dispose();
});

interface RelayMeters {
  VgRelayMeter: {
    getByName: (name: string) => {
      spend: (game: string, bytes: number) => Promise<boolean>;
    };
  };
}

const relayMeter = async (name: string, server = miniflare) => {
  const { VgRelayMeter } = await server.getBindings<RelayMeters>();

  return VgRelayMeter.getByName(name);
};

let roomCounter = 0;

const uniqueRoom = (label: string) => {
  roomCounter += 1;

  return `it-${process.pid}-${roomCounter - 1}-${label}`;
};

const waitFor = async (predicate: () => boolean, label: string, timeoutMs = 10_000) => {
  const deadline = Date.now() + timeoutMs;

  await repeatWhile(async () => {
    if (predicate()) {
      return false;
    }

    if (Date.now() > deadline) {
      throw new Error(`timed out after ${timeoutMs}ms waiting for: ${label}`);
    }

    await delay(25);

    return true;
  });
};

const connect = (
  room: string,
  options?: Pick<
    MultiplayerClientOptions,
    "interest" | "limits" | "lobby" | "maxPlayers" | "onClaim" | "onEvent" | "onTick" | "tickRate"
  >,
) =>
  new MultiplayerClient({
    host: worker.origin,
    party: "vg-server",
    room,
    ...options,
  });

const eventually = async (check: () => Promise<boolean>, label: string, timeoutMs = 10_000) => {
  const deadline = Date.now() + timeoutMs;

  await repeatWhile(async () => {
    if (await check()) {
      return false;
    }

    if (Date.now() > deadline) {
      throw new Error(`timed out after ${timeoutMs}ms waiting for: ${label}`);
    }

    await delay(50);

    return true;
  });
};

const roomInfo = async (room: string) => {
  const response = await fetch(`${worker.origin}/parties/vg-server/${room}`);

  return z.object({ playerCount: z.number() }).parse(await response.json());
};

const admitted = (client: MultiplayerClient) =>
  client.connectionStatus === "connected" && client.playerId !== null;

test("two clients join the same room and both see each other", async () => {
  const room = uniqueRoom("join");
  const clientA = connect(room);
  const clientB = connect(room);

  try {
    await waitFor(() => admitted(clientA) && admitted(clientB), "both clients admitted");
    await waitFor(
      () => Object.keys(clientA.players).length === 2 && Object.keys(clientB.players).length === 2,
      "both clients see 2 players",
    );

    const aId = clientA.playerId;
    const bId = clientB.playerId;
    assert.ok(aId !== null && bId !== null);
    assert.notEqual(aId, bId);
    assert.ok(bId !== null && bId in clientA.players, "A sees B");
    assert.ok(aId !== null && aId in clientB.players, "B sees A");
  } finally {
    clientA.destroy();
    clientB.destroy();
  }
});

test("first client to join becomes host, and both clients agree", async () => {
  const room = uniqueRoom("host");
  const clientA = connect(room);

  try {
    await waitFor(() => admitted(clientA), "first client admitted");
    assert.equal(clientA.hostId, clientA.playerId, "solo joiner is host");
    assert.equal(clientA.isHost, true);

    const clientB = connect(room);

    try {
      await waitFor(() => admitted(clientB), "second client admitted");
      assert.equal(clientB.hostId, clientA.playerId, "guest agrees on host");
      assert.equal(clientB.isHost, false);
    } finally {
      clientB.destroy();
    }
  } finally {
    clientA.destroy();
  }
});

test("host state_patch propagates to guests; non-host writes are dropped", async () => {
  const room = uniqueRoom("shared-state");
  const eventsA: string[] = [];
  const eventsB: string[] = [];

  const clientA = connect(room, {
    onEvent: (event) => {
      eventsA.push(event);
    },
  });

  const clientB = connect(room, {
    onEvent: (event) => {
      eventsB.push(event);
    },
  });

  try {
    await waitFor(() => admitted(clientA) && admitted(clientB), "both clients admitted");
    await waitFor(() => clientA.isHost || clientB.isHost, "a host is elected");
    const host = clientA.isHost ? clientA : clientB;
    const guest = clientA.isHost ? clientB : clientA;
    const hostEvents = clientA.isHost ? eventsA : eventsB;

    host.updateSharedState({ score: 42 });
    await waitFor(() => guest.sharedState.score === 42, "guest received host patch");

    guest.updateSharedState({ cheat: true });
    guest.sendEvent("fence", null);
    await waitFor(() => hostEvents.includes("fence"), "fence event reached host");
    assert.equal(host.sharedState.cheat, undefined, "host never saw the non-host patch");
    await waitFor(() => guest.sharedState.cheat === undefined, "the guest's refused write rewound");
    assert.deepEqual(guest.sharedState, host.sharedState, "the guest holds the room's state again");
  } finally {
    clientA.destroy();
    clientB.destroy();
  }
});

test("per-player state propagates to other clients", async () => {
  const room = uniqueRoom("player-state");
  const clientA = connect(room);
  const clientB = connect(room);

  try {
    await waitFor(() => admitted(clientA) && admitted(clientB), "both clients admitted");

    clientA.updateMyState({ x: 7, y: 11 });
    const aId = clientA.playerId;
    assert.ok(aId !== null);
    await waitFor(() => {
      const seen = clientB.players[aId]?.state;

      return seen !== undefined && seen.x === 7 && seen.y === 11;
    }, "B sees A's player state");
  } finally {
    clientA.destroy();
    clientB.destroy();
  }
});

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

interface JsonRecord {
  [key: string]: JsonValue;
}

const isJsonNumber = (value: JsonValue | undefined): value is number => typeof value === "number";

const isJsonString = (value: JsonValue | undefined): value is string =>
  Object.prototype.toString.call(value) === "[object String]";

const toRecord = (value: JsonValue | undefined) => {
  if (!(value instanceof Object) || Array.isArray(value)) {
    throw new TypeError(`expected a plain object, got: ${JSON.stringify(value)}`);
  }

  return Object.fromEntries(Object.entries(value));
};

interface WireMessage {
  type: string;
  n: number | null;
  data: JsonValue | undefined;
}

const parseWireMessage = (raw: string) => {
  const record = toRecord(parseJson(raw));
  const { type } = record;

  if (!isJsonString(type)) {
    throw new Error(`message without a type: ${raw}`);
  }

  return { data: record.data, n: isJsonNumber(record.n) ? record.n : null, type };
};

class RawClient {
  readonly messages: WireMessage[] = [];
  readonly id: string;
  closed = false;
  closeCode: number | null = null;
  private readonly ws: WebSocket;

  constructor(room: string, params: Record<string, string>, host = worker.host) {
    const id = params._pk;

    if (id === undefined || id === "") {
      throw new Error("RawClient requires an explicit _pk connection id");
    }

    this.id = id;
    const withToken = { _reconnectToken: `tok-${id}`, ...params };

    const query = new URLSearchParams(
      Object.entries(withToken).filter(([, value]) => value !== ""),
    ).toString();

    this.ws = new WebSocket(`ws://${host}/parties/vg-server/${room}?${query}`);
    this.ws.addEventListener("close", (event) => {
      this.closed = true;
      this.closeCode = event.code;
    });
    this.ws.addEventListener("message", (event) => {
      const text = z.string().safeParse(event.data);

      if (text.success) {
        const message = parseWireMessage(text.data);

        if (message.type === "ping") {
          this.ws.send(JSON.stringify({ type: "pong" }));

          return;
        }

        this.messages.push(message);
      }
    });
  }

  send(message: JsonRecord) {
    this.ws.send(JSON.stringify(message));
  }

  close(code?: number) {
    this.ws.close(code);
  }

  synced() {
    return this.messages.some((message) => message.type === "sync");
  }

  received(type: string) {
    return this.messages
      .filter((message) => message.type === type)
      .map((message) => toRecord(message.data));
  }

  dataOf(type: string) {
    return this.messages
      .filter((message) => message.type === type)
      .map((message) => message.data ?? null);
  }
}

test("the host's own state_patch is relayed to guests but never echoed back to it", async () => {
  const room = uniqueRoom("no-echo");
  const rawHost = new RawClient(room, { _pk: `echo-host-${process.pid}` });
  const guest = connect(room);

  try {
    await waitFor(() => rawHost.synced(), "raw host synced");
    await waitFor(() => admitted(guest), "guest admitted");
    assert.equal(guest.hostId, rawHost.id, "the raw client is host");

    rawHost.send({ data: [[["tick"], 1]], type: "state_patch" });
    rawHost.send({ data: [[["tick"], 2]], type: "state_patch" });
    await waitFor(() => guest.sharedState.tick === 2, "guest got both host patches");

    guest.sendEvent("fence", null, { to: rawHost.id });
    await waitFor(
      () => rawHost.received("event").some((data) => data.event === "fence"),
      "host received the fence",
    );
    assert.deepEqual(rawHost.received("state_patch"), [], "no state_patch echoed to the host");
  } finally {
    rawHost.close(1000);
    guest.destroy();
  }
});

const grunt = (x: number) => ({ hp: 9, name: "grunt", x });

test("a write sends only the leaves that changed, and one task's writes leave as one message", async () => {
  const room = uniqueRoom("shared-deltas");
  const host = connect(room);
  let observer: RawClient | null = null;
  let guest: MultiplayerClient | null = null;

  try {
    await waitFor(() => admitted(host), "host admitted");
    const watching = new RawClient(room, { _pk: `delta-obs-${process.pid}` });
    observer = watching;
    const reader = connect(room);
    guest = reader;
    await waitFor(() => watching.synced() && admitted(reader), "observer and guest admitted");

    host.updateSharedState({
      grid: [0, 0, 0, 0],
      units: { a: grunt(1), b: grunt(2), c: grunt(3), d: grunt(4) },
    });
    await waitFor(() => watching.dataOf("state_patch").length === 1, "the first write");

    host.updateSharedState({ units: { a: grunt(5), b: grunt(2), c: grunt(3), d: grunt(4) } });
    host.updateSharedState({ grid: [0, 0, 1, 0] });
    host.updateSharedState(({ units, ...rest }) => {
      const { b: _dead, ...alive } = toRecord(units);

      return { ...rest, units: alive };
    });
    await waitFor(() => watching.dataOf("state_patch").length === 2, "the batched write");
    await waitFor(
      () => isDeepStrictEqual(reader.sharedState, host.sharedState),
      "the guest agrees",
    );
    host.sendEvent("fence", null);
    await waitFor(
      () => watching.received("event").some((data) => data.event === "fence"),
      "the fence after the writes",
    );
    assert.deepEqual(watching.dataOf("state_patch"), [
      [
        [["grid"], [0, 0, 0, 0]],
        [["units"], { a: grunt(1), b: grunt(2), c: grunt(3), d: grunt(4) }],
      ],
      [[["grid", 2], 1], [["units", "a", "x"], 5], [["units", "b"]]],
    ]);
    assert.deepEqual(reader.sharedState, {
      grid: [0, 0, 1, 0],
      units: { a: grunt(5), c: grunt(3), d: grunt(4) },
    });
  } finally {
    observer?.close(1000);
    guest?.destroy();
    host.destroy();
  }
});

const summary = (message: WireMessage) => {
  if (message.type === "event") {
    const { event, payload } = toRecord(message.data);

    return `event ${isJsonString(event) ? event : JSON.stringify(event)} ${JSON.stringify(payload)}`;
  }

  if (message.type === "player_state") {
    return `player_state ${JSON.stringify(toRecord(message.data).state)}`;
  }

  return `${message.type} ${JSON.stringify(message.data)}`;
};

test("batched writes never overtake an event, nor a coalesced event a state write", async () => {
  const room = uniqueRoom("batch-order");
  const host = connect(room);
  let observer: RawClient | null = null;

  try {
    await waitFor(() => admitted(host), "host admitted");
    const watching = new RawClient(room, { _pk: `order-obs-${process.pid}` });
    observer = watching;
    await waitFor(() => watching.synced(), "observer synced");
    const from = watching.messages.length;

    host.updateMyState({ x: 1 });
    host.updateSharedState({ phase: "aim" });
    host.updateMyState({ y: 2 });
    host.sendEvent("cursor", 1, { coalesce: true });
    host.sendEvent("cursor", 2, { coalesce: true });
    host.updateSharedState({ phase: "fire" });
    host.sendEvent("shot", null);

    const order = () =>
      watching.messages
        .slice(from)
        .filter((message) => ["event", "player_state", "state_patch"].includes(message.type))
        .map(summary);

    await waitFor(() => order().includes("event shot null"), "the last message");
    host.sendEvent("fence", null);
    await waitFor(() => order().includes("event fence null"), "the fence after it");
    assert.deepEqual(order(), [
      'player_state {"x":1,"y":2}',
      'state_patch [[["phase"],"aim"]]',
      "event cursor 2",
      'state_patch [[["phase"],"fire"]]',
      "event shot null",
      "event fence null",
    ]);
  } finally {
    observer?.close(1000);
    host.destroy();
  }
});

const worldStep = (prev: JsonRecord, roll: () => number, round: number) => {
  const units: JsonRecord = {};
  const previous = prev.units === undefined ? {} : toRecord(prev.units);

  for (const [id, unit] of Object.entries(previous)) {
    if (roll() < 0.15) {
      continue;
    }

    const body = toRecord(unit);
    units[id] = roll() < 0.6 ? { ...body, x: Math.round(roll() * 100) } : body;
  }

  if (roll() < 0.5) {
    units[`u${round}`] = { hp: 10, tags: roll() < 0.5 ? ["fresh"] : [], x: 0 };
  }

  const log = Array.isArray(prev.log) ? prev.log : [];
  const { banner: _banner, ...rest } = prev;

  const next: JsonRecord = {
    ...rest,
    log: roll() < 0.3 ? [...log, round].slice(-5) : log,
    round,
    units,
  };

  if (roll() < 0.5) {
    next.banner = { text: `round ${round}` };
  }

  return next;
};

test("over a run of writes, a guest and a late joiner hold exactly the host's state", async () => {
  const room = uniqueRoom("delta-run");
  const clientA = connect(room);
  const clientB = connect(room);
  let late: MultiplayerClient | null = null;

  try {
    await waitFor(() => admitted(clientA) && admitted(clientB), "both admitted");
    await waitFor(() => clientA.isHost || clientB.isHost, "a host is elected");
    const [writer, reader] = clientA.isHost ? [clientA, clientB] : [clientB, clientA];
    let seed = 11;

    const roll = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;

      return seed / 2_147_483_648;
    };

    await runInOrder(
      Array.from({ length: 60 }, (_, index) => index + 1),
      async (round) => {
        writer.updateSharedState((prev) => worldStep(prev, roll, round));

        if (roll() < 0.4) {
          writer.updateSharedState({ [`k${round % 3}`]: roll() < 0.5 ? { at: round } : [round] });
        }

        if (round % 4 === 0) {
          await nextTask();
        }
      },
    );

    await waitFor(
      () => isDeepStrictEqual(reader.sharedState, writer.sharedState),
      "the guest caught up",
    );
    const joiner = connect(room);
    late = joiner;
    await waitFor(() => admitted(joiner), "late joiner admitted");
    assert.deepEqual(joiner.sharedState, writer.sharedState, "the server's copy is the host's");
  } finally {
    late?.destroy();
    clientA.destroy();
    clientB.destroy();
  }
});

test("a shared write made before admission reaches the room once it is in", async () => {
  const room = uniqueRoom("early-write");
  const host = connect(room);
  let guest: MultiplayerClient | null = null;

  try {
    host.updateSharedState({ early: { ready: true } });
    await waitFor(() => admitted(host), "host admitted");
    const reader = connect(room);
    guest = reader;
    await waitFor(() => admitted(reader), "guest admitted");
    await waitFor(
      () => isDeepStrictEqual(reader.sharedState, host.sharedState),
      "the guest agrees",
    );
    assert.deepEqual(reader.sharedState, { early: { ready: true } });
  } finally {
    guest?.destroy();
    host.destroy();
  }
});

test("targeted events reach exactly their audience", async () => {
  const room = uniqueRoom("targeting");
  const eventsA = new Set<string>();
  const eventsB = new Set<string>();
  const eventsC = new Set<string>();

  const clientA = connect(room, {
    onEvent: (event) => {
      eventsA.add(event);
    },
  });

  const clientB = connect(room, {
    onEvent: (event) => {
      eventsB.add(event);
    },
  });

  const clientC = connect(room, {
    onEvent: (event) => {
      eventsC.add(event);
    },
  });

  try {
    await waitFor(
      () => admitted(clientA) && admitted(clientB) && admitted(clientC),
      "all three admitted",
    );
    const bId = clientB.playerId;
    const cId = clientC.playerId;
    assert.ok(bId !== null && cId !== null);

    clientA.sendEvent("secret", null, { to: [bId] });
    clientA.sendEvent("fence-to", null);
    await waitFor(
      () => eventsA.has("fence-to") && eventsB.has("fence-to") && eventsC.has("fence-to"),
      "fence after to-targeted event reached everyone",
    );
    assert.ok(eventsB.has("secret"), "targeted recipient got the event");
    assert.ok(!eventsA.has("secret"), "sender not in `to` list is excluded");
    assert.ok(!eventsC.has("secret"), "bystander is excluded");

    clientA.sendEvent("boom", null, { except: [cId] });
    clientA.sendEvent("fence-except", null);
    await waitFor(
      () =>
        eventsA.has("fence-except") && eventsB.has("fence-except") && eventsC.has("fence-except"),
      "fence after except-targeted event reached everyone",
    );
    assert.ok(eventsA.has("boom"), "sender receives its own except-broadcast");
    assert.ok(eventsB.has("boom"), "unexcluded peer receives it");
    assert.ok(!eventsC.has("boom"), "excepted peer is excluded");
  } finally {
    clientA.destroy();
    clientB.destroy();
    clientC.destroy();
  }
});

const fencesIn = (heard: [string, string][]) => heard.filter(([event]) => event === "fence");

const intentsIn = (heard: [string, string][]) => heard.filter(([event]) => event !== "fence");

test("sendToHost reaches the host alone, and the host handles its own at once", async () => {
  const room = uniqueRoom("to-host");
  const heardA: [string, string][] = [];
  const heardB: [string, string][] = [];
  const heardC: [string, string][] = [];

  const clientA = connect(room, {
    onEvent: (event, _payload, from) => {
      heardA.push([event, from]);
    },
  });

  await waitFor(() => admitted(clientA), "A admitted first, so A hosts");

  const clientB = connect(room, {
    onEvent: (event, _payload, from) => {
      heardB.push([event, from]);
    },
  });

  const clientC = connect(room, {
    onEvent: (event, _payload, from) => {
      heardC.push([event, from]);
    },
  });

  try {
    await waitFor(() => admitted(clientB) && admitted(clientC), "guests admitted");
    const hostId = clientA.playerId;
    const guestId = clientB.playerId;
    assert.ok(hostId !== null && guestId !== null);
    assert.equal(clientB.hostId, hostId);

    clientA.sendToHost("host-intent", 1);
    assert.deepEqual(heardA, [["host-intent", hostId]], "handled before sendToHost returns");
    clientB.sendToHost("guest-intent", 2);
    await waitFor(() => heardA.length === 2, "the host hears the guest's intent");
    assert.deepEqual(heardA[1], ["guest-intent", guestId]);
    clientA.sendEvent("fence", null);
    clientB.sendEvent("fence", null);
    await waitFor(
      () => fencesIn(heardB).length === 2 && fencesIn(heardC).length === 2,
      "both fences reached both guests",
    );
    assert.deepEqual(intentsIn(heardB), [], "the sending guest doesn't hear its own intent");
    assert.deepEqual(intentsIn(heardC), [], "another guest hears neither");
  } finally {
    clientA.destroy();
    clientB.destroy();
    clientC.destroy();
  }
});

test("coalesced events collapse to the latest payload and never trail the state they precede", async () => {
  const room = uniqueRoom("coalesce");
  const clientA = connect(room);

  try {
    await waitFor(() => admitted(clientA), "A admitted");
    assert.equal(clientA.isHost, true);

    const arrivals: string[] = [];

    const clientB = connect(room, {
      onEvent: (event, payload) => {
        arrivals.push(`event:${event}:${JSON.stringify(payload)}`);
      },
    });

    const unsubscribe = clientB.subscribe(() => {
      if (clientB.sharedState.round === 1 && !arrivals.includes("state:round")) {
        arrivals.push("state:round");
      }
    });

    try {
      await waitFor(() => admitted(clientB), "B admitted");
      await waitFor(() => Object.keys(clientA.players).length === 2, "A sees B");

      for (let i = 1; i <= 5; i += 1) {
        clientA.sendEvent("tick", { i }, { coalesce: true });
      }

      clientA.updateSharedState({ round: 1 });

      await waitFor(() => arrivals.includes("state:round"), "B saw the state write");
      const ticks = arrivals.filter((entry) => entry.startsWith("event:tick:"));
      assert.equal(ticks.length, 1, `burst collapsed to one event (got: ${ticks.join(", ")})`);
      assert.equal(ticks[0], 'event:tick:{"i":5}', "latest payload won");
      assert.ok(
        arrivals.indexOf(ticks[0]) < arrivals.indexOf("state:round"),
        "coalesced event arrived before the state patch sent after it",
      );
    } finally {
      unsubscribe();
      clientB.destroy();
    }
  } finally {
    clientA.destroy();
  }
});

test("a dropped player is held in grace, reclaimed by token, and a 1000-close leaves immediately", async () => {
  const room = uniqueRoom("grace");
  const clientB = connect(room);
  const rawId = `raw-grace-${process.pid}`;
  const token = `tok-grace-${process.pid}`;
  let rawA: RawClient | null = null;

  try {
    await waitFor(() => admitted(clientB), "B admitted");

    rawA = new RawClient(room, { _pk: rawId, _reconnectToken: token });
    await waitFor(() => rawA?.synced() === true, "raw A synced");
    rawA.send({ data: { hp: 5 }, type: "player_state_patch" });
    await waitFor(() => clientB.players[rawId]?.state?.hp === 5, "B sees A's state");

    rawA.close(4001);
    await waitFor(
      () => clientB.players[rawId]?.connected === false,
      "B sees A flagged disconnected during grace",
    );
    assert.ok(rawId in clientB.players, "A still occupies its seat mid-grace");
    assert.equal(clientB.players[rawId]?.state?.hp, 5, "held seat keeps its state");

    rawA = new RawClient(room, { _pk: rawId, _reconnectToken: token });
    await waitFor(() => rawA?.synced() === true, "raw A reclaimed and synced");
    await waitFor(
      () => clientB.players[rawId] !== undefined && clientB.players[rawId]?.connected !== false,
      "B sees A connected again after reclaim",
    );
    assert.equal(clientB.players[rawId]?.state?.hp, 5, "reclaimed seat kept its state");

    rawA.close(1000);
    await waitFor(() => !(rawId in clientB.players), "1000-close removes the player immediately");
  } finally {
    rawA?.close(1000);
    clientB.destroy();
  }
});

test("a player who redials before the old socket's close arrives stays in the room", async () => {
  await runInOrder([1000, 4000], async (code) => {
    const room = uniqueRoom(`redial-${code}`);
    const seat = { _pk: `redial-${process.pid}`, _reconnectToken: `tok-redial-${process.pid}` };
    const stalled = new RawClient(room, seat);
    let redialed: RawClient | null = null;
    let newcomer: MultiplayerClient | null = null;

    try {
      await waitFor(() => stalled.synced(), "first socket synced");
      stalled.send({ data: [[["level"], 9]], type: "state_patch" });
      stalled.send({ data: { c: 1 }, type: "time" });
      await waitFor(() => stalled.received("time").length === 1, "the world reached the room");

      const live = new RawClient(room, seat);
      redialed = live;
      await waitFor(() => live.synced(), "second socket synced");
      stalled.close(code);
      await waitFor(() => stalled.closed, "the room answered the old socket's close");

      const guest = connect(room);
      newcomer = guest;
      await waitFor(() => admitted(guest), "newcomer admitted");
      assert.equal(guest.sharedState.level, 9, `${code}: the world outlives the old socket`);
      assert.equal(guest.hostId, seat._pk, `${code}: the player is still host`);
      assert.equal(guest.players[seat._pk]?.connected, true, `${code}: and still connected`);
      await waitFor(
        () => live.received("player_joined").some((player) => player.id === guest.playerId),
        `${code}: the live socket hears the room`,
      );
    } finally {
      redialed?.close(1000);
      newcomer?.destroy();
    }
  });
});

test("a page that unloads (1001) leaves at once: nothing can reclaim its seat", async () => {
  const room = uniqueRoom("going-away");
  const observer = connect(room);
  const rawId = `raw-away-${process.pid}`;

  try {
    await waitFor(() => admitted(observer), "observer admitted");
    const query = new URLSearchParams({ _pk: rawId, _reconnectToken: `tok-away-${process.pid}` });

    const response = await miniflare.dispatchFetch(
      `http://localhost/parties/vg-server/${room}?${query.toString()}`,
      { headers: { Upgrade: "websocket" } },
    );

    const socket = response.webSocket;
    assert.ok(socket, "upgraded");
    socket.accept();
    await waitFor(() => rawId in observer.players, "observer sees the page's player");
    socket.close(1001, "going away");
    await waitFor(() => !(rawId in observer.players), "the seat frees at once, no grace");
  } finally {
    observer.destroy();
  }
});

const playersIn = async (room: string, count: number, label: string) => {
  await eventually(async () => {
    const { playerCount } = await roomInfo(room);

    return playerCount === count;
  }, label);
};

const openPage = async (room: string, seat: { _pk: string; _reconnectToken: string }) => {
  const query = new URLSearchParams({ ...seat, _keepSeat: "1" });

  const response = await miniflare.dispatchFetch(
    `http://localhost/parties/vg-server/${room}?${query.toString()}`,
    { headers: { Upgrade: "websocket" } },
  );

  const socket = response.webSocket;
  assert.ok(socket, "upgraded");
  socket.accept();

  return {
    send: (message: JsonRecord) => {
      socket.send(JSON.stringify(message));
    },
    unload: () => {
      socket.close(1001, "going away");
    },
  };
};

const resumed = (client: RawClient) => toRecord(client.received("sync")[0]).resumed;

test("a page with keepSeat holds its seat through a reload, and hands on the host role at once", async () => {
  const room = uniqueRoom("reload");
  const seat = { _pk: `a-reload-${process.pid}`, _reconnectToken: `tok-reload-${process.pid}` };
  const page = await openPage(room, seat);
  const friend = connect(room);
  let back: RawClient | null = null;

  try {
    await waitFor(() => admitted(friend), "friend admitted");
    assert.equal(friend.hostId, seat._pk, "the page hosts");
    page.send({ data: { score: 7 }, type: "player_state_patch" });
    await waitFor(() => friend.players[seat._pk]?.state?.score === 7, "friend sees the score");

    page.unload();
    await waitFor(() => friend.isHost, "the host role moves on without waiting for the page");
    assert.equal(friend.players[seat._pk]?.connected, false, "the seat is held, marked away");

    const reloaded = new RawClient(room, { ...seat, _keepSeat: "1" });
    back = reloaded;
    await waitFor(() => reloaded.synced(), "the reloaded page is in");
    assert.equal(resumed(reloaded), true);
    await waitFor(() => friend.players[seat._pk]?.connected === true, "friend sees it back");
    assert.equal(friend.players[seat._pk]?.state?.score, 7, "with its state");
    assert.equal(friend.isHost, true, "as a guest");
  } finally {
    back?.close(1000);
    friend.destroy();
  }
});

test("a new match frees the seats of pages that are away, and only those", async () => {
  const room = uniqueRoom("new-match");
  const seat = { _pk: `away-${process.pid}`, _reconnectToken: `tok-away-${process.pid}` };
  const blip = { _pk: `blip-${process.pid}`, _reconnectToken: `tok-blip-${process.pid}` };
  const host = connect(room);
  let back: RawClient | null = null;

  try {
    await waitFor(() => admitted(host), "host admitted");
    const page = await openPage(room, seat);
    const dropped = new RawClient(room, blip);
    await waitFor(() => Object.keys(host.players).length === 3, "everyone in");
    page.unload();
    dropped.close(4000);
    await waitFor(
      () => [seat._pk, blip._pk].every((id) => host.players[id]?.connected === false),
      "both away",
    );

    host.startMatch();
    await waitFor(() => !(seat._pk in host.players), "the page's seat is freed");
    assert.ok(blip._pk in host.players, "a dropped connection keeps its seat");

    const reloaded = new RawClient(room, { ...seat, _keepSeat: "1" });
    back = reloaded;
    await waitFor(() => reloaded.synced(), "the reloaded page is in");
    assert.equal(resumed(reloaded), false, "as a new player");
  } finally {
    back?.close(1000);
    host.destroy();
  }
});

test("a room everyone reloaded out of waits for them, and starts over for a newcomer", async () => {
  await runInOrder([true, false], async (returns) => {
    const room = uniqueRoom(`everyone-away-${returns}`);
    const seat = { _pk: `solo-${process.pid}`, _reconnectToken: `tok-solo-${process.pid}` };
    const page = await openPage(room, seat);
    page.send({ data: [[["level"], 9]], type: "state_patch" });
    page.unload();
    await playersIn(room, 1, "the seat is held");

    const next = new RawClient(room, returns ? seat : { _pk: `newcomer-${process.pid}` });

    try {
      await waitFor(() => next.synced(), "admitted");
      const sync = toRecord(next.received("sync")[0]);
      assert.deepEqual(sync.state, returns ? { level: 9 } : {});
      assert.equal(sync.hostId, next.id);
      assert.equal(Object.keys(toRecord(sync.players)).length, 1);
    } finally {
      next.close(1000);
    }
  });
});

test("a host kicks a player, who stays out until it asks again; a guest can't", async () => {
  const room = uniqueRoom("kick");
  const lobby = uniqueLobby("kick");
  const host = connect(room, { lobby });
  let guest: MultiplayerClient | null = null;
  let again: MultiplayerClient | null = null;

  try {
    await waitFor(() => admitted(host), "host admitted");
    const target = connect(room, { lobby });
    guest = target;
    await waitFor(() => admitted(target), "guest admitted");
    const { playerId } = target;
    assert.ok(playerId !== null && host.playerId !== null);

    target.kick(host.playerId);
    host.kick(playerId, { reason: "idle" });
    await waitFor(() => target.connectionStatus === "removed", "the guest is out");
    assert.deepEqual(target.removal, { banned: false, reason: "idle" });
    await waitFor(() => !(playerId in host.players), "the host sees the seat free");
    assert.equal(host.connectionStatus, "connected", "the guest's own kick did nothing");

    const retry = connect(room, { lobby });
    again = retry;
    await waitFor(() => admitted(retry), "a kick is not a ban");
  } finally {
    guest?.destroy();
    again?.destroy();
    host.destroy();
  }
});

test("a ban holds the browser, not the page, through a held seat and until the room empties", async () => {
  const room = uniqueRoom("ban");
  const browser = `browser-${process.pid}`;
  const seat = { _pk: `troll-${process.pid}`, _reconnectToken: `tok-troll-${process.pid}` };
  const fresh = { _browserId: browser, _pk: `troll-2-${process.pid}` };
  const host = connect(room);

  try {
    await waitFor(() => admitted(host), "host admitted");
    const troll = new RawClient(room, { ...seat, _browserId: browser });
    await waitFor(() => seat._pk in host.players, "troll in");
    troll.close(4000);
    await waitFor(() => host.players[seat._pk]?.connected === false, "its seat is held");

    host.kick(seat._pk, { ban: true });
    await waitFor(() => !(seat._pk in host.players), "the held seat is freed");

    await runInOrder([{ ...seat, _browserId: "another" }, fresh], async (params) => {
      const retry = new RawClient(room, params);
      await waitFor(() => retry.closed, "turned away");
      assert.equal(retry.closeCode, 4003);
      assert.deepEqual(retry.received("removed"), [{ banned: true, reason: null }]);
      assert.equal(retry.synced(), false);
    });
  } finally {
    host.destroy();
  }

  await playersIn(room, 0, "the room emptied");
  const later = new RawClient(room, fresh);
  await waitFor(() => later.synced(), "an emptied room forgets its bans");
  later.close(1000);
});

test("quick match never sends a player back to a room it was told to avoid", async () => {
  const lobby = uniqueLobby("avoid");
  const first = await quickMatch({ host: worker.origin, lobby });

  const response = await fetch(`${worker.origin}/parties/vg-lobby/${lobby}`, {
    body: JSON.stringify({ avoid: [first], maxPlayers: null }),
    method: "POST",
  });

  const { room } = z.object({ room: z.string() }).parse(await response.json());
  assert.notEqual(room, first);
});

test("player state fans out as keyed deltas; a client with no reconnect token is refused", async () => {
  const room = uniqueRoom("deltas");
  const observer = new RawClient(room, { _pk: `obs-${process.pid}` });
  const sdk = connect(room);

  try {
    await waitFor(() => observer.synced() && admitted(sdk), "both clients in the room");
    const sdkId = sdk.playerId;
    assert.ok(sdkId !== null);

    const states = () =>
      observer
        .received("player_state")
        .filter((data) => data.id === sdkId)
        .map((data) => toRecord(data.state));

    sdk.updateMyState({ x: 1, y: 2 });
    await waitFor(() => states().length === 1, "observer saw the first player_state");
    sdk.updateMyState({ y: 3 });
    await waitFor(() => states().length === 2, "observer saw two player_state messages");
    assert.deepEqual(states()[1], { y: 3 }, "the second message carried only the changed key");

    const tokenless = new RawClient(room, { _pk: `anon-${process.pid}`, _reconnectToken: "" });
    await waitFor(() => tokenless.closed, "tokenless client closed");
    assert.equal(tokenless.closeCode, 4002, "closed as reconnect_token_required");
    assert.equal(tokenless.synced(), false, "never admitted");
  } finally {
    observer.close(1000);
    sdk.destroy();
  }
});

test("time probes give every client the server's clock", async () => {
  const room = uniqueRoom("time");
  const client = connect(room);

  try {
    await waitFor(() => admitted(client), "client admitted");
    await waitFor(() => client.serverClock.synced, "first probe answered");
    assert.ok(Number.isFinite(client.rtt) && client.rtt >= 0, "round trip measured");
    const error = Math.abs(client.serverNow() - Date.now());
    assert.ok(error < 50 + client.rtt, `server clock off by ${error.toFixed(1)} ms`);
  } finally {
    client.destroy();
  }
});

test("claims go to the first claimer; the loser hears the owner; release, clear and TTL free them", async () => {
  const room = uniqueRoom("claims");
  const heardByA: [string, string | null][] = [];

  const clientA = connect(room, {
    onClaim: (key, owner) => {
      heardByA.push([key, owner]);
    },
  });

  await waitFor(() => admitted(clientA), "A admitted first (host)");
  const clientB = connect(room);

  try {
    await waitFor(() => admitted(clientB), "B admitted");
    assert.ok(clientA.isHost, "A hosts");
    const aId = clientA.playerId;
    const bId = clientB.playerId;
    assert.ok(aId !== null && bId !== null);

    clientB.claim("pellet:1");
    await waitFor(() => clientA.ownerOf("pellet:1") === bId, "A sees B's grant");
    clientA.claim("pellet:1");
    await waitFor(
      () => heardByA.filter(([key, owner]) => key === "pellet:1" && owner === bId).length === 2,
      "A's refused claim is answered with the owner (after the grant it heard)",
    );
    assert.equal(clientB.ownerOf("pellet:1"), bId, "B still owns it");

    clientB.release("pellet:1");
    await waitFor(() => clientA.ownerOf("pellet:1") === null, "release reaches A");

    clientA.claim("round:a");
    clientA.claim("round:b");
    clientA.claim("keep");
    await waitFor(() => clientB.ownerOf("keep") === aId, "B sees A's three claims");
    clientB.clearClaims("round:");
    clientA.clearClaims("round:");
    await waitFor(() => clientB.ownerOf("round:a") === null, "host clear reaches B");
    assert.equal(clientB.ownerOf("round:b"), null, "every key under the prefix cleared");
    assert.equal(clientB.ownerOf("keep"), aId, "other keys untouched");

    clientB.claim("brief", { ttlMs: 200 });
    await waitFor(() => clientA.ownerOf("brief") === bId, "A sees the TTL grant");
    await waitFor(() => !("brief" in clientA.claims), "the server announces the lapse");

    const heardByLate: [string, string | null][] = [];

    const late = connect(room, {
      onClaim: (key, owner) => {
        heardByLate.push([key, owner]);
      },
    });

    try {
      await waitFor(() => admitted(late), "late joiner admitted");
      assert.equal(late.ownerOf("keep"), aId, "sync carries live claims");
      assert.equal(late.ownerOf("brief"), null, "and not lapsed ones");
      assert.deepEqual(heardByLate, [["keep", aId]], "and reports them through onClaim");
    } finally {
      late.destroy();
    }
  } finally {
    clientA.destroy();
    clientB.destroy();
  }
});

test("interest: far players stop updating, return with their whole state, and the host sees everyone", async () => {
  const room = uniqueRoom("interest");
  const interest = { radius: 10 };
  const host = connect(room, { interest });
  await waitFor(() => admitted(host), "host admitted first");
  const clientA = connect(room, { interest });
  const clientB = connect(room, { interest });

  try {
    await waitFor(() => admitted(clientA) && admitted(clientB), "A and B admitted");
    const aId = clientA.playerId;
    const bId = clientB.playerId;
    assert.ok(aId !== null && bId !== null);
    host.updateMyState({ x: 0, y: 0 });
    clientA.updateMyState({ x: 0, y: 0 });
    clientB.updateMyState({ x: 100, y: 0 });
    await waitFor(() => clientA.players[bId]?.visible === false, "A loses sight of far-off B");
    await waitFor(() => clientB.players[aId]?.visible === false, "B loses sight of A");

    clientB.updateMyState({ hp: 7, x: 101 });
    await waitFor(() => host.players[bId]?.state?.x === 101, "the host still hears B");
    assert.notEqual(clientA.players[bId]?.state?.hp, 7, "A heard nothing while B was away");

    clientB.updateMyState({ x: 5 });
    await waitFor(() => clientA.players[bId]?.visible === true, "B comes back into A's view");
    assert.equal(clientA.players[bId]?.state?.hp, 7, "with the state that changed while hidden");
    assert.equal(clientA.players[bId]?.state?.x, 5);
    await waitFor(() => clientB.players[aId]?.visible === true, "and B sees A again");
  } finally {
    host.destroy();
    clientA.destroy();
    clientB.destroy();
  }
});

test("tick rooms: inputs land on numbered ticks, in order, held across a late join", async () => {
  const room = uniqueRoom("ticks");
  const seen: number[] = [];
  let landed: number | null = null;
  let cleared = false;
  const clientA = connect(room, { tickRate: 20 });
  await waitFor(() => admitted(clientA), "A admitted first (sets the rules)");
  const aId = clientA.playerId;
  assert.ok(aId !== null);

  const clientB = connect(room, {
    onTick: (tick) => {
      seen.push(tick.n);

      if (landed === null && aId in tick.changed) {
        landed = tick.n;
        assert.deepEqual(tick.inputs[aId], { dx: 1 }, "held inputs include the new one");
      }

      if (tick.changed[aId] === null) {
        cleared = true;
      }
    },
    tickRate: 30,
  });

  try {
    await waitFor(() => admitted(clientB), "B admitted");
    assert.equal(clientB.tickClock?.ms, 50, "the room keeps the first client's 20 Hz");

    clientA.sendInput({ dx: 1 });
    await waitFor(() => landed !== null, "B hears A's input on a tick");
    await waitFor(() => seen.length > 3, "ticks keep coming");

    for (let i = 1; i < seen.length; i += 1) {
      assert.equal(seen[i], (seen[i - 1] ?? 0) + 1, "ticks arrive in order with no gaps");
    }

    const lag = clientB.serverTick() - (clientB.tickClock?.n ?? 0);
    assert.ok(Math.abs(lag) <= 2, `serverTick tracks the broadcast (off by ${lag})`);

    const late = connect(room);

    try {
      await waitFor(() => admitted(late), "late joiner admitted");
      assert.deepEqual(late.tickInputs()?.[aId], { dx: 1 }, "sync carries every held input");
      assert.ok(landed !== null);
      assert.equal(late.tickInputs(landed - 1)?.[aId], undefined, "and the history before it");
    } finally {
      late.destroy();
    }

    clientA.destroy();
    await waitFor(() => cleared, "a departed player's input clears on a tick");
  } finally {
    clientA.destroy();
    clientB.destroy();
  }
});

test("a client back from a transport blip replays the ticks it missed, and its input resumes", async () => {
  const room = uniqueRoom("tick-replay");
  const seen: number[] = [];

  const client = connect(room, {
    onTick: (tick) => {
      seen.push(tick.n);
    },
    tickRate: 30,
  });

  let observer: RawClient | null = null;

  try {
    await waitFor(() => admitted(client), "client admitted");
    const me = client.playerId;
    assert.ok(me !== null);
    client.sendInput("left");
    await waitFor(() => client.tickInputs()?.[me] === "left", "input held");

    const watcher = new RawClient(room, { _pk: `replay-obs-${process.pid}` });
    observer = watcher;
    await waitFor(() => watcher.synced(), "observer synced");

    client.dropConnection();
    await waitFor(() => client.connectionStatus === "reconnecting", "transport down");
    const away = seen.length;
    const watched = watcher.received("tick").length;
    await waitFor(() => watcher.received("tick").length >= watched + 12, "the room ticked on");
    assert.equal(seen.length, away, "no ticks while away");
    client.redial();
    await waitFor(() => admitted(client) && seen.length > away + 12, "back, and caught up");

    for (let i = 1; i < seen.length; i += 1) {
      assert.equal(seen[i], (seen[i - 1] ?? 0) + 1, `tick ${seen[i]} follows ${seen[i - 1]}`);
    }

    await waitFor(() => client.tickInputs()?.[me] === "left", "the held input was re-sent");
  } finally {
    observer?.close(1000);
    client.destroy();
  }
});

test("a client back from a drop sends the latest of each stream once, not every frame it made away", async () => {
  const room = uniqueRoom("drop-streams");
  const host = connect(room, { tickRate: 30 });
  let observer: RawClient | null = null;

  try {
    await waitFor(() => admitted(host), "host admitted");
    const hostId = host.playerId;
    assert.ok(hostId !== null);
    assert.equal(host.hostId, hostId, "the SDK client hosts");
    const watching = new RawClient(room, { _pk: `drop-obs-${process.pid}` });
    observer = watching;
    await waitFor(() => watching.synced(), "observer synced");

    host.dropConnection();
    await waitFor(() => host.connectionStatus === "reconnecting", "transport down");

    for (let frame = 1; frame <= 60; frame += 1) {
      host.updateMyState({ frame });
      host.updateSharedState({ frame });
      host.sendInput(frame);
    }

    const from = watching.messages.length;
    host.redial();

    const since = (type: string) =>
      watching.messages
        .slice(from)
        .filter((message) => message.type === type)
        .map((message) => toRecord(message.data));

    const hostInputs = () =>
      since("tick").flatMap((data) => {
        const input = toRecord(data.i)[hostId];

        return input === undefined || input === null ? [] : [input];
      });

    await waitFor(
      () =>
        since("player_state").length > 0 &&
        watching.dataOf("state_patch").length > 0 &&
        hostInputs().length > 0,
      "the observer hears the host's state, world and input again",
    );
    host.sendEvent("fence", null);
    await waitFor(
      () => watching.received("event").some((data) => data.event === "fence"),
      "the fence after the replay",
    );
    const fenceAt = watching.messages.findLastIndex((message) => message.type === "event");
    await waitFor(
      () => watching.messages.slice(fenceAt).some((message) => message.type === "tick"),
      "a tick after the fence",
    );
    assert.deepEqual(
      since("player_state").map((data) => data.state),
      [{ frame: 60 }],
      "the player's state arrives once, as it stands",
    );
    assert.deepEqual(
      watching.dataOf("state_patch"),
      [[[["frame"], 60]]],
      "the world arrives once, as it stands",
    );
    assert.deepEqual(hostInputs(), [60], "the held input arrives, and no stale one");
  } finally {
    observer?.close(1000);
    host.destroy();
  }
});

test("a key deleted while a client was away is gone for everyone once it is back", async () => {
  await runInOrder(["guest", "host"], async (away) => {
    const room = uniqueRoom(`deleted-${away}`);
    const host = connect(room);
    await waitFor(() => admitted(host), "host admitted");
    const guest = connect(room);

    try {
      host.updateSharedState({ boss: "alive", score: 1 });
      await waitFor(() => guest.sharedState.boss === "alive", "guest sees the boss");

      const gone = away === "guest" ? guest : host;
      gone.dropConnection();
      await waitFor(() => gone.connectionStatus === "reconnecting", "transport down");
      host.updateSharedState(() => ({ score: 2 }));
      gone.redial();
      await waitFor(() => admitted(gone), `${away} back`);
      await waitFor(() => guest.sharedState.score === 2, "guest sees the write");

      assert.deepEqual(host.sharedState, { score: 2 }, `${away} away: the host's world`);
      assert.deepEqual(guest.sharedState, { score: 2 }, `${away} away: the guest's world`);

      const late = connect(room);

      try {
        await waitFor(() => admitted(late), "late joiner admitted");
        assert.deepEqual(late.sharedState, { score: 2 }, `${away} away: the room's world`);
      } finally {
        late.destroy();
      }
    } finally {
      host.destroy();
      guest.destroy();
    }
  });
});

test("a guest back to a room everyone left becomes host and brings the world with it", async () => {
  const room = uniqueRoom("emptied");
  const host = connect(room);
  await waitFor(() => admitted(host), "host admitted");
  const guest = connect(room);

  try {
    host.updateSharedState({ level: 4 });
    await waitFor(() => guest.sharedState.level === 4, "guest sees the world");
    guest.dropConnection(1000);
    await waitFor(() => !((guest.playerId ?? "") in host.players), "the guest's seat is free");
    host.destroy();
    await eventually(async () => {
      const { playerCount } = await roomInfo(room);

      return playerCount === 0;
    }, "the room is empty");

    guest.redial();
    await waitFor(() => admitted(guest) && guest.isHost, "guest hosts");
    assert.equal(guest.sharedState.level, 4);

    const late = connect(room);

    try {
      await waitFor(() => admitted(late), "late joiner admitted");
      assert.equal(late.sharedState.level, 4);
    } finally {
      late.destroy();
    }
  } finally {
    host.destroy();
    guest.destroy();
  }
});

test("a guest back as host of a world its host emptied leaves it empty", async () => {
  const room = uniqueRoom("cleared");
  const host = connect(room);
  await waitFor(() => admitted(host), "host admitted");
  const guest = connect(room);

  try {
    host.updateSharedState({ boss: "alive" });
    await waitFor(() => guest.sharedState.boss === "alive", "guest sees the boss");
    guest.dropConnection();
    await waitFor(
      () => host.players[guest.playerId ?? ""]?.connected === false,
      "the guest's seat is held",
    );
    host.updateSharedState(() => ({}));
    host.destroy();
    await eventually(async () => {
      const { playerCount } = await roomInfo(room);

      return playerCount === 1;
    }, "only the held seat is left");

    guest.redial();
    await waitFor(() => admitted(guest) && guest.isHost, "guest hosts");
    assert.deepEqual(guest.sharedState, {});

    const late = connect(room);

    try {
      await waitFor(() => admitted(late), "late joiner admitted");
      assert.deepEqual(late.sharedState, {});
    } finally {
      late.destroy();
    }
  } finally {
    host.destroy();
    guest.destroy();
  }
});

test("a host back after another took over and left keeps what that one wrote", async () => {
  const room = uniqueRoom("interrupted");
  const first = connect(room);
  await waitFor(() => admitted(first), "first host admitted");
  const second = connect(room);

  try {
    first.updateSharedState({ boss: "alive", score: 1 });
    await waitFor(() => second.sharedState.score === 1, "the second sees the world");
    first.dropConnection();
    await waitFor(() => first.connectionStatus === "reconnecting", "transport down");
    first.updateSharedState({ score: 5 });
    await waitFor(() => second.isHost, "the second takes over", 20_000);
    second.updateSharedState(() => ({ loot: "sword", score: 2 }));
    second.destroy();
    await eventually(async () => {
      const { playerCount } = await roomInfo(room);

      return playerCount === 1;
    }, "only the held seat is left");

    first.redial();
    await waitFor(() => admitted(first) && first.isHost, "the first hosts again");
    assert.deepEqual(first.sharedState, { loot: "sword", score: 2 });

    first.dropConnection();
    await waitFor(() => first.connectionStatus === "reconnecting", "transport down again");
    first.updateSharedState({ score: 3 });
    first.redial();
    await waitFor(() => admitted(first), "the first is back");

    const late = connect(room);

    try {
      await waitFor(() => admitted(late), "late joiner admitted");
      assert.deepEqual(late.sharedState, { loot: "sword", score: 3 });
    } finally {
      late.destroy();
    }
  } finally {
    first.destroy();
    second.destroy();
  }
});

test("a guest that takes over from a silent host as it returns keeps the host's world", async () => {
  const room = uniqueRoom("silent-host");
  const host = new RawClient(room, { _pk: `silent-${process.pid}` });
  await waitFor(() => host.synced(), "host synced");
  const guest = connect(room);

  try {
    host.send({ data: [[["boss"], "alive"]], type: "state_patch" });
    await waitFor(() => guest.sharedState.boss === "alive", "guest sees the boss");
    guest.dropConnection();
    host.send({ data: [[["boss"]], [["score"], 2]], type: "state_patch" });
    host.send({ data: { c: 1 }, type: "time" });
    await waitFor(() => host.received("time").length === 1, "the world reached the room");
    const silentUntil = Date.now() + HOST_LIVENESS_TIMEOUT_MS;
    await waitFor(() => Date.now() > silentUntil, "the host went silent");

    guest.redial();
    await waitFor(() => admitted(guest) && guest.isHost, "guest hosts");
    assert.deepEqual(guest.sharedState, { score: 2 });

    const late = connect(room);

    try {
      await waitFor(() => admitted(late), "late joiner admitted");
      assert.deepEqual(late.sharedState, { score: 2 });
    } finally {
      late.destroy();
    }
  } finally {
    host.close(1000);
    guest.destroy();
  }
});

test("a quiet tick room's history still ends MAX_TICK_HISTORY ticks back", async () => {
  const room = uniqueRoom("tick-quiet");
  const client = connect(room, { tickRate: MAX_TICK_RATE });
  const past = MAX_TICK_HISTORY + 30;

  try {
    await waitFor(() => admitted(client), "client admitted");
    await waitFor(
      () => (client.tickClock?.n ?? 0) > past,
      "the room ticks past its history",
      (past / MAX_TICK_RATE) * 1000 + 5000,
    );
    assert.equal(client.tickInputs(1), null, "the client's history moved on");
    const raw = new RawClient(room, { _pk: `quiet-${process.pid}` });

    try {
      await waitFor(() => raw.synced(), "raw client admitted");
      const [sync] = raw.received("sync");
      const tick = toRecord(sync?.tick);
      assert.equal(
        Number(tick.base),
        Number(tick.n) - MAX_TICK_HISTORY,
        "and so did the room's: a client further back resyncs instead of replaying it all",
      );
    } finally {
      raw.close(1000);
    }
  } finally {
    client.destroy();
  }
});

test("a room's world and claims survive a server restart, and its host re-sends what was lost", async () => {
  const room = uniqueRoom("restart");
  const host = connect(room);
  await waitFor(() => admitted(host), "host admitted first");
  const guest = connect(room);
  let drops = 0;

  const unsubscribe = guest.subscribe(() => {
    if (guest.connectionStatus === "reconnecting") {
      drops += 1;
    }
  });

  try {
    await waitFor(() => admitted(guest), "guest admitted");
    host.updateSharedState({ level: 3 });
    host.claim("door");
    await waitFor(
      () => guest.sharedState.level === 3 && guest.ownerOf("door") === host.playerId,
      "guest sees the world and the claim",
    );
    await delay(1500);
    host.updateSharedState({ level: 4 });
    await waitFor(() => guest.sharedState.level === 4, "guest sees the newest world");

    await miniflare.setOptions({ ...workerOptions, port: Number(worker.port) });
    await waitFor(() => drops > 0, "the restart dropped the guest");
    await waitFor(() => admitted(host) && admitted(guest), "both reconnected");

    const late = connect(room);

    try {
      await waitFor(() => admitted(late), "late joiner admitted after the restart");
      assert.equal(late.ownerOf("door"), host.playerId, "the claim was persisted");
      await waitFor(() => late.sharedState.level === 4, "the host re-sent the newer world");
    } finally {
      late.destroy();
    }
  } finally {
    unsubscribe();
    host.destroy();
    guest.destroy();
  }
});

test("a world too big to persist comes back from a restart with whoever returns first", async () => {
  const room = uniqueRoom("restart-lost");
  const host = connect(room);
  await waitFor(() => admitted(host), "host admitted first");
  const guest = connect(room);

  try {
    host.updateSharedState({ level: 3, terrain: "x".repeat(130_000) });
    await waitFor(() => guest.sharedState.level === 3, "guest sees the world");
    host.dropConnection();
    await waitFor(
      () => guest.players[host.playerId ?? ""]?.connected === false,
      "the host's seat is held",
    );
    await miniflare.setOptions({ ...workerOptions, port: Number(worker.port) });
    await waitFor(() => admitted(guest) && guest.isHost, "the guest is back and hosts");

    const late = connect(room);

    try {
      await waitFor(() => admitted(late), "late joiner admitted");
      await waitFor(() => late.sharedState.level === 3, "the guest re-sent the world");
    } finally {
      late.destroy();
    }
  } finally {
    host.destroy();
    guest.destroy();
  }
});

test("a dropped player's inputs scheduled ahead are cancelled, not replayed later", async () => {
  const room = uniqueRoom("tick-cancel");
  const observer = connect(room, { tickRate: 30 });
  await waitFor(() => admitted(observer), "observer admitted first (sets the rules)");
  const raw = new RawClient(room, { _pk: `ahead-${process.pid}` });
  const heard: (JsonValue | undefined)[] = [];
  let last = 0;
  observer.onTick = (tick) => {
    last = tick.n;

    if (raw.id in tick.changed) {
      heard.push(tick.changed[raw.id]);
    }
  };

  try {
    await waitFor(() => raw.synced() && last > 0, "raw client admitted and ticks flowing");
    raw.send({ data: { n: last + 20, v: "ahead" }, type: "input" });
    raw.close(4000);
    await waitFor(() => heard.includes(null), "the drop clears its input");
    const clearedAt = last;
    await waitFor(() => last > clearedAt + 30, "well past the tick it was scheduled for");
    assert.deepEqual(heard, [null], "the input scheduled ahead never landed");
  } finally {
    observer.destroy();
  }
});

test("a room's rules come from its first client, even when that client sets none", async () => {
  const room = uniqueRoom("rules-frozen");
  const first = connect(room);
  await waitFor(() => admitted(first), "first client admitted, with no rules");
  const late = connect(room, { tickRate: 30 });

  try {
    await waitFor(() => admitted(late), "late client admitted");
    assert.equal(late.tickClock, null, "the late client's tick rate was not adopted");
  } finally {
    first.destroy();
    late.destroy();
  }
});

test("reserved claim keys are refused, so every client's claim map agrees", async () => {
  const room = uniqueRoom("claim-reserved");
  const heard: [string, string | null][] = [];

  const observer = connect(room, {
    onClaim: (key, owner) => {
      heard.push([key, owner]);
    },
  });

  await waitFor(() => admitted(observer), "observer admitted");
  const raw = new RawClient(room, { _pk: `proto-${process.pid}` });

  try {
    await waitFor(() => raw.synced(), "raw client admitted");
    raw.send({ data: { key: "__proto__" }, type: "claim" });
    raw.send({ data: { key: "ok" }, type: "claim" });
    await waitFor(() => heard.length > 0, "the valid claim is granted");
    assert.deepEqual(heard, [["ok", raw.id]], "the reserved key was never granted");
    const late = connect(room);

    try {
      await waitFor(() => admitted(late), "late joiner admitted");
      assert.deepEqual(Object.keys(late.claims), ["ok"], "and the sync agrees");
    } finally {
      late.destroy();
    }
  } finally {
    raw.close(1000);
    observer.destroy();
  }
});

test("a claim whose ttl isn't positive is refused, not held for good", async () => {
  const room = uniqueRoom("claim-ttl");
  const heard: [string, string | null][] = [];

  const observer = connect(room, {
    onClaim: (key, owner) => {
      heard.push([key, owner]);
    },
  });

  await waitFor(() => admitted(observer), "observer admitted");
  const raw = new RawClient(room, { _pk: `ttl-${process.pid}` });

  try {
    await waitFor(() => raw.synced(), "raw client admitted");

    for (const ttl of [0, -500, null]) {
      raw.send({ data: { key: "door", ttl }, type: "claim" });
    }

    raw.send({ data: { key: "ok" }, type: "claim" });
    await waitFor(() => heard.length > 0, "the valid claim is granted");
    assert.deepEqual(heard, [["ok", raw.id]], "no claim with a bad ttl was granted");
    observer.claim("door");
    await waitFor(() => heard.length > 1, "the door is claimed");
    assert.deepEqual(heard[1], ["door", observer.playerId], "and it was still free");
  } finally {
    raw.close(1000);
    observer.destroy();
  }
});

test("declared limits drop out-of-range player state", async () => {
  const room = uniqueRoom("limits");
  const limits = { hp: { max: 100, min: 0 } };
  const raw = new RawClient(room, { _pk: `lim-${process.pid}`, _room: JSON.stringify({ limits }) });

  try {
    await waitFor(() => raw.synced(), "raw client admitted (sets the rules)");
    const observer = connect(room);

    try {
      await waitFor(() => admitted(observer), "observer admitted");
      raw.send({ data: { hp: 500 }, type: "player_state_patch" });
      raw.send({ data: { hp: "full" }, type: "player_state_patch" });
      raw.send({ data: { hp: 50 }, type: "player_state_patch" });
      await waitFor(() => observer.players[raw.id]?.state?.hp === 50, "the in-range patch lands");
      assert.equal(
        observer.players[raw.id]?.state?.hp,
        50,
        "neither the out-of-range nor the non-numeric patch got through",
      );
    } finally {
      observer.destroy();
    }
  } finally {
    raw.close(1000);
  }
});

test("an emptied room forgets its rules, claims and world", async () => {
  const room = uniqueRoom("reset");
  const first = connect(room, { tickRate: 10 });

  try {
    await waitFor(() => admitted(first), "first session admitted");
    assert.equal(first.tickClock?.ms, 100, "the room ticks at 10 Hz");
    first.updateSharedState({ level: 3 });
    first.claim("k");
    await waitFor(() => first.ownerOf("k") !== null, "claim granted");
  } finally {
    first.destroy();
  }

  await eventually(async () => {
    const info = await roomInfo(room);

    return info.playerCount === 0;
  }, "the room emptied");

  const second = connect(room);

  try {
    await waitFor(() => admitted(second), "second session admitted");
    assert.equal(second.tickClock, null, "no tick: the new session set no rules");
    assert.equal(second.ownerOf("k"), null, "claims cleared");
    assert.equal(second.sharedState.level, undefined, "world cleared");
  } finally {
    second.destroy();
  }
});

test("a shared write the server would refuse is undone on the writer too", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const room = uniqueRoom("refused-local");
  const host = connect(room);

  try {
    await waitFor(() => admitted(host), "host admitted");
    const guest = connect(room);

    try {
      await waitFor(() => admitted(guest), "guest admitted");
      host.updateSharedState({ keep: 1 });
      await waitFor(() => guest.sharedState.keep === 1, "a valid write lands");

      host.updateSharedState({ big: "x".repeat(1_100_000), keep: 2 });
      await waitFor(() => host.sharedState.keep === 1, "the host's copy went back to the room's");
      assert.equal(host.sharedState.big, undefined, "a key the room never had is gone again");
      assert.equal(warn.mock.callCount(), 1, "the refusal warned once");

      host.updateSharedState({ after: true });
      await waitFor(
        () => guest.sharedState.after === true,
        "a write after the refusal still lands",
      );
      assert.equal(guest.sharedState.keep, 1, "the guest never saw the refused write");
      assert.equal(guest.sharedState.big, undefined);
    } finally {
      guest.destroy();
    }
  } finally {
    host.destroy();
  }
});

test("malformed and oversized state patches are dropped without harming the room", async () => {
  const room = uniqueRoom("validation");
  const rawHost = new RawClient(room, { _pk: `val-host-${process.pid}` });

  try {
    await waitFor(() => rawHost.synced(), "raw host admitted before guest connects");
    const guest = connect(room);

    try {
      await waitFor(() => admitted(guest), "guest admitted");
      assert.equal(guest.hostId, rawHost.id, "raw sender owns shared state");

      rawHost.send({ data: [[["__proto__", "polluted"], true]], type: "state_patch" });
      rawHost.send({
        data: [[["safe"], { ["__proto__"]: { polluted: true } }]],
        type: "state_patch",
      });
      rawHost.send({ data: "not-ops", type: "state_patch" });
      rawHost.send({ data: { record: "not ops" }, type: "state_patch" });
      rawHost.send({ data: [[[], ["a", "b"]]], type: "state_patch" });
      rawHost.send({ data: [[["blob"], "x".repeat(1_100_000)]], type: "state_patch" });
      rawHost.send({ data: [[["ok"], 1]], type: "state_patch" });

      await waitFor(() => guest.sharedState.ok === 1, "valid patch after rejects still lands");
      assert.equal(
        Object.hasOwn(guest.sharedState, "__proto__"),
        false,
        "prototype-polluting key never reached the guest",
      );
      assert.equal(guest.sharedState.safe, undefined, "a prototype key inside a value was refused");
      assert.equal(guest.sharedState.record, undefined, "a record is not a patch");
      assert.equal(guest.sharedState.blob, undefined, "oversized frame was refused");
      assert.equal(
        Object.keys(guest.sharedState).some((key) => /^\d+$/u.test(key)),
        false,
        "non-object root never scattered index keys into shared state",
      );
      assert.equal(rawHost.closed, false, "rejects did not kill the host's connection");
    } finally {
      guest.destroy();
    }
  } finally {
    rawHost.close(1000);
  }
});

test("goOffline leaves the room at once and plays on alone from the room's world", async () => {
  const room = uniqueRoom("go-offline");
  const host = connect(room);
  await waitFor(() => admitted(host), "host admitted first");
  const heard: string[] = [];

  const guest = connect(room, {
    onEvent: (event) => {
      heard.push(event);
    },
  });

  try {
    assert.equal(guest.connectionStatus, "connecting", "not admitted yet");
    await waitFor(() => admitted(guest), "guest admitted");
    const guestId = guest.playerId;
    assert.ok(guestId !== null);
    host.updateSharedState({ level: 2 });
    await waitFor(() => guest.sharedState.level === 2, "guest sees the world");

    guest.goOffline();
    assert.equal(guest.connectionStatus, "offline");
    assert.ok(guest.isHost, "alone, it hosts");
    assert.equal(guest.sharedState.level, 2, "the room's world carries over");
    await waitFor(() => !(guestId in host.players), "the room frees the seat at once");

    guest.updateSharedState({ level: 3 });
    guest.sendEvent("ping", 1);
    assert.deepEqual(heard, ["ping"], "its own events loop back");
    host.claim("fence");
    await waitFor(() => host.ownerOf("fence") === host.playerId, "the room answered a later write");
    assert.equal(host.sharedState.level, 2, "nothing it writes offline reaches the room");
  } finally {
    host.destroy();
    guest.destroy();
  }
});

test("when the host leaves, a remaining guest is promoted", async () => {
  const room = uniqueRoom("promotion");
  const clientA = connect(room);
  const clientB = connect(room);

  try {
    await waitFor(() => admitted(clientA) && admitted(clientB), "both clients admitted");
    await waitFor(() => clientA.isHost || clientB.isHost, "a host is elected");
    const host = clientA.isHost ? clientA : clientB;
    const guest = clientA.isHost ? clientB : clientA;
    const hostPlayerId = host.playerId;
    assert.ok(hostPlayerId !== null);

    host.destroy();

    await waitFor(() => guest.isHost, "guest promoted to host after host left");
    await waitFor(
      () => hostPlayerId !== null && !(hostPlayerId in guest.players),
      "departed host removed from player map",
    );
  } finally {
    clientA.destroy();
    clientB.destroy();
  }
});

test("a locked room sends newcomers on to an overflow room, and its meta reaches everyone", async () => {
  const room = uniqueRoom("lock");
  const fences: string[] = [];

  const host = connect(room, {
    onEvent: (event, _payload, from) => {
      if (event === "fence") {
        fences.push(from);
      }
    },
  });

  const clients: MultiplayerClient[] = [host];

  try {
    await waitFor(() => admitted(host), "host admitted");
    const guest = connect(room);
    clients.push(guest);
    await waitFor(() => admitted(guest), "guest admitted");

    host.setRoomInfo({ locked: true, meta: { mode: "duel" } });
    await waitFor(() => guest.roomInfo.locked && host.roomInfo.locked, "both hear the lock");
    assert.deepEqual(guest.roomInfo, { locked: true, meta: { mode: "duel" } });

    guest.setRoomInfo({ locked: false });
    host.setRoomInfo({ meta: { blob: "x".repeat(MAX_ROOM_META_CHARS) } });
    host.sendEvent("fence", null);
    guest.sendEvent("fence", null);
    await waitFor(() => fences.length === 2, "the host heard both fences");
    assert.deepEqual(host.roomInfo, { locked: true, meta: { mode: "duel" } });

    const late = connect(room);
    clients.push(late);
    await waitFor(() => admitted(late), "the newcomer is admitted somewhere");
    assert.equal(late.room, `${room}~2`, "a locked room sends a newcomer on");
    assert.equal(Object.keys(host.players).length, 2, "the locked room kept its two");

    host.setRoomInfo({ locked: false });
    await waitFor(() => !guest.roomInfo.locked, "the unlock reaches the guest");
    const later = connect(room);
    clients.push(later);
    await waitFor(() => admitted(later), "the next newcomer is admitted");
    assert.equal(later.room, room, "an unlocked room takes newcomers again");
    assert.deepEqual(later.roomInfo, { locked: false, meta: { mode: "duel" } }, "sync carries it");
  } finally {
    for (const client of clients) {
      client.destroy();
    }
  }
});

test("a dropped player reclaims its seat in a locked room", async () => {
  const room = uniqueRoom("lock-reclaim");
  const host = connect(room);
  let back: RawClient | null = null;

  try {
    await waitFor(() => admitted(host), "host admitted");
    const guest = new RawClient(room, { _pk: `lock-guest-${process.pid}` });
    await waitFor(() => guest.synced(), "guest admitted");
    host.setRoomInfo({ locked: true });
    await waitFor(() => host.roomInfo.locked, "locked");

    guest.close(4000);
    await waitFor(() => host.players[guest.id]?.connected === false, "the seat is held");
    const returning = new RawClient(room, { _pk: guest.id });
    back = returning;
    await waitFor(() => returning.synced() || returning.closed, "the guest is answered");
    assert.equal(returning.synced(), true, "a reclaim is not turned away");
    assert.deepEqual(returning.received("room_full"), []);
  } finally {
    back?.close(1000);
    host.destroy();
  }
});

const uniqueLobby = (label: string) => uniqueRoom(`lobby-${label}`).replaceAll("~", "-");

test("a lobby lists its rooms with players, lock and meta; a private room stays off it", async () => {
  const lobby = uniqueLobby("list");
  const roomA = uniqueRoom("listed-a");
  const roomB = uniqueRoom("listed-b");
  const roomP = uniqueRoom("private");
  const hostA = connect(roomA, { lobby });
  const guestA = connect(roomA, { lobby });
  const hostB = connect(roomB, { lobby, maxPlayers: 4 });
  const hostP = connect(roomP);
  const clients = [hostA, guestA, hostB, hostP];
  const host = { host: worker.origin, lobby };

  try {
    await waitFor(() => clients.every(admitted), "everyone admitted");
    const leaderA = hostA.isHost ? hostA : guestA;
    leaderA.setRoomInfo({ meta: { mode: "ffa" } });
    await eventually(async () => {
      const rooms = await listRooms(host);

      return rooms.length === 2 && rooms.some((entry) => entry.meta.mode === "ffa");
    }, "both rooms listed, the meta with them");
    assert.deepEqual(await listRooms(host), [
      { capacity: null, locked: false, meta: { mode: "ffa" }, players: 2, room: roomA },
      { capacity: 4, locked: false, meta: {}, players: 1, room: roomB },
    ]);

    hostB.destroy();
    await eventually(async () => {
      const rooms = await listRooms(host);

      return rooms.every((entry) => entry.room !== roomB);
    }, "an emptied room leaves the lobby");
  } finally {
    for (const client of clients) {
      client.destroy();
    }
  }
});

test("quick match fills one room before opening another, and skips a locked one", async () => {
  const lobby = uniqueLobby("match");
  const options = { host: worker.origin, lobby, maxPlayers: 2 };
  const clients: MultiplayerClient[] = [];

  try {
    const first = await quickMatch(options);
    const second = await quickMatch(options);
    const third = await quickMatch(options);
    assert.equal(second, first, "a seat is held for each match, so two fill one room");
    assert.notEqual(third, first, "a full room sends the third to a new one");
    assert.ok(first.startsWith(`${lobby}-`), "a new room is named after its lobby");

    await runInOrder([first, first, third], async (room) => {
      const client = connect(room, { lobby, maxPlayers: 2 });
      clients.push(client);
      await waitFor(() => admitted(client), `admitted to ${room}`);
    });

    await eventually(async () => {
      const rooms = await listRooms(options);

      return (
        rooms.length === 2 &&
        rooms.every((entry) => entry.players === (entry.room === first ? 2 : 1))
      );
    }, "both rooms listed with their players");

    const lone = clients.at(-1);
    lone?.setRoomInfo({ locked: true });
    await eventually(async () => {
      const rooms = await listRooms(options);

      return rooms.some((entry) => entry.room === third && entry.locked);
    }, "the lock is listed");
    const fourth = await quickMatch(options);
    assert.ok(fourth !== first && fourth !== third, "neither a full nor a locked room is matched");

    await assert.rejects(quickMatch({ ...options, lobby: "no spaces" }), /not a lobby name/u);
  } finally {
    for (const client of clients) {
      client.destroy();
    }
  }
});

test("a server without the relay's keys says so, and the room plays over the socket", async () => {
  const room = uniqueRoom("no-relay");
  const talker = new RawClient(room, { _pk: `talker-${process.pid}` });
  const listener = new RawClient(room, { _pk: `listener-${process.pid}` });

  try {
    await waitFor(() => talker.synced() && listener.synced(), "both in");
    assert.equal(talker.received("sync")[0]?.relay, false);

    talker.send({ data: { sdp: "v=0" }, type: "relay_offer" });
    talker.send({ data: { event: "say", payload: 1 }, n: 7, type: "emit" });
    await waitFor(() => listener.messages.some(({ type }) => type === "event"), "the event");
    assert.equal(listener.messages.find(({ type }) => type === "event")?.n, 7);
    assert.deepEqual(talker.received("relay_answer"), []);
  } finally {
    talker.close();
    listener.close();
  }
});

test("the relay's meter keeps a game to its share, and everyone to the whole budget", async () => {
  const meter = await relayMeter("meter");
  assert.equal(await meter.spend("one", 0), true);
  assert.equal(await meter.spend("one", RELAY_GAME_BUDGET_BYTES), false);
  assert.equal(await meter.spend("two", 1), true, "another game goes on");
  assert.equal(await meter.spend("two", RELAY_BUDGET_BYTES), false);
  assert.equal(await meter.spend("three", 0), false, "nothing is left for anyone");
});

test("only a page on vibedgames.com has a share of its own", () => {
  assert.equal(gameOf("https://strikeforce.vibedgames.com"), "strikeforce");
  assert.equal(gameOf("https://strikeforce.vibedgames.com.example.com"), "elsewhere");
  assert.equal(gameOf("http://localhost:5173"), "elsewhere");
  assert.equal(gameOf(null), "elsewhere");
});

test("past the relay's budget a player is told to do without, and the room plays on", async () => {
  const key = { type: "text", value: "key" };

  const config = MiniflareWorkerConfigBaseSchema.parse({
    ...built,
    env: { ...built.env, REALTIME_APP_ID: key, REALTIME_APP_TOKEN: key },
    manifest: { mainModule: built.manifest.mainModule, modules },
  });

  const server = new Miniflare({ workers: [{ config }] });

  try {
    const { host } = await server.ready;
    const room = uniqueRoom("spent");
    const talker = new RawClient(room, { _pk: "talker" }, host);
    const listener = new RawClient(room, { _pk: "listener" }, host);
    await waitFor(() => talker.synced() && listener.synced(), "both in");
    assert.equal(talker.received("sync")[0]?.relay, true);

    const meter = await relayMeter(RELAY_METER, server);
    await meter.spend(gameOf(null), RELAY_GAME_BUDGET_BYTES);
    talker.send({ data: { sdp: "v=0" }, type: "relay_offer" });
    await waitFor(() => talker.messages.some(({ type }) => type === "relay_close"), "no relay");

    talker.send({ data: { event: "say", payload: 1 }, n: 7, type: "emit" });
    await waitFor(() => listener.messages.some(({ type }) => type === "event"), "the event");
    talker.close();
    listener.close();
  } finally {
    await server.dispose();
  }
});
