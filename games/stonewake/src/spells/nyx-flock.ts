import * as T from "three";
import { dust, flash, trail } from "../fx/index.ts";
import type { Stage } from "../fx/types.ts";
import type { Zone } from "../state.ts";
import { feathers } from "./nyx-feathers.ts";
import { clamp01, ink, plum, smooth, soot, violet } from "./nyx-ink.ts";
import type { Pose } from "./nyx-raven.ts";
import { ravenMesh } from "./nyx-raven.ts";
import { stain } from "./nyx-stain.ts";

const COUNT = 5;
const SEATS = 8;
const DIVE = 0.27;
const AFTER = 0.55;
const SIZE = 1.28;
const CLEAR = 3.2;

const landsAt = (k: number) => 0.5 + 0.22 * k;

interface Bird extends Pose {
  from: T.Vector3;
  top: T.Vector3;
  heading: T.Vector3;
  prey: T.Vector3;
  victim: number;
  before: T.Vector3;
  beat: number;
  diving: boolean;
  struck: boolean;
  tail: ReturnType<typeof trail> | undefined;
}

const birdAt = () => {
  const bird: Bird = {
    at: new T.Vector3(),
    bank: 0,
    beat: 0,
    before: new T.Vector3(),
    diving: false,
    fold: 0,
    from: new T.Vector3(),
    gone: 0,
    heading: new T.Vector3(),
    prey: new T.Vector3(),
    shoulder: 0,
    size: SIZE,
    struck: false,
    tail: undefined,
    top: new T.Vector3(),
    victim: -1,
    way: new T.Vector3(0, 0, 1),
    wrist: 0,
  };

  return bird;
};

const spot = new T.Vector3();
const orbit = new T.Vector3();
const bend = new T.Vector3();
const near = new T.Vector3();
const up = new T.Vector3(0, 1, 0);
const back = new T.Vector3();

const bezier = (
  out: T.Vector3,
  a: T.Vector3,
  b: T.Vector3,
  c: T.Vector3,
  d: T.Vector3,
  t: number,
) => {
  const s = 1 - t;

  return out
    .copy(a)
    .multiplyScalar(s * s * s)
    .addScaledVector(b, 3 * s * s * t)
    .addScaledVector(c, 3 * s * t * t)
    .addScaledVector(d, t * t * t);
};

const makeFlock = (stage: Stage) => {
  const mesh = ravenMesh(stage, COUNT);
  const birds = Array.from({ length: COUNT }, birdAt);
  const middle = new T.Vector3();
  const caught: number[] = [];
  let radius = 4;
  let seat = 0;
  let age = Infinity;
  let spin = 1;
  let phase = 0;

  const hunt = (bird: Bird, k: number) => {
    caught.length = 0;

    for (let i = 0; i < SEATS; i += 1) {
      const body = stage.body(i);
      const away = body.foot(spot).distanceTo(middle);

      if (i !== seat && body.alive && away < radius + 0.8) {
        caught.push(i);
      }
    }

    bird.victim = caught[k % Math.max(1, caught.length)] ?? -1;

    if (bird.victim < 0) {
      const turn = phase + k * 2.4;
      const out = radius * (0.25 + 0.13 * k);
      bird.prey.set(middle.x + Math.cos(turn) * out, 0.1, middle.z + Math.sin(turn) * out);
    }
  };

  const circle = (out: T.Vector3, k: number, t: number) => {
    const turn = phase + k * 1.257 + spin * t * 3.1;
    const r = radius * (0.62 + 0.07 * (k % 3));

    return out.set(
      middle.x + Math.cos(turn) * r,
      3.3 + 0.32 * ((k * 2) % 5) + 0.25 * Math.sin(t * 5 + k),
      middle.z + Math.sin(turn) * r,
    );
  };

  const land = (bird: Bird) => {
    bird.struck = true;
    bird.fold = 0;
    back.copy(bird.way).negate().setY(0.5).normalize();

    if (bird.victim >= 0) {
      return;
    }

    spot.copy(bird.prey).setY(0.12);
    stain(stage, { at: spot, life: 2.8, radius: 1.2 });
    feathers(stage, {
      at: spot,
      count: 6,
      life: [1.6, 2.6],
      size: [0.2, 0.36],
      speed: [1.5, 4.5],
      spread: 0.9,
    });
    dust(stage, {
      at: spot,
      color: soot,
      count: 4,
      density: 0.7,
      life: [0.4, 0.9],
      size: [0.3, 0.65],
      speed: [1, 3],
      spread: 1.1,
    });
  };

  const fly = (bird: Bird, k: number, dt: number) => {
    const strikes = landsAt(k);
    const dives = strikes - DIVE;
    bird.before.copy(bird.at);

    if (age < dives) {
      const rise = clamp01((age + 0.03) / Math.min(0.42, dives));
      const go = 1 - (1 - rise) ** 2;
      circle(orbit, k, age);
      bird.at.lerpVectors(bird.from, orbit, go);
      bird.at.y += Math.sin(rise * Math.PI) * 1.1;
      back.subVectors(orbit, bird.from).setY(0).normalize().cross(up);
      bird.at.addScaledVector(back, Math.sin(rise * Math.PI) * (k - 2) * 0.75);
    } else if (age < strikes) {
      if (!bird.diving) {
        bird.diving = true;
        bird.top.copy(bird.at);
        bird.heading.copy(bird.way);
        hunt(bird, k);
      }

      if (bird.victim >= 0) {
        stage.body(bird.victim).chest(bird.prey);
      }

      const t = clamp01((age - dives) / DIVE) ** 1.35;
      bend
        .copy(bird.top)
        .addScaledVector(bird.heading, 1.1)
        .setY(bird.top.y + 0.35);
      near.subVectors(bird.top, bird.prey).multiplyScalar(0.35).add(bird.prey);
      bezier(bird.at, bird.top, bend, near, bird.prey, t);
    } else {
      if (!bird.struck) {
        land(bird);
      }

      if (bird.victim >= 0) {
        bird.way.y = Math.min(0.75, bird.way.y + dt * 9);
        bird.at.addScaledVector(bird.way, 11 * dt);
      }
    }

    pose(bird, k, dt);
  };

  const pose = (bird: Bird, k: number, dt: number) => {
    const strikes = landsAt(k);
    const since = age - strikes;

    if (since < 0) {
      spot.subVectors(bird.at, bird.before);

      if (spot.lengthSq() > 1e-6) {
        const turned = spot.normalize().x * bird.way.z - spot.z * bird.way.x;
        bird.bank = T.MathUtils.damp(bird.bank, T.MathUtils.clamp(-turned * 9, -0.9, 0.9), 9, dt);
        bird.way.lerp(spot, 1 - Math.exp(-dt * 24)).normalize();
      }
    }

    bird.fold =
      bird.diving && since < -0.05
        ? smooth(0, 0.35, 1 + since / DIVE)
        : T.MathUtils.damp(bird.fold, 0, 18, dt);
    bird.beat += dt * (bird.diving ? 9 : 27 + k);
    const open = 1 - 0.75 * bird.fold;
    bird.shoulder = (Math.sin(bird.beat) * 0.85 + 0.16) * open + 0.1 * bird.fold;
    bird.wrist = Math.sin(bird.beat - 1.1) * 0.6 * open;

    if (bird.diving && since >= -0.06 && since < 0.16) {
      bird.shoulder = 0.95;
      bird.wrist = 0.35;
    }

    const far = bird.at.distanceTo(stage.camera.position);
    const close = 1 - smooth(CLEAR, CLEAR + 1.6, far);
    bird.gone = Math.max(close, since < 0 ? 0 : clamp01(since / (bird.victim < 0 ? 0.14 : 0.42)));
    bird.size = SIZE * smooth(-0.08, 0.16, age) * (1 + 0.28 * smooth(6, 10, far));
    mesh.pose(k, bird);

    if (since < 0.1 && close < 0.4) {
      bird.tail?.push(bird.at);
    } else {
      bird.tail?.end();
      bird.tail = undefined;
    }
  };

  return {
    object: mesh.object,
    start: (zone: Zone) => {
      middle.set(zone.x, 0, zone.z);
      ({ radius } = zone);
      seat = zone.i;
      spin = zone.id % 2 === 0 ? 1 : -1;
      age = 0;
      const body = stage.body(seat);
      body.chest(spot);
      phase = Math.atan2(spot.z - zone.z, spot.x - zone.x) - 2.5 * spin;

      for (const [k, bird] of birds.entries()) {
        bird.from.copy(spot);
        bird.from.y += 0.3 + 0.1 * (k % 2);
        bird.at.copy(bird.from);
        bird.way.set(zone.fx, 0.4, zone.fz).normalize();
        Object.assign(bird, {
          bank: 0,
          beat: k * 1.9,
          diving: false,
          fold: 0,
          gone: 0,
          struck: false,
          victim: -1,
        });
        bird.tail = trail(stage, { color: ink, life: 0.2, solid: 0.9, width: 0.24 });
      }
    },
    update: (dt: number) => {
      if (age > landsAt(COUNT - 1) + AFTER) {
        return false;
      }

      age += dt;

      for (const [k, bird] of birds.entries()) {
        fly(bird, k, dt);
      }

      mesh.done();

      return true;
    },
  };
};

/** Five ravens leave the caster, circle over the mark and dive one after another. */
export const flock = (stage: Stage, zone: Zone) => {
  stage.take("nyx flock", makeFlock).start(zone);
};

/** Keeps one flock ready. */
export const warmFlock = (stage: Stage) => {
  stage.take("nyx flock", makeFlock);
};

/** A beak in the flesh: a small black burst that leaves feathers. */
export const peck = (stage: Stage, at: T.Vector3, way: T.Vector3, force: number) => {
  flash(stage, { at, color: violet, life: 0.1, size: 0.6 + force, way });
  dust(stage, {
    at,
    color: plum,
    count: 4,
    density: 0.85,
    life: [0.25, 0.5],
    size: [0.16, 0.38],
    speed: [2, 6],
    spread: 0.6,
    way,
  });
  feathers(stage, {
    at,
    count: 5,
    life: [1.2, 2.2],
    size: [0.18, 0.34],
    speed: [1.5, 5],
    spread: 1,
    way,
  });
};
