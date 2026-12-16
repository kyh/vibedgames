import assert from "node:assert/strict";
import { test } from "node:test";

import { IntentAck } from "../src/net/intent-ack.ts";

const move = (seq: number, tick: number) => ({
  dir: seq % 8,
  kind: "input" as const,
  look: null,
  seq,
  tick,
});

const lead = (ack: IntentAck, seq: number, tick: number, step: number) => {
  ack.schedule(move(seq, tick), step);

  return ack.due(step, step * 16).length;
};

test("a burst of intents after an outage runs at once and keeps the buffer", () => {
  const ack = new IntentAck();
  let seq = 0;

  for (let tick = 0; tick < 600; tick += 6) {
    seq += 1;
    lead(ack, seq, tick, tick + 6);
  }

  const before = ack.bufferedSteps;

  for (let tick = 600; tick < 690; tick += 6) {
    seq += 1;
    ack.schedule(move(seq, tick), 786);
  }

  assert.ok(ack.due(786, 786 * 16).length > 10, "the held burst plays at once");

  for (let tick = 690; tick < 780; tick += 6) {
    seq += 1;
    ack.schedule(move(seq, tick), 787 + (tick - 690) / 6);
    ack.due(787 + (tick - 690) / 6, 0);
  }

  for (let tick = 786; tick < 900; tick += 6) {
    seq += 1;
    lead(ack, seq, tick, tick + 6);
  }

  assert.equal(ack.bufferedSteps, before, "the burst left the buffer alone");
});

test("intents that stay far late for a second resync the offset", () => {
  const ack = new IntentAck();
  let seq = 0;

  for (let tick = 0; tick < 300; tick += 6) {
    seq += 1;
    lead(ack, seq, tick, tick + 6);
  }

  for (let tick = 0; tick < 300; tick += 6) {
    seq += 1;
    lead(ack, seq, tick, tick + 506);
  }

  seq += 1;
  ack.schedule(move(seq, 300), 805);
  assert.ok(
    ack.due(805, 805 * 16).every((intent) => intent.tick < 300),
    "the restarted clock is waited on, not rushed",
  );
});

test("a slower route after an outage is learned once the burst has drained", () => {
  const ack = new IntentAck();
  let seq = 0;

  for (let tick = 0; tick < 300; tick += 6) {
    seq += 1;
    lead(ack, seq, tick, tick + 6);
  }

  for (let tick = 300; tick < 420; tick += 6) {
    seq += 1;
    ack.schedule(move(seq, tick), 486);
  }

  ack.due(486, 0);

  for (let tick = 420; tick < 900; tick += 6) {
    seq += 1;
    lead(ack, seq, tick, tick + (seq % 2 === 0 ? 20 : 26));
  }

  assert.equal(ack.bufferedSteps, 6, "the new route's jitter sets the buffer");
});
