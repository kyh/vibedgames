import assert from "node:assert/strict";
import { test } from "node:test";
import { Interpolator } from "@vibedgames/multiplayer";
import { altitude, jumpHeight, jumpTime } from "./arena.ts";
import { createArming } from "./armed.ts";
import { heroes } from "./heroes.ts";
import { GuestMotion } from "./prediction.ts";
import { blend, capture, present, presentGuest } from "./presentation.ts";
import { fresh, predictMotion, step } from "./sim.ts";
import { at } from "./state.ts";
import type { Fighter, Input } from "./state.ts";
import { latchInput, snapshot } from "./wire.ts";

const fight = () => {
  const s = fresh(2);
  s.phase = "fight";
  s.time = 60;
  Object.assign(at(s.p, 0), { x: -5, z: 8 });
  Object.assign(at(s.p, 1), { x: 5, z: -8 });

  return s;
};

const close = (value: number, expected: number) => {
  assert.ok(Math.abs(value - expected) < 1e-7, `${value} should be ${expected}`);
};

test("fixed steps produce even travel at 90, 120 and 144 Hz without moving the simulation", () => {
  for (const hz of [90, 120, 144]) {
    const s = fight();
    const player = at(s.p, 0);
    player.dx = 6.2;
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
      close(body.x, (6.2 * n) / hz - 5);
      close(body.air, jumpTime - n / hz);
      close(body.fx, 1);
      assert.deepEqual(s, saved);
      acc += 1 / hz;
    }
  }
});

test("a cast is visible on its first tick, then bolts move between ticks", () => {
  const s = fight();
  Object.assign(at(s.p, 0), { fx: 0, fz: -1 });
  const before = capture(s);
  step(s, [{ keys: [true] }]);
  const launch = present(before, s, 0, 0, 0);
  assert.equal(at(launch.events, 0).k, "fire");
  assert.equal(launch.shots.length, 1);
  close(at(launch.shots, 0).z, 8);
  close(at(present(before, s, 0.5, 0, 0).shots, 0).z, 8 - 11 / 60);
  const next = capture(s);
  step(s, []);
  const shot = at(present(next, s, 0.5, 0, 0).shots, 0);
  close(shot.z, 8 - (22 * 1.5) / 60);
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
  at(b.p, 0).x = -4;

  const check = () => {
    assert.equal(at(present(capture(a), b, 0.1, 0, 0).p, 0).x, -4);
  };

  b.events.push({ k: "blinkIn", x: -4, z: 8, t: 0, id: 1, i: 0 });
  check();
  assert.equal(at(blend(a, b, 0.9).p, 0).x, -5);
  assert.equal(at(blend(a, b, 1.2).p, 0).x, -4);
  b.events.length = 0;
  at(b.p, 0).kit = 5;
  check();
  at(b.p, 0).kit = 0;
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
  close(at(visible.p, 0).x + 5, (at(predicted.p, 0).x + 5) / 2);
  close(at(visible.p, 0).fx, Math.sin(Math.PI / 3));
  assert.equal(at(visible.p, 1), at(s.p, 1));
  guest.clear();
  assert.equal(guest.playback, undefined);
});

test("predicted blink clears the old position before host confirmation", () => {
  const s = fight();
  at(s.p, 0).kit = 2;
  const guest = new GuestMotion();
  guest.receive(s, 0, null);
  const blink = guest.advance(s, 0, { x: 1, keys: [false, true], dashTap: true }, 1 / 40, 25);
  const visible = presentGuest(blink, guest.playback, 0, 0);
  assert.equal(guest.playback, undefined);
  assert.ok(at(blink.p, 0).x >= 0);
  close(at(visible.p, 0).x, at(blink.p, 0).x);
});

test("a spell under way turns the body to its mark, not with the camera", () => {
  const s = fight();
  const aim = { x: 1, z: 8 };
  step(s, [{ keys: [false, false, false, true], aim }]);
  const before = capture(s);
  step(s, [{ aim }]);
  close(at(present(before, s, 0.5, 0, 0).p, 0).fx, 1);
});

test("zones and leaps move between ticks", () => {
  const s = fight();
  at(s.p, 0).kit = 1;
  const aim = { x: 1, z: 8 };
  step(s, [{ keys: [false, false, false, false, false, true], aim }]);

  for (let n = 0; n < 20; n += 1) {
    step(s, []);
  }

  const before = capture(s);
  step(s, []);
  const frame = present(before, s, 0.5, 0, 0);
  close(at(frame.zones, 0).life, at(s.zones, 0).life + 1 / 120);
  close(at(frame.p, 0).hop, at(s.p, 0).hop + 1 / 120);
  close(at(frame.p, 0).x, at(s.p, 0).x - at(s.p, 0).dx / 120);
});

test("a guest predicts every dodge and spell of every hero exactly as the host plays it", () => {
  for (const [kit, hero] of heroes.entries()) {
    for (const [slot, { kind }] of hero.spells.entries()) {
      const s = fight();
      const a = at(s.p, 0);
      Object.assign(a, { kit, chill: 1, shock: 1, burn: 1, burnOwner: 1, up: [1, 2, 3, 4] });
      const guest = new GuestMotion();
      guest.receive(s, 0, null);

      for (let n = 0; n < 150; n += 1) {
        const keys = hero.spells.map((_, i) => i === slot && n === 10);
        const input = { x: 0.5, z: n % 50 < 25 ? -1 : 1, aim: { x: a.x + 4, z: a.z }, keys };
        const view = guest.advance(s, 0, input, 1 / 60, ((n + 1) * 1000) / 60);
        const b = { ...at(view.p, 0) };
        step(s, [input]);

        for (const key of [
          "x",
          "z",
          "fx",
          "fz",
          "cast",
          "hold",
          "leap",
          "auraT",
          "burn",
        ] as const) {
          assert.ok(Math.abs(b[key] - a[key]) < 1e-6, `${kind} ${key} at ${n}`);
        }

        assert.equal(altitude(b), altitude(a));
        assert.deepEqual([b.castSlot, b.aura, b.chill], [a.castSlot, a.aura, a.chill]);
      }
    }
  }
});

interface Sent {
  due: number;
  t: number;
  input: Input;
}

const speedOf = ({ dx, dz, dash }: Fighter) => Math.hypot(dx, dz) * (dash > 0 ? 27 : 1);

const online = (
  kit: number,
  slot: number,
  fps: number,
  lag: number,
  offset: number,
  retreat = false,
) => {
  const s = fight();
  at(s.p, 0).kit = kit;
  const gap = retreat ? at(at(heroes, kit).spells, slot).range - 0.02 : 6;
  const guest = new GuestMotion();
  const arming = createArming();
  let latest = snapshot(s);
  guest.receive(latest, 0, null);
  let view = guest.advance(latest, 0, {}, 0, 0);
  const sent: Sent[] = [];
  const worlds: { due: number; world: typeof latest; ack: number | null }[] = [];
  let held: Input = {};
  let pending: Input | undefined;
  let ack: number | null = null;
  let heard: number | undefined;
  let host = 0;
  let sends = 0;
  let replies = 0;
  let jerk = 0;
  let tap = false;

  for (let frame = 0; frame < fps * 3; frame += 1) {
    const now = (frame * 1000) / fps;
    const [packet] = sent;

    if (packet && packet.due <= now) {
      sent.shift();
      pending = latchInput(pending, packet.input);
      held = packet.input;
      heard = packet.t;
    }

    for (host += 1 / fps; host >= 1 / 60 - 1e-9; host -= 1 / 60) {
      step(s, [pending ?? held]);
      pending = undefined;

      if (heard !== undefined) {
        heard += 1000 / 60;
        ack = heard;
      }
    }

    const [world] = worlds;

    if (world && world.due <= now) {
      worlds.shift();
      latest = world.world;
      guest.receive(latest, 0, world.ack);
    }

    replies += 1000 / fps;

    if (replies >= 40) {
      replies -= 40;
      worlds.push({ due: now + lag, world: snapshot(s), ack });
    }

    const before = { ...at(view.p, 0) };
    const aim = { x: before.x + gap, z: before.z };

    if (frame === Math.round(fps / 2) + offset) {
      arming.pick(slot);
      arming.cast(aim);
      tap = slot === 1;
    }

    const ready = before.castSlot !== slot && at(before.cd, slot) <= 0.25;

    const idle = {
      x: retreat ? -1 : 0,
      z: retreat ? 0 : 0.5,
      aim,
      keys: heroes[0].spells.map(() => false),
    };

    const keys = [false, tap, false, false, false, false];
    const input = arming.apply({ ...idle, keys, dashTap: tap }, ready, 1 / fps);
    sends += 1000 / fps;

    const send = sends >= 40;

    if (send) {
      sends -= 40;
      sent.push({ due: now + lag, t: now - 1000 / fps, input });
      tap = false;
    }

    const seen = { ...input, dashTap: send && input.dashTap };
    view = guest.advance(latest, 0, seen, 1 / fps, now);
    const after = at(view.p, 0);
    const own = Math.max(7, ...[after, before].map(speedOf)) / 40;
    jerk = Math.max(jerk, Math.hypot(after.x - before.x, after.z - before.z) - own);
  }

  return {
    s,
    jerk,
    casts: s.events.filter((e) => (e.k === "cast" || e.k === "dash") && e.i === 0).length,
  };
};

test("over a slow line each spell a guest clicks is cast once, without a jerk", () => {
  for (const [kit, { spells }] of heroes.entries()) {
    for (const slot of [2, 3, 4, 5]) {
      for (const [fps, offset] of [
        [60, 0],
        [60, 2],
        [144, 5],
      ] as const) {
        const { casts, jerk } = online(kit, slot, fps, 60, offset);
        const { kind } = at(spells, slot);
        assert.equal(casts, 1, `${kind} at ${fps} fps`);
        assert.ok(jerk < 0.4, `${kind} jumps ${jerk} m at ${fps} fps`);
      }
    }
  }
});

test("a dash over a slow line starts at once and is not taken back before the host has it", () => {
  for (const kit of [0, 1, 3, 4]) {
    for (const lag of [90, 120, 150]) {
      for (const fps of [60, 120, 144]) {
        for (let offset = 8; offset < 16; offset += 1) {
          const { casts, jerk } = online(kit, 1, fps, lag, offset);
          assert.equal(casts, 1);
          assert.ok(jerk < 0.7, `${jerk} m at ${fps} fps, ${lag} ms, frame ${offset}`);
        }
      }
    }
  }
});

test("a guest who backs away from a mark at the rim still casts, at 75 ms each way", () => {
  for (const [kit, { spells }] of heroes.entries()) {
    for (const [slot, { area }] of spells.entries()) {
      if (slot < 2 || area === "self") {
        continue;
      }

      for (const offset of [0, 1, 2, 3]) {
        const { casts } = online(kit, slot, 60, 75, offset, true);
        assert.equal(casts, 1, `${at(spells, slot).kind} ${offset}`);
      }
    }
  }
});

test("a guest's early press is honoured on the same frame by the guest and by the host", () => {
  const idle = { keys: [false, false, false, false, false, false] };

  for (const [slot, clock] of [
    [0, "fire"],
    [1, "dash"],
    [6, "jump"],
  ] as const) {
    const s = fight();
    const a = at(s.p, 0);
    a.cd.fill(0.12);
    a.jumpCd = 0.12;
    const own = structuredClone(a);
    const keys = idle.keys.map((_, i) => i === slot);
    const tap = latchInput({ keys, jump: slot === 6, x: 1 }, { ...idle, x: 1 });

    for (let n = 0; n < 12; n += 1) {
      const input = n === 0 ? tap : { ...idle, x: 1 };
      step(s, [input]);
      predictMotion(own, input, 1 / 60, s.coverHp);
      assert.deepEqual([own.cd, own.air, own.dash], [a.cd, a.air, a.dash]);
      close(own.x, a.x);
    }

    assert.equal(s.events.filter((e) => e.k === clock && e.i === 0).length, 1);
  }
});
