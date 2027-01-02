import * as T from "three";
import {
  bolt,
  crack,
  dust,
  dustRing,
  flare,
  flash,
  impact,
  limb,
  rubble,
  rush,
  slab,
  sparks,
  touch,
  trail,
} from "../fx/index.ts";
import type { Cast, SpellFx, Stage } from "../fx/types.ts";
import { dragon } from "./ren-dragon.ts";
import { front } from "./ren-front.ts";
import { funnel } from "./ren-funnel.ts";
import { enso } from "./ren-brush.ts";
import { brush, ink, leaves, pale, paper, thunder } from "./ren-ink.ts";
import { bell } from "./ren-jade.ts";
import { palm } from "./ren-palm.ts";

const spot = new T.Vector3();
const other = new T.Vector3();
const lifted = new T.Vector3();
const side = new T.Vector3();
const way = new T.Vector3();
const dark = new T.Color(0);
const up = new T.Vector3(0, 1, 0);
const bright = new T.Color(thunder);
const mild = new T.Color(paper);
const between = (from: number, to: number) => T.MathUtils.lerp(from, to, Math.random());

const upward = (along: T.Vector3, lift: number) =>
  lifted
    .copy(along)
    .setY(along.y + lift)
    .normalize();

const gather = (stage: Stage, { body, spell }: Cast, rest = 0.12) => {
  limb(stage, body, "right", spell.windup + rest, { color: ink, solid: 0.95, width: 0.12 });
  limb(stage, body, "left", spell.windup + rest, { color: paper, solid: 0.8, width: 0.09 });
};

const gale: SpellFx = {
  release: (stage, { body, way: toward }) => {
    body.chest(spot).addScaledVector(toward, 0.55);
    brush(stage, {
      at: spot,
      count: 7,
      flare: 0.35,
      length: [0.8, 1.7],
      life: [0.16, 0.28],
      radius: 0.3,
      way: toward,
      width: [0.02, 0.07],
    });
    body.foot(spot).setY(0.08);
    dust(stage, {
      at: spot,
      count: 3,
      density: 0.3,
      life: [0.3, 0.6],
      size: [0.2, 0.4],
      speed: [2, 4],
      spread: 0.4,
      way: toward,
    });
  },
  bolt: (stage) => {
    const hand = palm(stage, 1.5);
    const last = new T.Vector3();
    const heading = new T.Vector3(0, 0, 1);
    let since = 0;

    return {
      end: (at) => {
        hand.end();

        if (!at) {
          leaves(stage, {
            at: last,
            count: 3,
            life: [1, 1.8],
            speed: [2, 4],
            spread: 0.6,
            way: heading,
          });
        }
      },
      update: (at, toward, _age, dt) => {
        last.copy(at);
        heading.copy(toward);
        hand.move(at, toward);
        since += dt;

        if (since < 0.07) {
          return;
        }

        since = 0;
        brush(stage, {
          at: spot.copy(at).addScaledVector(toward, -0.5),
          count: 3,
          flare: 0.1,
          length: [0.9, 1.9],
          life: [0.18, 0.32],
          radius: 0.5,
          way: toward,
          width: [0.02, 0.08],
        });
        spot.copy(at).setY(0.08);
        dust(stage, {
          at: spot,
          count: 1,
          density: 0.26,
          life: [0.4, 0.8],
          radius: 0.2,
          size: [0.25, 0.5],
          speed: [1, 2.5],
          spread: 0.5,
          way: toward,
        });
      },
    };
  },
  hit: (stage, hit) => {
    const { at, victim, way: toward } = hit;
    touch(stage, victim, paper, 0.6, 0.16);
    flash(stage, { at, color: pale, life: 0.09, size: 0.85, way: toward });
    spot.copy(at).addScaledVector(toward, 0.35);
    brush(stage, {
      at: spot,
      count: 13,
      flare: 1.5,
      length: [1.3, 2.6],
      life: [0.2, 0.42],
      radius: 0.4,
      way: toward,
      width: [0.03, 0.11],
    });

    for (const [i, radius] of [0.55, 0.85].entries()) {
      enso(stage, {
        at: spot.copy(at).addScaledVector(toward, 0.2 + i * 0.45),
        axis: toward,
        color: i === 0 ? ink : paper,
        delay: i * 0.03,
        draw: 0.09,
        from: between(0, 6.28),
        grow: 1.1,
        life: 0.5,
        radius,
        sweep: 5.7,
        width: 0.17 - i * 0.07,
      });
    }

    sparks(stage, {
      at,
      color: thunder,
      count: 9,
      life: [0.16, 0.36],
      size: [0.008, 0.016],
      speed: [4, 9],
      spread: 0.8,
      way: toward,
    });
    dust(stage, {
      at: spot,
      count: 4,
      density: 0.28,
      life: [0.3, 0.7],
      size: [0.25, 0.5],
      speed: [4, 9],
      spread: 0.5,
      way: toward,
    });
    leaves(stage, {
      at,
      count: 5,
      life: [1.1, 2.2],
      speed: [3, 7],
      spread: 0.7,
      way: upward(toward, 0.4),
    });

    if (victim.index === stage.local) {
      stage.wound(0.35);
    }

    stage.shake(at, 0.14);
  },
};

const gust: SpellFx = {
  release: (stage, { aim, body, from, way: toward }) => {
    const heading = Math.atan2(toward.z, toward.x);
    const length = Math.min(4.2, from.distanceTo(aim));
    side.set(-toward.z, 0, toward.x);
    spot.copy(from).setY(0.07);
    enso(stage, {
      at: spot,
      draw: 0.2,
      flat: true,
      from: heading + 0.5,
      life: 1.9,
      radius: 0.85,
      sweep: 5.5,
      width: 0.2,
    });
    enso(stage, {
      at: spot,
      climb: 0.9,
      color: paper,
      delay: 0.03,
      from: heading + 2,
      life: 0.5,
      radius: 0.6,
      sweep: 4,
      width: 0.07,
    });

    for (const hand of [-1, 1]) {
      const wide = 3.4 + hand * 0.5;
      const sweep = length / wide;
      spot
        .copy(from)
        .addScaledVector(toward, length * 0.5)
        .addScaledVector(side, hand * (wide * Math.cos(sweep / 2) + 0.22))
        .setY(0.06);
      enso(stage, {
        at: spot,
        color: hand < 0 ? ink : paper,
        delay: 0.02,
        draw: 0.2,
        flat: true,
        from: heading - hand * (Math.PI / 2 + sweep / 2),
        life: hand < 0 ? 1.6 : 0.7,
        radius: wide,
        sweep: hand * sweep,
        width: 0.17 - 0.05 * hand,
      });
    }

    spot
      .copy(from)
      .addScaledVector(toward, length + 0.2)
      .setY(0.07);
    enso(stage, {
      at: spot,
      delay: 0.15,
      draw: 0.16,
      flat: true,
      from: heading + 2.6,
      grow: 0.5,
      life: 1.5,
      radius: 0.5,
      sweep: -4.3,
      width: 0.11,
    });
    dustRing(stage, {
      at: spot,
      count: 8,
      delay: 0.15,
      density: 0.34,
      life: [0.4, 0.8],
      radius: 0.25,
      size: [0.2, 0.42],
      speed: [1.6, 3.4],
    });

    spot.copy(from).addScaledVector(toward, -0.3).setY(0.75);
    brush(stage, {
      at: spot,
      count: 11,
      length: [2.2, length + 0.6],
      life: [0.3, 0.55],
      over: 0.1,
      radius: 0.6,
      way: toward,
      width: [0.03, 0.13],
    });
    leaves(stage, {
      at: spot,
      count: 12,
      life: [1.4, 2.8],
      over: 0.12,
      radius: 0.6,
      speed: [3, 9],
      spread: 0.35,
      turn: 0.5,
      way: upward(toward, 0.28),
    });
    trail(stage, {
      color: pale,
      follow: (out) => body.foot(out).setY(0.35),
      life: 0.35,
      seconds: 0.24,
      solid: 0.75,
      width: 0.16,
    });
  },
};

const RIPPLES = [1.7, 2.9, 4.2, 5.6];

const ripples = (stage: Stage, from: T.Vector3, heading: number, arc: number, reach: number) => {
  for (const [row, far] of RIPPLES.entries()) {
    const many = Math.round(((far * arc * 2) / (stage.low ? 1 : 0.7)) * 0.95);

    for (let i = 0; i < many; i += 1) {
      if (Math.random() < 0.12) {
        continue;
      }

      const turn = heading + ((i + between(0.2, 0.8)) / many - 0.5) * 2 * arc * 0.94;
      const out = far + between(-0.16, 0.16);
      const width = between(0.3, 0.56) * (0.8 + row * 0.1);
      slab(stage, {
        delay: (out / reach) * 0.15 + Math.random() * 0.02,
        ember: dark,
        heat: 0,
        hold: between(1.5, 2.6) + row * 0.12,
        lean: turn + Math.PI + between(-0.25, 0.25),
        lift: width * between(0.35, 0.75),
        sinks: between(0.45, 0.8),
        thick: width * between(0.2, 0.32),
        tilt: between(0.6, 1.2),
        width,
        x: from.x + Math.cos(turn) * out,
        z: from.z + Math.sin(turn) * out,
      });
    }
  }
};

const thunderclap: SpellFx = {
  windup: (stage, cast) => {
    gather(stage, cast);
    const { body, spell, way: toward } = cast;
    body.chest(spot).addScaledVector(toward, 0.5);

    for (let i = 0; i < 9; i += 1) {
      const turn = between(0, 6.28);
      way.set(-toward.z * Math.cos(turn), Math.sin(turn), toward.x * Math.cos(turn));
      other
        .copy(spot)
        .addScaledVector(way, between(1, 1.7))
        .addScaledVector(toward, between(0.2, 1.4));
      way.subVectors(spot, other).normalize();
      rush(stage, {
        at: other,
        color: i % 3 === 0 ? ink : paper,
        count: 1,
        delay: i * 0.02,
        length: 1.3,
        life: spell.windup,
        radius: 0.1,
        solid: 0.8,
        way,
        width: [0.03, 0.08],
      });
    }
  },
  release: (stage, { body, from, spell, way: toward }) => {
    const { arc, range } = spell;
    const heading = Math.atan2(toward.z, toward.x);
    body.hand("left", other);
    body.hand("right", spot).lerp(other, 0.5).addScaledVector(toward, 0.15);
    flash(stage, { at: spot, color: thunder, life: 0.12, size: 1.1, way: toward });
    flare(stage, { at: spot, color: thunder, distance: 13, intensity: 13, life: 0.24 });
    front(stage, from, toward, range, arc);
    ripples(stage, from, heading, arc, range);
    crack(stage, {
      arc,
      at: from,
      color: "#ffdf8a",
      heat: 0.28,
      life: 4.2,
      radius: range,
      spread: 0.2,
      way: toward,
    });

    for (const [i, radius] of [2.3, 4, 5.9].entries()) {
      const hand = i % 2 === 0 ? 1 : -1;
      enso(stage, {
        at: lifted.copy(from).setY(0.06),
        delay: 0.03 + i * 0.05,
        draw: 0.16,
        flat: true,
        from: heading - hand * arc * 0.96,
        life: 1.9,
        radius,
        solid: 0.8,
        sweep: hand * arc * 1.92,
        width: 0.2 + i * 0.09,
      });
    }

    for (let i = 0; i < 5; i += 1) {
      const turn = heading + ((i + between(0.2, 0.8)) / 5 - 0.5) * 2 * arc * 0.9;
      const far = range * between(0.62, 0.97);
      other.set(from.x + Math.cos(turn) * far, 0.06, from.z + Math.sin(turn) * far);
      bolt(stage, {
        branches: 2,
        color: thunder,
        delay: i % 2 === 0 ? 0 : between(0.05, 0.1),
        from: spot,
        life: between(0.16, 0.26),
        run: 0.05,
        stray: 0.16,
        to: other,
        width: 0.11,
      });
      sparks(stage, {
        at: other,
        color: thunder,
        count: 7,
        delay: 0.05,
        life: [0.25, 0.6],
        size: [0.01, 0.02],
        speed: [3, 8],
        spread: 0.9,
      });
      way.set(Math.cos(turn), 0.12, Math.sin(turn)).normalize();
      brush(stage, {
        at: lifted.copy(spot).addScaledVector(way, 0.5),
        count: 4,
        flare: 0.5,
        length: [3, range - 1.2],
        life: [0.24, 0.46],
        radius: 0.35,
        way,
        width: [0.04, 0.16],
      });

      for (const share of [0.35, 0.65, 0.92]) {
        other.set(
          from.x + Math.cos(turn) * range * share,
          0.15,
          from.z + Math.sin(turn) * range * share,
        );
        dust(stage, {
          at: other,
          count: 2,
          delay: share * 0.14,
          density: 0.36,
          life: [0.7, 1.5],
          radius: 0.4,
          size: [0.4, 0.5 + share * 0.5],
          speed: [2, 4.5],
          spread: 0.5,
          way,
        });
      }
    }

    rubble(stage, {
      at: other.copy(from).addScaledVector(toward, 2).setY(0.1),
      count: 26,
      life: [1.2, 2.6],
      over: 0.08,
      radius: 1.2,
      size: [0.02, 0.07],
      speed: [5, 11],
      spread: 0.6,
      way: upward(toward, 0.35),
    });
    stage.shock(spot, 0.8);
    stage.shake(spot, 0.45);
  },
  hit: (stage, hit) => {
    const { at, victim, way: toward } = hit;
    impact(stage, { ...hit, color: bright });
    victim.foot(other).setY(0.05);

    for (const turn of [-1, 1]) {
      spot
        .copy(at)
        .addScaledVector(toward, -2.2)
        .setY(at.y + 1.1);
      spot.x += -toward.z * turn * 0.9;
      spot.z += toward.x * turn * 0.9;
      bolt(stage, { color: thunder, from: spot, life: 0.3, stray: 0.24, to: at, width: 0.17 });
      way
        .copy(other)
        .addScaledVector(toward, between(0.3, 1))
        .add(spot.set(between(-0.7, 0.7), 0, between(-0.7, 0.7)));
      bolt(stage, {
        branches: 1,
        color: thunder,
        delay: 0.09 + 0.07 * (turn + 1),
        from: at,
        life: 0.22,
        stray: 0.3,
        to: way,
        width: 0.1,
      });
    }
  },
};

const cyclone: SpellFx = {
  hit: (stage, hit) => {
    impact(stage, { ...hit, color: mild });
  },
  windup: (stage, cast) => {
    gather(stage, cast, 0.2);
    const { body, spell, way: toward } = cast;
    const heading = Math.atan2(toward.z, toward.x);
    body.foot(spot).addScaledVector(toward, 0.7);

    for (let i = 0; i < 5; i += 1) {
      other.copy(spot).setY(0.15 + i * 0.32);
      enso(stage, {
        at: other,
        climb: 0.5,
        color: i % 2 === 0 ? ink : paper,
        delay: i * 0.045,
        from: heading + i * 1.3,
        life: spell.windup + 0.15,
        radius: 1.25 - i * 0.14,
        sweep: 3.8,
        width: 0.1,
      });
    }

    dustRing(stage, {
      at: spot.setY(0.08),
      count: 9,
      density: 0.34,
      life: [0.4, 0.8],
      over: spell.windup,
      radius: 0.7,
      size: [0.25, 0.5],
      speed: [0.6, 1.6],
    });
    leaves(stage, {
      at: spot,
      count: 8,
      life: [1.2, 2],
      over: spell.windup,
      radius: 0.9,
      speed: [1.5, 3],
      spread: 0.5,
      turn: 2.4,
      way: up,
    });
  },
  zone: (stage, first) => {
    const whirl = funnel(stage);
    const at = new T.Vector3(first.x, 0, first.z);
    const along = new T.Vector3(first.fx, 0, first.fz);
    let since = 0;
    whirl.move(at);
    crack(stage, {
      at,
      length: first.length,
      life: first.duration + 3,
      radius: 0.75,
      spread: first.duration,
      way: along,
    });

    return {
      end: () => {
        whirl.end();
        spot.copy(at).setY(0.1);
        dustRing(stage, {
          at: spot,
          count: 20,
          density: 0.44,
          life: [0.8, 1.7],
          radius: 0.8,
          size: [0.5, 1],
          speed: [3, 6],
        });
        stage.shock(spot.setY(1), 0.5);
        stage.shake(spot, 0.3);
      },
      update: (zone, dt) => {
        const gone = 1 - zone.life / zone.duration;
        at.set(first.x, 0, first.z).addScaledVector(along, Math.max(0.6, zone.length * gone));
        whirl.move(at);
        since += dt;

        if (since < 0.09) {
          return;
        }

        since = 0;
        const turn = Math.random() * 6.28;
        const width = between(0.2, 0.38);
        slab(stage, {
          delay: 0,
          ember: dark,
          heat: 0,
          hold: between(1.3, 2.4),
          lean: turn,
          lift: width * between(0.3, 0.7),
          sinks: 0.6,
          thick: width * 0.45,
          tilt: between(0.3, 0.9),
          width,
          x: at.x + Math.cos(turn) * between(0.2, 0.8),
          z: at.z + Math.sin(turn) * between(0.2, 0.8),
        });
        rubble(stage, {
          at: spot.copy(at).setY(0.1),
          count: 2,
          life: [0.9, 1.8],
          radius: 0.5,
          size: [0.02, 0.06],
          speed: [3, 6],
          spread: 1,
        });
      },
    };
  },
};

const jadeWind: SpellFx = {
  windup: (stage, cast) => {
    gather(stage, cast, 0.05);
    const { body, spell } = cast;
    body.foot(spot).setY(0.07);
    enso(stage, {
      at: spot,
      draw: spell.windup,
      flat: true,
      from: between(0, 6.28),
      life: 2.4,
      radius: 1.05,
      sweep: 6,
      width: 0.16,
    });
  },
  release: (stage, { body }) => {
    bell(stage, body, 3);
  },
};

const storm: SpellFx = {
  hit: (stage, hit) => {
    impact(stage, { ...hit, color: bright });

    for (const turn of [-1, 1]) {
      enso(stage, {
        at: hit.at,
        axis: hit.way,
        color: turn < 0 ? ink : paper,
        draw: 0.1,
        from: between(0, 6.28),
        grow: 0.5,
        life: turn < 0 ? 0.42 : 0.26,
        radius: turn < 0 ? 0.8 : 0.6,
        sweep: turn * 5,
        width: turn < 0 ? 0.15 : 0.07,
      });
    }
  },
  windup: (stage, cast) => {
    gather(stage, cast, 0.3);
    const { body, spell, way: toward } = cast;
    const heading = Math.atan2(toward.z, toward.x);
    body.foot(spot);

    for (let i = 0; i < 6; i += 1) {
      other.copy(spot).setY(0.1 + i * 0.3);
      enso(stage, {
        at: other,
        climb: 0.45,
        color: i % 3 === 2 ? pale : ink,
        delay: i * 0.04,
        from: heading + Math.PI + i * 2.1,
        life: spell.windup * 1.15,
        radius: 1.2 - i * 0.09,
        solid: 0.95,
        sweep: 3.4,
        width: 0.2 - i * 0.015,
      });
    }

    dust(stage, {
      at: spot.setY(0.15),
      color: "#18282b",
      count: 8,
      density: 0.4,
      life: [0.5, 0.9],
      over: spell.windup,
      radius: 0.8,
      rise: 1.2,
      size: [0.35, 0.6],
      speed: [0.4, 1.4],
    });
  },
  zone: (stage, first) => {
    const at = new T.Vector3(first.x, 0, first.z);
    const along = new T.Vector3(first.fx, 0, first.fz);
    const across = new T.Vector3(-first.fz, 0, first.fx);
    const beast = dragon(stage, at, along, first.length);
    let since = 0;
    spot.copy(at).setY(0.9);
    flash(stage, { at: spot, color: thunder, life: 0.12, size: 1.7, way: along });
    dustRing(stage, {
      at: spot.setY(0.1),
      count: 14,
      density: 0.45,
      life: [0.6, 1.2],
      radius: 0.5,
      size: [0.4, 0.8],
      speed: [2.5, 5],
    });
    stage.shake(spot, 0.3);

    for (const claw of [-0.62, -0.2, 0.24, 0.66]) {
      spot
        .copy(at)
        .addScaledVector(across, claw)
        .addScaledVector(along, 0.9 + Math.abs(claw));
      crack(stage, {
        at: spot,
        color: "#ffdf8a",
        heat: 0.6,
        length: first.length - 1.2,
        life: 4.4,
        radius: 0.24,
        spread: first.duration,
        way: along,
      });
    }

    return {
      end: () => {
        beast.end();
        spot.copy(at).addScaledVector(along, first.length).setY(0.1);
        crack(stage, { at: spot, color: "#ffdf8a", heat: 0.5, life: 4.2, radius: 1.5 });
        dustRing(stage, {
          at: spot,
          count: 16,
          density: 0.45,
          life: [0.8, 1.6],
          radius: 0.5,
          size: [0.45, 0.9],
          speed: [2.5, 5.5],
        });
        leaves(stage, {
          at: spot,
          count: 18,
          life: [1.8, 3.4],
          radius: 0.9,
          speed: [3, 7],
          spread: 0.8,
          turn: 1,
          way: up,
        });
        stage.shock(spot.setY(1.1), 0.9);
        stage.shake(spot, 0.45);
      },
      update: (zone, dt) => {
        const reached = zone.length * (1 - zone.life / zone.duration);
        beast.move(reached);
        since += dt;

        if (since < 0.03) {
          return;
        }

        since = 0;
        beast.path(Math.max(0, reached - between(0, 2)), spot);
        other.copy(at).addScaledVector(along, reached + between(-1.5, 0.5));
        other.addScaledVector(across, between(-1.3, 1.3)).setY(0.05);
        bolt(stage, {
          branches: 2,
          color: thunder,
          from: spot,
          life: between(0.16, 0.3),
          stray: 0.3,
          to: other,
          width: 0.13,
        });
        rubble(stage, {
          at: other,
          count: 5,
          life: [1, 2.2],
          radius: 0.5,
          size: [0.02, 0.08],
          speed: [3, 7],
          spread: 0.7,
          way: upward(along, 0.9),
        });
      },
    };
  },
};

const warm = (stage: Stage) => {
  const at = new T.Vector3(0, -40, 0);
  const along = new T.Vector3(0, 0, 1);
  leaves(stage, { at, count: 1, life: 0.01, speed: 0 });
  enso(stage, { at, from: 0, life: 0.01, radius: 0.01, sweep: 1, width: 0.01 });
  front(stage, at, along, 0.01, 0.1);
  palm(stage, 0.01).end();
  bell(stage, stage.body(0), 0);
  const [whirl, beast] = [funnel(stage), dragon(stage, at, along, 0.01)];
  whirl.move(at);
  whirl.end();
  beast.end();
};

export const ren = {
  cyclone: { ...cyclone, warm },
  dragon: storm,
  gale,
  gust,
  jade: jadeWind,
  thunderclap,
} satisfies Record<string, SpellFx>;
