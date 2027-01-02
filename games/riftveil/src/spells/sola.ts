import * as T from "three";
import {
  beam,
  dust,
  dustRing,
  embers,
  flare,
  flash,
  limb,
  rush,
  shards,
  sparks,
  streak,
  touch,
  trail,
} from "../fx/index.ts";
import type { Body, Hit, SpellFx, Stage } from "../fx/types.ts";
import { dissolve, silhouette, spatter, warmBody } from "./sola-body.ts";
import { pool, tongue } from "./sola-glass.ts";
import { converge, daylight, loop, shaft, star, warmLight } from "./sola-light.ts";
import { disc, lance, warmRay } from "./sola-ray.ts";

const gold = "#ffc24a";
const pale = "#ffe3a6";
const honey = "#d98a24";
const powder = "#b98f4c";
const up = new T.Vector3(0, 1, 0);

const spot = new T.Vector3();
const from = new T.Vector3();
const to = new T.Vector3();
const over = new T.Vector3();
const past = new T.Vector3();
const side = new T.Vector3();
const lifted = new T.Vector3();
const middle = new T.Vector3();

const between = (a: number, b: number) => a + (b - a) * Math.random();

const gather = (stage: Stage, into: T.Vector3, count: number, reach: number, over_: number) => {
  const many = Math.ceil(count * (stage.low ? 0.6 : 1));

  for (let i = 0; i < many; i += 1) {
    const turn = Math.random() * Math.PI * 2;
    const rise = between(-0.3, 0.9);
    from
      .set(Math.cos(turn), rise, Math.sin(turn))
      .multiplyScalar(reach * between(0.7, 1.2))
      .add(into);
    from.y = Math.max(0.05, from.y);
    over.lerpVectors(from, into, 0.55);
    over.x += Math.cos(turn + 1.6) * reach * 0.35;
    over.z += Math.sin(turn + 1.6) * reach * 0.35;

    streak(stage, {
      color: pale,
      delay: (i / many) * over_,
      from,
      heat: 1.5,
      life: between(0.18, 0.3),
      over,
      solid: 0.8,
      to: into,
      width: between(0.012, 0.03),
    });
  }
};

const scald = (stage: Stage, { at, force, victim, way }: Hit, glows = true) => {
  const own = victim.index === stage.local;
  const far = own ? 0.6 : T.MathUtils.clamp(at.distanceTo(stage.camera.position) / 8, 0.9, 1.7);
  spot.copy(at).addScaledVector(way, -0.15);
  lifted.copy(way).setY(0.35).normalize();

  if (glows) {
    touch(stage, victim, gold, 0.35 + 0.6 * force, 0.16 + 0.2 * force);
  }

  flash(stage, { at: spot, color: gold, life: 0.1, size: (0.45 + 1.1 * force) * far, way });
  flare(stage, { at: spot, color: gold, distance: 6, intensity: 8 + 22 * force, life: 0.25 });

  sparks(stage, {
    at: spot,
    color: pale,
    cold: honey,
    count: 10 + 30 * force,
    drag: 3,
    life: [0.2, 0.45 + 0.35 * force],
    size: [0.008 * far, 0.018 * far],
    speed: [3, 7 + 9 * force],
    spread: 0.6,
    way: lifted,
  });

  if (force > 0.3) {
    rush(stage, {
      at: spot,
      color: pale,
      count: 4 + 7 * force,
      flare: 0.4,
      heat: 1.2,
      length: [1, 1.5 + 2 * force],
      radius: 0.32,
      way: lifted,
      width: [0.014 * far, 0.04 * far],
    });

    dust(stage, {
      at: spot,
      color: powder,
      count: own ? 1 : 3 + 3 * force,
      density: own ? 0.15 : 0.34,
      heat: 0.7,
      inner: gold,
      life: [0.4, 0.9],
      size: [0.2 * far, 0.42 * far],
      speed: [3, 7],
      spread: 0.4,
      way: lifted,
    });
  }

  if (force > 0.6) {
    stage.shock(spot, 0.4);
  }

  if (own) {
    stage.wound(0.25 + 0.7 * force);
  }

  stage.shake(at, own ? 0.14 + 0.4 * force : 0.04 + 0.25 * force * force);
};

const splash = (
  stage: Stage,
  at: T.Vector3,
  tall: number,
  lean: number,
  bend: { curl: number; tilt: number },
  time: { delay: number; hold: number },
) => {
  const wide = tall * between(0.17, 0.3);
  tongue(stage, { at, cool: between(0.3, 0.5), lean, tall, wide, ...bend, ...time });
  middle.copy(at).setY(Math.min(0.2, tall * 0.45));

  shards(stage, {
    at: middle,
    color: "#e0a33c",
    count: tall > 0.9 ? 4 : 2,
    delay: time.delay + time.hold - 0.02,
    heat: 0.12,
    life: [0.7, 1.3],
    radius: Math.min(0.3, tall * 0.28),
    size: [0.02, 0.03 + Math.min(1, tall) * 0.03],
    speed: [0.4, 1.4],
    spread: 1.6,
  });
};

const warm = (stage: Stage) => {
  const at = new T.Vector3(0, -40, 0);
  pool(stage, { at, life: 0.01, radius: 0.01 });
  tongue(stage, { at, curl: 0, hold: 0.01, lean: 0, tall: 0.01, tilt: 0, wide: 0.01 });
  warmLight(stage);
  warmBody(stage);
  warmRay(stage);
};

const spark: SpellFx = {
  release: (stage, { body, way }) => {
    body.hand("right", spot);
    flash(stage, { at: spot, color: gold, life: 0.07, size: 0.42, way });
    sparks(stage, {
      at: spot,
      color: pale,
      cold: honey,
      count: 6,
      life: [0.1, 0.25],
      size: [0.006, 0.012],
      speed: [2, 6],
      spread: 0.6,
      way,
    });
  },
  bolt: (stage) => {
    const sun = disc(stage, { color: gold, light: 7, size: 0.56 });
    const heat = trail(stage, { color: gold, hot: 1, life: 0.2, solid: 0.75, width: 0.15 });

    const twine = (stage.low ? [] : [0, Math.PI]).map((turn) => ({
      turn,
      wisp: trail(stage, { color: honey, hot: 0.55, life: 0.26, solid: 0.85, width: 0.055 }),
    }));

    const last = new T.Vector3();
    const across = new T.Vector3();

    return {
      end: (at) => {
        sun.end();
        heat.end();

        for (const { wisp } of twine) {
          wisp.end();
        }

        if (!at) {
          const fade = { color: pale, cold: honey, count: 8, life: [0.2, 0.5] as const };
          embers(stage, { ...fade, at: last, speed: [0.4, 1.6] });
        }
      },
      update: (at, way, age) => {
        last.copy(at);
        sun.move(at);
        heat.push(at);
        across.set(-way.z, 0, way.x);

        for (const { turn, wisp } of twine) {
          const angle = turn + age * 24;
          spot.copy(at).addScaledVector(across, Math.cos(angle) * 0.24);
          spot.y += Math.sin(angle) * 0.24;
          wisp.push(spot);
        }
      },
    };
  },
  hit: (stage, { at, victim, way }) => {
    const own = victim.index === stage.local;
    touch(stage, victim, gold, 0.5, 0.3);
    flash(stage, { at, color: gold, life: 0.08, size: own ? 0.5 : 1.1, way });
    const far = own ? 0.6 : T.MathUtils.clamp(at.distanceTo(stage.camera.position) / 8, 0.9, 1.7);
    const sun = disc(stage, { color: gold, light: 0, size: 0.4 * far, veil: own ? 0.5 : 1 });
    sun.move(spot.copy(at).addScaledVector(way, -0.35));
    sun.burst();
    spatter(stage, at, way, { count: stage.low || own ? 14 : 30, size: 0.1 * far });
    lifted.copy(way).setY(0.3).normalize();

    sparks(stage, {
      at,
      color: pale,
      cold: honey,
      count: 18,
      life: [0.25, 0.6],
      size: [0.014, 0.032],
      speed: [3, 9],
      spread: 0.5,
      way: lifted,
    });
  },
  warm,
};

const glide: SpellFx = {
  release: (stage, { body, from: start, way }) => {
    dissolve(stage, body, way, gold);
    spot.copy(start).setY(0.9);
    flare(stage, { at: spot, color: gold, distance: 6, intensity: 14, life: 0.22 });

    embers(stage, {
      at: spot,
      color: pale,
      cold: honey,
      count: 12,
      life: [0.6, 1.3],
      radius: 0.5,
      speed: [0.3, 1.4],
      way,
    });
  },
  warm,
};

const sunlance: SpellFx = {
  windup: (stage, { body, spell, way }) => {
    limb(stage, body, "right", spell.windup + 0.1, { color: pale, hot: 0.8, life: 0.18 });
    limb(stage, body, "left", spell.windup + 0.1, { color: pale, hot: 0.8, life: 0.18 });
    body.chest(spot).addScaledVector(way, 0.5);
    gather(stage, spot, 20, 1.9, spell.windup * 0.75);
    flare(stage, { at: spot, color: gold, intensity: 16, life: 0.2, rise: spell.windup });
  },
  zone: (stage, zone) => {
    const way = new T.Vector3(zone.fx, 0, zone.fz);
    const start = new T.Vector3(zone.x, 0, zone.z);
    const { length, radius } = zone;
    side.set(-way.z, 0, way.x);
    const heading = Math.atan2(way.z, way.x);
    from.copy(start).addScaledVector(way, 0.7).setY(1.25);
    to.copy(start).addScaledVector(way, length).setY(0.75);
    lance(stage, { color: gold, from, life: 0.38, to, wide: radius * 1.05 });
    const mouth = disc(stage, { color: gold, light: 0, size: 1.35, veil: 0.85 });
    mouth.move(from);
    spot.copy(start).addScaledVector(way, 0.5);

    pool(stage, {
      at: spot,
      cool: 1.5,
      length: length - 0.5,
      life: 4.2,
      radius,
      spread: 0.09,
      way,
    });

    const steps = Math.ceil(length * (stage.low ? 0.6 : 1));

    for (let i = 0; i < steps; i += 1) {
      const along = ((i + Math.random()) / steps) * (length - 1.2) + 1;
      const hand = Math.random() < 0.5 ? -1 : 1;
      spot
        .copy(start)
        .addScaledVector(way, along)
        .addScaledVector(side, hand * radius * between(0.35, 0.62));
      const tall = between(0.3, 0.75);
      const lean = heading + hand * between(0.5, 1.2);
      const bend = { curl: between(0.5, 1.2), tilt: between(0.1, 0.5) };
      const delay = (along / length) * 0.09 + Math.random() * 0.05;
      splash(stage, spot, tall, lean, bend, { delay, hold: between(1.5, 2.6) });
    }

    for (let along = 1.5; along < length; along += stage.low ? 3.4 : 1.9) {
      spot.copy(start).addScaledVector(way, along).setY(0.15);

      sparks(stage, {
        at: spot,
        color: pale,
        cold: honey,
        count: 7,
        delay: (along / length) * 0.07,
        life: [0.35, 0.9],
        radius: 0.4,
        size: [0.01, 0.024],
        speed: [2, 6],
        spread: 0.6,
      });

      dust(stage, {
        at: spot,
        color: powder,
        count: 1,
        delay: 0.08 + (along / length) * 0.07,
        density: 0.14,
        inner: gold,
        life: [0.8, 1.5],
        radius: 0.5,
        rise: 0.5,
        size: [0.4, 0.75],
        speed: [0.4, 1.2],
      });
    }

    const shine = {
      color: new T.Color(gold),
      distance: 13,
      intensity: 0,
      position: new T.Vector3(),
    };

    shine.position
      .copy(start)
      .addScaledVector(way, Math.min(length * 0.6, 7))
      .setY(1);
    stage.shake(start, 0.3);

    return {
      end: () => {
        mouth.end();
        flare(stage, { at: shine.position, color: gold, distance: 10, intensity: 20, life: 0.3 });
      },
      update: ({ duration, life }) => {
        if (duration - life > 0.16) {
          mouth.end();
        }

        shine.intensity = 20 + 40 * Math.max(0, life / duration);
        stage.shine(shine);
      },
    };
  },
  hit: (stage, hit) => {
    scald(stage, hit);
  },
  warm,
};

const coronaReach = 5.2;

const corona: SpellFx = {
  windup: (stage, { body, spell }) => {
    body.chest(spot);
    gather(stage, spot, 22, 2.4, spell.windup * 0.6);
    touch(stage, body, gold, 0.5, spell.windup + 0.1);
  },
  release: (stage, { body, from: start }) => {
    body.chest(middle);
    const many = stage.low ? 9 : 12;
    const begin = Math.random() * 6.28;
    flash(stage, { at: middle, color: gold, life: 0.1, size: 1.5 });
    flare(stage, { at: middle, color: gold, distance: 12, intensity: 42, life: 0.4 });
    touch(stage, body, gold, 1, 0.45);

    pool(stage, { at: start, cool: 0.6, life: 4.2, radius: 0.95, spread: 0.1 });

    for (let i = 0; i < many; i += 1) {
      const turn = begin + ((i + between(-0.25, 0.25)) / many) * Math.PI * 2;
      const great = i % 3 === 0;
      const far = coronaReach * between(0.96, 1);
      side.set(Math.cos(turn), 0, Math.sin(turn));
      to.copy(start).addScaledVector(side, far).setY(0.05);
      const close = to.distanceTo(stage.camera.position) < 5.5 ? 0.45 : 1;
      const high = (great ? between(2.4, 3.2) : between(0.9, 2)) * close;
      const delay = Math.random() * 0.05;
      const lash = between(0.1, 0.16);
      from.copy(middle).addScaledVector(side, 0.2);
      from.y += between(-0.35, 0.25);
      over.copy(from).addScaledVector(side, far * 0.12);
      over.y += high * 1.15;
      past.copy(start).addScaledVector(side, far * 0.95);
      past.y = high * 1.25;
      const width = great ? between(0.5, 0.65) : between(0.26, 0.42);
      const life = great ? between(0.75, 0.95) : between(0.5, 0.75);
      loop(stage, { color: gold, delay, from, lash, life, over, past, to, width });
      spot.copy(start).addScaledVector(side, 0.5);

      pool(stage, {
        at: spot,
        cool: 0.5,
        delay: delay + 0.03,
        length: far - 0.5,
        life: between(3, 4),
        point: 1,
        radius: great ? 0.56 : 0.4,
        spread: lash,
        way: side,
      });

      sparks(stage, {
        at: to,
        color: pale,
        cold: honey,
        count: great ? 10 : 5,
        delay: delay + lash,
        life: [0.3, 0.8],
        size: [0.01, 0.022],
        speed: [2, 6],
        spread: 0.7,
      });

      if (great) {
        const bend = { curl: between(0.5, 1), tilt: between(0, 0.3) };
        const time = { delay: delay + lash, hold: between(1.6, 2.4) };
        to.addScaledVector(side, -0.3).setY(0);
        splash(stage, to, between(0.6, 0.95), turn, bend, time);
      }
    }

    spot.copy(start).setY(0.1);

    dustRing(stage, {
      at: spot,
      color: powder,
      count: 16,
      density: 0.34,
      drag: 3.2,
      heat: 0.8,
      inner: gold,
      life: [0.6, 1.2],
      radius: 0.7,
      size: [0.4, 0.8],
      speed: [6, 12],
    });

    embers(stage, {
      at: middle,
      color: pale,
      cold: honey,
      count: 26,
      life: [0.9, 2],
      radius: 1.4,
      speed: [0.6, 2.4],
      spread: 3,
    });

    stage.shock(middle, 0.8);
    stage.shake(start, 0.45);
  },
  hit: (stage, hit) => {
    scald(stage, hit);
  },
  warm,
};

const dawnHeight = 3.7;

const mend = (stage: Stage, sun: T.Vector3, body: Body) => {
  body.chest(to);
  touch(stage, body, gold, 0.16, 0.4);

  for (let i = 0; i < 5; i += 1) {
    over.lerpVectors(sun, to, 0.5);
    over.x += between(-0.8, 0.8);
    over.y += between(0.1, 0.9);
    over.z += between(-0.8, 0.8);

    streak(stage, {
      color: pale,
      delay: i * 0.03,
      from: sun,
      heat: 1.6,
      life: between(0.35, 0.5),
      over,
      solid: 0.85,
      to,
      width: between(0.025, 0.05),
    });
  }

  embers(stage, {
    at: body.foot(spot).setY(0.2),
    color: pale,
    cold: gold,
    count: 9,
    gravity: -1.6,
    life: [0.7, 1.3],
    radius: 0.45,
    size: [0.012, 0.026],
    speed: [0.4, 1.2],
  });
};

const whip = (stage: Stage, sun: T.Vector3) => {
  for (let i = 0; i < 3; i += 1) {
    const turn = Math.random() * 6.28;
    const far = between(0.7, 1.2);
    side.set(Math.cos(turn), 0, Math.sin(turn));
    from
      .copy(sun).addScaledVector(side, 0.35);
    over.copy(from).addScaledVector(side, far * 0.5);
    over.y += far * 0.9;
    past.copy(from).addScaledVector(side, far);
    past.y += between(-0.1, 0.5);
    to.copy(from).addScaledVector(side, far * 0.45);
    to.y -= 0.55;
    loop(stage, { color: gold, from, lash: 0.16, life: 0.5, over, past, to, width: 0.13 });
  }
};

const daybreak: SpellFx = {
  windup: (stage, { aim, body, spell }) => {
    limb(stage, body, "right", spell.windup + 0.25, { color: pale, hot: 0.7, life: 0.25 });
    limb(stage, body, "left", spell.windup + 0.25, { color: pale, hot: 0.7, life: 0.25 });
    spot.copy(aim).setY(0.3);
    gather(stage, spot, 14, 2.2, spell.windup * 0.7);
  },
  zone: (stage, zone) => {
    const floor = new T.Vector3(zone.x, 0, zone.z);
    const at = new T.Vector3(zone.x, 0.2, zone.z);
    const ball = star(stage, gold, 0.68);
    const day = daylight(stage, floor, gold, zone.radius);
    const begin = Math.random() * 6.28;
    let beats = 0;
    let since = 0;
    pool(stage, { at: floor, cool: 2.2, life: 6, radius: 0.95, spread: 2.6 });
    flash(stage, { at, color: gold, life: 0.14, size: 1.3 });

    return {
      end: () => {
        ball.end();
        day.end();

        embers(stage, {
          at,
          color: pale,
          cold: honey,
          count: 34,
          gravity: 1.1,
          life: [1.2, 2.6],
          radius: 0.35,
          size: [0.01, 0.026],
          speed: [0.5, 2.2],
          spread: 3,
        });
      },
      update: ({ duration, life }, dt) => {
        const age = duration - life;
        const risen = 1 - (1 - Math.min(1, age / 0.55)) ** 3;
        at.y = 0.2 + (dawnHeight - 0.2) * risen + Math.sin(age * 2.1) * 0.05 * risen;
        at.x = zone.x + Math.cos(begin + age * 2.4) * 0.45 * risen;
        at.z = zone.z + Math.sin(begin + age * 2.4) * 0.45 * risen;
        ball.move(at);
        day.lamp(at.x - zone.x, 1.9 + 0.28 * risen, at.z - zone.z);
        const beat = Math.floor((age + 0.015) / 0.5);

        if (beat > beats) {
          beats = beat;
          ball.beat();
          day.beat();
          whip(stage, at);
        }

        since += dt;

        if (since < 0.13) {
          return;
        }

        since = 0;

        sparks(stage, {
          at,
          bounce: 0.15,
          color: pale,
          cold: honey,
          count: 1,
          drag: 0.3,
          life: [0.7, 0.9],
          radius: 0.25,
          size: [0.022, 0.036],
          speed: [0.1, 0.6],
          stretch: 0.05,
          way: up,
        });

        embers(stage, {
          at: floor,
          color: pale,
          cold: honey,
          count: 2,
          life: [1, 1.9],
          radius: zone.radius * 0.9,
          size: [0.008, 0.02],
          speed: [0.3, 0.9],
        });
      },
    };
  },
  strike: (stage, { at, body, radius }) => {
    from.copy(at).setY(dawnHeight);
    body.foot(spot);

    if (body.alive && spot.distanceTo(at) < radius + 0.45) {
      past.copy(from);
      mend(stage, past, body);
    }
  },
  hit: (stage, { at, victim, way }) => {
    touch(stage, victim, gold, 0.4, 0.25);
    sparks(stage, {
      at,
      color: pale,
      cold: honey,
      count: 9,
      gravity: -2,
      life: [0.3, 0.7],
      radius: 0.3,
      size: [0.008, 0.018],
      speed: [1, 3],
      spread: 1.4,
      way: up,
    });
    flash(stage, { at, color: gold, life: 0.08, size: 0.5, way });
  },
  warm,
};

const zenith: SpellFx = {
  windup: (stage, { body, spell }) => {
    limb(stage, body, "right", spell.windup + 0.5, { color: pale, hot: 1, life: 0.3, width: 0.11 });
    body.hand("right", spot);
    gather(stage, spot, 14, 1.6, spell.windup * 0.7);
  },
  release: (stage, { body }) => {
    body.hand("right", from);
    to.copy(from).setY(from.y + 16);
    beam(stage, { color: gold, from, life: 0.35, run: 0.1, to, width: 0.16 });
    flash(stage, { at: from, color: gold, life: 0.12, size: 0.9, way: up });
  },
  zone: (stage, zone) => {
    const floor = new T.Vector3(zone.x, 0, zone.z);
    const { duration, radius } = zone;
    converge(stage, { at: floor, color: gold, count: 6, radius, time: duration });
    let since = 0;

    return {
      end: () => {
        embers(stage, {
          at: floor,
          color: pale,
          cold: honey,
          count: 12,
          life: [0.5, 1],
          radius: 0.6,
          speed: [1, 3],
        });
      },
      update: ({ life }, dt) => {
        since += dt;

        if (since < 0.05) {
          return;
        }

        since = 0;
        const near = Math.max(0.3, radius * (life / duration));

        embers(stage, {
          at: floor,
          color: pale,
          cold: honey,
          count: 3,
          gravity: -5,
          life: [0.5, 0.9],
          radius: near,
          size: [0.01, 0.022],
          speed: [0.4, 1.5],
          stretch: 0.04,
          wander: 0.05,
        });
      },
    };
  },
  strike: (stage, { at, radius }) => {
    const within =
      stage.local >= 0 && stage.body(stage.local).foot(spot).distanceTo(at) < radius + 1;

    shaft(stage, at, gold, radius * 0.97, 0.85, within ? 0.45 : 1);
    pool(stage, { at, cool: 0.95, life: 4.6, radius, spread: 0.16 });
    spot.copy(at).setY(0.5);
    flare(stage, { at: spot, color: gold, distance: 17, intensity: within ? 45 : 110, life: 0.7 });

    if (!within) {
      flash(stage, { at: spot, color: gold, life: 0.14, size: 2.6 });
    }

    for (const ring of [
      { from: 0.66, many: 20, tall: 2.3, to: 0.84 },
      { from: 0.3, many: 8, tall: 1.1, to: 0.55 },
    ]) {
      const many = Math.round(ring.many * (stage.low ? 0.6 : 1));
      const begin = Math.random() * 6.28;

      for (let i = 0; i < many; i += 1) {
        const turn = begin + ((i + between(-0.35, 0.35)) / many) * Math.PI * 2;
        const far = between(ring.from, ring.to) * radius;
        spot.set(at.x + Math.cos(turn) * far, 0, at.z + Math.sin(turn) * far);
        const tall = ring.tall * between(0.3, 1) ** 1.3 * (Math.random() < 0.25 ? 1.45 : 1);
        const bend = { curl: between(0.35, 1), tilt: between(-0.05, 0.3) };
        const time = { delay: 0.03 + far * 0.02 + Math.random() * 0.05, hold: between(2, 3.1) };
        splash(stage, spot, tall, turn + between(-0.3, 0.3), bend, time);
      }
    }

    spot.copy(at).setY(0.3);

    sparks(stage, {
      at: spot,
      color: pale,
      cold: honey,
      count: 56,
      life: [0.5, 1.3],
      radius: radius * 0.6,
      size: [0.012, 0.03],
      speed: [5, 13],
      spread: 0.55,
    });

    dustRing(stage, {
      at: spot,
      color: powder,
      count: 15,
      density: 0.36,
      heat: 1,
      inner: gold,
      life: [0.8, 1.6],
      radius: radius * 0.7,
      size: [0.5, 1],
      speed: [2, 5],
    });

    embers(stage, {
      at: spot,
      color: pale,
      cold: honey,
      count: 40,
      gravity: -0.5,
      life: [1.4, 3],
      radius: radius * 0.8,
      size: [0.01, 0.024],
      speed: [0.6, 3],
    });

    stage.shock(spot, within ? 0.4 : 1);
    stage.shake(at, 0.85);
  },
  hit: (stage, hit) => {
    scald(stage, hit, false);
    silhouette(stage, hit.victim);
  },
  warm,
};

export const sola = { spark, glide, sunlance, corona, daybreak, zenith } satisfies Record<
  string,
  SpellFx
>;
