import * as T from "three";
import { crack, dust, dustRing, flare, rubble, sparks } from "../fx/index.ts";
import type { Body, SpellFx, Stage } from "../fx/types.ts";
import { settle } from "./varr-lava.ts";
import { stone } from "./varr-stone.ts";
import type { Stone } from "./varr-stone.ts";

const { clamp, lerp, smoothstep } = T.MathUtils;
const ember = new T.Color("#ff5a1c");
const up = new T.Vector3(0, 1, 0);
const between = (a: number, b: number) => lerp(a, b, Math.random());

const rows = [
  { count: 4, lean: -0.16, out: 0.72, size: 0.36, y: 0.5 },
  { count: 5, lean: 0.04, out: 0.74, size: 0.42, y: 1.08 },
  { count: 3, lean: 0.5, out: 0.6, size: 0.34, y: 1.62 },
];

const lasts = 1.6;
const stands = 2.3;
const sinks = 0.6;

interface Piece {
  stone: Stone | undefined;
  angle: number;
  lean: number;
  out: number;
  size: number;
  y: number;
  delay: number;
  roll: number;
  far: number;
  flight: number;
  stands: boolean;
  landed: boolean;
}

const at = new T.Vector3();
const scale = new T.Vector3();
const turn = new T.Quaternion();
const tip = new T.Quaternion();
const side = new T.Vector3(1, 0, 0);
const face = new T.Vector3(0, 0, 1);
const middle = new T.Vector3();
const spot = new T.Vector3();
const way = new T.Vector3();

const makeArmor = (stage: Stage) => {
  const pieces: Piece[] = rows.flatMap((row, k) =>
    Array.from({ length: row.count }, (_, i) => ({
      ...row,
      angle: ((i + k * 0.5) / row.count) * Math.PI * 2,
      delay: 0,
      far: 0,
      flight: 1,
      landed: false,
      roll: 0,
      stands: k === 1,
      stone: undefined,
    })),
  );

  let body: Body | undefined;
  let age = 0;
  let burst = -1;
  let spin = 0;
  const hub = new T.Vector3();

  const drop = () => {
    for (const piece of pieces) {
      piece.stone?.free();
      piece.stone = undefined;
    }

    body = undefined;
  };

  const wear = (piece: Piece) => {
    const rise = smoothstep(age - piece.delay, 0, 0.22);
    const close = rise * rise;
    const strain = smoothstep(age, lasts - 0.55, lasts);
    const angle = piece.angle + spin;
    const shudder = Math.sin(age * 71 + piece.roll * 30) * 0.022 * strain;
    const out = lerp(1.35, piece.out + 0.09 * strain + shudder, close);
    at.set(
      Math.sin(angle) * out,
      lerp(-0.25, piece.y, rise) + 0.35 * Math.sin(rise * 3.1),
      Math.cos(angle) * out,
    );
    at.add(hub);
    turn.setFromAxisAngle(up, angle);
    tip.setFromAxisAngle(side, -piece.lean - (1 - close) * 1.4);
    turn.multiply(tip).multiply(tip.setFromAxisAngle(face, piece.roll));
    scale.set(piece.size, piece.size * 1.15, piece.size * 0.95);
    piece.stone?.place(at, turn, scale, 0.3 + 0.5 * (1 - rise) + 0.9 * strain, 0.55);
  };

  const fling = (piece: Piece, t: number) => {
    const gone = clamp(t / piece.flight, 0, 1);
    const angle = piece.angle + spin;
    const out = lerp(piece.out + 0.1, piece.far, gone);
    const rest = piece.stands ? piece.size * 0.8 : 0.1;
    const arc = piece.y * (1 - gone) + rest * gone + Math.sin(gone * Math.PI) * 0.5;
    const sink = clamp((t - stands - piece.delay) / sinks, 0, 1);
    at.set(Math.sin(angle) * out, arc - sink * sink * piece.size * 2.4, Math.cos(angle) * out).add(
      hub,
    );
    turn.setFromAxisAngle(up, angle);
    tip.setFromAxisAngle(
      side,
      lerp(-piece.lean, (piece.stands ? 0.5 : 1.4) + piece.roll * 0.5, gone) +
        (1 - gone) * gone * 5,
    );
    turn.multiply(tip).multiply(tip.setFromAxisAngle(face, piece.roll * 2));
    scale.set(piece.size * 1.55, piece.size * 1.95, piece.size * 1.5);
    piece.stone?.place(at, turn, scale, 1.2 * Math.exp(-t * 1.1), 0.5);

    if (gone >= 1 && !piece.landed) {
      piece.landed = true;
      spot.copy(at).setY(0.08);
      way.set(Math.sin(angle), 0.9, Math.cos(angle)).normalize();
      dust(stage, {
        at: spot,
        count: 2,
        density: 0.4,
        life: [0.5, 0.9],
        size: [0.3, 0.55],
        speed: [0.8, 2],
        spread: 0.6,
        way,
      });
      rubble(stage, {
        at: spot,
        color: "#3b2d27",
        count: 3,
        heat: 0.7,
        life: [0.9, 1.8],
        size: [0.025, 0.06],
        speed: [1.5, 3],
        spread: 0.6,
        way,
      });
    }
  };

  return {
    burst: (radius: number) => {
      burst = age;

      for (const piece of pieces) {
        piece.far = radius * (piece.stands ? between(0.8, 0.93) : between(0.55, 0.9));
        piece.flight = between(0.15, 0.24) + piece.y * 0.05;
      }
    },
    object: new T.Object3D(),
    start: (wearer: Body) => {
      drop();
      body = wearer;
      age = 0;
      burst = -1;
      spin = Math.random() * 6;

      for (const [i, piece] of pieces.entries()) {
        piece.stone = stage.low && i % 3 === 2 ? undefined : stone(stage, "plate");
        piece.delay = piece.y * 0.06 + Math.random() * 0.05;
        piece.roll = between(-0.25, 0.25);
        piece.landed = false;
      }
    },
    update: (dt: number) => {
      age += dt;

      if (!body) {
        return false;
      }

      if (burst < 0) {
        body.foot(hub);
        hub.y = body.chest(middle).y - 1.12;
        spin += dt * 0.9;

        if (!body.alive || age > lasts + 0.35) {
          burst = age;
          hub.y = 0;

          for (const piece of pieces) {
            piece.far = between(0.7, 1.1);
            piece.flight = 0.3;
          }
        }
      } else {
        hub.y = 0;
      }

      const over = burst >= 0 && age - burst > stands + sinks + 0.2;

      if (over) {
        drop();

        return false;
      }

      for (const piece of pieces) {
        if (burst < 0) {
          wear(piece);
        } else {
          fling(piece, age - burst);
        }
      }

      return true;
    },
  };
};

const worn = new WeakMap<Body, ReturnType<typeof makeArmor>>();

/** Plates of the floor close round him like a second skin, swell with heat and are hurled to the edge of the blast. */
export const shell: SpellFx = {
  windup: (stage, { body }) => {
    body.foot(spot).setY(0.05);
    crack(stage, { at: spot, color: ember, heat: 0.7, life: 2.6, radius: 1.5, spread: 0.16 });
    rubble(stage, {
      at: spot,
      color: "#3b2d27",
      count: 10,
      heat: 0.5,
      life: [0.4, 0.8],
      over: 0.12,
      radius: 0.9,
      size: [0.02, 0.06],
      speed: [2, 4],
      spread: 0.35,
    });
  },
  release: (stage, { body }) => {
    const armor = stage.take("varr-armor", makeArmor);
    armor.start(body);
    worn.set(body, armor);
    body.foot(spot).setY(0.08);
    dustRing(stage, {
      at: spot,
      count: 9,
      density: 0.42,
      life: [0.4, 0.8],
      radius: 0.9,
      size: [0.25, 0.5],
      speed: [0.6, 1.6],
    });
  },
  strike: (stage, { at: center, body, radius }) => {
    worn.get(body)?.burst(radius);
    worn.delete(body);
    middle.copy(center).setY(0.9);
    spot.copy(center).setY(0.1);
    flare(stage, { at: middle, color: ember, distance: 11, intensity: 46, life: 0.32 });
    crack(stage, {
      at: center,
      color: ember,
      heat: 1,
      life: 4.2,
      radius: radius * 1.12,
      spread: 0.12,
    });
    const many = stage.low ? 8 : 15;

    for (let i = 0; i < many; i += 1) {
      const angle = ((i + between(-0.3, 0.3)) / many) * Math.PI * 2;
      const far = radius * between(0.28, 0.6);
      const width = between(0.3, 0.62);

      settle(
        stage,
        {
          delay: (far / radius) * 0.12,
          ember,
          heat: 1,
          hold: between(1.6, 2.4),
          lean: angle + between(-0.3, 0.3),
          lift: width * between(0.15, 0.4),
          sinks: between(0.45, 0.7),
          thick: width * between(0.35, 0.6),
          tilt: between(0.3, 0.75),
          width,
          x: center.x + Math.cos(angle) * far,
          z: center.z + Math.sin(angle) * far,
        },
        false,
      );
    }

    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      way.set(Math.cos(angle), 0.3, Math.sin(angle)).normalize();
      sparks(stage, {
        at: middle,
        color: "#ffb45e",
        count: 7,
        drag: 3.4,
        life: [0.2, 0.5],
        size: [0.01, 0.024],
        speed: [8, 15],
        spread: 0.35,
        way,
      });
    }

    dustRing(stage, {
      at: spot,
      count: 18,
      density: 0.42,
      drag: 4.4,
      life: [0.5, 1.1],
      radius: 0.8,
      size: [0.4, 0.85],
      speed: [radius * 2, radius * 3.4],
    });
    stage.shock(middle, 0.7);
    stage.shake(center, 0.5);
  },
};
