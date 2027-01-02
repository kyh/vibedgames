import * as T from "three";
import { laneLength } from "../abilities.ts";
import {
  crack,
  crater,
  dust,
  dustRing,
  embers,
  flare,
  flash,
  impact,
  limb,
  rubble,
  rush,
  sparks,
  touch,
  trail,
} from "../fx/index.ts";
import type { Body, SpellFx, Stage } from "../fx/types.ts";
import { crust, molten, settle, warmLava } from "./varr-lava.ts";
import type { Crust } from "./varr-lava.ts";
import { shell } from "./varr-shell.ts";
import { during, sheath, stone } from "./varr-stone.ts";

const { lerp } = T.MathUtils;
const lava = new T.Color("#ff5a1c");
const glare = new T.Color("#ffa458");
const gold = "#ffb45e";
const basalt = "#3b2d27";
const soot = "#241d1b";
const up = new T.Vector3(0, 1, 0);
const spot = new T.Vector3();
const point = new T.Vector3();
const way = new T.Vector3();
const size = new T.Vector3();
const turn = new T.Quaternion();
const between = (a: number, b: number) => lerp(a, b, Math.random());

const tumbler = (speed: number) => {
  const around = new T.Vector3().randomDirection();
  const own = new T.Quaternion().random();

  return (dt: number) => own.premultiply(turn.setFromAxisAngle(around, speed * dt));
};

const salvo: SpellFx = {
  release: (stage, { body, way: ahead }) => {
    body.hand("right", spot);
    sparks(stage, {
      at: spot,
      color: gold,
      count: 7,
      life: [0.12, 0.3],
      size: [0.008, 0.015],
      speed: [3, 8],
      spread: 0.6,
      way: ahead,
    });
    dust(stage, {
      at: spot,
      color: soot,
      count: 2,
      density: 0.35,
      life: [0.25, 0.45],
      size: [0.12, 0.24],
      speed: [1, 3],
      spread: 0.5,
      way: ahead,
    });
  },
  bolt: (stage) => {
    const rock = stone(stage, "boulder");
    const fire = trail(stage, { color: "#ff8a14", hot: 0.22, life: 0.19, solid: 1, width: 0.24 });
    const smoke = trail(stage, { color: "#1d1715", life: 0.55, solid: 0.8, width: 0.17 });
    const spin = tumbler(between(13, 19));
    const big = between(0.25, 0.31);
    const last = new T.Vector3();
    const behind = new T.Vector3();
    let since = 0;

    return {
      end: (at) => {
        rock.free();
        fire.end();
        smoke.end();
        const stop = at ?? last;
        rubble(stage, {
          at: stop,
          color: basalt,
          count: at ? 7 : 4,
          heat: 1.4,
          life: [0.5, 1.1],
          size: [0.03, 0.085],
          speed: [1.5, 5],
          spread: 1.1,
        });
        dust(stage, {
          at: stop,
          color: soot,
          count: 2,
          density: 0.45,
          life: [0.3, 0.6],
          size: [0.2, 0.4],
          speed: [0.5, 1.6],
          spread: 2,
        });
      },
      update: (at, ahead, age, dt) => {
        last.copy(at);
        const grown = Math.min(1, 0.45 + age * 7);
        rock.place(at, spin(dt), size.set(1.15, 0.9, 1).multiplyScalar(big * grown), 2.7);
        fire.push(behind.copy(at).addScaledVector(ahead, -big * 0.4));
        behind.addScaledVector(ahead, -Math.min(1.5, age * 24));
        behind.y += 0.14 + 0.06 * Math.sin(age * 38 + big * 90);
        smoke.push(behind);
        since += dt;

        if (since > 0.045) {
          since = 0;
          way.copy(ahead).multiplyScalar(-0.6).setY(0.5);
          dust(stage, {
            at: behind,
            color: soot,
            count: 1,
            density: 0.42,
            heat: 0.9,
            inner: lava,
            life: [0.35, 0.65],
            rise: 0.7,
            size: [0.14, 0.27],
            speed: 0.7,
            spread: 0.5,
            way,
          });
          sparks(stage, {
            at,
            color: gold,
            count: 4,
            life: [0.25, 0.55],
            size: [0.013, 0.028],
            speed: [1, 3.5],
            spread: 0.9,
            way,
          });
        }
      },
    };
  },
  hit: (stage, { at, victim, way: blow }) => {
    touch(stage, victim, lava, 0.4, 0.14);
    flash(stage, { at, color: lava, life: 0.11, size: 1, way: blow });
    way.copy(blow).multiplyScalar(-0.5).setY(0.8).normalize();
    sparks(stage, {
      at,
      color: gold,
      count: 24,
      life: [0.2, 0.5],
      size: [0.018, 0.04],
      speed: [3, 9],
      spread: 0.9,
      way,
    });
    rubble(stage, {
      at,
      color: basalt,
      count: 9,
      heat: 1.9,
      life: [0.5, 1],
      size: [0.05, 0.13],
      speed: [2.5, 6],
      spread: 0.8,
      way,
    });
    dust(stage, {
      at,
      color: soot,
      count: 3,
      density: 0.5,
      heat: 2.2,
      inner: lava,
      life: [0.3, 0.6],
      size: [0.3, 0.6],
      speed: [1.5, 4],
      spread: 0.6,
      way: blow,
    });

    if (victim.index === stage.local) {
      stage.wound(0.3);
      stage.shake(at, 0.14);
    }
  },
};

const rushMetres = 6.2;

const bank = (stage: Stage, at: T.Vector3, heading: number) => {
  for (const i of [-4, -3, -2, 2, 3, 4]) {
    const angle = heading + i * 0.34 + between(-0.1, 0.1);
    const width = between(0.26, 0.44) * (1.25 - Math.abs(i) * 0.13);

    settle(
      stage,
      {
        delay: Math.random() * 0.04,
        ember: lava,
        heat: 0.8,
        hold: between(1.3, 1.9),
        lean: angle + Math.PI,
        lift: width * 0.45,
        sinks: 0.5,
        thick: width * between(0.4, 0.6),
        tilt: between(0.6, 1),
        width,
        x: at.x + Math.cos(angle) * 0.95,
        z: at.z + Math.sin(angle) * 0.95,
      },
      false,
    );
  }
};

const charge: SpellFx = {
  release: (stage, { body, from, way: ahead }) => {
    const plates = [0, 1, 2].map((i) => stone(stage, i === 1 ? "boulder" : "plate"));
    const heading = Math.atan2(ahead.z, ahead.x);
    const course = ahead.clone();
    const across = new T.Vector3(-ahead.z, 0, ahead.x);
    const at = new T.Vector3();
    const face = new T.Quaternion();
    const length = laneLength(from, ahead.x, ahead.z, rushMetres, 0.6);
    let next = 0.3;
    crack(stage, {
      at: from,
      color: lava,
      heat: 1.2,
      length,
      life: 3.4,
      radius: 0.62,
      spread: 0.2,
      style: "scorch",
      way: course,
    });
    crack(stage, {
      at: from,
      color: lava,
      heat: 1.1,
      length,
      life: 3,
      radius: 0.3,
      spread: 0.2,
      way: course,
    });
    spot.copy(from).setY(0.1);
    way.copy(course).multiplyScalar(-1).setY(0.5).normalize();
    rubble(stage, {
      at: spot,
      count: 10,
      life: [0.7, 1.4],
      size: [0.03, 0.09],
      speed: [3, 7],
      spread: 0.5,
      way,
    });
    dust(stage, {
      at: spot,
      count: 5,
      density: 0.42,
      life: [0.5, 1],
      size: [0.35, 0.7],
      speed: [2, 5],
      spread: 0.5,
      way,
    });

    during(
      stage,
      0.23,
      (age) => {
        body.foot(at);
        const gone = at.distanceTo(from);

        for (const [i, plate] of plates.entries()) {
          const hand = i - 1;
          point
            .copy(at)
            .addScaledVector(course, 0.78 - Math.abs(hand) * 0.24)
            .addScaledVector(across, hand * 0.36);
          point.y = body.chest(spot).y - 0.12 + (i === 1 ? 0.06 : -0.12);
          face.setFromAxisAngle(up, Math.PI / 2 - heading - hand * 0.72);
          plate.place(
            point,
            face,
            size
              .set(i === 1 ? 0.36 : 0.26, i === 1 ? 0.5 : 0.38, i === 1 ? 0.3 : 0.5)
              .multiplyScalar(Math.min(1, age * 16)),
            1.1,
          );
        }

        while (next < gone) {
          for (const hand of [-1, 1]) {
            const width = 0.13 + 0.36 * Math.random() ** 1.6;
            point
              .copy(from)
              .addScaledVector(course, next + between(-0.45, 0.45))
              .addScaledVector(across, hand * between(0.4, 0.95));

            settle(
              stage,
              {
                delay: 0,
                ember: lava,
                heat: 0.9,
                hold: between(0.9, 1.7),
                lean: heading + hand * (Math.PI / 2 + between(-0.2, 1.1)),
                lift: width * 0.3,
                sinks: between(0.35, 0.6),
                thick: width * 0.5,
                tilt: between(0.25, 1.1),
                width,
                x: point.x,
                z: point.z,
              },
              false,
            );
          }

          point.copy(from).addScaledVector(course, next).setY(0.08);
          way.copy(course).multiplyScalar(-0.8).setY(0.6).normalize();
          sparks(stage, {
            at: point,
            color: gold,
            count: 7,
            life: [0.25, 0.6],
            radius: 0.3,
            size: [0.009, 0.02],
            speed: [3, 9],
            spread: 0.55,
            way,
          });
          dust(stage, {
            at: point,
            color: "#5c4c42",
            count: 2,
            density: 0.34,
            life: [0.5, 1],
            radius: 0.3,
            size: [0.3, 0.55],
            speed: [0.8, 2.4],
            spread: 0.6,
            way,
          });
          next += 0.62;
        }
      },
      () => {
        body.foot(at);
        bank(stage, at, heading);
        point.copy(at).addScaledVector(course, 0.8).setY(0.7);

        for (const plate of plates) {
          plate.free();
        }

        way.copy(course).setY(0.35).normalize();
        rubble(stage, {
          at: point,
          color: basalt,
          count: 14,
          heat: 1,
          life: [0.8, 1.6],
          radius: 0.3,
          size: [0.03, 0.1],
          speed: [3, 7],
          spread: 0.45,
          way,
        });
        dust(stage, {
          at: point,
          count: 5,
          density: 0.36,
          life: [0.4, 0.9],
          size: [0.3, 0.6],
          speed: [2, 5],
          spread: 0.5,
          way,
        });
      },
    );
  },
};

const drag = (stage: Stage, body: Body, seconds: number) => {
  for (const side of ["left", "right"] as const) {
    limb(stage, body, side, seconds, { color: "#a98a70", life: 0.15, solid: 0.45, width: 0.06 });
  }
};

const cinderwave: SpellFx = {
  hit: (stage, hit) => {
    spot.copy(hit.at);

    if (hit.victim.index !== stage.local) {
      spot.addScaledVector(hit.way, 0.8).setY(Math.max(0.3, hit.at.y - 0.65));
    }

    impact(stage, { ...hit, at: spot });
  },
  windup: (stage, { body, spell, way: ahead }) => {
    limb(stage, body, "right", spell.windup + 0.35, { color: "#ff7a30", hot: 0.45, width: 0.09 });
    body.foot(spot).addScaledVector(ahead, 0.5).setY(0.05);
    crack(stage, {
      at: spot,
      color: lava,
      heat: 0.5,
      life: 2.8,
      radius: 1.3,
      spread: spell.windup,
    });
    rubble(stage, {
      at: spot,
      count: 12,
      heat: 0.5,
      life: [0.4, 0.8],
      over: spell.windup,
      radius: 0.7,
      size: [0.02, 0.06],
      speed: [1, 2.8],
      spread: 0.4,
    });
  },
  zone: (stage, first) => {
    const course = new T.Vector3(first.fx, 0, first.fz);
    const across = new T.Vector3(-first.fz, 0, first.fx);
    const from = new T.Vector3(first.x, 0, first.z);
    const heading = Math.atan2(first.fz, first.fx);
    const light = { color: glare, distance: 8, intensity: 0, position: new T.Vector3() };
    const step = stage.low ? 0.85 : 0.52;
    let next = 0.9;
    let count = 0;
    molten(stage, {
      at: point.copy(from).addScaledVector(course, 0.7),
      cool: 1.7,
      heat: 1.6,
      length: Math.max(0.5, first.length - 0.7),
      life: 4.6,
      radius: first.radius,
      spread: first.duration,
      way: course,
    });
    crack(stage, {
      at: point.copy(from).addScaledVector(course, 2),
      color: lava,
      heat: 0.5,
      length: Math.max(0.5, first.length - 2),
      life: 5,
      radius: first.radius * 0.95,
      spread: first.duration,
      way: course,
    });

    const stand = (
      along: number,
      off: number,
      form: Omit<Crust, "delay" | "thick" | "x" | "z">,
    ) => {
      point.copy(from).addScaledVector(course, along).addScaledVector(across, off);

      crust(stage, {
        ...form,
        delay: Math.random() * 0.03,
        thick: form.width * between(0.22, 0.36),
        x: point.x,
        z: point.z,
      });
    };

    const row = (along: number) => {
      const swell = lerp(0.8, 1.4, along / first.length);
      count += 1;

      for (const side of [-1, 1]) {
        const width = between(0.42, 0.68) * swell;

        stand(along + side * between(0, 0.2), side * between(0.12, 0.6), {
          cools: 0.5,
          heat: 1.5,
          hold: between(0.12, 0.26),
          lean: heading + Math.PI + between(-0.7, 0.7),
          life: between(0.75, 1.15),
          lift: width * between(0.6, 1.1),
          tilt: between(0.85, 1.35),
          width,
        });

        const bulk = between(0.2, 0.42) * swell;

        stand(along + between(-0.4, 0.4), side * (first.radius - bulk * between(0.7, 1)), {
          cools: 0.6,
          heat: 1.2,
          hold: between(0.1, 0.4),
          lean: heading + side * (Math.PI / 2 + between(-0.6, 0.6)),
          life: between(2.6, 4),
          lift: bulk * between(0.1, 0.5),
          tilt: between(0.3, 0.9),
          width: bulk,
        });
      }

      point.copy(from).addScaledVector(course, along).setY(0.25);
      way.copy(course).multiplyScalar(0.5).setY(1).normalize();
      sparks(stage, {
        at: point,
        color: gold,
        count: 7,
        life: [0.3, 0.8],
        radius: 0.6,
        size: [0.01, 0.026],
        speed: [3, 9],
        spread: 0.6,
        way,
      });
      rubble(stage, {
        at: point,
        color: basalt,
        count: 3,
        heat: 1.2,
        life: [0.9, 2],
        radius: 0.7,
        size: [0.03, 0.11],
        speed: [3, 6.5],
        spread: 0.5,
        way,
      });

      if (count % 2 === 0) {
        point.addScaledVector(across, (count % 4 === 0 ? 1 : -1) * first.radius * 0.9);
        dust(stage, {
          at: point,
          color: "#6a574b",
          count: 2,
          density: 0.3,
          life: [0.6, 1.3],
          radius: 0.35,
          size: [0.35, 0.65],
          speed: [1, 3],
          spread: 0.6,
          way,
        });
      }
    };

    return {
      end: () => {
        for (const off of [-0.72, -0.1, 0.6]) {
          stand(first.length - between(0.4, 0.8), off * first.radius * 0.85, {
            cools: 0.55,
            heat: 1.6,
            hold: between(1.6, 2.2),
            lean: heading + Math.PI - off * 0.9,
            life: between(2.8, 3.4),
            lift: between(0.06, 0.14),
            tilt: between(0.35, 0.55),
            width: between(0.5, 0.7),
          });
        }

        point.copy(from).addScaledVector(course, first.length).setY(0.4);
        way.copy(course).setY(0.8).normalize();
        rubble(stage, {
          at: point,
          color: basalt,
          count: 12,
          heat: 1.2,
          life: [0.9, 2],
          radius: 0.7,
          size: [0.04, 0.13],
          speed: [3, 7],
          spread: 0.5,
          way,
        });
        dust(stage, {
          at: point,
          color: soot,
          count: 4,
          density: 0.4,
          life: [0.7, 1.4],
          radius: 0.6,
          size: [0.5, 0.9],
          speed: [1, 3],
          spread: 0.6,
          way,
        });
        stage.shake(point, 0.3);
      },
      update: (zone) => {
        const front = first.length * Math.min(1, 1 - zone.life / zone.duration);

        while (next <= front) {
          row(next);
          next += step;
        }

        light.position
          .copy(from)
          .addScaledVector(course, front - 1.3)
          .setY(0.6);
        light.intensity = 40;
        stage.shine(light);
        stage.shake(light.position, 0.03);
      },
    };
  },
};

const rims = [
  {
    count: 10,
    far: [0.36, 0.52],
    heat: 1.2,
    stay: 0,
    tilt: [0.5, 1],
    turned: Math.PI,
    width: [0.4, 0.7],
  },
  {
    count: 14,
    far: [0.58, 0.76],
    heat: 0.5,
    stay: 0,
    tilt: [0.75, 1.25],
    turned: Math.PI,
    width: [0.6, 1.1],
  },
  {
    count: 6,
    far: [0.78, 0.9],
    heat: 0.3,
    stay: 6,
    tilt: [0.7, 1.15],
    turned: Math.PI,
    width: [0.7, 1.05],
  },
  {
    count: 18,
    far: [0.74, 0.96],
    heat: 0.1,
    stay: 0,
    tilt: [0.15, 0.6],
    turned: 0,
    width: [0.25, 0.6],
  },
] as const;

const raiseRim = (stage: Stage, at: T.Vector3, radius: number) => {
  for (const ring of rims) {
    const many = Math.round(ring.count * (stage.low ? 0.55 : 1));
    const start = Math.random() * 6;

    for (let i = 0; i < many; i += 1) {
      const angle = start + ((i + between(-0.35, 0.35)) / many) * Math.PI * 2;
      const width = between(ring.width[0], ring.width[1]);
      const far = Math.min(between(ring.far[0], ring.far[1]) * radius, radius - width * 0.5);

      settle(
        stage,
        {
          delay: (far / radius) * 0.09 + Math.random() * 0.03,
          ember: lava,
          heat: ring.heat,
          hold: between(2.4, 3.2),
          lean: angle + ring.turned + between(-0.6, 0.6),
          lift: width * between(0.35, 0.75),
          sinks: between(0.5, 0.9),
          thick: width * between(0.4, 0.65),
          tilt: between(ring.tilt[0], ring.tilt[1]),
          width,
          x: at.x + Math.cos(angle) * far,
          z: at.z + Math.sin(angle) * far,
        },
        i < ring.stay,
      );
    }
  }
};

const meteor: SpellFx = {
  windup: (stage, { body, spell }) => {
    drag(stage, body, spell.windup + 0.3);
    body.foot(spot).setY(0.05);
    rubble(stage, {
      at: spot,
      count: 12,
      life: [0.5, 0.9],
      over: spell.windup,
      radius: 0.8,
      size: [0.02, 0.055],
      speed: [2, 4.5],
      spread: 0.25,
    });
    dust(stage, {
      at: spot,
      count: 5,
      density: 0.3,
      life: [0.5, 0.9],
      over: spell.windup,
      radius: 0.7,
      rise: 0.9,
      size: [0.25, 0.45],
      speed: 0.4,
    });
  },
  zone: (stage, first) => {
    const to = new T.Vector3(first.x, 0.3, first.z);

    const from = new T.Vector3(-first.fx * 6 - first.fz * 8, 11, -first.fz * 6 + first.fx * 8).add(
      to,
    );

    const course = to.clone().sub(from).normalize();
    const at = from.clone();
    const rock = stone(stage, "boulder");
    const fire = sheath(stage);
    const spin = tumbler(2.6);
    const smoke = trail(stage, { color: "#2b2220", life: 0.7, solid: 0.75, width: 0.95 });
    const light = { color: glare, distance: 13, intensity: 0, position: new T.Vector3() };
    let since = 0;
    molten(stage, {
      at: to,
      grow: first.duration,
      heat: 1.05,
      life: first.duration + 0.4,
      radius: first.radius,
      spread: 0.3,
    });

    return {
      end: () => {
        rock.free();
        fire.end();
        smoke.end();
      },
      update: (zone, dt) => {
        const fall = Math.min(1, 1 - zone.life / zone.duration);
        at.lerpVectors(from, to, fall ** 1.05);
        rock.place(at, spin(dt), size.setScalar(1.5), 1.6);
        fire.move(at, course, 1.6, Math.min(1, fall * 5));
        smoke.push(at);
        light.position.copy(at).setY(Math.max(1, at.y));
        light.intensity = 20 + 50 * fall;
        stage.shine(light);
        since += dt;

        if (since > 0.045) {
          since = 0;
          dust(stage, {
            at,
            color: soot,
            count: 1,
            density: 0.55,
            grow: 0.9,
            heat: 0.7,
            inner: lava,
            life: [0.9, 1.5],
            radius: 0.4,
            size: [0.7, 1.2],
            speed: 0.5,
          });
          way.copy(course).multiplyScalar(-1);
          sparks(stage, {
            at,
            color: gold,
            count: 3,
            life: [0.4, 0.9],
            radius: 0.7,
            size: [0.014, 0.03],
            speed: [1, 5],
            spread: 0.7,
            way,
          });
          point.copy(to).setY(0.04);
          rubble(stage, {
            at: point,
            count: 1 + 3 * fall,
            life: [0.3, 0.5],
            radius: first.radius * 0.7,
            size: [0.015, 0.045],
            speed: [0.6, 1 + 2.4 * fall],
            spread: 0.3,
          });
        }
      },
    };
  },
  strike: (stage, { at, radius }) => {
    spot.copy(at).setY(0.5);
    flash(stage, { at: spot, color: lava, life: 0.13, size: 2.6 });
    flare(stage, {
      at: point.copy(spot).setY(1.4),
      color: glare,
      distance: 17,
      intensity: 70,
      life: 0.5,
    });
    crack(stage, { at, color: lava, heat: 1.8, life: 6, radius: radius * 1.12, spread: 0.14 });
    molten(stage, { at, cool: 1.4, heat: 1.3, life: 5, radius: radius * 0.62, spread: 0.12 });
    raiseRim(stage, at, radius);
    dustRing(stage, {
      at: spot,
      color: "#5c4c42",
      count: 14,
      density: 0.36,
      drag: 3,
      life: [0.7, 1.5],
      radius: 1.6,
      size: [0.6, 1.1],
      speed: [radius, radius * 1.9],
    });
    rubble(stage, {
      at: spot,
      color: basalt,
      count: 22,
      heat: 1.5,
      life: [1.6, 2.8],
      radius: 0.7,
      size: [0.06, 0.2],
      speed: [5, 10],
      spread: 0.55,
    });
    sparks(stage, {
      at: spot,
      color: gold,
      count: 55,
      life: [0.4, 1.1],
      size: [0.014, 0.032],
      speed: [6, 16],
      spread: 0.85,
    });
    dust(stage, {
      at: spot,
      color: soot,
      count: 9,
      density: 0.5,
      drag: 2.2,
      grow: 0.8,
      heat: 0.5,
      inner: lava,
      life: [0.9, 1.8],
      radius: 1.2,
      rise: 0.7,
      size: [0.7, 1.3],
      speed: [3, 8],
      spread: 0.95,
      way: up,
    });
    embers(stage, {
      at: spot,
      color: gold,
      count: 16,
      life: [1.2, 2.6],
      radius: radius * 0.5,
      speed: [0.5, 2],
    });
    stage.shock(spot, 1);
    stage.shake(at, 0.95);

    const rock = stone(stage, "boulder");

    const light = {
      color: glare,
      distance: 8,
      intensity: 0,
      position: new T.Vector3(at.x, 1.7, at.z),
    };

    const rest = new T.Vector3(at.x, 0.55, at.z);
    const lie = new T.Quaternion().random();

    during(
      stage,
      3.1,
      (age) => {
        light.intensity = 22 * Math.exp(-age * 1.2);
        stage.shine(light);
        const melt = T.MathUtils.smoothstep(age, 0.25, 0.72);
        const sink = Math.max(0, age - 2.4) / 0.7;
        point.copy(rest).setY(rest.y - melt * 1.35 - sink * sink * 0.6);
        rock.place(point, lie, size.set(1.45, 1.2, 1.4), 1.9 * Math.exp(-age * 0.45));
      },
      rock.free,
    );
  },
};

const rings = [
  { count: 8, far: [0.28, 0.38], hold: 2.5, stay: 0, tilt: [0.3, 0.7], width: [0.26, 0.42] },
  { count: 17, far: [0.42, 0.6], hold: 3, stay: 0, tilt: [0.55, 1.15], width: [0.34, 0.6] },
  { count: 17, far: [0.62, 0.82], hold: 3.1, stay: 0, tilt: [0.6, 1.25], width: [0.36, 0.66] },
  { count: 7, far: [0.8, 0.9], hold: 3.3, stay: 7, tilt: [0.75, 1.2], width: [0.5, 0.72] },
  { count: 40, far: [0.3, 0.97], hold: 2.9, stay: 0, tilt: [0.15, 1.1], width: [0.14, 0.34] },
] as const;

const waist = 0.95;
const shin = 0.42;

const rear = (stage: Stage, at: T.Vector3, radius: number) => {
  const { position } = stage.camera;
  const near = Math.atan2(position.z - at.z, position.x - at.x);

  for (const ring of rings) {
    const many = Math.round(ring.count * (stage.low ? 0.55 : 1));
    const start = Math.random() * 6;

    for (let i = 0; i < many; i += 1) {
      const angle = start + ((i + between(-0.32, 0.32)) / many) * Math.PI * 2;
      const facing = T.MathUtils.smoothstep(Math.cos(angle - near), 0.1, 0.75);
      const most = lerp(waist, shin, facing);
      const width = between(ring.width[0], ring.width[1]) * lerp(1, 0.72, facing);
      const far = Math.min(between(ring.far[0], ring.far[1]) * radius, radius - width * 0.5);
      const lift = width * between(0.3, 0.95);
      const tilt = between(ring.tilt[0], ring.tilt[1]);
      const share = Math.min(1, most / (1.12 * (lift + width * Math.sin(tilt))));

      settle(
        stage,
        {
          delay: (far / radius) * 0.14 + Math.random() * 0.03,
          ember: lava,
          heat: 0.55 * (1 - far / radius),
          hold: ring.hold * between(0.85, 1.1),
          lean: angle + (Math.random() < 0.24 ? 0 : Math.PI) + between(-0.8, 0.8),
          lift: lift * share,
          sinks: between(0.5, 0.9),
          thick: Math.min(0.36, width * between(0.5, 0.85)),
          tilt: Math.asin(Math.sin(tilt) * share),
          width,
          x: at.x + Math.cos(angle) * far,
          z: at.z + Math.sin(angle) * far,
        },
        i < ring.stay,
      );
    }
  }
};

const quake: SpellFx = {
  hit: (stage, hit) => {
    const { victim, way: blow } = hit;
    const foot = (to: T.Vector3) => victim.foot(to).addScaledVector(blow, 1.9);
    impact(stage, { ...hit, victim: { ...victim, foot } });
  },
  windup: (stage, { body, spell }) => {
    body.foot(spot).setY(0.05);
    crack(stage, { at: spot, life: 3, radius: 1.7, spread: spell.windup });
    dustRing(stage, {
      at: spot,
      count: 7,
      density: 0.35,
      life: [0.4, 0.7],
      radius: 0.4,
      size: [0.25, 0.45],
      speed: [0.8, 1.8],
    });
    drag(stage, body, spell.windup + 0.6);
  },
  release: (stage, { body, way: ahead }) => {
    body.foot(spot).setY(0.06);
    crater(stage, { at: spot, hold: 0.5, mess: 0.5, radius: 1.2 });
    way.copy(ahead).multiplyScalar(0.5).setY(1).normalize();
    rush(stage, {
      at: spot,
      count: 8,
      length: [0.7, 1.8],
      life: [0.2, 0.34],
      radius: 0.6,
      solid: 0.35,
      way,
      width: [0.01, 0.035],
    });
    rubble(stage, {
      at: spot,
      count: 9,
      life: [1, 1.8],
      radius: 0.7,
      size: [0.06, 0.17],
      speed: [4.5, 8],
      spread: 0.3,
      way,
    });
    stage.shake(spot, 0.3);
  },
  zone: (stage, first) => {
    const at = new T.Vector3(first.x, 0.04, first.z);
    let since = 0;

    crack(stage, {
      at,
      life: first.duration + 1,
      radius: first.radius * 0.8,
      spread: first.duration,
    });

    return {
      end: () => {
        since = 0;
      },
      update: (zone, dt) => {
        since += dt;

        if (since > 0.06) {
          since = 0;
          const near = 1 - zone.life / zone.duration;

          rubble(stage, {
            at,
            count: 2 + 4 * near,
            life: [0.3, 0.5],
            radius: first.radius * 0.7,
            size: [0.015, 0.045],
            speed: [0.8, 1.2 + 2 * near],
            spread: 0.3,
          });
        }
      },
    };
  },
  strike: (stage, { at, radius }) => {
    spot.copy(at).setY(0.25);
    flash(stage, { at: spot, color: "#ffd9a0", life: 0.11, size: 2.2 });
    flare(stage, {
      at: point.copy(at).setY(1),
      color: "#ffc890",
      distance: 12,
      intensity: 26,
      life: 0.3,
    });
    crack(stage, { at, color: lava, heat: 0.9, life: 6, radius: radius * 1.14, spread: 0.2 });
    rear(stage, at, radius);
    rubble(stage, {
      at: spot,
      count: 26,
      life: [1.8, 3.2],
      radius: radius * 0.45,
      size: [0.05, 0.19],
      speed: [4, 9.5],
      spread: 0.6,
    });
    rubble(stage, {
      at: spot,
      count: 30,
      delay: 0.1,
      life: [1.5, 3],
      radius: radius * 0.8,
      size: [0.02, 0.07],
      speed: [3, 7],
      spread: 0.5,
    });
    sparks(stage, {
      at: spot,
      color: gold,
      count: 36,
      life: [0.3, 0.8],
      size: [0.012, 0.026],
      speed: [6, 14],
      spread: 1,
    });
    dustRing(stage, {
      at: spot,
      count: 15,
      density: 0.34,
      drag: 3,
      life: [0.6, 1.3],
      radius: radius * 0.6,
      size: [0.45, 0.85],
      speed: [radius, radius * 2],
    });
    dustRing(stage, {
      at: spot,
      count: 7,
      delay: 0.16,
      density: 0.24,
      life: [0.6, 1.1],
      radius: radius * 0.9,
      size: [0.4, 0.7],
      speed: [0.8, 2],
    });
    stage.shock(spot, 1);
    stage.shake(at, 1);
  },
};

const warm = (stage: Stage) => {
  stone(stage, "plate").free();
  stone(stage, "boulder").free();
  sheath(stage).end();
  warmLava(stage);
};

export const varr = {
  charge: { ...charge, warm },
  cinderwave: { ...cinderwave, warm },
  meteor: { ...meteor, warm },
  quake,
  salvo: { ...salvo, warm },
  shell: { ...shell, warm },
} satisfies Record<string, SpellFx>;
