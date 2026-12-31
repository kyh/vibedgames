import assert from "node:assert/strict";
import { test } from "node:test";
import type { MockTimers } from "node:test";

import { startWatchdog } from "./watchdog.ts";

const MINUTE = 60_000;

const pass = (timers: MockTimers, minutes: number) => {
  for (let ticks = 0; ticks < minutes * 12; ticks += 1) {
    timers.tick(5000);
  }
};

test("ends a session that says nothing, or runs too long", ({ mock }) => {
  mock.timers.enable({ apis: ["setInterval", "Date"] });

  const reasons: string[] = [];

  const end = (reason: string) => {
    reasons.push(reason);
  };

  const silent = { idleTimeoutMs: 10 * MINUTE, maxSessionMs: 0 };

  startWatchdog(silent, end);
  startWatchdog(silent, end).stop();
  startWatchdog({ idleTimeoutMs: 0, maxSessionMs: 20 * MINUTE }, end);

  const alive = startWatchdog(silent, end);

  pass(mock.timers, 9);
  alive.poke();
  pass(mock.timers, 1);
  assert.deepEqual(reasons, ["no output for 10m"]);
  pass(mock.timers, 8);
  alive.stop();
  pass(mock.timers, 20);
  assert.deepEqual(reasons, ["no output for 10m", "ran longer than 20m"]);
});

test("doesn't count the time a computer sleeps", ({ mock }) => {
  mock.timers.enable({ apis: ["setInterval", "Date"] });

  const reasons: string[] = [];

  startWatchdog({ idleTimeoutMs: 10 * MINUTE, maxSessionMs: 20 * MINUTE }, (reason) => {
    reasons.push(reason);
  });
  pass(mock.timers, 5);

  const { now } = Date;

  mock.method(Date, "now", () => now() + 120 * MINUTE);
  pass(mock.timers, 4);
  assert.deepEqual(reasons, []);
  pass(mock.timers, 2);
  assert.deepEqual(reasons, ["no output for 10m"]);
});
