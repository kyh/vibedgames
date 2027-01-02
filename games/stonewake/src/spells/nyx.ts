import * as T from "three";
import {
  crack,
  dust,
  dustRing,
  flare,
  flash,
  impact,
  limb,
  orb,
  rubble,
  shards,
  slab,
  sparks,
  streak,
  swirl,
  touch,
  trail,
} from "../fx/index.ts";
import type { Body, SpellFx, Stage } from "../fx/types.ts";
import { darken } from "./nyx-body.ts";
import { ghost, shroudCloak, warmCloaks } from "./nyx-cloak.ts";
import { feathers } from "./nyx-feathers.ts";
import { flock, peck, warmFlock } from "./nyx-flock.ts";
import { hole } from "./nyx-hole.ts";
import { blood, clamp01, gloam, ink, lilac, plum, soot, violet } from "./nyx-ink.ts";
import { eclipseMark, lanceBody } from "./nyx-lance.ts";
import { scar, scythe, warmScythe } from "./nyx-scythe.ts";
import { stain } from "./nyx-stain.ts";

const up = new T.Vector3(0, 1, 0);
const hand = new T.Vector3();
const spot = new T.Vector3();
const from = new T.Vector3();
const to = new T.Vector3();
const over = new T.Vector3();
const side = new T.Vector3();
const cold = new T.Color(0);
const glare = new T.Color(violet);
const between = (a: number, b: number) => a + (b - a) * Math.random();

const lance: SpellFx = {
  release: (stage, { body }) => {
    limb(stage, body, "right", 0.16, { color: ink, life: 0.16, solid: 0.9, width: 0.08 });
  },
  bolt: (stage) => {
    const shaft = lanceBody(stage);
    const last = new T.Vector3();
    const heading = new T.Vector3();

    return {
      end: (at) => {
        shaft.end();
        const where = at ?? last;
        dust(stage, {
          at: where,
          color: ink,
          count: at ? 3 : 2,
          density: 0.8,
          life: [0.2, 0.45],
          size: [0.14, 0.34],
          speed: [1, 3.5],
          spread: 0.9,
          way: heading,
        });
        shards(stage, {
          at: where,
          color: "#15101f",
          count: at ? 5 : 2,
          life: [0.5, 0.9],
          size: [0.05, 0.11],
          speed: [2, 6],
          spread: 0.9,
        });
      },
      update: (at, way) => {
        last.copy(at);
        heading.copy(way);
        shaft.move(at, way);
      },
    };
  },
  hit: (stage, { at, victim, way }) => {
    touch(stage, victim, violet, 0.4, 0.12);
    eclipseMark(stage, victim);
    sparks(stage, {
      at,
      color: violet,
      count: 9,
      life: [0.12, 0.3],
      size: [0.008, 0.015],
      speed: [4, 10],
      spread: 0.4,
      way,
    });

    for (let i = 0; i < 8; i += 1) {
      const long = between(1, 2.9);
      side.set(between(-1, 1), between(-0.5, 0.5), between(-1, 1)).multiplyScalar(0.28 * long);
      to.copy(at).addScaledVector(way, long).add(side);
      to.y = Math.max(0.05, to.y - 0.2 * long);
      over.lerpVectors(at, to, 0.5);
      over.y += between(0.1, 0.45);
      streak(stage, {
        color: i % 3 === 0 ? violet : ink,
        from: at,
        life: between(0.28, 0.42),
        over,
        solid: 0.97,
        to,
        width: between(0.05, 0.17),
      });
    }

    dust(stage, {
      at,
      color: plum,
      count: 4,
      density: 0.95,
      life: [0.2, 0.42],
      size: [0.14, 0.32],
      speed: [4, 9],
      spread: 0.35,
      way,
    });
    spot.copy(at).addScaledVector(way, 0.5).setY(0);
    stain(stage, { at: spot, length: 1.6, life: 1.6, radius: 0.3, spread: 0.12, way });
    feathers(stage, { at, count: 1, life: [1, 1.6], size: [0.18, 0.26], speed: [1, 3], way });
  },
};

const shade: SpellFx = {
  release: (stage, { aim, body, from: left, way }) => {
    const far = left.distanceTo(aim);
    ghost(stage, left, way, 0.42);
    darken(stage, body, { back: 0.3, from: 0.85, held: 0.35, into: 0.16, stay: 0.02 });
    spot.copy(left).setY(0.05);
    stain(stage, { at: spot, life: 2.6, radius: 1.3, spread: 0.3 });
    spot.copy(aim).setY(0.05);
    stain(stage, { at: spot, delay: 0.05, life: 2, radius: 1.15, spread: 0.12 });

    if (far > 0.5) {
      stain(stage, { at: left, length: far, life: 1.3, radius: 0.34, spread: 0.1, way });

      for (let i = 0; i < 7; i += 1) {
        side.crossVectors(up, way).multiplyScalar(between(-0.55, 0.55));
        from
          .copy(left)
          .addScaledVector(way, between(-0.3, far * 0.4))
          .add(side)
          .setY(between(0.08, 1.1));
        to.copy(aim).addScaledVector(side, 0.3).setY(between(0.1, 1));
        over.lerpVectors(from, to, 0.5).setY(0.15);
        streak(stage, {
          color: i % 3 === 0 ? violet : ink,
          delay: between(0, 0.05),
          from,
          life: between(0.22, 0.34),
          over,
          solid: 0.92,
          to,
          width: i % 3 === 0 ? 0.03 : between(0.04, 0.1),
        });
      }
    }

    spot.copy(left).setY(0.9);
    feathers(stage, {
      at: spot,
      count: 7,
      life: [1.4, 2.4],
      radius: 0.45,
      size: [0.2, 0.34],
      speed: [0.5, 2.4],
      spread: 2,
    });
    dust(stage, {
      at: spot,
      color: soot,
      count: 4,
      density: 0.55,
      life: [0.4, 0.8],
      radius: 0.3,
      rise: -0.5,
      size: [0.3, 0.55],
      speed: [0.3, 1.2],
    });
    body.chest(spot);
    feathers(stage, {
      at: spot,
      count: 5,
      life: [1, 1.9],
      radius: 0.3,
      size: [0.18, 0.3],
      speed: [1.5, 3.4],
      spread: 1.6,
    });
    spot.setY(0.3);
    dust(stage, {
      at: spot,
      color: soot,
      count: 5,
      density: 0.6,
      life: [0.35, 0.7],
      radius: 0.35,
      rise: 1.6,
      size: [0.25, 0.5],
      speed: [0.5, 2],
    });
  },
};

interface Reaping {
  body?: Body;
  seconds: number;
}

const reaping: Reaping = { seconds: -9 };

const drain = (stage: Stage, victim: T.Vector3, reaper: Body) => {
  const began = stage.now;
  const start = victim.clone();

  for (let i = 0; i < (stage.low ? 2 : 4); i += 1) {
    const swing = new T.Vector3(between(-1, 1), between(0.2, 1), between(-1, 1)).multiplyScalar(
      1.3,
    );

    const waits = 0.1 + i * 0.07;
    const long = between(0.5, 0.68);

    trail(stage, {
      color: i % 2 === 0 ? blood : violet,
      follow: (out) => {
        const t = clamp01((stage.now - began - waits) / long);
        reaper.chest(out);
        const gone = t * t * (1.6 - 0.6 * t);

        return out
          .multiplyScalar(gone)
          .addScaledVector(start, 1 - gone)
          .addScaledVector(swing, Math.sin(gone * Math.PI));
      },
      hot: 0.3,
      life: 0.36,
      seconds: waits + long,
      solid: 0.95,
      width: 0.12,
    });
  }
};

let blade: ReturnType<typeof scythe> | undefined;
let bearer = -1;

const reap: SpellFx = {
  windup: (stage, { body, spell, way }) => {
    blade = scythe(stage, body, way, spell.windup);
    bearer = body.index;
    limb(stage, body, "right", spell.windup + 0.3, { color: ink, solid: 0.9, width: 0.12 });
    body.chest(spot);
    swirl(stage, {
      at: spot,
      color: ink,
      count: 8,
      life: [0.24, 0.4],
      over: spell.windup * 0.6,
      radius: 1.3,
      solid: 0.85,
      tall: 1.6,
      turn: 1,
      width: [0.03, 0.09],
    });
    dust(stage, {
      at: spot,
      color: soot,
      count: 5,
      density: 0.5,
      life: [0.3, 0.6],
      over: spell.windup,
      radius: 0.8,
      size: [0.25, 0.5],
      speed: 0.6,
    });
  },
  release: (stage, { body, spell, way }) => {
    if (bearer !== body.index || !blade) {
      blade = scythe(stage, body, way, 0);
    }

    blade.swing();
    blade = undefined;
    reaping.body = body;
    reaping.seconds = stage.now;
    const { radius } = spell;
    body.foot(from);
    scar(stage, from, way, radius, 3.4);
    const heading = Math.atan2(way.z, way.x);
    const many = stage.low ? 14 : 32;

    for (let i = 0; i < many; i += 1) {
      const turn = (i + between(0.1, 0.9)) / many;
      const angle = heading + turn * 6.28;
      const r = radius * between(0.9, 0.99);
      const big = between(0.12, 0.34) * (Math.random() < 0.16 ? 1.9 : 1);
      spot.set(from.x + Math.cos(angle) * r, 0.1, from.z + Math.sin(angle) * r);
      const delay = 0.03 + 0.2 * turn ** 1.6;
      slab(stage, {
        delay,
        ember: cold,
        heat: 0,
        hold: between(1.8, 2.8),
        lean: angle,
        lift: big * 0.5,
        sinks: 0.7,
        thick: big * 0.45,
        tilt: between(0.5, 1),
        width: big,
        x: spot.x,
        z: spot.z,
      });
      side
        .set(Math.cos(angle) * 0.5 - Math.sin(angle), 0.7, Math.sin(angle) * 0.5 + Math.cos(angle))
        .normalize();
      rubble(stage, {
        at: spot,
        count: 1,
        delay,
        life: [1.2, 2.2],
        size: [0.02, 0.07],
        speed: [2, 5.5],
        spread: 0.35,
        way: side,
      });

      if (i % 3 === 0) {
        dust(stage, {
          at: spot,
          count: 1,
          delay,
          density: 0.36,
          life: [0.6, 1.1],
          size: [0.4, 0.8],
          speed: [2, 4],
          spread: 0.3,
          way: side,
        });
      }
    }

    spot.copy(from).setY(1.1);
    feathers(stage, {
      at: spot,
      count: 12,
      delay: 0.05,
      life: [1.8, 3],
      over: 0.25,
      radius: 2.6,
      size: [0.22, 0.42],
      speed: [1, 3.5],
      spread: 2,
    });
    stage.shake(from, 0.35);
  },
  hit: (stage, hit) => {
    impact(stage, { ...hit, color: glare });
    spot.copy(hit.at);
    dust(stage, {
      at: spot,
      color: plum,
      count: 4,
      density: 0.8,
      life: [0.3, 0.6],
      size: [0.2, 0.45],
      speed: [2, 6],
      spread: 0.6,
      way: hit.way,
    });

    if (reaping.body && stage.now - reaping.seconds < 0.2) {
      drain(stage, hit.at, reaping.body);
    }
  },
};

const ravens: SpellFx = {
  windup: (stage, { body, spell }) => {
    body.chest(spot);

    for (const arm of ["left", "right"] as const) {
      limb(stage, body, arm, spell.windup + 0.3, { color: ink, solid: 0.95, width: 0.15 });
    }

    swirl(stage, {
      at: spot,
      climb: 0.7,
      color: ink,
      count: 9,
      life: [0.26, 0.42],
      over: spell.windup * 0.7,
      radius: 0.85,
      solid: 0.9,
      tall: 1.5,
      width: [0.04, 0.1],
    });
    feathers(stage, {
      at: spot,
      count: 8,
      fall: 0.3,
      life: [0.9, 1.6],
      over: spell.windup,
      radius: 0.7,
      size: [0.18, 0.32],
      speed: [0.8, 2.2],
      spread: 1,
    });
  },
  release: (stage, { body, way }) => {
    body.chest(spot);
    side.copy(way).setY(0.7).normalize();
    feathers(stage, {
      at: spot,
      count: 12,
      life: [1.5, 2.6],
      radius: 0.35,
      size: [0.2, 0.38],
      speed: [2.5, 7],
      spread: 0.8,
      way: side,
    });
    dust(stage, {
      at: spot,
      color: soot,
      count: 5,
      density: 0.65,
      life: [0.3, 0.65],
      radius: 0.3,
      size: [0.3, 0.6],
      speed: [2, 6],
      spread: 0.6,
      way: side,
    });
  },
  zone: (stage, first) => {
    flock(stage, first);

    for (let i = 0; i < 9; i += 1) {
      const turn = i * 2.4 + first.id;
      const r = first.radius * Math.sqrt((i + 0.4) / 9) * 0.9;
      spot.set(first.x + Math.cos(turn) * r, 0, first.z + Math.sin(turn) * r);
      stain(stage, {
        at: spot,
        delay: 0.05 + 0.05 * i,
        life: between(1.9, 2.8),
        radius: between(0.45, 0.95),
      });
    }

    let since = 0;

    return {
      end: () => {
        since = -9;
      },
      update: (zone, dt) => {
        since += dt;

        if (since < 0.12) {
          return;
        }

        since = 0;
        const turn = Math.random() * 6.28;
        const r = zone.radius * Math.sqrt(Math.random()) * 0.9;
        spot.set(zone.x + Math.cos(turn) * r, 3.4, zone.z + Math.sin(turn) * r);
        feathers(stage, {
          at: spot,
          count: 1,
          fall: [1, 1.7],
          life: [2.4, 3.2],
          size: [0.22, 0.38],
          speed: [0.5, 2],
          spread: 3,
        });
      },
    };
  },
  hit: (stage, { at, force, victim, way }) => {
    touch(stage, victim, violet, 0.3, 0.12);
    peck(stage, at, way, force);
    victim.foot(spot).setY(0.05);
    stain(stage, { at: spot, life: 2.8, radius: between(0.8, 1.4) });
    stage.shake(at, 0.08);
  },
};

const shroud: SpellFx = {
  windup: (stage, { body, spell }) => {
    limb(stage, body, "left", spell.windup + 0.35, { color: ink, solid: 0.95, width: 0.2 });
  },
  release: (stage, { body, seconds }) => {
    shroudCloak(stage, body, seconds);
    darken(stage, body, { back: 0.35, from: 0.1, held: 0.42, into: 0.14, stay: seconds - 0.14 });
    body.foot(spot).setY(0.15);
    dustRing(stage, {
      at: spot,
      color: soot,
      count: 12,
      density: 0.6,
      life: [0.6, 1.2],
      radius: 0.5,
      size: [0.35, 0.7],
      speed: [1.5, 3.4],
    });
    body.chest(spot);
    feathers(stage, {
      at: spot,
      count: 9,
      life: [1.6, 2.8],
      radius: 0.4,
      size: [0.2, 0.36],
      speed: [1.5, 4],
      spread: 1.6,
    });
    stage.take("nyx wake", makeWake).start(stage, body, seconds);
  },
};

const makeWake = () => {
  const at = new T.Vector3();
  let owner: { stage: Stage; body: Body } | undefined;
  let left = 0;
  let since = 0;
  let shed = 0;

  return {
    object: new T.Object3D(),
    start: (stage: Stage, body: Body, seconds: number) => {
      owner = { body, stage };
      left = seconds;
      since = 0;
    },
    update: (dt: number) => {
      left -= dt;
      since += dt;

      if (!owner || left <= 0) {
        return false;
      }

      if (since > 0.055) {
        since = 0;
        shed += 1;
        owner.body.foot(at).setY(between(0.2, 1.1));
        dust(owner.stage, {
          at,
          color: soot,
          count: 1,
          density: 0.55,
          grow: 0.9,
          life: [0.5, 0.95],
          radius: 0.25,
          size: [0.35, 0.65],
          speed: 0.3,
        });
        dust(owner.stage, {
          at: at.setY(1.5),
          color: ink,
          count: 1,
          density: 0.6,
          life: [0.35, 0.6],
          radius: 0.35,
          rise: 1.5,
          size: [0.2, 0.4],
          speed: 0.6,
        });

        if (shed % 3 === 0) {
          feathers(owner.stage, {
            at: at.setY(1.2),
            count: 1,
            life: [1.4, 2.2],
            radius: 0.5,
            size: [0.2, 0.32],
            speed: 0.8,
            spread: 2,
          });
        }
      }

      return true;
    },
  };
};

const TALL = 2.9;

const singularity: SpellFx = {
  windup: (stage, { body, spell }) => {
    const bead = orb(stage, { color: lilac, dark: 1, light: 0, size: 0.1, tail: 0 });
    stage.take("nyx bead", makeBead).start(stage, body, bead, spell.windup);
    body.chest(spot);
    swirl(stage, {
      at: spot,
      color: ink,
      count: 9,
      life: [0.28, 0.44],
      over: spell.windup * 0.8,
      radius: 0.95,
      solid: 0.9,
      tall: 1.2,
      width: [0.03, 0.08],
    });
  },
  zone: (stage, first) => {
    const middle = new T.Vector3(first.x, 0, first.z);
    const mass = hole(stage, middle, { height: TALL, radius: first.radius, size: 1.9 });
    const { radius } = first;
    crack(stage, {
      at: middle,
      color: gloam,
      heat: 0.3,
      life: first.duration + 2.6,
      radius: radius * 1.28,
      spread: first.duration * 0.8,
      style: "void",
    });
    const many = stage.low ? 12 : 24;

    for (let i = 0; i < many; i += 1) {
      const angle = ((i + Math.random()) / many) * 6.28 * 3;
      const r = radius * between(0.3, 0.97);
      const stays = i % 5 < 2;
      const big = stays ? between(0.2, 0.34) : between(0.3, 0.66);
      const delay = 0.12 + 0.85 * (r / radius) * between(0.7, 1.1);
      slab(stage, {
        delay,
        ember: cold,
        heat: 0,
        hold: stays ? between(2, 3) : first.duration - delay + between(0, 0.08),
        lean: angle + Math.PI,
        lift: big * (stays ? between(0.25, 0.4) : between(0.5, 0.95)),
        sinks: stays ? 0.8 : 0.45,
        thick: big * 0.4,
        tilt: stays ? between(0.25, 0.5) : between(0.4, 0.8),
        width: big,
        x: first.x + Math.cos(angle) * r,
        z: first.z + Math.sin(angle) * r,
      });
    }

    let since = 0;

    return {
      end: () => {
        mass.end();
      },
      update: (zone, dt) => {
        const t = zone.duration - zone.life;
        mass.set(t, zone.duration);
        since += dt;

        if (since < 0.045) {
          return;
        }

        since = 0;
        const turn = Math.random() * 6.28;
        const r = radius * between(0.65, 1);
        from.set(zone.x + Math.cos(turn) * r, between(0.1, 0.5), zone.z + Math.sin(turn) * r);
        to.set(zone.x, TALL, zone.z);
        over.set(
          zone.x + Math.cos(turn + 1.2) * r * 0.6,
          0.6,
          zone.z + Math.sin(turn + 1.2) * r * 0.6,
        );
        streak(stage, {
          color: Math.random() < 0.3 ? violet : ink,
          from,
          life: between(0.3, 0.45),
          over,
          solid: 0.85,
          to,
          width: between(0.02, 0.06),
        });
        side.subVectors(over, from).normalize();
        dust(stage, {
          at: from,
          count: 1,
          density: 0.4,
          drag: 0.8,
          life: [0.45, 0.7],
          rise: 1.3,
          size: [0.3, 0.65],
          speed: [4, 7],
          spread: 0.1,
          way: side,
        });
      },
    };
  },
  hit: (stage, hit) => {
    impact(stage, { ...hit, color: glare });
  },
  strike: (stage, { at, radius }) => {
    spot.copy(at).setY(1.5);
    flash(stage, { at: spot, color: violet, life: 0.18, size: 4.2 });
    flare(stage, { at: spot, color: violet, distance: 15, intensity: 130, life: 0.3 });
    const many = stage.low ? 14 : 30;

    for (let i = 0; i < many; i += 1) {
      const angle = Math.random() * 6.28;
      const r = radius * between(0.35, 1);
      const pale = i % 3 === 0;
      from.copy(spot).setY(between(0.6, 2.4));
      to.set(at.x + Math.cos(angle) * r, between(0.1, 2.6), at.z + Math.sin(angle) * r);
      over.lerpVectors(from, to, between(0.4, 0.7)).setY(between(1.6, 5.2));
      streak(stage, {
        color: pale ? violet : ink,
        delay: between(0, 0.07),
        from,
        life: between(0.3, 0.5),
        over,
        share: between(0.5, 0.85),
        solid: 0.97,
        to,
        width: pale ? between(0.03, 0.09) : between(0.1, 0.42),
      });
    }

    dust(stage, {
      at: spot,
      color: ink,
      count: 12,
      density: 0.95,
      life: [0.34, 0.58],
      radius: 0.8,
      size: [0.8, 1.7],
      speed: [4, 13],
      spread: 3,
    });
    from.copy(at).setY(0.1);
    dustRing(stage, {
      at: from,
      color: soot,
      count: 12,
      density: 0.7,
      life: [0.4, 0.75],
      radius: 0.9,
      size: [0.2, 0.34],
      speed: [1.5, 5],
    });
    stain(stage, { at, life: 4, radius: radius * 0.98, spread: 0.22 });
    dustRing(stage, {
      at: from,
      count: 18,
      density: 0.5,
      life: [0.35, 0.62],
      radius: 1.1,
      size: [0.25, 0.45],
      speed: [5, 9],
    });
    rubble(stage, {
      at: spot,
      count: 40,
      gravity: 30,
      life: [1.6, 2.6],
      radius: 0.5,
      size: [0.03, 0.15],
      speed: [4, 8],
      spread: 2.4,
    });
    sparks(stage, {
      at: spot,
      color: violet,
      count: 46,
      drag: 2.6,
      life: [0.25, 0.55],
      size: [0.01, 0.024],
      speed: [6, 17],
      spread: 3,
    });
    feathers(stage, {
      at: spot,
      count: 12,
      life: [1.6, 2.8],
      radius: 0.6,
      size: [0.24, 0.46],
      speed: [4, 11],
      spread: 3,
    });
    stage.shock(spot, 1.2);
    stage.shake(at, 0.9);
  },
};

const between_ = new T.Vector3();

const makeBead = () => {
  let held: { stage: Stage; body: Body; bead: ReturnType<typeof orb> } | undefined;
  let age = 0;
  let whole = 0.4;

  return {
    object: new T.Object3D(),
    start: (stage: Stage, body: Body, bead: ReturnType<typeof orb>, seconds: number) => {
      held = { bead, body, stage };
      age = 0;
      whole = seconds;
    },
    update: (dt: number) => {
      age += dt;

      if (!held || age >= whole || !held.body.alive) {
        held?.bead.end();
        held = undefined;

        return false;
      }

      held.body.hand("left", between_);
      held.body.hand("right", hand).add(between_).multiplyScalar(0.5);
      held.bead.move(hand);
      held.bead.grow(0.08 + 0.2 * (age / whole));

      return true;
    },
  };
};

const warm = (stage: Stage) => {
  const at = new T.Vector3(0, -40, 0);
  feathers(stage, { at, count: 1, life: 0.01, size: 0.01, speed: 0 });
  scar(stage, at, up, 0.01, 0.01);
  stain(stage, { at, life: 0.01, radius: 0.01 });
  lanceBody(stage).end();
  eclipseMark(stage);
  hole(stage, at, { height: 1, radius: 1, size: 0.01 }).end();
  warmScythe(stage);
  warmCloaks(stage);
  warmFlock(stage);
};

export const nyx = {
  lance: { ...lance, warm },
  ravens,
  reap,
  shade,
  shroud,
  singularity,
} satisfies Record<string, SpellFx>;
