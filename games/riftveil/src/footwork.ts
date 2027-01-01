import * as T from "three";
import type { castLayer } from "./casting.ts";
import type { locomotion } from "./locomotion.ts";
import type { heroes } from "./heroes.ts";

type Hero = (typeof heroes)[number]["name"];

type Stride = ReturnType<ReturnType<typeof locomotion>["sample"]>;

type Spell = ReturnType<typeof castLayer>;

export const soles = {
  Cael: [0.051, 0.104],
  Varr: [0.038, 0.101],
  Iria: [0.083, 0.145],
  Sola: [0.058, 0.137],
  Ren: [0.034, 0.118],
  Nyx: [0.07, 0.147],
} satisfies Record<Hero, [toe: number, heel: number]>;

const leg = (root: T.Group, side: "Left" | "Right", name: Hero) => {
  const joint = (part: string) => {
    const bone = root.getObjectByName(`mixamorig${side}${part}`);

    if (!bone) {
      throw new Error(`Missing fighter joint ${part}`);
    }

    return bone;
  };

  const hip = joint("UpLeg");
  const knee = joint("Leg");
  const ankle = joint("Foot");
  const toe = joint("ToeBase");
  const origin = new T.Vector3();
  const bend = new T.Vector3();
  const end = new T.Vector3();
  const contact = new T.Vector3();
  const goal = new T.Vector3();
  const axis = new T.Vector3();
  const local = new T.Quaternion();
  const arc = new T.Quaternion();
  const level = new T.Quaternion();
  const [toeHeight, heelHeight] = soles[name];
  const lead = side === "Left";
  const anchor = new T.Vector3();
  const landingPoint = new T.Vector3();
  const offset = new T.Vector3();

  const plant = () => {
    toe.getWorldPosition(anchor);
    root.worldToLocal(anchor);
  };

  const point = (bone: T.Object3D, from: T.Vector3, to: T.Vector3) => {
    bone.getWorldQuaternion(local).invert();
    arc.setFromUnitVectors(
      from.normalize().applyQuaternion(local),
      to.normalize().applyQuaternion(local),
    );
    bone.quaternion.multiply(arc);
  };

  const length = ankle.getWorldScale(axis).y * toe.position.length();
  const arch = (ankle.getWorldPosition(end).y - toe.getWorldPosition(contact).y) / length;
  const support = T.MathUtils.smoothstep(arch, 0.41, 0.68);
  const pitch = Math.asin(T.MathUtils.clamp((heelHeight - toeHeight) / length, 0, 0.9));
  const flat = new T.Quaternion().setFromAxisAngle(axis.set(1, 0, 0), pitch);
  const angles = new T.Euler();

  const brace = (strength: number) => {
    if (!strength) {
      return;
    }

    ankle.getWorldQuaternion(level);
    axis.set(0, 1, 0).applyQuaternion(level);
    angles.set(pitch - Math.PI / 2, Math.atan2(axis.x, axis.z), Math.PI, "YXZ");
    knee.getWorldQuaternion(local).invert();
    arc.setFromEuler(angles).premultiply(local);
    ankle.quaternion.slerp(arc, strength);
    toe.quaternion.slerp(flat, strength);
  };

  const solve = (
    { planted, compress, brake, recoveryStep, turn, landing, moving }: Stride,
    spell: Spell,
    launch: number,
    pivot: number,
  ) => {
    brace(pivot * support * T.MathUtils.smoothstep(spell.phase, 0, 0.12));

    toe.getWorldPosition(contact);
    end.setFromMatrixPosition(ankle.matrixWorld);
    const clearance = Math.min(contact.y - toeHeight, end.y - heelHeight);
    const spread = lead ? spell.spread : 0;
    const raise = lead ? spell.lift : 0;

    const pulse = lead
      ? T.MathUtils.smoothstep(brake, 0.03, 0.61)
      : T.MathUtils.smoothstep(brake, 0.24, 1);

    const step = Math.sin(Math.PI * pulse);
    const settle = landing >= 0 && landing < 0.41 ? (1 - moving) * (1 - pivot) : 0;

    const crossing = lead
      ? T.MathUtils.smoothstep(landing, 0.058, 0.232)
      : T.MathUtils.smoothstep(landing, 0.214, 0.397);

    const stepUp = Math.sin(Math.PI * crossing) * settle * (lead ? 0.123 : 0.096);
    const floor = Math.max(0, -clearance) * Math.max(planted, Math.min(1, (compress + brake) * 4));

    const lift =
      floor +
      stepUp +
      (lead ? 0.056 : 0.155) * step +
      pivot * (raise - Math.min(0.08, Math.max(0, clearance)));

    const lateral = lead ? 0 : -0.245 * recoveryStep;

    if (lift < 0.001 && !pivot && !launch && !lateral && !settle) {
      return;
    }

    offset.copy(anchor);
    offset.x += 0.214 * spread;
    offset.z += (0.39 - anchor.z) * spread;
    root.localToWorld(offset).sub(contact).multiplyScalar(pivot);
    const opening = (lead ? 0.086 : -0.048) * step;
    axis
      .set(opening + lateral * Math.cos(turn), 0, -lateral * Math.sin(turn))
      .applyQuaternion(root.quaternion);
    offset.add(axis);

    if (settle > 0 && !lead) {
      axis.copy(landingPoint);
      root.localToWorld(axis).sub(contact);
      offset.addScaledVector(axis, (1 - crossing) * settle);
    }

    offset.y = lift - Math.min(launch * 0.21, Math.max(0, clearance));
    origin.setFromMatrixPosition(hip.matrixWorld);
    bend.setFromMatrixPosition(knee.matrixWorld).sub(origin);
    end.sub(origin);
    ankle.getWorldQuaternion(level);
    const upper = bend.length();
    const lower = end.distanceTo(bend);
    goal.copy(end).add(offset);
    const distance = Math.min(goal.length(), Math.max(end.length(), upper + lower - 0.003));
    axis.copy(goal).normalize();
    goal.copy(axis).multiplyScalar(distance);
    const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
    const height = Math.sqrt(Math.max(0, upper * upper - along * along));
    arc.setFromUnitVectors(end.normalize(), axis);
    contact
      .copy(bend)
      .projectOnPlane(end)
      .applyQuaternion(arc)
      .setLength(height)
      .addScaledVector(axis, along);
    point(hip, bend, contact);
    knee.getWorldPosition(bend).sub(origin);
    ankle.getWorldPosition(end).sub(origin);
    point(knee, end.sub(bend), goal.sub(bend));

    if (pivot) {
      hip.getWorldQuaternion(local).invert();
      hip.rotateOnAxis(axis.applyQuaternion(local), (lead ? -0.622 : 0.49) * spell.spread * pivot);
    }

    knee.getWorldQuaternion(local).invert();
    ankle.quaternion.multiplyQuaternions(local, level);
  };

  const touch = () => {
    toe.getWorldPosition(landingPoint);
    root.worldToLocal(landingPoint);
  };

  const clearance = () =>
    Math.min(
      toe.getWorldPosition(contact).y - toeHeight,
      end.setFromMatrixPosition(ankle.matrixWorld).y - heelHeight,
    );

  return { plant, solve, touch, clearance, height: () => toe.getWorldPosition(contact).y };
};

/** Solve the knees in the sampled bend plane, preserving the boot angles through a step. */
export const footwork = (root: T.Group, name: Hero) => {
  const left = leg(root, "Left", name);
  const right = leg(root, "Right", name);
  const position = new T.Vector3();

  let stable = false;
  let flying = false;
  let anchored = false;
  let pushing = false;
  let support = left;

  return {
    capture() {
      anchored = stable;

      if (anchored) {
        left.plant();
        right.plant();
      }
    },
    ground(hips: T.Object3D, weight: number) {
      if (weight > 0 && hips.parent) {
        const drop = weight * Math.min(left.clearance(), right.clearance());
        hips.getWorldPosition(position).y -= drop;
        hips.position.copy(hips.parent.worldToLocal(position));
      }
    },
    solve(stride: Stride, spell: Spell) {
      if (stride.pushOff && !pushing) {
        support = left.height() < right.height() ? left : right;
      }

      if (flying && stride.landing >= 0) {
        right.touch();
      }

      flying = stride.landing < 0;
      pushing = stride.pushOff > 0;
      stable = stride.planted > 0.98;
      anchored &&= stride.planted > 0;

      if (stride.planted || stride.compress || stride.recoveryStep || pushing) {
        const pivot = anchored ? stride.planted * spell.pivot : 0;
        left.solve(stride, spell, support === left ? stride.pushOff : 0, pivot);
        right.solve(stride, spell, support === right ? stride.pushOff : 0, pivot);
      }
    },
  };
};
