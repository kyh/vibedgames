import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_INPUT_LEAD_TICKS } from "@vibedgames/multiplayer";
import type { JsonValue } from "@vibedgames/multiplayer";

import type { MatchRecord } from "../src/net/match-record.ts";
import { TickDriver } from "../src/net/tick-driver.ts";
import type { TickRoom } from "../src/net/tick-driver.ts";
import { TICK_MS } from "../src/shared/constants.ts";
import { PADDLE_STEPS, bump, paddleStep, readInput, readStamp } from "../src/shared/input.ts";
import type { SlotInput } from "../src/shared/input.ts";
import { newMatch, paddleOf, simChecksum, stepSim } from "../src/shared/sim.ts";
import type { SimEvent, SimState, Slot } from "../src/shared/sim.ts";

const generator = (seed: number) => {
  let state = seed;

  return () => {
    state = (state * 48_271) % 2_147_483_647;

    return (state - 1) / 2_147_483_646;
  };
};

interface Scheduled {
  at: number;
  run: () => void;
  seq: number;
}

const createClock = () => {
  const queue: Scheduled[] = [];
  let now = 0;
  let seq = 0;

  const at = (time: number, run: () => void) => {
    const item = { at: Math.max(time, now), run, seq };
    seq += 1;
    let lo = 0;
    let hi = queue.length;

    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      const other = queue[mid];

      if (
        other !== undefined &&
        (other.at < item.at || (other.at === item.at && other.seq < item.seq))
      ) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }

    queue.splice(lo, 0, item);
  };

  const runUntil = (end: number) => {
    let [next] = queue;

    while (next !== undefined && next.at <= end) {
      queue.shift();
      now = next.at;
      next.run();
      [next] = queue;
    }

    now = end;
  };

  return { at, now: () => now, runUntil };
};

type Clock = ReturnType<typeof createClock>;

const createLink = (clock: Clock, roll: () => number, deliver: (message: Wire) => void) => {
  let last = 0;
  let generation = 0;
  let extra = 0;

  return {
    cut: () => {
      generation += 1;
    },
    send: (message: Wire) => {
      const sent = generation;
      const arrival = Math.max(last, clock.now() + 50 + roll() * 25 + extra);
      last = arrival;
      clock.at(arrival, () => {
        if (sent === generation) {
          deliver(message);
        }
      });
    },
    spike: (ms: number) => {
      extra = ms;
    },
  };
};

interface TickWire {
  kind: "tick";
  changes: Record<string, JsonValue>;
  n: number;
}

interface SyncWire {
  kind: "sync";
  log: [number, Record<string, JsonValue>][];
  n: number;
}

interface InputWire {
  from: string;
  input: JsonValue;
  kind: "input";
  n: number | undefined;
}

type Wire = TickWire | SyncWire | InputWire;

const createServer = (clock: Clock) => {
  let n = 0;
  const held = new Map<string, JsonValue>();
  const pending = new Map<number, Map<string, JsonValue | null>>();
  const log: [number, Record<string, JsonValue>][] = [];
  const stream = new Map<number, Map<string, JsonValue>>();
  const downlinks = new Map<string, (message: Wire) => void>();

  const schedule = (id: string, input: JsonValue | null, at?: number) => {
    const next = n + 1;
    const tick = at === undefined ? next : Math.min(Math.max(at, next), n + MAX_INPUT_LEAD_TICKS);
    const changes = pending.get(tick) ?? new Map<string, JsonValue | null>();
    pending.set(tick, changes);
    changes.set(id, input);
  };

  const runTicks = () => {
    const due = Math.floor(clock.now() / TICK_MS);

    while (n < due) {
      n += 1;
      const changes: Record<string, JsonValue> = {};

      for (const [id, input] of pending.get(n) ?? []) {
        if (input === null) {
          held.delete(id);
        } else {
          held.set(id, input);
        }

        changes[id] = input;
      }

      pending.delete(n);

      if (Object.keys(changes).length > 0) {
        log.push([n, changes]);
      }

      stream.set(n, new Map(held));

      for (const send of downlinks.values()) {
        send({ changes, kind: "tick", n });
      }
    }

    clock.at(clock.now() + TICK_MS / 2, runTicks);
  };

  clock.at(0, runTicks);

  return {
    admit: (id: string, send: (message: Wire) => void) => {
      downlinks.set(id, send);
      send({ kind: "sync", log: [...log], n });
    },
    drop: (id: string) => {
      downlinks.delete(id);

      for (const changes of pending.values()) {
        changes.delete(id);
      }

      schedule(id, null);
    },
    receive: (message: InputWire) => {
      schedule(message.from, message.input, message.n);
    },
    stream,
  };
};

type Server = ReturnType<typeof createServer>;

interface ClientOptions {
  clockError: number;
  fps: number;
  id: string;
}

const applyChanges = (held: Map<string, JsonValue>, changes: Record<string, JsonValue>) => {
  for (const [id, input] of Object.entries(changes)) {
    if (input === null) {
      held.delete(id);
    } else {
      held.set(id, input);
    }
  }
};

const createClient = (clock: Clock, server: Server, roll: () => number, opts: ClientOptions) => {
  let n = -1;
  const held = new Map<string, JsonValue>();
  let log: [number, Record<string, JsonValue>][] = [];
  let heldInput: JsonValue | null = null;
  let queued: InputWire[] = [];
  let driver: TickDriver | null = null;
  const confirmed = new Map<number, number>();
  const rivalDrawn: { at: number; newest: number; x: number }[] = [];
  const steered = new Map<number, number>();
  let connected = true;

  const record = () => {
    if (driver === null) {
      return;
    }

    const { engine } = driver;

    for (let t = engine.confirmedTick; !confirmed.has(t); t -= 1) {
      const state = engine.stateAt(t);

      if (state === undefined) {
        break;
      }

      confirmed.set(t, simChecksum(state));
    }
  };

  const applyTick = (tick: number, changes: Record<string, JsonValue>) => {
    if (tick <= n) {
      return;
    }

    applyChanges(held, changes);
    n = tick;

    if (Object.keys(changes).length > 0) {
      log.push([tick, changes]);
    }

    driver?.onTick(tick, Object.fromEntries(held), clock.now());
    record();
  };

  const uplink = createLink(clock, roll, (message) => {
    if (message.kind === "input") {
      server.receive(message);
    }
  });

  const deliver = (message: Wire) => {
    if (message.kind === "tick") {
      applyTick(message.n, message.changes);
    } else if (message.kind === "sync") {
      const missed = new Map(message.log);

      if (n < 0) {
        log = [...message.log];

        for (const [, changes] of message.log) {
          applyChanges(held, changes);
        }

        ({ n } = message);
      } else {
        for (let tick = n + 1; tick <= message.n; tick += 1) {
          applyTick(tick, missed.get(tick) ?? {});
        }
      }

      if (heldInput !== null) {
        uplink.send({ from: opts.id, input: heldInput, kind: "input", n: undefined });
      }
    }
  };

  let downlink = createLink(clock, roll, deliver);

  const room: TickRoom = {
    clockSynced: true,
    rtt: 110,
    sendInput: (input, at) => {
      heldInput = input;
      const stamp = readStamp(input);
      const sent = readInput(input);

      if (stamp !== null && sent !== null) {
        steered.set(stamp.at, sent.x / PADDLE_STEPS);
      }

      const message: InputWire = { from: opts.id, input, kind: "input", n: at };

      if (connected) {
        uplink.send(message);
      } else {
        queued.push(message);
      }
    },
    serverNow: () => clock.now() + opts.clockError,
    get tickClock() {
      return n < 0 ? null : { epoch: 0, ms: TICK_MS, n };
    },
    tickInputs: (at) => {
      const tick = at ?? n;

      if (tick < 0 || tick > n) {
        return null;
      }

      const state = new Map<string, JsonValue>();

      for (const [logged, changes] of log) {
        if (logged > tick) {
          break;
        }

        applyChanges(state, changes);
      }

      return Object.fromEntries(state);
    },
  };

  server.admit(opts.id, downlink.send);

  return {
    confirmed,
    get driver() {
      return driver;
    },
    drop: () => {
      connected = false;
      downlink.cut();
      uplink.cut();
      server.drop(opts.id);
    },
    play: (pilot: (view: SimState, now: number) => SlotInput) => {
      let horizon = 0;

      const frame = () => {
        if (driver !== null) {
          const view = driver.engine.stateAt(Math.floor(horizon)) ?? driver.engine.confirmed;
          horizon = driver.frame(pilot(view, clock.now()));
          const x = driver.rival.sample(clock.now());

          if (x !== undefined) {
            const at = driver.rivalTick(clock.now());
            rivalDrawn.push({ at, newest: driver.engine.confirmedTick, x });
          }
        }

        clock.at(clock.now() + 1000 / opts.fps + (roll() - 0.5) * 2, frame);
      };

      clock.at(clock.now(), frame);
    },
    reconnect: () => {
      clock.at(clock.now() + 60, () => {
        connected = true;
        downlink = createLink(clock, roll, deliver);
        server.admit(opts.id, downlink.send);

        for (const message of queued) {
          uplink.send(message);
        }

        queued = [];
      });
    },
    rivalDrawn,
    steered,
    seat: (match: MatchRecord, slot: Slot) => {
      driver = new TickDriver(room, match, slot);
      record();
    },
    spikeUplink: (ms: number) => {
      uplink.spike(ms);
    },
  };
};

const pilotFor = (slot: Slot, roll: () => number) => {
  let aim = 0;
  let c = 0;
  let k = 0;
  let lazyUntil = 0;
  let park = 0;

  return (view: SimState, now: number) => {
    const paddle = paddleOf(view, slot);

    if (roll() < 0.01) {
      aim = (roll() * 2 - 1) * 0.6;
    }

    if (roll() < 0.001) {
      lazyUntil = now + 2000;
      park = roll() < 0.5 ? -4 : 4;
    }

    if (view.phase !== "rally" && roll() < 0.01) {
      c = bump(c);
    }

    if (view.phase === "rally" && paddle.charge.kind === "ready" && roll() < 0.05) {
      c = bump(c);
    }

    if (paddle.charge.kind === "armed" && roll() < 0.003) {
      k = bump(k);
    }

    const target = now < lazyUntil ? park : view.ball.x + aim;

    return { c, k, x: paddleStep(target) };
  };
};

const MATCH: MatchRecord = {
  a: "A",
  b: "B",
  epoch: 0,
  id: 1,
  scoreA: 0,
  scoreB: 0,
  seed: 20_241,
  start: 30,
};

const reference = (server: Server, last: number) => {
  const state = newMatch({
    autoServe: true,
    scoreA: MATCH.scoreA,
    scoreB: MATCH.scoreB,
    seed: MATCH.seed,
    tick: MATCH.start - 1,
  });

  const sums = new Map<number, number>();
  const events: SimEvent[] = [];
  const absentB: number[] = [];
  const paddles = new Map<number, [number, number]>();

  for (let tick = MATCH.start; tick <= last; tick += 1) {
    const held = server.stream.get(tick) ?? new Map<string, JsonValue>();
    stepSim(state, readInput(held.get(MATCH.a)), readInput(held.get(MATCH.b)));
    sums.set(tick, simChecksum(state));
    events.push(...state.events);
    paddles.set(tick, [state.a.x, state.b.x]);

    if (!state.b.human) {
      absentB.push(tick);
    }
  }

  return { absentB, events, paddles, sums };
};

type Client = ReturnType<typeof createClient>;

interface LateJoiner {
  b: Client | null;
}

const playMatch = (seed: number) => {
  const clock = createClock();
  const roll = generator(seed);
  const server = createServer(clock);
  const a = createClient(clock, server, roll, { clockError: 6, fps: 60, id: MATCH.a });
  a.seat(MATCH, 0);
  a.play(pilotFor(0, roll));
  const late: LateJoiner = { b: null };
  clock.at(1500, () => {
    late.b = createClient(clock, server, roll, { clockError: -7, fps: 144, id: MATCH.b });
  });
  clock.at(1700, () => {
    late.b?.seat(MATCH, 1);
    late.b?.play(pilotFor(1, roll));
  });
  clock.at(20_000, () => late.b?.drop());
  clock.at(22_000, () => late.b?.reconnect());
  let leadBefore = 0;
  let leadSpiked = 0;
  clock.at(35_000, () => {
    leadBefore = a.driver?.lead ?? 0;
    a.spikeUplink(120);
  });
  clock.at(36_500, () => {
    leadSpiked = a.driver?.lead ?? 0;
    a.spikeUplink(0);
  });
  clock.runUntil(60_000);
  const { b } = late;
  assert.ok(b !== null);
  const last = Math.min(a.driver?.engine.confirmedTick ?? 0, b.driver?.engine.confirmedTick ?? 0);

  return { a, b, last, leadBefore, leadSpiked, server };
};

const run = playMatch(7);

test("both clients hold the same confirmed state on every tick, and it is the lockstep result", (t) => {
  const { a, b, last, server } = run;
  const truth = reference(server, last);
  let compared = 0;

  for (let tick = MATCH.start; tick <= last; tick += 1) {
    const sumA = a.confirmed.get(tick);
    const sumB = b.confirmed.get(tick);
    const want = truth.sums.get(tick);
    assert.equal(sumA, want, `client A, tick ${tick}`);

    if (sumB !== undefined) {
      assert.equal(sumB, want, `client B, tick ${tick}`);
      compared += 1;
    }
  }

  assert.ok(compared > last - MATCH.start - 20, `compared ${compared} ticks`);
  t.diagnostic(`${last - MATCH.start + 1} ticks; ${compared} compared across both clients`);
  assert.equal(a.driver?.broken, false);
  assert.equal(b.driver?.broken, false);
});

test("the rival's paddle was mispredicted throughout, and rollback repaired every guess", (t) => {
  for (const client of [run.a, run.b]) {
    const stats = client.driver?.engine.stats;
    assert.ok(stats !== undefined);
    t.diagnostic(
      `mispredicted ${stats.mispredicted}, resimulated ${stats.resimulated}, deepest ${stats.deepest}, own late ${stats.ownLate}`,
    );
    assert.ok(stats.mispredicted > 500, `mispredicted ${stats.mispredicted}`);
    assert.ok(stats.resimulated > 2000, `resimulated ${stats.resimulated}`);
    assert.ok(stats.deepest >= 6, `deepest ${stats.deepest}`);
  }
});

const steeringOf = (client: Client) => {
  const ticks = [...client.steered.keys()].toSorted((p, q) => p - q);
  const track = new Map<number, number>();
  let x = 0;
  let i = 0;

  for (let tick = MATCH.start; tick <= (ticks.at(-1) ?? 0); tick += 1) {
    while ((ticks[i] ?? Number.POSITIVE_INFINITY) <= tick) {
      x = client.steered.get(ticks[i] ?? tick) ?? x;
      i += 1;
    }

    track.set(tick, x);
  }

  return track;
};

test("the rival's paddle is drawn where its owner steered it, a little behind the newest tick", (t) => {
  const absent = new Set(reference(run.server, run.last).absentB);

  for (const [client, rival] of [
    [run.a, run.b],
    [run.b, run.a],
  ] as const) {
    const steering = steeringOf(rival);
    let close = 0;
    const behind: number[] = [];

    for (const { at, newest, x } of client.rivalDrawn) {
      const tick = Math.floor(at);
      const now = steering.get(tick);
      const before = steering.get(tick - 1);

      if (now === undefined || before === undefined || absent.has(tick) || absent.has(tick - 1)) {
        continue;
      }

      if (Math.abs(x - (before + (now - before) * (at - tick))) < 0.05) {
        close += 1;
      }

      behind.push(newest + 1 - at);
    }

    behind.sort((p, q) => p - q);
    const medianMs = (behind[Math.floor(behind.length / 2)] ?? 0) * TICK_MS;
    t.diagnostic(
      `${close} of ${behind.length} frames on the steered path, drawn ${Math.round(medianMs)} ms behind the newest tick (median)`,
    );
    assert.ok(close > behind.length * 0.9, `${close} of ${behind.length} on the path`);
    assert.ok(medianMs > 0 && medianMs < 150, `median ${medianMs} ms behind`);
  }
});

test("inputs that land late are rolled back too, and the lead grows to cover the spike", (t) => {
  const driverA = run.a.driver;
  assert.ok(driverA !== null);
  assert.ok(driverA.engine.stats.ownLate > 0, `own late ${driverA.engine.stats.ownLate}`);
  assert.ok(run.leadSpiked > run.leadBefore + 40, `lead ${run.leadBefore} → ${run.leadSpiked} ms`);
  t.diagnostic(`A's lead ${Math.round(run.leadBefore)} → ${Math.round(run.leadSpiked)} ms`);
});

test("a dropped player's paddle is the AI's until the stream carries them again", () => {
  const truth = reference(run.server, run.last);
  const dropTick = Math.floor(20_000 / TICK_MS);
  const backTick = Math.floor(22_500 / TICK_MS);
  const absent = truth.absentB.filter((tick) => tick > dropTick);
  assert.ok(absent.length > 60, `AI held B for ${absent.length} ticks`);
  assert.ok(
    absent.every((tick) => tick < backTick + 30),
    "B steers again after the blip",
  );
});

test("the match was played: returns from both paddles, angled shots, points", () => {
  const { events } = reference(run.server, run.last);
  const hits = events.filter((e) => e.kind === "hit");
  assert.ok(hits.some((e) => e.slot === 0) && hits.some((e) => e.slot === 1));
  assert.ok(hits.length > 15, `${hits.length} returns`);
  assert.ok(
    hits.some((e) => e.shot !== "flat"),
    "no angled shot",
  );
  assert.ok(events.filter((e) => e.kind === "point").length >= 3, "too few points");
});

test("a gap in the tick stream breaks the timeline instead of guessing past it", () => {
  const clock = createClock();
  const server = createServer(clock);
  const client = createClient(clock, server, generator(3), { clockError: 0, fps: 60, id: MATCH.a });
  clock.runUntil(700);
  client.seat(MATCH, 0);
  const { driver } = client;
  assert.ok(driver !== null);
  const next = driver.engine.confirmedTick + 1;
  driver.onTick(next + 1, {});
  assert.equal(driver.broken, true);
});
