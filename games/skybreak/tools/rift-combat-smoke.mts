import assert from "node:assert/strict";
import { test } from "node:test";

import {
  createRollback,
  INPUT_BYTES,
  quantize,
  readInput,
  writeInput,
} from "../src/engine/rollback.js";
import { roster } from "../src/rift/roster.ts";

test("the replay and online codecs preserve two sticks and all input buttons", () => {
  const input = { x: 1.1, y: -1.1, cx: 0.56, cy: -0.563, b: 0xff_ff };
  const view = new DataView(new ArrayBuffer(INPUT_BYTES));
  writeInput(input, view, 0);
  const decoded = readInput(view, 0);
  assert.deepEqual(decoded, quantize(input));
  assert.deepEqual(decoded, { x: 1, y: -1, cx: 0.5625, cy: -0.5625, b: 65_535 });
});

interface Packet {
  due: number;
  bytes: Uint8Array;
}

test("both peers confirm combat on every arena despite delayed and dropped packets", () => {
  for (const [index, fighter] of roster.entries()) {
    const rival = roster[(index + 1) % roster.length];
    assert.ok(rival !== undefined);
    const match = { fighters: [fighter, rival], stage: index + 2 };
    const host = createRollback(match, 0);
    const guest = createRollback(match, 1);
    const start = host.state();
    assert.deepEqual(start.stocks, [3, 3]);
    assert.equal(start.clock, 4 * 3600);
    assert.equal(start.lead, 210);
    assert.equal(start.map, match.stage);
    const left: Packet[] = [];
    const right: Packet[] = [];

    const peers = [
      [host, left, right, 1],
      [guest, right, left, -1],
    ] as const;

    for (let frame = 0; frame < 480; frame += 1) {
      for (const [peer, incoming, outgoing, dir] of peers) {
        while (incoming[0] && incoming[0].due <= frame) {
          const next = incoming.shift();
          assert.ok(next);
          peer.remote(next.bytes);
        }

        peer.local(peer.frame(), {
          x: frame < 345 ? dir : -dir / 2,
          y: 0,
          cx: 0,
          cy: 0,
          b: frame % 23 === 0 ? 2 : 0,
        });
        const { desync, send } = peer.tick((frame * 1000) / 60);
        assert.equal(desync, null);

        if (frame % 29 !== 0) {
          for (const bytes of send) {
            outgoing.push({ bytes, due: frame + 1 + (frame % 4) });
          }
        }
      }
    }

    for (const [peer] of peers) {
      const stats = peer.stats();
      assert.ok(stats.confirmed >= 475);
      assert.ok(stats.hashesCompared >= 7);
      assert.ok(stats.rollbacks > 0);
      assert.equal(stats.bad, 0);
    }

    assert.deepEqual(host.inputs(), guest.inputs());
  }
});
