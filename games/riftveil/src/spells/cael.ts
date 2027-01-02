import * as T from "three";
import { bladeSpot, reach } from "../abilities.ts";
import {
  crack,
  dust,
  dustRing,
  embers,
  flare as light,
  flash,
  impact,
  limb,
  rubble,
  rush,
  shards,
  sparks,
  streak,
  swirl,
  touch,
  trail,
} from "../fx/index.ts";
import type { Body, SpellFx, Stage } from "../fx/types.ts";
import type { Zone } from "../state.ts";
import { dart } from "./cael-bolt.ts";
import { guard, parry } from "./cael-guard.ts";
import { mark } from "./cael-marks.ts";
import { plate } from "./cael-plates.ts";
import { rift } from "./cael-rifts.ts";
import { swing, sword } from "./cael-swords.ts";
import { tear, wake } from "./cael-tears.ts";

const pale = "#bcd8de";
const jade = "#8fc4bd";
const wind = "#c6d0cc";
const steel = "#c3d0dc";
const iron = "#8d9dab";
const silver = "#d3dfe4";
const abyss = "#5f9fc4";
const lit = "#62d2ea";
const glass = "#bfe4f2";
const spark = "#ffe2bd";

const place = new T.Vector3();
const from = new T.Vector3();
const to = new T.Vector3();
const out = new T.Vector3();
const side = new T.Vector3();
const long = new T.Vector3();
const up = new T.Vector3(0, 1, 0);
const windy = new T.Color(pale).multiplyScalar(0.8);
const gloom = new T.Color(abyss).multiplyScalar(0.7);

const between = (a: number, b: number) => a + (b - a) * Math.random();
const headingOf = (way: T.Vector3) => Math.atan2(way.z, way.x);
const leftOf = (way: T.Vector3) => side.set(-way.z, 0, way.x);

const flare: SpellFx = {
  release: (stage, { body, way }) => {
    body.hand("right", place);
    long.copy(up).multiplyScalar(0.34).addScaledVector(leftOf(way), between(-0.2, 0.2));
    tear(stage, { at: place, color: pale, life: 0.16, long, wide: 0.07 });
    rush(stage, {
      at: place,
      color: pale,
      count: 4,
      length: [0.5, 1.1],
      life: [0.1, 0.2],
      radius: 0.12,
      way,
      width: [0.008, 0.02],
    });
  },
  bolt: (stage) => {
    const air = trail(stage, { color: lit, hot: 1, life: 0.2, solid: 0.55, width: 0.11 });
    const last = new T.Vector3();
    const lean = (Math.random() < 0.5 ? -1 : 1) * between(0.45, 0.8);
    const rip = dart(stage, lit, lean);

    return {
      end: (at) => {
        air.end();
        rip.end();
        shards(stage, {
          at: at ?? last,
          color: silver,
          count: at ? 5 : 3,
          life: [0.3, 0.55],
          size: [0.012, 0.03],
          speed: [1.5, 4],
          spread: 2,
        });
      },
      update: (at, way, age) => {
        last.copy(at);
        air.push(at);
        rip.move(at, way, age);
      },
    };
  },
  hit: (stage, { at, victim, way }) => {
    const lean = (Math.random() < 0.5 ? -1 : 1) * between(0.3, 0.5);
    const far = T.MathUtils.clamp(at.distanceTo(stage.camera.position) / 8, 0.9, 1.7);
    touch(stage, victim, lit, 0.4, 0.14);
    out.copy(way).setY(0.3).normalize();
    place.copy(at).addScaledVector(way, -0.25);
    flash(stage, { at: place, color: lit, life: 0.08, size: 0.55 * far, way });
    light(stage, { at: place, color: lit, distance: 5, intensity: 12, life: 0.16 });
    long
      .copy(up)
      .multiplyScalar(0.55 * far)
      .addScaledVector(leftOf(way), lean)
      .addScaledVector(way, 0.4);
    tear(stage, { at: place, color: lit, heat: 1.9, life: 0.3, long, wide: 0.15 * far });

    for (let i = 0; i < 5; i += 1) {
      const wide = (i - 2) * 0.24;
      from
        .copy(at)
        .addScaledVector(side, wide * 0.5)
        .addScaledVector(up, between(-0.2, 0.3));
      to.copy(from)
        .addScaledVector(out, between(1, 1.7) * far)
        .addScaledVector(side, wide * 1.6);
      streak(stage, {
        color: lit,
        from,
        heat: 1.4,
        life: between(0.2, 0.28),
        solid: 0.8,
        to,
        width: between(0.03, 0.055) * far,
      });
    }

    shards(stage, {
      at,
      color: lit,
      count: 11,
      heat: 0.8,
      life: [0.26, 0.5],
      long: [2, 4.5],
      size: [0.024 * far, 0.05 * far],
      speed: [5, 10],
      spread: 0.45,
      way: out,
    });
    sparks(stage, {
      at: place,
      color: spark,
      count: 8,
      life: [0.14, 0.32],
      size: [0.008, 0.015],
      speed: [4, 10],
      spread: 0.5,
      way: out,
    });
  },
};

const dash: SpellFx = {
  release: (stage, { aim, from: start, way }) => {
    leftOf(way);
    place.copy(start).setY(1.02);
    long.copy(up).multiplyScalar(1.15).addScaledVector(side, 0.12);
    tear(stage, { at: place, color: pale, life: 0.7, long, wide: 0.4 });
    light(stage, { at: place, color: pale, distance: 5, intensity: 7, life: 0.2 });

    for (let i = 0; i < 3; i += 1) {
      const along = 0.28 + i * 0.25;
      place
        .lerpVectors(start, aim, along)
        .addScaledVector(side, (i % 2 ? 1 : -1) * between(0.1, 0.3));
      place.y = between(0.7, 1.4);
      long.copy(way).multiplyScalar(between(0.55, 0.85)).addScaledVector(up, between(-0.18, 0.18));
      tear(stage, {
        at: place,
        color: pale,
        delay: along * 0.15,
        life: 0.3,
        long,
        wide: between(0.13, 0.2),
      });
    }

    place.copy(aim).addScaledVector(way, -0.45).setY(1.02);
    long.copy(up).multiplyScalar(1.05).addScaledVector(side, -0.1);
    tear(stage, { at: place, color: pale, delay: 0.1, life: 0.4, long, wide: 0.28 });

    for (let i = 0; i < 12; i += 1) {
      const turn = Math.random() * Math.PI * 2;
      to.copy(start).setY(1);
      from
        .copy(to)
        .addScaledVector(side, Math.cos(turn) * between(0.8, 1.4))
        .addScaledVector(up, Math.sin(turn) * 0.95);
      from.addScaledVector(way, between(-0.9, 0.1));
      streak(stage, {
        color: pale,
        delay: between(0.06, 0.26),
        from,
        life: 0.24,
        solid: 0.5,
        to,
        width: between(0.01, 0.03),
      });
    }

    shards(stage, {
      at: to,
      color: silver,
      count: 7,
      life: [0.4, 0.8],
      radius: 0.4,
      size: [0.012, 0.03],
      speed: [1, 3.5],
      spread: 0.8,
      way,
    });
  },
};

const SWEEP = 0.08;

const score = (
  stage: Stage,
  at: T.Vector3,
  heading: number,
  arc: number,
  far: number,
  size: number,
) => {
  rift(stage, {
    at,
    color: jade,
    glow: 0.2,
    length: far * arc * 2,
    life: 3.4,
    round: far,
    spread: SWEEP,
    turn: heading,
    wide: 0.5 * size,
  });
  const many = Math.round(far * arc * 5 * (stage.low ? 0.55 : 1));

  for (let i = 0; i < many; i += 1) {
    const u = (i + Math.random()) / many;
    const turn = heading + arc * (1 - 2 * u);

    const wide =
      (Math.random() < 0.3 ? between(0.6, 0.9) : between(0.22, 0.5)) *
      size *
      (0.5 + 0.6 * Math.sin(u * Math.PI));

    const off = far + (Math.random() < 0.6 ? 1 : -1) * 0.2 * size;

    const outer = off > far;

    plate(stage, {
      color: pale,
      deep: wide * 1.15,
      delay: Math.max(0, u - 0.4) * SWEEP + 0.01,
      falls: between(0.2, 0.32),
      heat: 0.16,
      hold: between(1.5, 2.2),
      length: wide * between(1.1, 1.7),
      peak: between(0.6, 1.05),
      thick: wide * between(0.24, 0.36),
      turn: turn + (outer ? 0 : Math.PI) + between(-0.3, 0.3),
      x: at.x + Math.cos(turn) * off,
      z: at.z + Math.sin(turn) * off,
    });
  }
};

const crescent: SpellFx = {
  windup: (stage, { body, spell }) => {
    swing(stage, {
      arc: spell.arc,
      body,
      color: iron,
      draws: spell.windup,
      reach: spell.range - 0.6,
    });
    limb(stage, body, "right", spell.windup + 0.15, { color: pale, hot: 0.2, width: 0.12 });
    body.chest(place);
    swirl(stage, {
      at: place,
      color: pale,
      count: 7,
      life: [0.22, 0.34],
      over: spell.windup * 0.6,
      radius: 1.15,
      solid: 0.5,
      tall: 1.1,
    });
  },
  release: (stage, { body, from: at, spell, way }) => {
    const { arc, range } = spell;
    const heading = headingOf(way);
    swing(stage, { arc, body, color: iron, reach: range - 0.6 });
    wake(stage, {
      arc,
      at,
      color: wind,
      heading,
      life: 0.8,
      reach: range - 0.9,
      since: SWEEP * 0.5,
      sweep: SWEEP,
    });
    score(stage, at, heading, arc * 0.94, range * 0.79, 1);
    score(stage, at, heading + 0.1, arc * 0.6, range * 0.5, 0.62);

    for (let i = 0; i < 9; i += 1) {
      const u = i / 8;
      const turn = heading + arc * 0.95 * (1 - 2 * u);
      out.set(Math.cos(turn), 0, Math.sin(turn));
      place
        .copy(at)
        .addScaledVector(out, range * 0.79)
        .setY(0.1);
      out.addScaledVector(up, 0.75).normalize();
      sparks(stage, {
        at: place,
        color: spark,
        count: 5,
        delay: u * SWEEP,
        life: [0.2, 0.5],
        size: [0.01, 0.02],
        speed: [3, 8],
        spread: 0.5,
        way: out,
      });
      dust(stage, {
        at: place,
        count: 2,
        delay: u * SWEEP + 0.02,
        density: 0.26,
        life: [0.4, 0.8],
        radius: 0.3,
        size: [0.4, 0.75],
        speed: [1, 2.6],
        spread: 0.5,
        way: out,
      });
      rubble(stage, {
        at: place,
        count: 2,
        delay: u * SWEEP,
        life: [1, 2],
        radius: 0.2,
        size: [0.02, 0.06],
        speed: [2, 5],
        spread: 0.5,
        way: out,
      });
    }

    stage.shake(at, 0.3);
  },
  hit: (stage, blow) => {
    impact(stage, { ...blow, color: windy });
    long.copy(leftOf(blow.way)).multiplyScalar(0.95).addScaledVector(up, 0.22);
    tear(stage, { at: blow.at, color: pale, life: 0.34, long, wide: 0.13 });
  },
};

const sky = 6.4;
const BLADES = 6;
const LEAD = 0.52;
const landing = (k: number) => 0.4 + 0.16 * k;

const drop = (stage: Stage, zone: Zone, k: number, delay: number, turn: number) => {
  const last = k === BLADES - 1;
  const spot = bladeSpot(zone, k);
  const ahead = Math.atan2(zone.fz, zone.fx);
  const inwards = Math.atan2(zone.z - spot.z, zone.x - spot.x);
  const lean = (last ? ahead : inwards) + Math.PI + between(-0.5, 0.5);
  const tilt = last ? 0.1 : between(0.12, 0.3);
  const high = last ? sky + 1.4 : sky + between(-0.5, 0.5);
  const tall = last ? 5.4 : between(3.4, 4);
  const hang = Math.min(0.34, Math.max(0.05, delay - 0.15));
  place.set(spot.x, 0, spot.z);
  sword(stage, {
    at: place,
    color: steel,
    delay,
    hang,
    high,
    hold: 2.5 - 0.12 * k + between(0, 0.3),
    lean,
    tall,
    tilt,
    turn,
  });
  out.set(Math.cos(lean) * Math.sin(tilt), Math.cos(tilt), Math.sin(lean) * Math.sin(tilt));
  from.copy(place).addScaledVector(out, high);
  long.set(zone.fz, 0.12, -zone.fx).multiplyScalar(tall * 0.36);
  tear(stage, {
    at: from,
    color: steel,
    delay: Math.max(0, delay - 0.18 - hang),
    life: hang + 0.42,
    long,
    wide: tall * 0.085,
  });

  for (let i = 0; i < 4; i += 1) {
    to.copy(place).addScaledVector(out, 0.5);
    to.x += between(-0.2, 0.2);
    to.z += between(-0.2, 0.2);
    streak(stage, {
      color: steel,
      delay: delay - 0.1,
      from,
      life: 0.26,
      share: 0.8,
      solid: 0.6,
      to,
      width: between(0.02, 0.05),
    });
  }
};

const bladefall: SpellFx = {
  windup: (stage, { body, spell }) => {
    limb(stage, body, "right", spell.windup + 0.2, { color: steel, hot: 0.25, width: 0.1 });
    body.hand("right", place);
    long.copy(up).multiplyScalar(0.55);
    tear(stage, { at: place, color: steel, life: spell.windup + 0.15, long, wide: 0.13 });
    swirl(stage, {
      at: place,
      climb: 0.9,
      color: steel,
      count: 6,
      life: [0.25, 0.4],
      over: 0.15,
      radius: 0.5,
      tall: 0.5,
    });
  },
  zone: (stage, first) => {
    let next = 0;
    const ahead = Math.atan2(first.fz, first.fx) + Math.PI / 2;
    const turns = Array.from({ length: BLADES }, () => ahead + between(-0.6, 0.6));
    const began = first.duration - first.life;

    for (const [k, turn] of turns.entries()) {
      const last = k === BLADES - 1;
      const { x, z } = bladeSpot(first, k);
      mark(stage, {
        color: lit,
        cut: last ? 1.7 : 1.2,
        seconds: Math.max(0.05, landing(k) - began),
        shadow: last ? 2 : 1.45,
        turn,
        x,
        z,
      });
    }

    return {
      end: () => {
        dust(stage, {
          at: place.set(first.x, 0.1, first.z),
          count: 5,
          density: 0.3,
          life: [0.8, 1.6],
          radius: first.radius * 0.6,
          size: [0.5, 0.9],
          speed: 0.5,
        });
      },
      update: (zone) => {
        const age = zone.duration - zone.life;

        while (next < BLADES && age >= landing(next) - LEAD) {
          drop(stage, zone, next, landing(next) - age, turns[next] ?? ahead);
          next += 1;
        }
      },
    };
  },
  strike: (stage, { at, radius }) => {
    const last = radius > 2;
    const many = last ? 9 : 5;
    place.copy(at).setY(0.15);
    flash(stage, { at: place, color: steel, life: 0.1, size: last ? 1.3 : 0.75 });
    light(stage, {
      at: place.setY(0.8),
      color: steel,
      distance: 7,
      intensity: last ? 34 : 14,
      life: 0.22,
    });
    place.setY(0.15);
    crack(stage, { at, life: 4.2, radius: radius * 1.05 });

    for (let i = 0; i < many; i += 1) {
      const turn = ((i + between(-0.3, 0.3)) / many) * Math.PI * 2;
      const deep = between(0.4, 0.62) * (last ? 1.35 : 1);
      const far = 0.22 * radius;

      plate(stage, {
        color: pale,
        deep,
        delay: 0.005,
        falls: between(0.18, 0.28),
        heat: 0.3,
        hold: between(1.7, 2.3),
        length: ((Math.PI * 2 * far) / many) * between(0.9, 1.3),
        peak: between(0.6, 1),
        thick: deep * between(0.24, 0.34),
        turn,
        x: at.x + Math.cos(turn) * far,
        z: at.z + Math.sin(turn) * far,
      });
    }

    sparks(stage, {
      at: place,
      color: spark,
      count: last ? 36 : 16,
      life: [0.25, 0.7],
      size: [0.01, 0.022],
      speed: [4, last ? 13 : 9],
      spread: 0.85,
    });
    rubble(stage, {
      at: place,
      count: last ? 16 : 7,
      life: [1.2, 2.4],
      radius: 0.25,
      size: [0.025, 0.08],
      speed: [2.5, 6],
      spread: 0.7,
    });
    dustRing(stage, {
      at: place,
      count: last ? 12 : 6,
      density: 0.4,
      life: [0.6, 1.3],
      radius: 0.3,
      size: [0.4, last ? 0.9 : 0.6],
      speed: [1.5, last ? 4.5 : 3],
    });
    stage.shake(at, last ? 0.55 : 0.24);

    if (last) {
      stage.shock(place, 0.5);
    }
  },
};

const burst = (stage: Stage, body: Body) => {
  body.chest(place);
  shards(stage, {
    at: place,
    color: silver,
    count: 20,
    life: [0.7, 1.5],
    radius: 1.1,
    size: [0.03, 0.085],
    speed: [1.5, 4],
    spread: 1.6,
  });
  swirl(stage, { at: place, color: silver, count: 8, life: [0.25, 0.4], radius: 1.4, tall: 1.4 });
};

const mirror: SpellFx = {
  windup: (stage, { body, spell }) => {
    body.chest(place);
    swirl(stage, {
      at: place,
      climb: 0.1,
      color: silver,
      count: 8,
      life: [0.18, 0.3],
      over: spell.windup,
      radius: 0.9,
      tall: 1.3,
      turn: -1,
    });
  },
  release: (stage, { body, from: at, seconds }) => {
    guard(stage, {
      body,
      color: glass,
      over: (one) => {
        burst(stage, one);
      },
      seconds,
    });
    place.copy(at).setY(0.1);
    dustRing(stage, {
      at: place,
      count: 9,
      density: 0.34,
      life: [0.5, 1],
      radius: 0.7,
      size: [0.3, 0.55],
      speed: [1.5, 3],
    });
    crack(stage, { at, life: 2.6, radius: 1.5 });
    place.setY(1);
    shards(stage, {
      at: place,
      color: silver,
      count: 8,
      life: [0.5, 1],
      radius: 0.8,
      size: [0.012, 0.03],
      speed: [1, 3],
      spread: 1.2,
    });
  },
  strike: (stage, { at, body, way }) => {
    parry(body, way);
    place.copy(at).addScaledVector(way, 1.5);
    flash(stage, { at: place, color: glass, life: 0.14, size: 1.7, way });
    light(stage, { at: place, color: glass, distance: 8, intensity: 30, life: 0.22 });
    long.copy(up).multiplyScalar(0.8).addScaledVector(leftOf(way), 0.45);
    tear(stage, { at: place, color: silver, life: 0.28, long, wide: 0.16 });
    sparks(stage, {
      at: place,
      color: spark,
      count: 22,
      life: [0.2, 0.5],
      size: [0.01, 0.02],
      speed: [5, 13],
      spread: 0.6,
      way,
    });
    shards(stage, {
      at: place,
      color: silver,
      count: 9,
      life: [0.5, 1],
      size: [0.02, 0.05],
      speed: [2, 6],
      spread: 0.8,
      way,
    });
    rush(stage, {
      at: place,
      color: silver,
      count: 6,
      flare: 0.5,
      length: [1.2, 2.4],
      radius: 0.3,
      way,
    });
    stage.shake(at, 0.22);
  },
};

const lift = (stage: Stage, at: T.Vector3, way: T.Vector3, length: number, delay: number) => {
  const heading = headingOf(way);

  for (const hand of [-1, 1]) {
    const deep = between(0.55, 0.85);
    place.copy(at).addScaledVector(leftOf(way), hand * between(0.5, 0.6));

    plate(stage, {
      color: lit,
      deep,
      delay: delay + between(0, 0.03),
      falls: between(0.16, 0.24),
      heat: 0.85,
      hold: between(2.1, 2.7),
      length,
      peak: between(0.75, 1.15),
      thick: between(0.16, 0.24),
      turn: heading + hand * Math.PI * 0.5,
      x: place.x,
      z: place.z,
    });
  }
};

const riftbreak: SpellFx = {
  windup: (stage, { body, from: at, spell, way }) => {
    for (const hand of ["left", "right"] as const) {
      limb(stage, body, hand, spell.windup + 0.2, { color: abyss, hot: 0.3, width: 0.11 });
    }

    rift(stage, {
      at,
      color: abyss,
      clean: true,
      glow: 0.7,
      length: 5,
      life: spell.windup + 0.5,
      spread: spell.windup,
      turn: headingOf(way),
      wide: 0.1,
    });

    for (let i = 0; i < 10; i += 1) {
      to.copy(at).addScaledVector(way, between(0.6, 4)).setY(0.04);
      from.copy(to).addScaledVector(leftOf(way), between(-1.3, 1.3)).setY(between(0.2, 1.3));
      streak(stage, {
        color: abyss,
        delay: between(0, spell.windup * 0.7),
        from,
        life: 0.26,
        solid: 0.55,
        to,
        width: between(0.012, 0.035),
      });
    }
  },
  zone: (stage, zone) => {
    const { duration, length, radius } = zone;
    const way = new T.Vector3(zone.fx, 0, zone.fz);
    const start = new T.Vector3(zone.x, 0, zone.z);
    const ground = new T.Vector3();
    const travel = duration;
    rift(stage, {
      at: start,
      clean: true,
      color: lit,
      glow: 1,
      length,
      life: 3.4,
      spread: travel,
      turn: headingOf(way),
      wide: radius * 0.62,
    });
    const steps = Math.max(2, Math.round(length / (stage.low ? 1.7 : 1.05)));

    for (let i = 0; i < steps; i += 1) {
      const along = (i + 0.5) / steps;
      lift(
        stage,
        ground.copy(start).addScaledVector(way, along * length),
        way,
        (length / steps) * 0.97,
        along * travel,
      );
    }

    const rips = stage.low ? 5 : 9;

    for (let i = 0; i < rips; i += 1) {
      const along = (i + 0.6) / rips;
      const hand = i % 2 ? 1 : -1;
      const tall = between(0.6, 0.95) * (i % 3 === 1 ? 1.35 : 0.85);
      ground
        .copy(start)
        .addScaledVector(way, along * length)
        .addScaledVector(leftOf(way), hand * 0.75);
      out
        .copy(way)
        .multiplyScalar(0.3)
        .addScaledVector(side, hand * between(0.35, 0.6))
        .addScaledVector(up, 1);
      long.copy(out).multiplyScalar(tall);
      place.copy(ground).addScaledVector(out, tall * 0.85);
      tear(stage, {
        at: place,
        color: lit,
        delay: along * travel,
        heat: 1.3,
        life: between(0.32, 0.5),
        long,
        wide: tall * between(0.15, 0.21),
      });
      ground.setY(0.1);
      out.normalize();
      dust(stage, {
        at: ground,
        color: "#8796a3",
        count: 1,
        delay: along * travel + 0.02,
        density: 0.2,
        life: [0.3, 0.55],
        radius: 0.3,
        size: [0.35, 0.6],
        speed: [1.5, 3.5],
        spread: 0.4,
        way: out,
      });
      shards(stage, {
        at: ground,
        color: "#26333d",
        count: 4,
        delay: along * travel,
        life: [0.6, 1.1],
        radius: 0.3,
        size: [0.02, 0.06],
        speed: [3, 7],
        spread: 0.45,
        way: out,
      });
      embers(stage, {
        at: ground,
        color: lit,
        count: 3,
        delay: 0.3 + along * travel,
        life: [0.9, 1.9],
        over: 1,
        radius: 0.5,
        speed: [0.4, 1.4],
      });
    }

    stage.shake(start, 0.7);
    const glow = { color: gloom, distance: 6, intensity: 16, position: ground };

    return {
      end: () => {
        light(stage, { at: ground, color: abyss, distance: 7, intensity: 14, life: 0.3 });
      },
      update: (now) => {
        ground.copy(start).addScaledVector(way, reach(now)).setY(0.7);
        stage.shine(glow);
      },
    };
  },
  hit: (stage, blow) => {
    impact(stage, { ...blow, color: gloom, force: Math.min(blow.force, 0.6) });
    stage.shock(blow.at, 0.55);
    long.copy(up).multiplyScalar(1.15).addScaledVector(leftOf(blow.way), 0.4);
    tear(stage, { at: blow.at, color: lit, heat: 1.5, life: 0.26, long, wide: 0.2 });
  },
};

const warm = (stage: Stage) => {
  const at = new T.Vector3(0, -40, 0);
  tear(stage, { at, color: pale, life: 0.01, long: up, wide: 0.1 });
  wake(stage, { arc: 1, at, color: pale, heading: 0, life: 0.01, reach: 1, since: 0, sweep: 0.01 });
  rift(stage, {
    at,
    color: pale,
    glow: 0,
    length: 1,
    life: 0.01,
    spread: 0.01,
    turn: 0,
    wide: 0.1,
  });
  sword(stage, {
    at,
    color: steel,
    delay: 0,
    hang: 0,
    high: 1,
    hold: 0.01,
    lean: 0,
    tall: 0.01,
    tilt: 0,
    turn: 0,
  });
  dart(stage, lit, 0).end();
  mark(stage, { color: lit, cut: 0.1, seconds: 0.01, shadow: 0.1, turn: 0, x: 0, z: 0 });
  plate(stage, {
    color: lit,
    deep: 0.02,
    delay: 0,
    falls: 0.01,
    heat: 0,
    hold: 0.01,
    length: 0.02,
    peak: 0,
    thick: 0.02,
    turn: 0,
    x: 0,
    z: 0,
  });
  const body = stage.body(0);
  swing(stage, { arc: 0, body, color: pale, draws: 0.01, reach: 0.01 });
  guard(stage, {
    body,
    color: silver,
    over: (one) => {
      one.chest(place);
    },
    seconds: 0.01,
  });
};

export const cael = {
  bladefall: { ...bladefall, warm },
  crescent: { ...crescent, warm },
  dash: { ...dash, warm },
  flare: { ...flare, warm },
  mirror: { ...mirror, warm },
  riftbreak: { ...riftbreak, warm },
} satisfies Record<string, SpellFx>;
