import assert from "node:assert/strict";
import { test } from "node:test";

import { COURSE_SNAP_PX, courseStart, courseX, followCourse } from "../src/net/course.ts";
import { RivalMotion } from "../src/net/rival-motion.ts";
import type { DragonPose } from "../src/net/rival-motion.ts";
import { FLAP_VELOCITY, GRAVITY, MAX_TILT, PIPE_SPEED, tiltFor } from "../src/shared/constants.ts";

const FRAME = 1000 / 60;

const noise = (i: number) => {
  const s = Math.sin(i * 12.9898) * 43_758.5453;

  return s - Math.floor(s);
};

test("a race carries the host's course on from where it stands, at PIPE_SPEED on the room's clock", () => {
  const now = 1_760_000_000_000;
  const start = courseStart(1234.5, now);
  assert.ok(Math.abs(courseX(start, now) - 1234.5) < 0.1, "no jump as the race begins");
  assert.ok(Math.abs(courseX(start, now + 1000) - (1234.5 + PIPE_SPEED)) < 0.1);
});

const ride = (start: number, x: number, from: number, frames: number) => {
  const xs: number[] = [];
  let at = x;

  for (let f = 1; f <= frames; f += 1) {
    at = followCourse(at, courseX(start, from + f * FRAME), true);
    xs.push(at);
  }

  return xs;
};

test("back into a race the host held, a flying guest's pipes halt, never reverse, then ride the room's clock", () => {
  const before = courseStart(0, 10_000);
  const x = courseX(before, 20_000);
  const after = before + 2000;
  const xs = ride(after, x, 20_000, 180);
  let prev = x;
  let held = 0;

  for (const next of xs) {
    assert.ok(next >= prev, `ran backwards by ${prev - next}`);
    held += next === prev ? 1 : 0;
    prev = next;
  }

  assert.ok(Math.abs(held * FRAME - 2000) <= 2 * FRAME, `held ${held * FRAME} ms`);
  assert.equal(xs.at(-1), courseX(after, 20_000 + 180 * FRAME), "then exactly on the room's line");
});

test("a course a trunk spacing behind, any course ahead, and any while not flying are adopted at once", () => {
  assert.equal(followCourse(2000, 2000 - COURSE_SNAP_PX, true), 2000 - COURSE_SNAP_PX);
  assert.equal(followCourse(2000, 2300, true), 2300);
  assert.equal(followCourse(2000, 1700, false), 1700);
});

const T0 = 1_760_000_000_000;

const pose = (y: number, vy = 0, live = true) => ({ live, vy, y });

const arc = (t: number) => 300 + (FLAP_VELOCITY * t) / 1000 + (GRAVITY * t * t) / 2e6;

const CLIMB_MS_PER_PX = 10;

test("a rival's flap-and-dive renders as a smooth arc over a long, jittery relay", () => {
  const motion = new RivalMotion();
  const arrivals: { at: number; t: number }[] = [];

  for (let i = 0; i <= 24; i += 1) {
    const t = i * 50;
    arrivals.push({ at: 5000 + t + 150 + noise(i) * 45, t });
  }

  let next = 0;
  const ys: number[] = [];

  for (let now = 5000; now < 6200; now += FRAME) {
    while (next < arrivals.length && (arrivals[next]?.at ?? Infinity) <= now) {
      const arrival = arrivals[next];

      if (arrival) {
        const vy = FLAP_VELOCITY + (GRAVITY * arrival.t) / 1000;
        motion.push(T0 + arrival.t, 0, pose(Math.round(arc(arrival.t)), Math.round(vy)), now);
      }

      next += 1;
    }

    if (now >= 5500) {
      const drawn = motion.sample(now);
      assert.ok(drawn);
      ys.push(drawn.y);
    }
  }

  assert.ok((ys[0] ?? 0) < 300 && (ys.at(-1) ?? 0) > 300, "rose, then dived");

  for (let i = 2; i < ys.length; i += 1) {
    const step = (ys[i] ?? 0) - (ys[i - 1] ?? 0);
    const before = (ys[i - 1] ?? 0) - (ys[i - 2] ?? 0);
    assert.ok(Math.abs(step - before) < 4, `frame ${i}: step ${step} after ${before}`);
  }
});

test("a crash flies on into the wreck and greys out mid-blend, without skipping ahead", () => {
  const motion = new RivalMotion();

  const samples: [number, DragonPose][] = [
    [0, pose(100, 200)],
    [50, pose(110, 290)],
    [100, pose(120, 380)],
    [150, pose(124, 380, false)],
    [200, pose(124, 380, false)],
  ];

  for (const [t, p] of samples) {
    motion.push(T0 + t, 0, p, t + 1000);
  }

  const early = motion.sample(1000 + 100 + 120);
  const late = motion.sample(1000 + 100 + 130);
  assert.ok(early && late);
  assert.equal(early.live, true);
  assert.equal(late.live, false);
  assert.ok(Math.abs(early.y - 121.6) < 1e-9, `early y ${early.y}`);
  assert.ok(Math.abs(late.y - 122.4) < 1e-9, `late y ${late.y}`);
});

test("a respawn appears where it happened once render time reaches it, never early and never gliding", () => {
  const motion = new RivalMotion();

  for (let i = 0; i <= 4; i += 1) {
    motion.push(T0 + i * 50, 0, pose(600, 0, false), i * 50 + 1000);
  }

  motion.push(T0 + 250, 1, pose(200, 0, false), 1250);
  assert.equal(motion.sample(1250), null, "not drawn before its new life");
  const at = motion.renderTime(1250);
  const shown = motion.sample(1250 + (T0 + 250 - at));
  assert.equal(shown?.y, 200, "appears at the respawn point");
  assert.equal(motion.sample(1250 + (T0 + 290 - at))?.y, 200, "and holds there, no glide back");

  const flight = new RivalMotion();

  for (const [t, y] of [
    [0, 200],
    [50, 240],
  ] as const) {
    flight.push(T0 + t, 0, pose(y), t + 1000);
  }

  flight.push(T0 + 350, 0, pose(440), 1350);
  const mid = flight.sample(1350 + 100 - 150)?.y ?? Number.NaN;
  assert.ok(mid > 240 && mid < 440, `blended across the hitch: ${mid}`);
});

const PERIOD = 400;
const FLAP_AT = 137;
const KICK = (-GRAVITY * PERIOD) / 2000;

const flappy = (t: number) => {
  const s = ((((t - FLAP_AT) % PERIOD) + PERIOD) % PERIOD) / 1000;

  return { vy: KICK + GRAVITY * s, y: 300 + KICK * s + (GRAVITY * s * s) / 2 };
};

const fly = (arrive: (t: number) => number | null, until: number) => {
  const motion = new RivalMotion();
  const arrivals: { at: number; t: number }[] = [];

  for (let t = 0; t <= until; t += 50) {
    const at = arrive(t);

    if (at !== null) {
      arrivals.push({ at, t });
    }
  }

  arrivals.sort((a, b) => a.at - b.at);
  let next = 0;
  const frames: { error: number | null; y: number | null }[] = [];

  for (let now = 0; now < until; now += FRAME) {
    while (next < arrivals.length && (arrivals[next]?.at ?? Infinity) <= now) {
      const arrival = arrivals[next];

      if (arrival) {
        const truth = flappy(arrival.t);
        motion.push(T0 + arrival.t, 0, pose(Math.round(truth.y), Math.round(truth.vy)), now);
      }

      next += 1;
    }

    const drawn = motion.sample(now);
    const at = motion.renderTime(now) - T0;
    frames.push(
      drawn
        ? { error: at >= 0 ? drawn.y - flappy(at).y : null, y: drawn.y }
        : { error: null, y: null },
    );
  }

  return frames;
};

const worstStep = (frames: { y: number | null }[]) => {
  let worst = 0;

  for (let i = 1; i < frames.length; i += 1) {
    const a = frames[i - 1]?.y;
    const b = frames[i]?.y;

    if (a !== null && a !== undefined && b !== null && b !== undefined) {
      worst = Math.max(worst, Math.abs(b - a));
    }
  }

  return worst;
};

const FLIGHT_STEP_PX = 7;

test("a flap between two ticks is drawn where and when it happened, on the arc", () => {
  const frames = fly((t) => 1000 + t + 80 + noise(t) * 40, 4000);
  const errors = frames.flatMap((f) => (f.error === null ? [] : [Math.abs(f.error)]));
  assert.ok(errors.length > 150);
  assert.ok(Math.max(...errors) < 1.5, `off the arc by ${Math.max(...errors)} px`);
  assert.ok(worstStep(frames) < FLIGHT_STEP_PX, `stepped ${worstStep(frames)} px`);
});

test("a stall that hides a flap coasts on, then settles back onto the arc at a bounded pace", () => {
  const frames = fly((t) => (t >= 2000 && t < 2250 ? 3300 + t / 1000 : 1000 + t + 60), 4500);
  assert.ok(
    frames.some((f) => f.error !== null && Math.abs(f.error) > 10),
    "the stall starved",
  );
  assert.ok(worstStep(frames) < FLIGHT_STEP_PX + 8, `stepped ${worstStep(frames)} px`);
  const settled = frames.slice(Math.round(3700 / FRAME));
  assert.ok(
    settled.every((f) => f.error !== null && Math.abs(f.error) < 1.5),
    "back on the arc",
  );
});

test("a dropped link's late burst is never drawn: the dragon is lost, then back on its arc", () => {
  const frames = fly(
    (t) => (t >= 2000 && t < 5000 ? 1000 + 5000 + 60 + t / 1000 : 1000 + t + 60),
    8000,
  );

  const outage = frames.slice(Math.round(3400 / FRAME), Math.round(6000 / FRAME));
  assert.ok(
    outage.some((f) => f.y === null),
    "not drawn while the signal is lost",
  );
  assert.ok(
    frames.every((f) => f.y === null || f.error === null || Math.abs(f.error) < 40),
    "never drawn off the arc by more than one coast",
  );
  assert.ok(worstStep(frames) < FLIGHT_STEP_PX, `stepped ${worstStep(frames)} px`);
  assert.ok(
    frames.slice(Math.round(7000 / FRAME)).every((f) => f.y !== null),
    "and drawn again",
  );
});

test("back from a drop by a slower route, a rival is drawn as far behind as before", () => {
  const motion = new RivalMotion();
  const DROP = 6000;
  const BACK = 6500;
  const END = 13_000;
  const arrivals: { at: number; t: number }[] = [];
  let last = 0;

  for (let t = 0; t < END; t += 50) {
    const at = Math.max(last, t + (t < DROP ? 30 : 110) + noise(t) * 20);

    if (at < DROP || (t >= DROP && at >= BACK)) {
      arrivals.push({ at, t });
      last = at;
    }
  }

  let next = 0;
  let newest = Number.NaN;
  let relearned = false;
  const trail: { at: number; ms: number }[] = [];

  for (let now = 0; now < END; now += FRAME) {
    if (now >= BACK && !relearned) {
      motion.relearn();
      relearned = true;
    }

    let landed: { at: number; t: number } | undefined;

    while (next < arrivals.length && (arrivals[next]?.at ?? Infinity) <= now) {
      landed = arrivals[next];
      next += 1;
    }

    if (landed) {
      motion.push(T0 + landed.t, 0, pose(landed.t / CLIMB_MS_PER_PX), now);
      newest = landed.t;
    }

    const drawn = motion.sample(now);

    if (drawn) {
      trail.push({ at: now, ms: newest - drawn.y * CLIMB_MS_PER_PX });
    }
  }

  const mean = (from: number, to: number) => {
    const span = trail.filter((f) => f.at >= from && f.at < to);

    return span.reduce((sum, f) => sum + f.ms, 0) / span.length;
  };

  const before = mean(DROP - 1500, DROP);
  assert.ok(before > 50, `trails the fast route by ${before} ms`);

  for (let from = BACK + 500; from < END; from += 500) {
    const after = mean(from, from + 500);
    assert.ok(
      Math.abs(after - before) < 15,
      `${(from - BACK) / 1000} s back: trails by ${after} ms, ${before} before the drop`,
    );
    const dry = trail.filter((f) => f.at >= from && f.at < from + 500 && f.ms < 0).length;
    assert.equal(dry, 0, `${(from - BACK) / 1000} s back: ${dry} frames drawn past the newest`);
  }
});

test("rivals pitch from their interpolated speed, bounded like your own dragon", () => {
  assert.equal(tiltFor(FLAP_VELOCITY), -MAX_TILT);
  assert.equal(tiltFor(0), 0);
  assert.equal(tiltFor(10_000), MAX_TILT);
  assert.ok(tiltFor(300) > 0 && tiltFor(300) < MAX_TILT);
});
