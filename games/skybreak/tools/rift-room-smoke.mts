import assert from "node:assert/strict";
import { test } from "node:test";
import { setInterval } from "node:timers/promises";

import { MultiplayerClient } from "@vibedgames/multiplayer";

import { DUEL_UNAVAILABLE, duelsDisabled, RiftRoom } from "../src/rift/room.ts";

const online = { skip: process.env.SKYBREAK_ONLINE !== "1" };
const choice = { fighter: "kira", stage: 3 };

const until = async (rooms: RiftRoom[], ready: () => boolean) => {
  const deadline = performance.now() + 10_000;

  for await (const active of setInterval(8, rooms)) {
    for (const room of active) {
      room.poll();
    }

    if (ready()) {
      return;
    }

    const status = active.map((room) => room.message || room.status).join(", ");
    assert.ok(performance.now() < deadline, `Timed out waiting for ${String(ready)} (${status})`);
  }
};

test("playtest and offline sessions block both lobby requests and direct rooms", async (t) => {
  t.after(() => {
    Reflect.deleteProperty(globalThis, "location");
  });

  const lookup = Promise.resolve(Response.json({ room: "skybreak-rift-v1-12345678" }));
  const fetch = t.mock.method(globalThis, "fetch", async () => await lookup);
  const { signal } = new AbortController();
  const attempts: Promise<void>[] = [];

  for (const search of ["?test=1", "?test=1&offline=0", "?offline", "?offline=1"]) {
    Object.defineProperty(globalThis, "location", { configurable: true, value: { search } });
    assert.equal(duelsDisabled(), true);

    for (const kind of ["quick", "create", "join"] as const) {
      attempts.push(
        assert.rejects(RiftRoom.open({ ...choice, kind, code: "ABC123" }, signal), /disabled/u),
      );
    }
  }

  await Promise.all(attempts);
  assert.equal(fetch.mock.callCount(), 0);
});

test("a lobby outage signals a bot match", async (t) => {
  const lookup = Promise.resolve(new Response(null, { status: 503 }));
  t.mock.method(globalThis, "fetch", async () => await lookup);
  await assert.rejects(
    RiftRoom.open({ ...choice, kind: "quick" }, new AbortController().signal),
    (error) => error === DUEL_UNAVAILABLE,
  );
});

test("Rift rejects invalid codes, fighters and stages before dialing", async () => {
  const { signal } = new AbortController();

  const join = async (code: string) =>
    await RiftRoom.open({ ...choice, code, kind: "join" }, signal);

  await assert.rejects(join("ABC"), /six/u);
  await assert.rejects(join("ZYX!23"), /six/u);
  await assert.rejects(join("ZYX1234"), /six/u);

  const create = async (fighter: string, stage: number) =>
    await RiftRoom.open({ fighter, kind: "create", stage }, signal);

  await assert.rejects(create("missing", 2), /fighter/u);
  await assert.rejects(create("bolt", 1), /stage/u);
  await assert.rejects(create("bolt", 5.5), /stage/u);
  await assert.rejects(create("bolt", 10), /stage/u);
});

test("cancelling a pending lobby search never opens a socket", async (t) => {
  const lookup = Promise.withResolvers<Response>();
  t.mock.method(globalThis, "fetch", async () => await lookup.promise);
  const controller = new AbortController();
  const search = RiftRoom.open({ ...choice, kind: "quick" }, controller.signal);
  controller.abort();
  await assert.rejects(search, { name: "AbortError" });
  lookup.resolve(Response.json({ room: "skybreak-rift-v1-12345678" }));
  await assert.rejects(RiftRoom.open({ ...choice, kind: "create" }, controller.signal), {
    name: "AbortError",
  });
});

test("quick match rejects a private room returned by the lobby", async (t) => {
  const lookup = Promise.resolve(Response.json({ room: "skybreak-rift-v1-private-123456" }));
  t.mock.method(globalThis, "fetch", async () => await lookup);

  await assert.rejects(
    RiftRoom.open({ ...choice, kind: "quick" }, new AbortController().signal),
    /Invalid room/u,
  );
});

const play = async (host: RiftRoom, guest: RiftRoom) => {
  host.ready();
  host.poll();
  assert.equal(host.status, "preparing");
  guest.ready();
  await until([host, guest], () => host.status === "playing" && guest.status === "playing");
  assert.ok(host.playerId !== null && guest.playerId !== null);
  assert.notEqual(host.playerId, guest.playerId);
  assert.equal(host.rivalId, guest.playerId);
  assert.equal(guest.rivalId, host.playerId);
};

const receive = async (receiver: RiftRoom, sender: RiftRoom, count: number) => {
  const packets: Uint8Array[] = [];
  await until([receiver, sender], () => {
    packets.push(...receiver.drain());

    return packets.length >= count;
  });

  return packets;
};

test(
  "private Rift duels keep seats through reconnect, reject stale input and restart together",
  online,
  async (t) => {
    const controller = new AbortController();
    const { signal } = controller;
    t.after(() => {
      controller.abort();
    });
    const updates = t.mock.method(MultiplayerClient.prototype, "updateMyState");
    const host = await RiftRoom.open({ ...choice, kind: "create" }, signal);
    await until([host], () => host.status === "waiting");
    const code = host.code.toLowerCase();
    const guest = await RiftRoom.open({ ...choice, code, kind: "join", stage: 9 }, signal);
    const pair = [host, guest];
    await until(pair, () => pair.every((room) => room.status === "preparing"));
    assert.deepEqual(
      pair.map((room) => room.side),
      [0, 1],
    );
    assert.deepEqual(host.match, { fighters: ["kira", "kira"], round: 1, stage: 3 });
    assert.deepEqual(guest.match, host.match);
    const extra = await RiftRoom.open({ ...choice, code, kind: "join" }, signal);
    await until([...pair, extra], () => extra.status === "error");
    assert.match(extra.message, /two players/u);
    assert.equal(extra.unavailable, false);

    await play(host, guest);
    const client = updates.mock.calls[1]?.this;
    assert.ok(client instanceof MultiplayerClient);

    for (const bytes of [[], [-1], [256], [1.1], ["1"], Array.from({ length: 1025 }, () => 1)]) {
      client.sendEvent("input", { bytes, round: 1 });
    }

    client.sendEvent("input", { bytes: [66], round: 2 });
    const input = Uint8Array.of(255, 0, 47);
    guest.send(input);
    guest.send(Uint8Array.of(8));
    assert.deepEqual(await receive(host, guest, 2), [input, Uint8Array.of(8)]);
    assert.deepEqual(guest.drain(), []);

    const owner = updates.mock.calls[0]?.this;
    assert.ok(owner instanceof MultiplayerClient);
    const ids = pair.map((room) => room.playerId);
    owner.dropConnection();
    await until(pair, () => host.reconnecting && guest.reconnecting);
    owner.redial();
    await until(pair, () => !host.reconnecting && !guest.reconnecting);
    assert.deepEqual(
      pair.map((room) => room.playerId),
      ids,
    );
    assert.deepEqual(
      pair.map((room) => room.side),
      [0, 1],
    );
    host.finish();
    host.send(input);
    assert.deepEqual(await receive(guest, host, 1), [input]);
    guest.finish();
    host.rematch();
    await until(pair, () => guest.rivalVoted);
    assert.equal(host.status, "finished");
    guest.rematch();
    await until(pair, () => pair.every((room) => room.status === "preparing"));
    assert.equal(host.match.round, 2);
    assert.deepEqual(guest.match, host.match);
    assert.ok(pair.every((room) => !room.voted && !room.rivalVoted));
    await play(host, guest);
    client.sendEvent("input", { bytes: [77], round: 1 });
    guest.send(input);
    assert.deepEqual(await receive(host, guest, 1), [input]);
    guest.close();
    await until([host], () => host.status === "error");
    assert.match(host.message, /disconnected/u);
    assert.equal(host.unavailable, false);

    for (const room of pair) {
      assert.equal(room.playerId, null);
      assert.equal(room.rivalId, null);
    }
  },
);

test("joining a missing room never launches a bot or leaves a room behind", online, async (t) => {
  const controller = new AbortController();
  t.after(() => {
    controller.abort();
  });
  const code = crypto.randomUUID().slice(0, 6);

  const tryMissing = async () => {
    const missing = await RiftRoom.open({ ...choice, code, kind: "join" }, controller.signal);
    await until([missing], () => missing.status === "error");
    assert.match(missing.message, /not found/u);
    assert.equal(missing.unavailable, false);
  };

  await tryMissing();
  await tryMissing();
});

test("quick match pairs two Rift players and honors the host's arena", online, async (t) => {
  const controller = new AbortController();
  t.after(() => {
    controller.abort();
  });

  const [a, b] = await Promise.all([
    RiftRoom.open({ ...choice, kind: "quick" }, controller.signal),
    RiftRoom.open({ fighter: "bolt", kind: "quick", stage: 7 }, controller.signal),
  ]);

  await until([a, b], () => a.status === "preparing" && b.status === "preparing");
  assert.equal(a.code, "");
  assert.notEqual(a.side, b.side);
  assert.deepEqual(a.match, b.match);
  assert.deepEqual(a.match?.fighters[a.side], "kira");
  assert.deepEqual(a.match?.fighters[b.side], "bolt");
  assert.equal(a.match?.stage, a.side === 0 ? 3 : 7);
  await play(a, b);
});
