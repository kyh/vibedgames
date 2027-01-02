import assert from "node:assert/strict";
import { test } from "node:test";

import { readPacket, RelayFeed } from "../src/relay-feed.ts";
import { RelaySender } from "../src/relay-sender.ts";
import { unzip, zip } from "../src/relay-zip.ts";
import type { JsonRecord, RelayedMessage } from "../src/types.ts";

const ME = "me";

const speaker = () => {
  const sender = new RelaySender();

  return {
    send: (data: JsonRecord, to?: string[]) => {
      const n = sender.next();
      const message: RelayedMessage = { data: { event: "say", payload: data }, type: "emit" };
      sender.add(n, JSON.stringify({ ...message, n }), to);
      const all = sender.pack("all", ME);
      const host = sender.pack("host", ME);
      sender.settle();

      return { all, host, n };
    },
  };
};

const listener = () => {
  const feed = new RelayFeed();
  const heard: unknown[] = [];

  const drain = () =>
    feed.drain(ME, (message) => {
      heard.push(message.type === "emit" ? message.data.payload : message.data);

      return true;
    });

  return {
    drain,
    feed,
    heard,
    relay: (packet: string | null) => {
      feed.hold(readPacket(packet ?? "[]"));
      drain();
    },
    socket: (n: number, data: JsonRecord) => {
      if (feed.reach(n)) {
        heard.push(data);
      }

      drain();
    },
  };
};

test("nothing from the relay applies until the socket says where the sender is", () => {
  const { send } = speaker();
  const { heard, relay, socket } = listener();
  const one = send({ x: 1 });
  const two = send({ x: 2 });

  relay(two.all);
  assert.deepEqual(heard, []);
  socket(one.n, { x: 1 });
  assert.deepEqual(heard, [{ x: 1 }, { x: 2 }], "what was held follows at once");
});

test("the next packet makes up for a lost one, and the socket's late copies change nothing", () => {
  const { send } = speaker();
  const { heard, relay, socket } = listener();
  const [one, two, three, four] = [1, 2, 3, 4].map((x) => send({ x }));
  assert.ok(one && two && three && four);

  socket(one.n, { x: 1 });
  relay(four.all);
  relay(three.all);
  assert.deepEqual(heard, [{ x: 1 }, { x: 2 }, { x: 3 }, { x: 4 }]);

  socket(two.n, { x: 2 });
  socket(three.n, { x: 3 });
  socket(four.n, { x: 4 });
  assert.equal(heard.length, 4, "each message applies once");
});

test("a message for one player rides only the host's channel, and others pass it by", () => {
  const { send } = speaker();
  const mine = listener();
  const first = send({ x: 1 });
  const secret = send({ card: "ace" }, ["someone"]);
  const next = send({ x: 2 });

  assert.equal(secret.all, null);
  assert.ok(next.all?.includes("ace") === false);
  mine.socket(first.n, { x: 1 });
  mine.relay(next.all);
  assert.deepEqual(mine.heard, [{ x: 1 }, { x: 2 }]);

  const intent = send({ jump: true }, [ME]);
  assert.equal(intent.all, null, "the others get no copy of what the host alone may read");
  mine.relay(intent.host);
  assert.deepEqual(mine.heard.at(-1), { jump: true });
});

test("a message only the socket may bring holds back what follows it", () => {
  const { send } = speaker();
  const { heard, relay, socket } = listener();
  const first = send({ x: 1 });
  const forMe = send({ card: "ace" }, [ME]);
  const next = send({ x: 2 });

  socket(first.n, { x: 1 });
  relay(next.all);
  assert.deepEqual(heard, [{ x: 1 }], "order holds: the card comes first");
  socket(forMe.n, { card: "ace" });
  assert.deepEqual(heard, [{ x: 1 }, { card: "ace" }, { x: 2 }]);
});

test("a message too big for the relay goes as its number alone", () => {
  const { send } = speaker();
  const { heard, relay, socket } = listener();
  const first = send({ x: 1 });
  const world = { map: "#".repeat(20_000) };
  const big = send(world);
  const next = send({ x: 2 });

  assert.equal(big.all, null);
  assert.ok((next.all?.length ?? 0) < 1000);
  socket(first.n, { x: 1 });
  relay(next.all);
  assert.equal(heard.length, 1);
  socket(big.n, world);
  assert.deepEqual(heard, [{ x: 1 }, world, { x: 2 }]);
});

test("a packet that isn't one is ignored", () => {
  const { relay, heard } = listener();

  for (const packet of ["", "{", "7", '[1,{"n":"x"},null]']) {
    relay(packet);
  }

  assert.deepEqual(heard, []);
});

test("a packet comes back from the wire as it was, smaller, and a bomb is refused", async () => {
  const packet = JSON.stringify(Array.from({ length: 40 }, (_, n) => ({ n, x: n * 1.5 })));
  const wire = await zip(packet);

  assert.ok(wire.byteLength < packet.length / 2);
  assert.equal(await unzip(wire), packet);
  assert.equal(await unzip(await zip("7")), "7");
  assert.equal(await unzip(wire.slice(0, 20)), null, "a cut packet is no packet");
  assert.equal(await unzip(await zip("0".repeat(1_000_000))), null);
});
