import assert from "node:assert/strict";
import { test } from "node:test";

import { RemoteClock, ServerClock, netStats, parseJson } from "@vibedgames/multiplayer";

import { SIM_DT } from "../src/data/config.ts";
import { restoreHostState } from "../src/net/host-state.ts";
import { isJsonObject } from "../src/net/json.ts";
import type { JsonValue } from "../src/net/json.ts";
import { GuestMirror, INTERP_DELAY_MS } from "../src/net/mirror.ts";
import { GuestInput } from "../src/net/guest-input.ts";
import { INPUT_KEEPALIVE_MS, INPUT_STARVED_MS, isTimed } from "../src/net/input.ts";
import type { TimedIntent } from "../src/net/input.ts";
import { HeroPredictor } from "../src/net/predict.ts";
import { parseIntent } from "../src/net/protocol.ts";
import type { Intent } from "../src/net/protocol.ts";
import { emptyGuestWorld, encodeWorld, sharedSnapAt, sharedSnapshot } from "../src/net/snapshot.ts";
import { TickEncoder, applyTick, parseTick } from "../src/net/stream.ts";
import { castAbility } from "../src/sim/abilities.ts";
import { dealDamage } from "../src/sim/combat.ts";
import type { Vec2 } from "../src/sim/math.ts";
import type { FxEvent, World } from "../src/sim/types.ts";
import {
  createWorld,
  dashHero,
  issueOrder,
  spawnCreepAt,
  spawnHero,
  step,
} from "../src/sim/world.ts";

test("only an empty room seeds a match, retaining the renderer's world and maps", () => {
  const world = emptyGuestWorld();
  const { units } = world;
  const seats = restoreHostState(world, null);
  assert.equal(world.units, units);
  assert.deepEqual(encodeWorld(world), encodeWorld(createWorld(1234)));
  assert.deepEqual(seats, { picks: {}, seats: {} });
});

test("promotion retains the accepted clock, RNG, combat state and stable human seats", () => {
  const host = createWorld(93);
  const hero = spawnHero(host, "duskblade", "dire", "remaining", false, 2);
  const departed = spawnHero(host, "ironvow", "radiant", "previous-host", false, 1);
  spawnHero(host, "emberhex", "dire", "bot-dire-0", true, 0);
  assert.ok(hero.hero && departed.hero);
  hero.hp = 137;
  hero.hero.gold = 923;
  hero.hero.upgrades.firepower = 2;
  hero.hero.kills = 3;
  hero.hero.abilities.Q.readyAt = 65_432;
  departed.alive = false;
  departed.hero.respawnAt = 80_000;
  host.now = 61_750;
  host.gameTime = 61.75;
  host.seq = 108;
  host.nextWaveAt = 90;
  host.waveCount = 3;
  host.campRespawnAt["held-camp"] = 145;
  const wire = structuredClone(encodeWorld(host));
  const guest = emptyGuestWorld();
  guest.fx.push({ t: "notify", text: "stale local effect", tone: "neutral" });
  const roster = restoreHostState(guest, wire);
  assert.deepEqual(encodeWorld(guest), wire);
  assert.deepEqual(roster, {
    picks: { "previous-host": "ironvow", remaining: "duskblade" },
    seats: {
      "previous-host": { slot: 1, team: "radiant" },
      remaining: { slot: 2, team: "dire" },
    },
  });
  assert.equal(guest.fx.length, 0);
});

test("an ended snapshot stays ended even when its final roster is empty", () => {
  const ended = createWorld(88);
  ended.phase = "ended";
  ended.winner = "dire";
  ended.gameTime = 1371;
  ended.units.clear();
  const guest = createWorld(1);
  const result = restoreHostState(guest, structuredClone(encodeWorld(ended)));
  assert.equal(guest.phase, "ended");
  assert.equal(guest.winner, "dire");
  assert.equal(guest.gameTime, 1371);
  assert.equal(guest.units.size, 0);
  assert.deepEqual(result, { picks: {}, seats: {} });
});

test("promotion resumes the same deterministic simulation instead of resetting it", () => {
  const host = createWorld(987);
  spawnHero(host, "ironvow", "radiant", "a", true, 0);
  spawnHero(host, "emberhex", "dire", "b", true, 0);

  for (let i = 0; i < 180; i += 1) {
    step(host, 1 / 30);
  }

  const promoted = emptyGuestWorld();
  restoreHostState(promoted, structuredClone(encodeWorld(host)));
  host.fx.length = 0;

  for (let i = 0; i < 180; i += 1) {
    step(host, 1 / 30);
    step(promoted, 1 / 30);
  }

  assert.deepEqual(encodeWorld(promoted), encodeWorld(host));
  assert.deepEqual(promoted.fx, host.fx);
});

test("a newer reconnect snapshot replaces stale local progress without changing its roster", () => {
  const stale = createWorld(7);
  spawnHero(stale, "ironvow", "radiant", "returning", false, 0);
  const current = createWorld(91);
  const hero = spawnHero(current, "brewkeeper", "dire", "returning", false, 2);
  assert.ok(hero.hero);
  hero.hero.gold = 712;
  current.gameTime = 300;
  current.now = 300_000;
  const snap = structuredClone(encodeWorld(current));
  restoreHostState(stale, snap);
  assert.deepEqual(encodeWorld(stale), snap);
  const roster = restoreHostState(stale, snap);
  assert.deepEqual(roster.seats.returning, { slot: 2, team: "dire" });
  assert.equal(roster.picks.returning, "brewkeeper");
  assert.equal(stale.units.get("h-returning")?.hero?.gold, 712);
});

test("host adoption owns its mutable state without rewriting the accepted snapshot", () => {
  const host = createWorld(34);
  spawnHero(host, "ironvow", "radiant", "a", true, 0);
  spawnHero(host, "emberhex", "dire", "b", true, 0);
  const accepted = structuredClone(encodeWorld(host));
  const before = structuredClone(accepted);
  const promoted = emptyGuestWorld();
  restoreHostState(promoted, accepted);

  for (let i = 0; i < 180; i += 1) {
    step(promoted, 1 / 30);
  }

  assert.deepEqual(accepted, before);
  assert.notDeepEqual(encodeWorld(promoted), before);
  restoreHostState(promoted, accepted);
  assert.deepEqual(encodeWorld(promoted), before);
});

const STEP_MS = SIM_DT * 1000;
const FRAME_MS = 1000 / 60;
const SERVER_EPOCH_MS = 1_790_000_000_000;
const DEAD_ZONE_PX = 16;

const noise = (i: number) => {
  const s = Math.sin(i * 12.9898) * 43_758.5453;

  return s - Math.floor(s);
};

const wire = (v: JsonValue) => parseJson(JSON.stringify(v));

const readServerClock = (lopsidedMs: number) => {
  const clock = new ServerClock();
  const back = 40;
  const out = back + lopsidedMs;
  clock.sample(0, SERVER_EPOCH_MS + out, out + back);

  return clock;
};

interface Link {
  send: (now: number, payload: JsonValue) => void;
  receive: (now: number) => JsonValue[];
  stall: (until: number) => void;
}

const link = (latencyMs: number, jitterMs: number) => {
  const queue: { at: number; payload: JsonValue }[] = [];
  let sent = 0;
  let lastAt = 0;
  let stalledUntil = 0;

  return {
    receive: (now: number) => {
      const out: JsonValue[] = [];
      let [next] = queue;

      if (now < stalledUntil) {
        return out;
      }

      while (next && next.at <= now) {
        out.push(next.payload);
        queue.shift();
        [next] = queue;
      }

      return out;
    },
    send: (
      now: number,
      payload: string | number | boolean | JsonValue[] | { [key: string]: JsonValue } | null,
    ) => {
      sent += 1;
      lastAt = Math.max(lastAt, now + latencyMs + noise(sent) * jitterMs);
      queue.push({ at: lastAt, payload: wire(payload) });
    },
    stall: (until: number) => {
      stalledUntil = until;
    },
  };
};

interface StreamHost {
  readonly world: World;
  readonly guests: Link[];
  readonly inputs: Map<string, GuestInput>;
  receive: (heroId: string, intent: TimedIntent) => void;
  readonly stamps: number[];
  keyframe: (now: number) => void;
  frame: (now: number) => void;
}

const streamHost = (world: World, clock: ServerClock) => {
  const encoder = new TickEncoder();
  const guests: Link[] = [];
  const inputs = new Map<string, GuestInput>();
  const stamps: number[] = [];
  let acc = 0;
  let hostTick = 0;

  return {
    frame: (now: number) => {
      acc += FRAME_MS;
      const stampNow = clock.now(now);

      while (acc >= STEP_MS) {
        acc -= STEP_MS;
        hostTick += 1;

        for (const [heroId, input] of inputs) {
          input.step(hostTick, world, world.units.get(heroId) ?? null, (u, p) => {
            if (p.kind === "order") {
              issueOrder(world, u, p.order);
            } else if (p.kind === "dash") {
              dashHero(world, u, p.dx, p.dy);
            } else if (p.kind === "pose") {
              u.x = p.x;
              u.y = p.y;
            }
          });
        }

        step(world, SIM_DT);

        const rows = [...inputs].flatMap<[string, number, number]>(([id, { buffer }]) =>
          buffer.ack > 0 ? [[id, buffer.ack, Math.round(world.now - buffer.ackAt)]] : [],
        );

        const t = Math.round(stampNow - acc);
        stamps.push(t);
        const tick = encoder.encode(world, t, world.fx.splice(0), rows);

        for (const guest of guests) {
          guest.send(now, { tick });
        }
      }
    },
    guests,
    inputs,
    keyframe: (now: number) => {
      const snapAt = Math.round(clock.now(now));
      encoder.reset(world);

      for (const guest of guests) {
        guest.send(now, { snap: encodeWorld(world), snapAt });
      }
    },
    receive: (heroId: string, intent: TimedIntent) => {
      let input = inputs.get(heroId);

      if (!input) {
        input = new GuestInput();
        inputs.set(heroId, input);
      }

      input.buffer.push(intent, hostTick + 1);
    },
    stamps,
    world,
  };
};

interface StreamGuest {
  readonly heroId: string;
  readonly view: World;
  readonly mirror: GuestMirror;
  readonly clock: RemoteClock;
  readonly predictor: HeroPredictor;
  readonly down: Link;
  frame: (now: number) => void;
  drawn: (id?: string) => Vec2;
}

const streamGuest = (heroId: string, down: Link) => {
  const view = emptyGuestWorld();
  const clock = new RemoteClock();
  const mirror = new GuestMirror(view, clock);
  const predictor = new HeroPredictor();

  const take = (payload: JsonValue, now: number) => {
    assert.ok(isJsonObject(payload), "a message");

    if (payload.tick === undefined) {
      const snap = sharedSnapshot(payload);
      const at = sharedSnapAt(payload);
      assert.ok(snap && at !== null, "a keyframe");

      if (mirror.keyframe(snap, at, true)) {
        predictor.reset();
      }

      return;
    }

    const tick = parseTick(payload.tick);
    assert.ok(tick, "tick parses");
    mirror.tick(tick, now);
    const me = mirror.latest?.units.get(heroId);
    const ack = tick.k?.find(([id]) => id === heroId);

    if (me) {
      predictor.reconcile(me, ack ? [ack[1], ack[2]] : null);
    }
  };

  return {
    clock,
    down,
    drawn: (id = heroId) => {
      const u = view.units.get(id);
      assert.ok(u, `${id} drawn`);

      return { x: u.x, y: u.y };
    },
    frame: (now: number) => {
      for (const payload of down.receive(now)) {
        take(payload, now);
      }

      mirror.frame(now, heroId);
      const { latest } = mirror;
      const silent = mirror.lastTickAt > 0 && now - mirror.lastTickAt > INPUT_STARVED_MS;
      predictor.frame(latest?.units.get(heroId), latest, now, silent);
      predictor.draw(view);
    },
    heroId,
    mirror,
    predictor,
    view,
  };
};

class Session {
  readonly host: World;
  readonly heroId: string;
  readonly guest: StreamGuest;
  now = 0;
  private sentAt = 0;
  private readonly streamer: StreamHost;
  private readonly up: Link;

  constructor(host: World, heroId: string, latencyMs: number, jitterMs: number) {
    this.host = host;
    this.heroId = heroId;
    this.up = link(latencyMs, jitterMs);
    this.guest = streamGuest(heroId, link(latencyMs, jitterMs));
    this.streamer = streamHost(host, readServerClock(-10));
    this.streamer.guests.push(this.guest.down);
    this.streamer.keyframe(this.now);
  }

  get mirror() {
    return this.guest.mirror;
  }

  get predictor() {
    return this.guest.predictor;
  }

  press(intent: Intent) {
    const stamp = this.predictor.input(intent);
    this.sentAt = this.now;
    this.up.send(this.now, { ...intent, ...stamp });
  }

  frame() {
    this.now += FRAME_MS;

    if (this.predictor.walking && this.now - this.sentAt >= INPUT_KEEPALIVE_MS) {
      this.press({ kind: "keep" });
    }

    for (const payload of this.up.receive(this.now)) {
      this.apply(payload);
    }

    this.streamer.frame(this.now);
    this.guest.frame(this.now);
  }

  frames(n: number) {
    for (let i = 0; i < n; i += 1) {
      this.frame();
    }
  }

  drawn(id = this.heroId) {
    return this.guest.drawn(id);
  }

  outage(ms: number) {
    this.up.stall(this.now + ms);
    this.guest.down.stall(this.now + ms);
  }

  hostUnit(id = this.heroId) {
    const u = this.host.units.get(id);
    assert.ok(u, `${id} on the host`);

    return u;
  }

  private apply(payload: JsonValue) {
    const intent = parseIntent(payload);

    if (intent && isTimed(intent)) {
      this.streamer.receive(this.heroId, intent);
    }
  }
}

const soloSession = (latencyMs: number, jitterMs: number) => {
  const host = createWorld(4242);
  const hero = spawnHero(host, "ironvow", "radiant", "guest", false, 2);
  const session = new Session(host, hero.id, latencyMs, jitterMs);
  session.frames(30);

  return session;
};

const RUN_EAST: Intent = { kind: "order", order: { dx: 1, dy: 0, type: "moveDir" } };
const STOP: Intent = { kind: "order", order: { type: "hold" } };

test("a guest's own hero moves within a step of its input, a round trip before the host's", () => {
  const s = soloSession(60, 30);
  const before = s.drawn();
  const hostBefore = s.hostUnit().x;
  s.press(RUN_EAST);
  let frames = 0;

  while (s.drawn().x === before.x && frames < 10) {
    s.frame();
    frames += 1;
  }

  assert.ok(frames * FRAME_MS <= STEP_MS + FRAME_MS, `moving after ${frames} frames`);
  assert.equal(s.hostUnit().x, hostBefore, "the host has not even heard of it yet");
  const from = s.drawn();
  s.frame();
  const speed = s.hostUnit().moveSpeedBase;
  assert.ok(
    Math.abs(s.drawn().x - from.x - speed * (FRAME_MS / 1000)) < 0.5,
    `then a frame's worth a frame (${s.drawn().x - from.x})`,
  );
});

test("running straight through latency and jitter, the guest's hero stays inside the dead zone", () => {
  const s = soloSession(60, 40);
  const start = s.drawn();
  s.press(RUN_EAST);
  let worst = 0;

  for (let i = 0; i < 150; i += 1) {
    s.frame();
    const { x, y } = s.predictor.correction;
    worst = Math.max(worst, Math.hypot(x, y));
  }

  assert.equal(worst, 0, "the host's copy always lay on the predicted path: no correction");
  assert.ok(s.drawn().x - start.x > 600, `it really ran (${s.drawn().x - start.x} px)`);
  s.press(STOP);
  s.frames(60);
  const host = s.hostUnit();
  const end = s.drawn();
  assert.ok(
    Math.hypot(host.x - end.x, host.y - end.y) <= DEAD_ZONE_PX,
    `stopped where the host stopped (${Math.hypot(host.x - end.x, host.y - end.y)} px)`,
  );
});

test("through a 3 s outage both copies stop walking, and the guest comes back by a small correction", () => {
  const s = soloSession(60, 30);
  s.press(RUN_EAST);
  s.frames(60);
  const speed = s.hostUnit().moveSpeedBase;
  const hostAt = s.hostUnit().x;
  s.outage(3000);
  s.frames(Math.round(3000 / FRAME_MS) - 1);
  const hostWalked = s.hostUnit().x - hostAt;
  assert.ok(
    hostWalked < speed * ((INPUT_STARVED_MS + 300) / 1000),
    `the host stopped the hero it heard nothing from (${hostWalked} px)`,
  );
  const stood = s.drawn();
  s.frames(20);
  assert.ok(stood.x - s.drawn().x < 1, "the guest stood too");
  let prev = s.drawn();
  let worst = 0;

  for (let i = 0; i < 120; i += 1) {
    s.frame();
    const at = s.drawn();
    worst = Math.max(worst, Math.hypot(at.x - prev.x, at.y - prev.y) - speed * (FRAME_MS / 1000));
    prev = at;
  }

  assert.ok(worst < 12, `no snap on the way back (${worst} px over a frame's walk)`);
  s.press(STOP);
  s.frames(60);
  const host = s.hostUnit();
  const end = s.drawn();
  const apart = Math.hypot(host.x - end.x, host.y - end.y);
  assert.ok(apart <= DEAD_ZONE_PX, `and the two stop together again (${apart} px)`);
});

test("a dash is predicted the frame it is pressed and lands where the host's does", () => {
  const s = soloSession(60, 30);
  const before = s.drawn();
  s.press({ dx: 1, dy: 0, kind: "dash" });
  s.frames(Math.ceil(STEP_MS / FRAME_MS) + 1);
  assert.ok(s.drawn().x - before.x > 15, "dashing within a step of the press");
  s.frames(40);
  const host = s.hostUnit();
  const end = s.drawn();
  assert.ok(end.x - before.x > 150, `dashed (${end.x - before.x} px)`);
  assert.ok(
    Math.hypot(host.x - end.x, host.y - end.y) <= DEAD_ZONE_PX,
    `same landing as the host (${Math.hypot(host.x - end.x, host.y - end.y)} px)`,
  );
});

test("a respawn snaps the guest's hero to the fountain, no glide from where it fell", () => {
  const s = soloSession(60, 30);
  s.press(RUN_EAST);
  s.frames(60);
  const hero = s.hostUnit();
  dealDamage(s.host, null, hero, 1e9, "pure", {});
  assert.equal(hero.alive, false);
  let fell: Vec2 | null = null;
  let respawned = false;

  for (let i = 0; i < 60 * 15 && !respawned; i += 1) {
    s.frame();
    const alive = s.mirror.latest?.units.get(s.heroId)?.alive;

    if (alive === false) {
      fell ??= s.drawn();
    }

    respawned = fell !== null && alive === true;
  }

  assert.ok(fell && respawned, "death and respawn both streamed");
  const host = s.mirror.latest?.units.get(s.heroId);
  assert.ok(host);
  const drawn = s.drawn();
  assert.ok(Math.hypot(drawn.x - fell.x, drawn.y - fell.y) > 200, "moved away from the death spot");
  assert.ok(
    Math.hypot(drawn.x - host.x, drawn.y - host.y) < 0.5,
    `on the host's spawn point the first frame (${drawn.x - host.x}, ${drawn.y - host.y})`,
  );
});

test("remote bodies move steadily however unevenly their ticks arrive", () => {
  const host = createWorld(4243);
  const guest = spawnHero(host, "ironvow", "radiant", "guest", false, 2);
  const other = spawnHero(host, "duskblade", "radiant", "other", false, 4);
  issueOrder(host, other, { dx: 1, dy: 0, type: "moveDir" });
  const s = new Session(host, guest.id, 60, 45);
  s.frames(40);
  const speed = other.moveSpeedBase * (FRAME_MS / 1000);
  let prev = s.drawn(other.id).x;

  for (let i = 0; i < 90; i += 1) {
    s.frame();
    const { x } = s.drawn(other.id);
    assert.ok(Math.abs(x - prev - speed) < speed * 0.2, `frame step ${x - prev} vs ${speed}`);
    prev = x;
  }
});

const replayLag = (jitterMs: number) => {
  const host = createWorld(4249);
  const guest = spawnHero(host, "stormcaller", "radiant", "guest", false, 2);
  const runner = spawnHero(host, "duskblade", "radiant", "runner", false, 4);
  issueOrder(host, runner, { dx: 1, dy: 0, type: "moveDir" });
  const s = new Session(host, guest.id, 60, jitterMs);
  s.frames(60);
  let behind = 0;
  let apart = 0;
  const FRAMES = 90;

  for (let i = 0; i < FRAMES; i += 1) {
    s.frame();
    const view = (host.gameTime - s.guest.view.gameTime) * 1000;
    const body = ((runner.x - s.drawn(runner.id).x) / runner.moveSpeedBase) * 1000;
    behind += view;
    apart += Math.abs(body - view);
  }

  return { apart: apart / FRAMES, behind: behind / FRAMES };
};

test("a jittery route draws further back, and the ticks replay where the bodies are", () => {
  const calm = replayLag(10);
  const rough = replayLag(160);
  assert.ok(
    rough.behind > calm.behind + 40,
    `the late ticks are waited for (${rough.behind} ms behind vs ${calm.behind})`,
  );
  assert.ok(calm.apart < 5, `calm: the replay is ${calm.apart} ms off the bodies`);
  assert.ok(rough.apart < 5, `rough: the replay is ${rough.apart} ms off the bodies`);
});

test("a body the stream removes is drawn to its end, never past the stream", () => {
  const host = createWorld(4251);
  const guest = spawnHero(host, "ironvow", "radiant", "guest", false, 2);
  const archer = spawnHero(host, "stormcaller", "radiant", "archer", true, 4);

  for (const dy of [-40, 0, 40]) {
    spawnCreepAt(host, "dire", "top", "melee", archer.x + 260, archer.y + dy);
  }

  const s = new Session(host, guest.id, 60, 0);
  const before = netStats();
  let removed = 0;

  for (let i = 0; i < 60 * 8; i += 1) {
    const live = [...host.units.keys(), ...host.projectiles.keys()];
    s.frame();
    removed += live.filter((id) => !host.units.has(id) && !host.projectiles.has(id)).length;
  }

  const drawn = netStats();
  assert.ok(removed > 10, `arrows landed and creeps fell (${removed} removed)`);
  assert.ok(drawn.frames - before.frames > 1000, "the skirmish was drawn");
  assert.equal(drawn.starved - before.starved, 0, "no frame drawn past the newest update");
});

test("effects are never lost, however many ticks land in one frame", () => {
  const host = createWorld(4244);
  spawnHero(host, "ironvow", "radiant", "guest", false, 2);
  const view = emptyGuestWorld();
  const mirror = new GuestMirror(view, new RemoteClock());
  const encoder = new TickEncoder();
  mirror.keyframe(structuredClone(encodeWorld(host)), SERVER_EPOCH_MS, true);
  encoder.reset(host);
  const notes = ["first", "second", "third"];

  for (const [i, text] of notes.entries()) {
    step(host, SIM_DT);
    const fx: FxEvent[] = [{ t: "notify", text, tone: "neutral" }];
    const stamp = SERVER_EPOCH_MS + (i + 1) * STEP_MS;
    const tick = parseTick(wire(encoder.encode(host, stamp, fx, [])));
    assert.ok(tick);
    mirror.tick(tick, 150);
  }

  mirror.frame(10_000, "");
  assert.deepEqual(
    view.fx.map((fx) => (fx.t === "notify" ? fx.text : fx.t)),
    notes,
  );
});

test("the per-step stream is a small fraction of the world it replaces, and rebuilds it", () => {
  const host = createWorld(4245);

  for (const [i, id] of ["ironvow", "stormcaller", "emberhex"].entries()) {
    spawnHero(host, id, "radiant", `r${i}`, true, i);
  }

  for (const [i, id] of ["duskblade", "brewkeeper", "boomtinker"].entries()) {
    spawnHero(host, id, "dire", `d${i}`, true, i);
  }

  const replica = emptyGuestWorld();
  restoreHostState(replica, structuredClone(encodeWorld(host)));
  const encoder = new TickEncoder();
  encoder.reset(host);
  let tickBytes = 0;
  let ticks = 0;
  let fullBytes = 0;
  let fulls = 0;

  for (let i = 0; i < 30 * 150; i += 1) {
    step(host, SIM_DT);
    const json = JSON.stringify(encoder.encode(host, i * STEP_MS, host.fx.splice(0), []));
    tickBytes += json.length;
    ticks += 1;
    const tick = parseTick(parseJson(json));
    assert.ok(tick);
    applyTick(replica, tick, false);

    if (i % 30 === 0) {
      fullBytes += JSON.stringify(encodeWorld(host)).length;
      fulls += 1;
    }
  }

  const perTick = tickBytes / ticks;
  const perFull = fullBytes / fulls;
  assert.ok(perTick < 1500, `a tick averages ${Math.round(perTick)} bytes`);
  assert.ok(perTick * 15 < perFull, `vs ${Math.round(perFull)} bytes for the whole world`);

  for (const u of host.units.values()) {
    const copy = replica.units.get(u.id);
    assert.ok(copy, `${u.id} replicated`);
    assert.ok(Math.hypot(copy.x - u.x, copy.y - u.y) < 0.1, `${u.id} where the host has it`);
    assert.equal(copy.alive, u.alive);
    assert.ok(Math.abs(copy.hp - u.hp) < 0.1, `${u.id} hp`);
  }

  assert.deepEqual([...replica.projectiles.keys()], [...host.projectiles.keys()]);
  assert.equal(replica.rngState, host.rngState);
  assert.equal(replica.seq, host.seq);
});

test("a promoted guest carries on the host's match from its replica, not a stale keyframe", () => {
  const host = createWorld(4246);
  const me = spawnHero(host, "ironvow", "radiant", "guest", false, 2);
  spawnHero(host, "emberhex", "dire", "bot-dire-0", true, 0);
  spawnHero(host, "duskblade", "radiant", "bot-radiant-1", true, 1);
  const s = new Session(host, me.id, 60, 30);
  s.press(RUN_EAST);
  s.frames(60 * 20);
  const replica = s.mirror.resumable;
  assert.ok(replica, "a whole replica");
  const promoted = emptyGuestWorld();
  restoreHostState(promoted, encodeWorld(replica));
  assert.ok(Math.abs(promoted.gameTime - host.gameTime) < 0.2, "resumes at the host's moment");

  for (let i = 0; i < 90; i += 1) {
    step(host, SIM_DT);
    step(promoted, SIM_DT);
  }

  for (const u of host.units.values()) {
    if (u.kind !== "hero") {
      continue;
    }

    const copy = promoted.units.get(u.id);
    assert.ok(copy);
    assert.ok(
      Math.hypot(copy.x - u.x, copy.y - u.y) < 40,
      `${u.id} plays on as it would have (${Math.hypot(copy.x - u.x, copy.y - u.y)} px)`,
    );
  }
});

test("through a host migration the others play straight on: one clock, no reset, no jump", () => {
  const world = createWorld(4247);
  const runner = spawnHero(world, "ironvow", "radiant", "b", false, 2);
  const watcher = spawnHero(world, "duskblade", "radiant", "c", false, 4);
  issueOrder(world, runner, { dx: 1, dy: 0, type: "moveDir" });
  issueOrder(world, watcher, { dx: 1, dy: 0, type: "moveDir" });
  const bClock = readServerClock(18);
  const a = streamHost(world, readServerClock(-12));
  const b = streamGuest(runner.id, link(55, 30));
  const c = streamGuest(watcher.id, link(70, 30));
  a.guests.push(b.down, c.down);
  a.keyframe(0);
  const travel = runner.moveSpeedBase * (FRAME_MS / 1000);
  const LEAVES = 90;
  const ELECTED = LEAVES + 9;
  let host: StreamHost | null = a;
  let promoted: World | null = null;
  let guests = [b, c];
  let now = 0;
  let prev: Vec2 | null = null;
  let start: Vec2 | null = null;
  let viewTime = 0;
  let worstCorrection = 0;

  for (let f = 1; f <= ELECTED + 120; f += 1) {
    now += FRAME_MS;

    if (f === LEAVES) {
      host = null;
    }

    if (f === ELECTED) {
      const replica = b.mirror.resumable;
      assert.ok(replica, "B saw every one of A's steps");
      assert.equal(replica.gameTime, world.gameTime, "B's replica is A's last moment");
      promoted = emptyGuestWorld();
      restoreHostState(promoted, encodeWorld(replica));
      const held = b.predictor.order;
      const own = promoted.units.get(runner.id);
      assert.ok(held && own);
      issueOrder(promoted, own, held);
      host = streamHost(promoted, bClock);
      host.guests.push(c.down);
      host.keyframe(now);
      c.mirror.hostChanged();
      c.clock.relearn();
      guests = [c];
    }

    host?.frame(now);

    for (const guest of guests) {
      guest.frame(now);
    }

    if (f < 30) {
      continue;
    }

    const at = c.drawn(runner.id);
    start ??= at;

    if (prev) {
      const dx: number = at.x - prev.x;
      assert.ok(dx > -1.5 * travel && dx < 1.5 * travel, `f${f}: C drew the runner move ${dx} px`);
    }

    prev = at;
    assert.ok(c.view.gameTime > viewTime - STEP_MS / 1000 - 1e-9, `f${f}: C's clock went back`);
    viewTime = Math.max(viewTime, c.view.gameTime);
    const { x, y } = c.predictor.correction;
    worstCorrection = Math.max(worstCorrection, Math.hypot(x, y));
  }

  assert.ok(promoted && host && start && prev);
  const [resumedAt] = host.stamps;
  const leftAt = a.stamps.at(-1);
  assert.ok(
    resumedAt !== undefined &&
      resumedAt !== 0 &&
      leftAt !== undefined &&
      leftAt !== 0 &&
      resumedAt > leftAt,
    "B stamps on where A stopped",
  );
  assert.ok(prev.x - start.x > travel * 160, `C saw the runner run on (${prev.x - start.x} px)`);
  assert.ok(worstCorrection < DEAD_ZONE_PX, `C's own hero ran through it (${worstCorrection} px)`);

  for (let i = 0; i < 20; i += 1) {
    now += FRAME_MS;
    c.frame(now);
  }

  const replica = c.mirror.resumable;
  assert.ok(replica, "C's replica is whole again");
  assert.equal(replica.gameTime, promoted.gameTime);

  for (const u of promoted.units.values()) {
    const copy = replica.units.get(u.id);
    assert.ok(copy, `${u.id} replicated`);
    assert.ok(Math.hypot(copy.x - u.x, copy.y - u.y) < 0.1, `${u.id} where B has it`);
  }
});

test("a new host's slower route is eased onto: the view keeps its delay in hand", () => {
  const world = createWorld(4248);
  const watcher = spawnHero(world, "duskblade", "radiant", "c", false, 4);
  const c = streamGuest(watcher.id, link(30, 20));
  const fromA = link(20, 10);
  const fromB = link(100, 10);
  const a = streamHost(world, readServerClock(-12));
  a.guests.push(fromA);
  a.keyframe(0);
  const LEAVES = 120;
  const ELECTED = LEAVES + 9;
  let host: StreamHost | null = a;
  let now = 0;
  const inHand: number[] = [];

  for (let f = 1; f <= ELECTED + 165; f += 1) {
    now += FRAME_MS;

    if (f === LEAVES) {
      host = null;
    }

    if (f === ELECTED) {
      host = streamHost(world, readServerClock(18));
      host.guests.push(fromB);
      host.keyframe(now);
      c.mirror.hostChanged();
      c.clock.relearn();
    }

    host?.frame(now);

    for (const up of [fromA, fromB]) {
      for (const payload of up.receive(now)) {
        c.down.send(now, payload);
      }
    }

    c.frame(now);
    const newest = c.mirror.latest;
    inHand[f] = newest ? (newest.gameTime - c.view.gameTime) * 1000 : Number.NaN;
  }

  const mean = (from: number, to: number) =>
    inHand.slice(from, to).reduce((sum, ms) => sum + ms, 0) / (to - from);

  const onA = mean(LEAVES - 90, LEAVES);
  const onB = mean(ELECTED + 75, ELECTED + 165);
  assert.ok(onA > INTERP_DELAY_MS / 2, `the view trails A's ticks by ${onA} ms`);
  assert.ok(Math.abs(onB - onA) < 10, `it trails B's by ${onB} ms, A's by ${onA} ms`);
});

test("a guest back from a drop by a slower route keeps its delay in hand", () => {
  const world = createWorld(4253);
  const watcher = spawnHero(world, "duskblade", "radiant", "c", false, 4);
  const fast = link(30, 20);
  const slow = link(110, 20);
  let route = fast;

  const down: Link = {
    receive: (now) => route.receive(now),
    send: (now, payload) => {
      route.send(now, payload);
    },
    stall: (until) => {
      route.stall(until);
    },
  };

  const c = streamGuest(watcher.id, down);
  const a = streamHost(world, readServerClock(-12));
  a.guests.push(down);
  a.keyframe(0);
  const DROPS = 180;
  const BACK = DROPS + 30;
  let now = 0;
  const inHand: number[] = [];

  for (let f = 1; f <= BACK + 480; f += 1) {
    now += FRAME_MS;

    if (f === DROPS) {
      a.guests.length = 0;
      c.mirror.reset();
      c.clock.relearn();
      route = slow;
    }

    if (f === BACK) {
      a.guests.push(down);
      a.keyframe(now);
    }

    a.frame(now);
    c.frame(now);
    const newest = c.mirror.latest;
    inHand[f] = newest ? (newest.gameTime - c.view.gameTime) * 1000 : Number.NaN;
  }

  const mean = (from: number, to: number) =>
    inHand.slice(from, to).reduce((sum, ms) => sum + ms, 0) / (to - from);

  const before = mean(DROPS - 90, DROPS);
  assert.ok(before > INTERP_DELAY_MS / 2, `the view trails the fast route by ${before} ms`);

  for (let f = BACK + 60; f < BACK + 480; f += 30) {
    const after = mean(f, f + 30);
    assert.ok(
      Math.abs(after - before) < 15,
      `${(f - BACK) / 60} s back: trails by ${after} ms, ${before} before the drop`,
    );
  }
});

test("a blink jumps on the host's timeline: no glide across, never early", () => {
  const world = createWorld(4260);
  const watcher = spawnHero(world, "ironvow", "radiant", "c", false, 4);
  const runner = spawnHero(world, "duskblade", "radiant", "r", false, 3);
  assert.ok(runner.hero);
  runner.hero.abilities.Q.rank = 1;
  const c = streamGuest(watcher.id, link(60, 20));
  const a = streamHost(world, readServerClock(-12));
  a.guests.push(c.down);
  a.keyframe(0);
  const BLINK = 90;
  const from = { x: runner.x, y: runner.y };
  let to = from;
  let landedAt = Number.NaN;
  let now = 0;

  for (let f = 1; f <= BLINK + 60; f += 1) {
    now += FRAME_MS;

    if (f === BLINK) {
      assert.ok(castAbility(world, runner, { key: "Q", point: { x: from.x + 300, y: from.y } }));
      to = { x: runner.x, y: runner.y };
    }

    a.frame(now);
    c.frame(now);

    if (f < BLINK) {
      continue;
    }

    const drawn = c.drawn(runner.id);

    const off = Math.min(
      Math.hypot(drawn.x - from.x, drawn.y - from.y),
      Math.hypot(drawn.x - to.x, drawn.y - to.y),
    );

    assert.ok(off < 1, `frame ${f}: drawn ${off.toFixed(1)} px off both ends of the blink`);

    if (Number.isNaN(landedAt) && Math.hypot(drawn.x - to.x, drawn.y - to.y) < 1) {
      landedAt = now;
    }
  }

  assert.ok(Math.hypot(to.x - from.x, to.y - from.y) > 100, "the blink went somewhere");
  assert.ok(
    landedAt - (now - 60 * FRAME_MS) >= INTERP_DELAY_MS,
    `drawn landing ${landedAt - (now - 60 * FRAME_MS)} ms after the cast`,
  );
});
