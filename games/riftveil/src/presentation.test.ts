import assert from "node:assert/strict";
import { test } from "node:test";
import { Interpolator } from "@vibedgames/multiplayer";
import { jumpHeight, jumpTime } from "./arena.ts";
import { GuestMotion } from "./prediction.ts";
import { blend, capture, present, presentGuest } from "./presentation.ts";
import { at, fresh, step } from "./sim.ts";

const fight = () => {
  const s = fresh(2);
  s.phase = "fight";
  s.time = 60;
  at(s.p, 0).z = 0;

  return s;
};

const close = (value: number, expected: number) => {
  assert.ok(Math.abs(value - expected) < 1e-7, `${value} should be ${expected}`);
};

test("fixed steps produce even travel at 90, 120 and 144 Hz without moving the simulation", () => {
  for (const hz of [90, 120, 144]) {
    const s = fight();
    const player = at(s.p, 0);
    player.dx = 5.6;
    player.air = jumpTime;
    let before = capture(s);
    let acc = 1 / 60;

    for (let n = 0; n < hz / 2; n += 1) {
      while (acc >= 1 / 60) {
        before = capture(s);
        step(s, [{ x: 1 }]);
        acc -= 1 / 60;
      }

      const saved = structuredClone(s);
      const frame = present(before, s, acc * 60, 0, Math.PI / 2);
      const body = at(frame.p, 0);
      close(body.x, (5.6 * n) / hz);
      close(body.air, jumpTime - n / hz);
      close(body.fx, 1);
      assert.deepEqual(s, saved);
      acc += 1 / hz;
    }
  }
});

test("a cast is visible on its first tick, then bolts move between ticks", () => {
  const s = fight();
  const before = capture(s);
  step(s, [{ keys: [true] }]);
  const launch = present(before, s, 0, 0, 0);
  assert.equal(at(launch.events, 0).k, "flare");
  assert.equal(launch.shots.length, 1);
  close(at(launch.shots, 0).z, 0);
  close(at(present(before, s, 0.5, 0, 0).shots, 0).z, -11 / 60);
  const next = capture(s);
  step(s, []);
  const shot = at(present(next, s, 0.5, 0, 0).shots, 0);
  close(shot.z, (-22 * 1.5) / 60);
  close(shot.life, 1.65 - 1.5 / 60);
});

test("guest samples 25 Hz snapshots along the short turn and the current jump arc", () => {
  const buffer = new Interpolator({
    lerp: blend,
    clock: { synced: true, now: (t = 0) => t },
    delayMs: 0,
  });

  for (let i = 0; i < 8; i += 1) {
    const s = fight();
    s.t = i / 25;
    const p = at(s.p, 1);
    const angle = Math.PI - 0.02 + s.t;
    p.fx = Math.sin(angle);
    p.fz = -Math.cos(angle);
    p.air = 0.5 - s.t;
    p.x = 5 * s.t;
    buffer.push(s.t * 1000, s);
  }

  for (let i = 0; i < 40; i += 1) {
    const t = i / 144;
    const sample = buffer.sample(t * 1000);
    assert.ok(sample);
    const p = at(sample.p, 1);
    close(p.x, 5 * t);
    close(p.air, 0.5 - t);
    close(p.fx, Math.sin(Math.PI - 0.02 + t));
    close(Math.hypot(p.fx, p.fz), 1);
  }
});

test("takeoff and double jump preserve elevation across countdown resets", () => {
  const s = fight();

  for (const air of [0, 0.37]) {
    at(s.p, 0).air = air;
    const before = capture(s);
    step(s, [{ jump: true }]);
    const body = at(present(before, s, 0.5, 0, 0).p, 0);
    close(jumpHeight(body.air, body.airStart), jumpHeight(Math.max(0, air - 1 / 120)));
    step(s, []);
  }
});

test("blinks, new kits, eliminations and round changes never drift across the arena", () => {
  const a = fight();
  const b = structuredClone(a);
  at(b.p, 0).x = 1;

  const check = () => {
    assert.equal(at(present(capture(a), b, 0.1, 0, 0).p, 0).x, 1);
  };

  b.events.push({ k: "blinkIn", x: 1, z: 0, t: 0, id: 1, i: 0 });
  check();
  assert.equal(at(blend(a, b, 0.9).p, 0).x, 0);
  assert.equal(at(blend(a, b, 1.2).p, 0).x, 1);
  b.events.length = 0;
  at(b.p, 0).kit = 5;
  check();
  at(b.p, 0).kit = 2;
  at(b.p, 0).h = 0;
  check();
  at(b.p, 0).h = 100;
  b.round += 1;
  check();
});

test("guest prediction uses its own remainder and leaves the interpolated opponent alone", () => {
  const s = fight();
  const guest = new GuestMotion();
  guest.receive(s, 0, null);
  const predicted = guest.advance(s, 0, { x: 1 }, 1 / 40, 25);
  const visible = presentGuest(predicted, guest.playback, 0, Math.PI / 3);
  close(at(visible.p, 0).x, at(predicted.p, 0).x / 2);
  close(at(visible.p, 0).fx, Math.sin(Math.PI / 3));
  assert.equal(at(visible.p, 1), at(s.p, 1));
  guest.clear();
  assert.equal(guest.playback, undefined);
});

test("predicted blink clears the old position before host confirmation", () => {
  const s = fight();
  at(s.p, 0).kit = 8;
  const guest = new GuestMotion();
  guest.receive(s, 0, null);
  const blink = guest.advance(s, 0, { x: 1, keys: [false, true], dashTap: true }, 1 / 40, 25);
  const visible = presentGuest(blink, guest.playback, 0, 0);
  assert.equal(guest.playback, undefined);
  assert.ok(at(blink.p, 0).x >= 5);
  close(at(visible.p, 0).x, at(blink.p, 0).x);
});
