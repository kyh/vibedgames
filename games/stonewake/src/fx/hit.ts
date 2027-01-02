import * as T from "three";
import { crack } from "./cracks.ts";
import { dust, dustRing } from "./dust.ts";
import { flare, flash } from "./flash.ts";
import { rubble, shards } from "./rubble.ts";
import { skinOf } from "./skin.ts";
import { sparks } from "./sparks.ts";
import { rush, streak } from "./streaks.ts";
import type { Body, Hit, Stage } from "./types.ts";

const makeTouch = (stage: Stage) => {
  const color = new T.Color();
  let spot: T.Vector4 | undefined;
  let age = 0;
  let life = 0.16;
  let power = 1;

  return {
    object: new T.Object3D(),
    start: (body: Body, tone: T.ColorRepresentation, strength: number, seconds: number) => {
      spot = skinOf(body.model, stage).uniforms.touched.value;
      color.set(tone);
      age = 0;
      life = seconds;
      power = strength;
    },
    update: (dt: number) => {
      const white = age < 0.034 ? 1 : 0;
      const left = Math.max(0, 1 - age / life);
      const mix = (one: number, other: number) => T.MathUtils.lerp(one, other, 0.2 + 0.8 * white);
      const bright = 1 + 0.35 * white;

      spot?.set(
        mix(color.r, 1) * bright,
        mix(color.g, 0.97) * bright,
        mix(color.b, 0.9) * bright,
        power * (white ? 0.92 : 0.62 * left * left),
      );

      age += dt;

      return left > 0;
    },
  };
};

/** The body itself lights up where it is struck: `power` 0 to 1. */
export const touch = (
  stage: Stage,
  body: Body,
  color: T.ColorRepresentation,
  power = 1,
  seconds = 0.18,
) => {
  const calm = stage.reduced ? 0.35 : 1;
  stage.take("touch", makeTouch).start(body, color, power * calm, seconds);
};

const foot = new T.Vector3();
const spot = new T.Vector3();
const lifted = new T.Vector3();
const tone = new T.Color();
const from = new T.Vector3();
const to = new T.Vector3();
const over = new T.Vector3();
const side = new T.Vector3();
const warm = new T.Color("#ffb45e");
const glowing = new T.Color();

/** Strokes that open around a blow, across its way, `size` metres out. */
export const crown = (
  stage: Stage,
  at: T.Vector3,
  way: T.Vector3,
  color: T.ColorRepresentation,
  size: number,
) => {
  side.set(-way.z, 0, way.x).normalize();
  const many = stage.low ? 5 : 8;
  const start = Math.random() * 6;

  for (let i = 0; i < many; i += 1) {
    const turn = start + ((i + Math.random() * 0.6) / many) * Math.PI * 2;
    const out = size * (0.7 + Math.random() * 0.6);
    over.copy(side).multiplyScalar(Math.cos(turn)).setY(Math.sin(turn));
    from.copy(at).addScaledVector(over, size * 0.16);
    to.copy(at)
      .addScaledVector(over, out)
      .addScaledVector(way, size * 0.55);
    over.multiplyScalar(out * 0.62).add(at);

    streak(stage, {
      color,
      from,
      heat: 1.4,
      life: 0.24 + Math.random() * 0.08,
      over,
      share: 0.92,
      solid: 1,
      to,
      width: size * (0.05 + Math.random() * 0.05),
    });
  }
};

/**
 * The shared hit, by force: a bolt's snap (below 0.3), a blow (below 0.65), a throw (above). A crown
 * of strokes opens around the blow, and chips in the spell's color fly on out of the far side, so it
 * shows where it came from. It is drawn larger the further away it is, and keeps clear of the camera on
 * your own fighter.
 */
export const impact = (stage: Stage, { at, color, force, victim, way }: Hit) => {
  const own = victim.index === stage.local;
  const far = at.distanceTo(stage.camera.position);
  const near = own ? 0.62 : T.MathUtils.clamp(far / 8, 0.9, 1.7);
  const heavy = force >= 0.65;
  const middle = force >= 0.3;
  const size = T.MathUtils.lerp(0.62, 1.55, force) * near;
  spot.copy(at).addScaledVector(way, -0.12);
  victim.foot(foot);
  tone.copy(color);

  touch(stage, victim, color, 0.45 + 0.55 * force, 0.2 + 0.12 * force);
  flash(stage, { at: spot, color, life: 0.1 + 0.08 * force, size, way });
  flare(stage, {
    at: spot,
    color: glowing.copy(color).lerp(warm, 0.55),
    distance: 7,
    intensity: 8 + 34 * force,
    life: 0.14 + 0.2 * force,
  });

  lifted
    .copy(way)
    .setY(way.y + 0.25)
    .normalize();

  sparks(stage, {
    at: spot,
    color: tone.lerp(warm, 0.55),
    count: 8 + 44 * force,
    drag: 2.8,
    life: [0.18, 0.4 + 0.42 * force],
    size: [0.009 * near, 0.02 * near],
    speed: [4, 9 + 9 * force],
    spread: 0.55,
    way: lifted,
  });

  sparks(stage, {
    at: spot,
    color,
    count: 5 + 24 * force,
    drag: 3.6,
    gravity: 6,
    life: [0.16, 0.34 + 0.2 * force],
    size: [0.008 * near, 0.016 * near],
    speed: [2.5, 6 + 4 * force],
    spread: 3,
  });

  crown(stage, spot, way, color, (0.85 + 0.5 * force) * near);

  rush(stage, {
    at: spot,
    color,
    count: 4 + 3 * force,
    flare: 0.55,
    heat: 1.5,
    length: [0.8 * near, (1.3 + force) * near],
    life: [0.22, 0.32],
    over: 0.03,
    radius: 0.2,
    solid: 0.95,
    way: lifted,
    width: [0.028 * near, 0.07 * near],
  });

  shards(stage, {
    at: spot,
    color,
    count: own ? 3 : 7,
    heat: 0.5,
    life: [0.35, 0.6],
    long: [1.6, 3],
    size: [0.035 * near, 0.075 * near],
    speed: [3, 7],
    spread: 0.8,
    way: lifted,
  });

  if (!middle) {
    dust(stage, {
      at: spot,
      count: own ? 1 : 3,
      density: own ? 0.16 : 0.42,
      heat: 0.5,
      inner: color,
      life: [0.22, 0.38],
      size: [0.14 * near, 0.3 * near],
      speed: [3, 7],
      spread: 0.4,
      way: lifted,
    });
  }

  if (middle) {
    rush(stage, {
      at: spot,
      count: 4 + 9 * force,
      flare: 0.35,
      length: [1.1, 1.6 + 2.2 * force],
      life: [0.16, 0.3],
      over: 0.05,
      radius: 0.34,
      solid: 0.7,
      way: lifted,
      width: [0.014 * near, 0.045 * near],
    });

    dust(stage, {
      at: spot,
      count: own ? 1 : 2 + 2 * force,
      density: own ? 0.14 : 0.24,
      heat: 0.3,
      inner: color,
      life: [0.28, 0.55],
      over: 0.04,
      size: [0.16 * near, 0.36 * near],
      speed: [4, 8 + 4 * force],
      spread: 0.35,
      way: lifted,
    });
  }

  if (heavy) {
    foot.setY(0.08);
    crack(stage, { at: foot, life: 3.2, radius: 1.25 });

    dustRing(stage, {
      at: foot,
      count: own ? 7 : 12,
      density: own ? 0.25 : 0.4,
      life: [0.5, 1.1],
      radius: 0.3,
      size: [0.3, 0.7],
      speed: [1.6, 3.6],
    });

    rubble(stage, {
      at: foot,
      count: 12,
      life: [1.2, 2.2],
      radius: 0.35,
      size: [0.02, 0.075],
      speed: [2, 5.5],
      spread: 0.7,
      way: lifted,
    });

    stage.shock(spot, 0.55);
  }

  if (own) {
    stage.wound(0.25 + 0.7 * force);
  }

  stage.shake(at, own ? 0.16 + 0.42 * force : 0.05 + 0.3 * force * force);
};
