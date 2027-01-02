import * as T from "three";
import { reach } from "../abilities.ts";
import {
  crack,
  dust,
  dustRing,
  flare,
  flash,
  impact,
  limb,
  rush,
  shards,
  sparks,
  swirl,
  touch,
  trail,
} from "../fx/index.ts";
import type { Cast, Hit, SpellFx, Stage } from "../fx/types.ts";
import { palette } from "../regalia.ts";
import { ice, needle } from "./iria-ice.ts";
import { rime } from "./iria-rime.ts";
import { sleet } from "./iria-sleet.ts";

const frost = "#8fd0f4";
const deep = "#4f9fd0";
const snow = "#9dbdd4";
const seats = palette.length;

const spot = new T.Vector3();
const other = new T.Vector3();
const side = new T.Vector3();
const tip = new T.Vector3();
const up = new T.Vector3(0, 1, 0);
const mix = T.MathUtils.lerp;

const between = (a: number, b: number) => mix(a, b, Math.random());

const scatterOver = (at: T.Vector3, radius: number) => {
  const turn = Math.random() * 6.28;
  const out = radius * Math.sqrt(Math.random()) * 0.95;
  spot.set(at.x + Math.cos(turn) * out, between(0.1, 2.6), at.z + Math.sin(turn) * out);
};

const under = (stage: Stage, at: T.Vector3) => {
  const { camera } = stage;
  let most = 9;

  for (let seat = 0; seat < seats; seat += 1) {
    const body = stage.body(seat);

    if (body.alive) {
      body.chest(other);
      const x = other.x - camera.position.x;
      const z = other.z - camera.position.z;
      const [ax, az] = [at.x - camera.position.x, at.z - camera.position.z];
      const far = Math.max(0.01, x * x + z * z);
      const share = (ax * x + az * z) / far;
      const aside = Math.hypot(ax - x * share, az - z * share);

      if (share > 0 && share < 1 && aside < 0.95) {
        most = Math.min(most, mix(camera.position.y, other.y - 0.3, share));
      }
    }
  }

  return Math.max(0.26, most * 0.72);
};

const spindrift = (stage: Stage, at: T.Vector3, radius: number, count: number, speed: number) => {
  dustRing(stage, {
    at: tip.copy(at).setY(0.08),
    color: snow,
    count,
    density: 0.42,
    drag: 3.2,
    life: [0.6, 1.3],
    radius,
    rise: 0.02,
    size: [0.28, 0.62],
    speed: [speed * 0.5, speed],
  });
};

const gather = (stage: Stage, { body, spell }: Cast) => {
  for (const hand of ["left", "right"] as const) {
    limb(stage, body, hand, spell.windup + 0.2, { color: "#cfe6f5", hot: 0.2, width: 0.06 });

    sparks(stage, {
      at: body.hand(hand, spot),
      bounce: 0,
      color: "#d6f0ff",
      count: 7,
      drag: 4,
      gravity: -0.6,
      heat: 1.2,
      life: [0.2, 0.45],
      over: spell.windup,
      radius: 0.3,
      size: [0.012, 0.028],
      speed: 0.6,
      stretch: 0,
    });
  }
};

const splinter = (stage: Stage, { at, victim, way }: Hit, force: number) => {
  touch(stage, victim, frost, 0.3 + force * 0.5, 0.14);
  other.copy(way).setY(0.35).normalize();

  shards(stage, {
    at,
    color: deep,
    count: 7 + 22 * force,
    heat: 0.15,
    life: [0.5, 1],
    radius: 0.12,
    size: [0.02, 0.05 + 0.05 * force],
    speed: [2, 5 + 4 * force],
    spread: 0.8,
    way: other,
  });
};

const shard: SpellFx = {
  bolt: (stage) => {
    const dart = needle(stage);

    const wake = trail(stage, {
      color: "#9fcdea",
      hot: 0.5,
      life: 0.3,
      solid: 0.5,
      width: 0.13,
    });

    const last = new T.Vector3();
    const heading = new T.Vector3();
    let since = 0;

    return {
      end: (at) => {
        dart.end();
        wake.end();

        if (at) {
          return;
        }

        shards(stage, {
          at: last,
          color: deep,
          count: 12,
          life: [0.4, 0.8],
          size: [0.03, 0.09],
          speed: [2, 7],
          spread: 0.5,
          way: heading,
        });
      },
      update: (at, way, age, dt) => {
        last.copy(at);
        heading.copy(way);
        dart.move(at, way, age * 9, Math.min(1, 0.45 + age * 7));
        wake.push(spot.copy(at).addScaledVector(way, -0.8));
        since += dt;

        if (since > 0.022) {
          since = 0;

          shards(stage, {
            at: spot,
            color: frost,
            count: 2,
            gravity: 2,
            heat: 0.35,
            life: [0.3, 0.55],
            radius: 0.1,
            size: [0.016, 0.04],
            speed: [0.2, 0.9],
          });

          dust(stage, {
            at: spot,
            color: snow,
            count: 1,
            density: 0.2,
            life: [0.25, 0.42],
            size: [0.1, 0.2],
            speed: 0.3,
          });
        }
      },
    };
  },
  hit: (stage, hit) => {
    splinter(stage, hit, 0.5);
    flash(stage, { at: hit.at, color: frost, life: 0.1, size: 0.85, way: hit.way });
    other.copy(hit.way).setY(0.16).normalize();

    shards(stage, {
      at: hit.at,
      color: frost,
      count: 15,
      gravity: 9,
      heat: 0.25,
      life: [0.5, 0.95],
      long: [1.5, 2.8],
      radius: 0.14,
      size: [0.07, 0.15],
      speed: [5, 11],
      spread: 0.6,
      way: other,
    });

    rush(stage, {
      at: hit.at,
      color: "#d4e9f6",
      count: 6,
      length: [0.8, 1.7],
      life: [0.18, 0.3],
      over: 0.04,
      radius: 0.3,
      solid: 0.75,
      way: hit.way,
      width: [0.03, 0.08],
    });

    dust(stage, {
      at: tip.copy(hit.at).addScaledVector(hit.way, 0.5),
      color: snow,
      count: 3,
      density: 0.3,
      life: [0.3, 0.55],
      size: [0.25, 0.5],
      speed: [3, 7],
      spread: 0.4,
      way: other,
    });

    rime(stage, { at: hit.victim.foot(spot), life: [1.1, 1.5], radius: 0.75, spread: 0.18 });
  },
  release: (stage, { body, way }) => {
    body.hand("right", spot);
    other.copy(way).setY(0.15).normalize();

    shards(stage, {
      at: spot,
      color: deep,
      count: 4,
      life: [0.3, 0.5],
      size: [0.012, 0.03],
      speed: [1, 3],
      spread: 0.9,
      way: other,
    });
  },
};

const mist: SpellFx = {
  release: (stage, { aim, body, from, way }) => {
    const long = from.distanceTo(aim);
    const heading = Math.atan2(way.z, way.x);

    for (let i = 0; i < 6; i += 1) {
      const turn = heading + ((i + between(-0.2, 0.2)) / 6) * Math.PI * 2;
      spot.set(from.x + Math.cos(turn) * 0.34, 0, from.z + Math.sin(turn) * 0.34);

      ice(stage, {
        at: spot,
        deep: 0.07,
        from: 0.5,
        grows: 0.05,
        hold: between(0.2, 0.34),
        opens: 0.12,
        push: 1.8,
        slant: 0.5,
        tall: between(1.1, 1.95),
        taper: 0.55,
        tilt: -0.1,
        wide: between(0.22, 0.34),
        window: true,
        yaw: turn,
      });
    }

    rime(stage, { at: from, length: long, life: 1.9, radius: 0.55, spread: 0.16, way });
    rime(stage, { at: aim, delay: 0.1, life: 2.4, radius: 1.35, spread: 0.3 });
    spindrift(stage, from, 0.3, 7, 2.6);

    rush(stage, {
      at: spot.copy(from).setY(0.9),
      color: "#d4e6f2",
      count: 9,
      length: [long * 0.5, long * 0.95],
      life: [0.18, 0.34],
      over: 0.06,
      radius: 0.5,
      solid: 0.6,
      way,
      width: [0.02, 0.07],
    });

    for (let i = 0; i < 9; i += 1) {
      const turn = ((i + Math.random() * 0.6) / 9) * Math.PI * 2;
      spot.set(aim.x + Math.cos(turn) * 0.55, 0, aim.z + Math.sin(turn) * 0.55);

      ice(stage, {
        at: spot,
        deep: 0.08,
        delay: 0.04 + Math.random() * 0.05,
        from: -0.3,
        grows: 0.08,
        hold: between(0.5, 0.95),
        tall: between(0.35, 0.85),
        taper: 0.12,
        tilt: between(0.45, 0.9),
        wide: between(0.09, 0.15),
        yaw: turn,
      });
    }

    spindrift(stage, aim, 0.4, 8, 3);
    touch(stage, body, "#dff3ff", 0.55, 0.3);
  },
};

const glacier: SpellFx = {
  hit: (stage, hit) => {
    splinter(stage, hit, 0.6);
    spot.copy(hit.at).addScaledVector(hit.way, 0.7);
    flash(stage, { at: spot, color: frost, life: 0.16, size: 1.5, way: hit.way });
    flare(stage, { at: spot, color: "#9fdcff", distance: 7, intensity: 24, life: 0.26 });

    rush(stage, {
      at: spot,
      color: "#d4e9f6",
      count: 7,
      flare: 0.55,
      heat: 1.2,
      length: [1, 2.1],
      life: [0.2, 0.32],
      over: 0.03,
      radius: 0.4,
      way: hit.way,
      width: [0.03, 0.08],
    });
  },
  windup: (stage, cast) => {
    gather(stage, cast);
    const heading = Math.atan2(cast.way.z, cast.way.x);

    for (let i = 0; i < 5; i += 1) {
      const turn = heading + between(-1.3, 1.3);
      cast.body.foot(spot);
      spot.x += Math.cos(turn) * between(0.5, 0.9);
      spot.z += Math.sin(turn) * between(0.5, 0.9);

      ice(stage, {
        at: spot,
        delay: (i / 5) * cast.spell.windup,
        hold: between(0.5, 0.9),
        tall: between(0.25, 0.5),
        taper: 0.3,
        tilt: 0.5,
        wide: between(0.09, 0.15),
        yaw: heading,
      });
    }
  },
  zone: (stage, first) => {
    const from = new T.Vector3(first.x, 0, first.z);
    const way = new T.Vector3(first.fx, 0, first.fz);
    const across = new T.Vector3(-first.fz, 0, first.fx);
    const heading = Math.atan2(first.fz, first.fx);
    const step = stage.low ? 0.85 : 0.56;
    let done = 1.5;
    let k = 0;

    crack(stage, {
      at: from,
      length: first.length,
      life: 4.2,
      radius: first.radius,
      spread: first.duration,
      way,
    });

    rime(stage, {
      at: spot.copy(from).addScaledVector(way, 1),
      length: first.length - 1,
      life: 4.4,
      radius: first.radius * 1.05,
      spread: first.duration,
      way,
    });

    const heave = () => {
      const along = done / first.length;
      const grand = k % 3 === 1 ? 1.25 : 1;
      const tall = mix(0.7, 1.25, along ** 0.7) * grand * between(0.85, 1.1);
      const hand = k % 2 === 0 ? 1 : -1;
      spot.copy(from).addScaledVector(way, done);
      spot.addScaledVector(across, hand * between(0.76, 0.86) * first.radius);

      ice(stage, {
        at: spot,
        deep: between(0.16, 0.26) * grand,
        from: 1.3,
        grows: 0.11,
        hold: between(0.2, 0.3),
        opens: 0.16,
        push: 1.7,
        slant: 0.5,
        tall: Math.min(tall, under(stage, spot)),
        taper: between(0.5, 0.9),
        tilt: between(0.25, 0.42),
        wide: between(0.3, 0.42) * grand,
        yaw: heading + hand * between(1.1, 1.5),
      });

      for (const [flank, far, size, stays] of [
        [-hand, 0.45, 0.5, 0.2],
        [hand, 0.12, 0.42, 0.24],
        [hand, 0.9, 0.34, 1.5],
        [-hand, 0.96, 0.28, 1.8],
      ] as const) {
        spot.copy(from).addScaledVector(way, done + between(-0.2, 0.2));
        spot.addScaledVector(across, flank * (far + between(-0.1, 0.06)) * first.radius);

        ice(stage, {
          at: spot,
          deep: between(0.14, 0.24),
          delay: 0.03 + Math.random() * 0.04,
          from: 1.3,
          grows: 0.11,
          hold: stays * between(1, 1.35),
          rime: Math.random() * 0.2,
          slant: 0.6,
          tall: Math.min(
            tall * size * between(0.8, 1.2),
            stays > 1 ? 0.42 : 0.55,
            under(stage, spot),
          ),
          taper: between(0.3, 0.85),
          tilt: between(0.35, 0.8),
          wide: between(0.18, 0.34),
          yaw: heading + flank * between(0.6, 1.3),
        });
      }

      spot.copy(from).addScaledVector(way, done).setY(0.2);
      other.copy(way).setY(0.9).normalize();

      shards(stage, {
        at: spot,
        color: deep,
        count: 4,
        life: [0.6, 1.2],
        radius: first.radius * 0.6,
        size: [0.025, 0.075],
        speed: [2.5, 6],
        spread: 0.5,
        way: other,
      });

      if (k % 3 === 0) {
        dust(stage, {
          at: spot,
          color: snow,
          count: 2,
          density: 0.16,
          life: [0.4, 0.85],
          radius: first.radius * 0.5,
          size: [0.3, 0.6],
          speed: [2, 5],
          spread: 0.5,
          way: other,
        });
      }

      k += 1;
    };

    return {
      end: () => {
        spot
          .copy(from)
          .addScaledVector(way, first.length - 0.5)
          .setY(0.3);
        other.copy(way).setY(0.7).normalize();

        shards(stage, {
          at: spot,
          color: deep,
          count: 16,
          life: [0.6, 1.3],
          radius: first.radius * 0.5,
          size: [0.03, 0.09],
          speed: [3, 7],
          spread: 0.5,
          way: other,
        });
      },
      update: (zone) => {
        const front = reach(zone);

        while (done < Math.min(front + 0.3, first.length - 0.1)) {
          heave();
          done += step * between(0.8, 1.2);
        }

        stage.shake(spot, 0.06);
      },
    };
  },
};

const blizzard: SpellFx = {
  hit: (stage, hit) => {
    splinter(stage, hit, 0.3);
    flash(stage, { at: hit.at, color: frost, life: 0.07, size: 0.55, way: hit.way });
  },
  windup: (stage, cast) => {
    gather(stage, cast);
    rime(stage, {
      at: cast.aim,
      life: 1,
      radius: cast.spell.radius * 0.6,
      spread: 0.6,
      white: 0.6,
    });
  },
  zone: (stage, first) => {
    const at = new T.Vector3(first.x, 0, first.z);
    const wind = new T.Vector3(-first.fz, 0, first.fx);
    const storm = sleet(stage, at, first.radius);
    const beatOf = Math.random() * 6;
    const { radius } = first;
    let bites = 0;
    let since = 0;
    let snowing = 0;
    let age = 0;
    rime(stage, { at, drift: 1, life: 5.4, radius, spread: 0.9, way: wind, white: 0.5 });

    const blow = (heavy: number, high: number, solid: number) => {
      swirl(stage, {
        at: spot.copy(at).setY(high),
        climb: between(-0.1, 0.25),
        color: "#c3d8e8",
        count: 1,
        life: [0.3, 0.5],
        over: 0.02,
        radius: radius * between(0.45, 0.78),
        solid,
        tall: 0.2,
        width: heavy,
      });
    };

    const drift = (force: number) => {
      const out = between(0.25, 0.92) * radius;
      const turn = Math.random() * 6.28;
      const room = Math.sqrt(radius * radius - out * out);
      const speed = between(3.5, 6.5) * force;
      side.set(Math.cos(turn), 0, Math.sin(turn));
      spot.copy(at).addScaledVector(side, out).setY(between(0.05, 0.22));

      dust(stage, {
        at: spot,
        color: "#c3d5e4",
        count: 1,
        density: 0.5,
        drag: 0.5,
        grow: 0.7,
        life: Math.min(between(0.7, 1.15), room / speed + 0.15),
        rise: 0.05,
        size: between(0.3, 0.62) * force,
        speed,
        spread: 0.05,
        way: side.set(-Math.sin(turn), 0, Math.cos(turn)),
      });
    };

    const bite = () => {
      storm.gust();

      for (let i = 0; i < (stage.low ? 5 : 9); i += 1) {
        const turn = (bites * 0.37 + i / 9) * Math.PI * 2;
        const out = radius * Math.sqrt(i % 3 === 0 ? between(0.3, 0.6) : between(0.05, 0.75));
        spot.set(at.x + Math.cos(turn) * out, 0, at.z + Math.sin(turn) * out);

        const fang = i % 3 === 0;

        if (fang) {
          spot.x += Math.sin(turn) * 0.9;
          spot.z -= Math.cos(turn) * 0.9;
        }

        ice(stage, {
          at: spot,
          bend: fang ? between(0.3, 0.6) : 0.15,
          deep: fang ? between(0.2, 0.3) : between(0.1, 0.18),
          delay: Math.random() * 0.05,
          from: -0.1,
          grows: 0.06,
          hold: between(0.6, 1.15) + (bites === 5 ? 0.7 : 0),
          opens: 0.08,
          push: 2.4,
          tall: fang ? between(1.3, 2) : between(0.45, 0.9),
          taper: 0.08,
          tilt: between(0.55, 0.8),
          wide: fang ? between(0.24, 0.36) : between(0.1, 0.2),
          yaw: turn + Math.PI / 2 + between(-0.25, 0.25),
        });
      }

      for (let i = 0; i < 9; i += 1) {
        drift(1.35);
      }

      for (let i = 0; i < 3; i += 1) {
        blow(between(0.05, 0.14), between(0.2, 1.6), 0.5);
      }
    };

    return {
      end: storm.end,
      update: (zone, dt) => {
        const beat = Math.floor((zone.duration - zone.life + 0.01) / 0.5);

        if (beat > bites) {
          bite();
          bites = beat;
        }

        since += dt;

        age += dt;
        const gale = 0.5 + 0.5 * Math.sin(age * 5.3 + beatOf) * Math.sin(age * 2.1 + beatOf * 2);
        snowing += dt * (12 + 46 * gale * gale) * (stage.low ? 0.5 : 1);

        while (snowing > 1) {
          snowing -= 1;
          drift(0.8 + gale * 0.5);
        }

        if (since > 0.24 - 0.17 * gale) {
          since = 0;
          blow(between(0.02, 0.06), between(0.1, 2.4), 0.35);
        }
      },
    };
  },
};

const whorls = [
  { many: 6, out: 0.75, tall: 1.5, tilt: 0.55, wide: 0.34 },
  { many: 9, out: 1.5, tall: 2.1, tilt: 0.85, wide: 0.42 },
  { many: 13, out: 2.5, tall: 2.35, tilt: 1.08, wide: 0.46 },
];

const bloom: SpellFx = {
  hit: (stage, hit) => {
    impact(stage, hit);
    splinter(stage, hit, 0.6);
  },
  release: (stage, { body, from, spell }) => {
    const start = Math.random() * 6.28;

    for (const [ring, { many, out, tall, tilt, wide }] of whorls.entries()) {
      for (let i = 0; i < many; i += 1) {
        const turn = start + ring * 0.4 + ((i + between(-0.16, 0.16)) / many) * Math.PI * 2;
        const grand = between(0.85, 1.08);
        spot.set(from.x + Math.cos(turn) * out, 0, from.z + Math.sin(turn) * out);

        ice(stage, {
          at: spot,
          belly: 0.75,
          bend: 0.35 * grand,
          deep: 0.07,
          delay: ring * 0.045 + Math.random() * 0.02,
          from: -0.25,
          grows: 0.1,
          hold: 1.25 + (2 - ring) * 0.16 + Math.random() * 0.2,
          opens: 0.24,
          push: 2,
          slant: 0.1,
          tall: tall * grand,
          taper: 0.05,
          tilt: tilt * between(0.92, 1.08),
          wide: wide * grand,
          window: true,
          yaw: turn,
        });
      }
    }

    rime(stage, { at: from, life: 3.6, radius: spell.radius, spread: 0.3 });
    spindrift(stage, from, 1, 16, 9);
    body.chest(spot);
    flash(stage, { at: spot, color: frost, life: 0.12, size: 1.6 });
    flare(stage, { at: spot, color: "#9fdcff", distance: 9, intensity: 26, life: 0.35 });

    shards(stage, {
      at: spot.setY(0.35),
      color: deep,
      count: 34,
      life: [0.5, 1.1],
      radius: 0.8,
      size: [0.025, 0.08],
      speed: [5, 10],
      spread: 1.2,
    });

    stage.shock(from, 0.6);
    stage.shake(from, 0.3);
  },
  windup: (stage, cast) => {
    gather(stage, cast);
    rime(stage, { at: cast.from, life: 1, radius: 1.3, spread: 0.2 });
  },
};

const zero: SpellFx = {
  hit: (stage, { victim }) => {
    victim.foot(spot);

    ice(stage, {
      at: spot,
      deep: 0.62,
      grows: 0.06,
      hold: 1,
      push: 1.6,
      slant: 0.15,
      rime: -0.65,
      tall: 2.25,
      taper: 0.72,
      wide: 0.72,
      window: true,
    });

    touch(stage, victim, "#dff3ff", 0.8, 0.2);
  },
  strike: (stage, { at, radius }) => {
    const toEye = Math.atan2(stage.camera.position.z - at.z, stage.camera.position.x - at.x);
    const many = stage.low ? 7 : 9;
    const start = Math.random() * 6;

    for (let i = 0; i < many; i += 1) {
      const turn = start + ((i + between(-0.25, 0.25)) / many) * Math.PI * 2;
      const out = radius * between(0.52, 0.72);
      const near = Math.max(0, Math.cos(turn - toEye));
      const tall = between(1.8, 3.2) * mix(1, 0.24, Math.min(1, near * 1.8));
      const wide = between(0.55, 0.9) * mix(1, 0.8, near);
      spot.set(at.x + Math.cos(turn) * out, 0, at.z + Math.sin(turn) * out);

      ice(stage, {
        at: spot,
        deep: wide * between(0.7, 1),
        delay: Math.random() * 0.03,
        grows: 0.07,
        hold: between(1.5, 2.5),
        push: 0.9,
        slant: 0.4,
        tall,
        taper: between(0.75, 1),
        tilt: between(0.02, 0.2),
        wide,
        window: true,
        yaw: turn + between(-0.5, 0.5),
      });

      for (let j = 0; j < 2; j += 1) {
        const aside = turn + between(-0.22, 0.22);
        const far = radius * between(0.66, 0.9);
        spot.set(at.x + Math.cos(aside) * far, 0, at.z + Math.sin(aside) * far);

        ice(stage, {
          at: spot,
          delay: Math.random() * 0.05,
          grows: 0.07,
          hold: between(1.9, 2.9),
          tall: tall * between(0.16, 0.34),
          tilt: between(0.1, 0.5),
          wide: between(0.16, 0.32),
          yaw: aside,
        });
      }
    }

    rime(stage, { at, life: 4.2, radius, spread: 0.08 });
    spindrift(stage, at, radius * 0.5, 12, 3.4);
    spot.copy(at).setY(1);
    flash(stage, { at: spot, color: frost, life: 0.12, size: 2.4 });
    flare(stage, { at: spot, color: "#9fdcff", distance: 11, intensity: 46, life: 0.4 });
    stage.shock(at, 0.8);
    stage.shake(at, 0.55);
  },
  windup: (stage, cast) => {
    gather(stage, cast);
  },
  zone: (stage, first) => {
    const at = new T.Vector3(first.x, 0, first.z);
    const { duration, radius } = first;
    let row = 0;
    rime(stage, { at, closing: true, life: duration + 0.5, radius, spread: duration, wet: true });

    for (let i = 0; i < (stage.low ? 30 : 64); i += 1) {
      scatterOver(at, radius);

      shards(stage, {
        at: spot,
        color: frost,
        count: 1,
        delay: Math.random() * 0.25,
        gravity: 0.1,
        heat: 0.2,
        life: duration,
        size: [0.025, 0.07],
        speed: 0.02,
        way: up,
      });
    }

    return {
      end: () => {
        for (let i = 0; i < 24; i += 1) {
          scatterOver(at, radius);

          shards(stage, {
            at: spot,
            color: frost,
            count: 1,
            life: [0.7, 1.2],
            size: [0.018, 0.05],
            speed: 0.2,
          });
        }
      },
      update: (zone) => {
        const shut = 1 - zone.life / zone.duration;

        while (row < 4 && shut > row * 0.24) {
          const out = radius * (0.95 - row * 0.2);
          const many = Math.round((stage.low ? 9 : 17) * (1 - row * 0.18));

          for (let i = 0; i < many; i += 1) {
            const turn = ((i + Math.random() * 0.8) / many) * Math.PI * 2 + row;
            spot.set(at.x + Math.cos(turn) * out, 0, at.z + Math.sin(turn) * out);

            ice(stage, {
              at: spot,
              deep: 0.06,
              grows: 0.16,
              hold: zone.life + between(0.05, 0.5),
              tall: between(0.18, 0.55),
              taper: 0.1,
              tilt: between(0.2, 0.6),
              wide: between(0.05, 0.1),
              yaw: turn + Math.PI,
            });
          }

          row += 1;
        }
      },
    };
  },
};

/** Iria's ice: dark and clear inside, bright at its edges, and it always breaks in the end. */
export const iria = {
  blizzard,
  bloom,
  glacier,
  mist,
  shard: {
    ...shard,
    warm: (stage) => {
      const at = new T.Vector3(0, -40, 0);
      const one = { at, hold: 0.01, tall: 0.01, wide: 0.01 };
      ice(stage, one);
      ice(stage, { ...one, window: true });
      rime(stage, { at, life: 0.01, radius: 0.01 });
      needle(stage).end();
      sleet(stage, at, 0.01).end();
    },
  },
  zero,
} satisfies Record<string, SpellFx>;
