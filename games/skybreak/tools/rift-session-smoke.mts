import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { connect } from "../src/rift/session.ts";

const input = { x: 1, y: 0, cx: 0, cy: 0, b: 0 };

const duel = () => {
  const state = {
    frame: 60,
    confirmed: 58,
    endFrame: 0,
    desync: false,
    finished: false,
    lost: "",
  };

  const sequence: string[] = [];

  const link = {
    side: 1 as const,
    reconnecting: false,
    status: "playing" as const,
    drain: () => [Uint8Array.of(12), Uint8Array.of(13)],
    send(packet: Uint8Array) {
      sequence.push(`send ${packet[0]}`);
    },
    close() {
      sequence.push("close");
    },
    finish() {
      state.finished = true;
    },
  };

  const hooks = connect(
    link,
    {
      state: () => ({
        clock: 40,
        over: state.endFrame > 0 ? { winner: 1, frame: state.endFrame } : null,
      }),
      frame: () => state.frame,
      confirmed: () => state.confirmed,
      asks: () => true,
      stats: () => ({ frame: state.frame, confirmed: state.confirmed, hashesCompared: 0 }),
      inputs: () => [[], []],
      remote(packet) {
        sequence.push(`read ${packet[0]}`);
      },
      local(frame, controls) {
        assert.deepEqual(controls, input);
        sequence.push(`local ${frame}`);
      },
      tick(now) {
        sequence.push(`tick ${now}`);

        return { desync: state.desync ? { frame: state.frame } : null, send: [Uint8Array.of(14)] };
      },
    },
    (message) => {
      state.lost = message;
    },
  );

  return { hooks, link, state, sequence };
};

test("Rift freezes input during reconnect and feeds buffered packets to rollback before stepping", () => {
  const { hooks, link, sequence } = duel();
  link.reconnecting = true;
  assert.equal(hooks.tick(input, 3), null);
  assert.deepEqual(sequence, []);
  link.reconnecting = false;
  hooks.tick(input, 4);
  assert.deepEqual(sequence, ["read 12", "read 13", "local 60", "tick 4", "send 14"]);
});

test("a knockout reversed by rollback cannot confirm the later result early", () => {
  const { state, hooks, sequence } = duel();
  state.endFrame = 60;
  assert.equal(hooks.ended(), false);
  state.frame = 68;
  state.confirmed = 65;
  state.endFrame = 68;
  assert.equal(hooks.ended(), false);
  state.frame = 70;
  state.confirmed = 68;
  assert.equal(hooks.ended(), true);
  hooks.finish();
  hooks.close();
  assert.equal(state.finished, true);
  assert.deepEqual(sequence, []);
  hooks.quit();
  assert.deepEqual(sequence, ["close"]);
});

test("a mismatched state hash ends the duel after the current frame", async () => {
  const { state, hooks } = duel();
  state.desync = true;
  hooks.tick(input, 4);
  assert.equal(state.lost, "");
  await setImmediate();
  assert.match(state.lost, /out of sync/u);
});
