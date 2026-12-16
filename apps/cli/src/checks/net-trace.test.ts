import assert from "node:assert/strict";
import { test } from "node:test";

import { motionOf } from "./net-trace.ts";
import type { TraceFrame, Vec } from "./net-trace.ts";

const FRAME_MS = 1000 / 60;
const SPEED = 4;

const walk = (at: number) => {
  const phase = (at / 2000) % 2;
  const x = phase < 1 ? phase * 2000 : (2 - phase) * 2000;
  const pos: Vec = [(x / 1000) * SPEED, 0, 0];

  return pos;
};

const pages = (draw: (at: number) => Vec) => {
  const subject: TraceFrame[] = [];
  const observer: TraceFrame[] = [];

  for (let at = 0; at < 20_000; at += FRAME_MS) {
    subject.push({ at, drawn: {}, id: "s", self: walk(at) });
    observer.push({ at, drawn: { s: draw(at) }, id: "o", self: null });
  }

  return { observer, subject };
};

test("a body drawn smoothly 150 ms late reads as 150 ms of latency and no jitter", () => {
  const { observer, subject } = pages((at) => walk(at - 150));
  const report = motionOf(observer, subject, "s");
  assert.ok(report !== null);
  assert.equal(report.latencyMs, 150);
  assert.ok(report.errorRms < 0.01, `error ${report.errorRms}`);
  assert.ok(report.uneven < 0.02, `uneven ${report.uneven}`);
  assert.equal(report.frozen, 0);
});

test("a body snapped to each 20 Hz update reads as frozen and uneven", () => {
  const { observer, subject } = pages((at) => walk(Math.floor((at - 120) / 50) * 50));
  const report = motionOf(observer, subject, "s");
  assert.ok(report !== null);
  assert.ok(report.frozen > 0.5, `frozen ${report.frozen}`);
  assert.ok(report.uneven > 0.9, `uneven ${report.uneven}`);
});

test("no verdict without enough frames of the subject drawn", () => {
  const { observer, subject } = pages((at) => walk(at));
  assert.equal(motionOf(observer.slice(0, 10), subject, "s"), null);
  assert.equal(motionOf(observer, subject, "nobody"), null);
});

test("a body that never moves is not judged smooth", () => {
  const still: Vec = [1, 0, 1];
  const subject: TraceFrame[] = [];
  const observer: TraceFrame[] = [];

  for (let at = 0; at < 20_000; at += FRAME_MS) {
    subject.push({ at, drawn: {}, id: "s", self: still });
    observer.push({ at, drawn: { s: still }, id: "o", self: null });
  }

  const report = motionOf(observer, subject, "s");
  assert.ok(report !== null);
  assert.equal(report.moving, 0);
});

test("a live body the observer stops drawing counts as missing", () => {
  const { observer, subject } = pages((at) => walk(at - 150));
  const gappy = observer.map((frame) => (frame.at > 10_000 ? { ...frame, drawn: {} } : frame));
  const report = motionOf(gappy, subject, "s");
  assert.ok(report !== null);
  assert.ok(report.missing > 0.45 && report.missing < 0.55, `missing ${report.missing}`);
});
