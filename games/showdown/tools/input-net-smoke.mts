import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DIRECTIONS,
  directionVector,
  InputGate,
  lookAngle,
  parseInputState,
  quantizeDirection,
  quantizeLook,
  STILL,
} from "../src/net/input-intent.ts";
import { IntentLink } from "../src/net/intent-link.ts";
import { parseIntent } from "../src/net/intents.ts";
import { SIM_STEP_MS } from "../src/net/protocol.ts";
import type { SequencedIntent } from "../src/net/protocol.ts";

test("keyboard directions survive quantization exactly; a thumb stick snaps to 32 headings", () => {
  const diagonal = Math.SQRT1_2;

  for (const [x, z] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [diagonal, diagonal],
    [-diagonal, diagonal],
  ]) {
    const move = directionVector(quantizeDirection(x ?? 0, z ?? 0));
    assert.ok(Math.abs(move.x - (x ?? 0)) < 1e-12 && Math.abs(move.z - (z ?? 0)) < 1e-12);
  }

  assert.equal(quantizeDirection(0, 0), STILL);
  assert.deepEqual(directionVector(STILL), { x: 0, z: 0 });
  const seen = new Set<number>();

  for (let i = 0; i < 720; i += 1) {
    const angle = (i / 720) * Math.PI * 2;
    const dir = quantizeDirection(Math.sin(angle), Math.cos(angle));
    seen.add(dir);
    const move = directionVector(dir);
    const off = Math.acos(Math.min(1, move.x * Math.sin(angle) + move.z * Math.cos(angle)));
    assert.ok(off <= Math.PI / DIRECTIONS + 1e-9, `${off} at ${angle}`);
  }

  assert.equal(seen.size, DIRECTIONS);
});

test("wire input is bounded: unknown headings stand still and passive facing accepts only whole hundredths", () => {
  assert.deepEqual(parseInputState({ dir: 5, look: 70 }), { dir: 5, look: 70 });

  for (const dir of [-2, 32, 4.5, "north", null, Number.NaN]) {
    assert.equal(parseInputState({ dir, look: null }).dir, STILL);
  }

  for (const look of [null, "north", 0.5, Number.POSITIVE_INFINITY]) {
    assert.equal(parseInputState({ dir: 0, look }).look, null);
  }

  assert.equal(parseInputState({ dir: 0, look: 700 }).look, quantizeLook(7));
  assert.ok(Math.abs((lookAngle(quantizeLook(2.5)) ?? 0) - 2.5) < 0.005);
  assert.equal(lookAngle(null), null);
});

test("intents need a sequence number and a sim tick; joins do not", () => {
  assert.deepEqual(parseIntent({ dir: 3, kind: "input", look: null, seq: 9, tick: 4 }), {
    dir: 3,
    kind: "input",
    look: null,
    seq: 9,
    tick: 4,
  });

  for (const seq of [0, -1, 1.5, "1", null]) {
    assert.equal(parseIntent({ dir: 3, kind: "input", look: null, seq, tick: 4 }), null);
  }

  for (const tick of [-1, 1.5, "1", null]) {
    assert.equal(parseIntent({ dir: 3, kind: "input", look: null, seq: 9, tick }), null);
  }

  assert.equal(parseIntent({ dir: 3, kind: "input", look: null, seq: 9 }), null);

  assert.deepEqual(parseIntent({ dx: 4, dz: -4, kind: "evade", seq: 2, tick: 4 }), {
    dx: 1,
    dz: -1,
    kind: "evade",
    seq: 2,
    tick: 4,
  });
  assert.equal(parseIntent({ dx: "left", dz: 0, kind: "evade", seq: 2, tick: 4 }), null);
  assert.deepEqual(parseIntent({ kind: "join", kit: "ace", name: "a very long name indeed" }), {
    kind: "join",
    kit: "ace",
    name: "a very long ",
  });
  assert.equal(parseIntent({ kind: "join", kit: "constructor", name: "x" }), null);
  assert.equal(parseIntent({ kind: "again", seq: 1, tick: 4 }), null);
});

test("input leaves at most 30 times a second, at once on a change, and refreshes every half second", () => {
  const gate = new InputGate();
  const still = { dir: STILL, look: null };
  const east = { dir: 8, look: null };
  assert.equal(gate.due(still, 0), true);
  gate.mark(still, 0);
  assert.equal(gate.due(still, 400), false, "standing still stays quiet between refreshes");
  assert.equal(gate.due(still, 500), true, "and refreshes too, so the host keeps timing it");
  gate.mark(still, 9900);
  assert.equal(gate.due(east, 10_000), true, "a change goes at once");
  gate.mark(east, 10_000);
  assert.equal(gate.due({ dir: 9, look: null }, 10_020), false, "inside the 33 ms gap");
  assert.equal(gate.due({ dir: 9, look: null }, 10_034), true);
  assert.equal(gate.due(east, 10_400), false);
  assert.equal(gate.due(east, 10_500), true, "held input refreshes every half second");
  gate.mark(east, 10_500);
  gate.force();
  assert.equal(gate.due(east, 10_501), true, "forced resend ignores the gap");
});

test("input steered while no host is reachable leaves the moment one is", () => {
  const sent: SequencedIntent[] = [];
  let reachable = false;

  const link = new IntentLink(() => ({
    reachable,
    sendIntent: (intent) => {
      sent.push(intent);
    },
  }));

  const own = { moveX: 0, moveZ: 0 };
  link.prediction.beginStep(SIM_STEP_MS);
  link.steer(own, 1, 0, null, 1000);
  assert.equal(sent.length, 0, "nothing goes out while reconnecting");
  assert.equal(own.moveX, 1, "the body still runs the held input");
  link.steer(own, 1, 0, null, 2000);
  reachable = true;
  link.prediction.beginStep(SIM_STEP_MS);
  link.steer(own, 1, 0, null, 2017);
  assert.equal(sent.length, 1, "the held input is resent on reconnect, not at the next refresh");
  assert.ok(sent[0]?.kind === "input" && sent[0].dir === quantizeDirection(1, 0));
});
