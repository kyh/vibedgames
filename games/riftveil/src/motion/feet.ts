import * as T from "three";
import type { Limbs } from "./limbs.ts";
import type { Figure, Frame } from "./rig.ts";
import { sides } from "./skeleton.ts";
import type { Pose, Side } from "./skeleton.ts";

const { clamp, damp, smoothstep } = T.MathUtils;

/**
 * How the feet behave. Standing ones step over when left behind; running ones just let go. In a
 * skid they scrape along, braced on the line of the push, and trail by no more than the leash.
 */
export type Footing = "stand" | "run" | "free" | "skid";

const stepTime = 0.17;

const leash = 0.3;

interface Foot {
  side: Side;
  held: boolean;
  spot: T.Vector3;
  yaw: number;
  off: T.Vector3;
  turn: number;
  from: T.Vector3;
  fromTurn: number;
  clock: number;
  arc: number;
  bend: T.Vector3;
  height: number;
  late: number;
  stood: boolean;
  fresh: boolean;
  stray: number;
}

const newFoot: (side: Side) => Foot = (side) => ({
  side,
  held: false,
  spot: new T.Vector3(),
  yaw: 0,
  off: new T.Vector3(),
  turn: 0,
  from: new T.Vector3(),
  fromTurn: 0,
  clock: 1,
  arc: 0,
  bend: new T.Vector3(),
  height: 0,
  late: 0,
  stood: false,
  fresh: true,
  stray: 0,
});

/** Where the body is, and how far its hips gave way for a stance below the floor they came from. */
export interface Ground {
  x: number;
  z: number;
  yaw: number;
  height: number;
  sunk: number;
  /** Which way a blow pushes the fighter, as a unit vector. */
  slideX: number;
  slideZ: number;
}

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

const release = (foot: Foot) => {
  foot.held = false;
  foot.clock = 0;
  foot.from.copy(foot.off);
  foot.fromTurn = foot.turn;
  foot.arc = Math.min(0.13, 0.035 + 0.24 * foot.off.length());
};

const step = (foot: Foot, mode: Footing, dt: number) => {
  foot.clock += dt;

  if (mode === "stand") {
    const u = clamp(foot.clock / stepTime, 0, 1);
    const left = 1 - smoothstep(u, 0, 1);
    foot.off.copy(foot.from).multiplyScalar(left);
    foot.turn = foot.fromTurn * left;

    return foot.arc * Math.sin(Math.PI * u);
  }

  const left = Math.exp(-20 * dt);
  foot.off.multiplyScalar(left);
  foot.turn *= left;
  foot.from.copy(foot.off);
  foot.fromTurn = foot.turn;

  return mode === "run" ? Math.min(0.05, 0.4 * foot.off.length()) : 0;
};

/** Pins feet to the floor of the arena while they bear weight, whatever the body above does. */
export const footing = (frame: Frame, body: Figure, limb: Limbs) => {
  const feet = { Left: newFoot("Left"), Right: newFoot("Right") };
  const ball = new T.Vector3();
  const brace = new T.Vector3();
  const ankle = { Left: new T.Vector3(), Right: new T.Vector3() };
  const turned = { Left: new T.Quaternion(), Right: new T.Quaternion() };
  const toes = { Left: new T.Quaternion(), Right: new T.Quaternion() };
  const knee = { Left: new T.Vector3(), Right: new T.Vector3() };
  const point = new T.Vector3();
  const swing = new T.Quaternion();
  const none = new T.Quaternion();
  const vertical = new T.Vector3(0, 1, 0);
  let sunk = 0;
  let last: Footing = "stand";

  const heading = (q: T.Quaternion) => {
    point.set(1, 0, 0).applyQuaternion(q);

    return Math.atan2(-point.z, point.x);
  };

  const under = (side: Side, foot: T.Quaternion, toe: T.Quaternion) => {
    const { heel, tip } = frame.soles[side];
    const low = point.copy(tip).applyQuaternion(toe).y;
    point.copy(heel).sub(frame.link[`${side}ToeBase`]).applyQuaternion(foot);

    return Math.min(low, point.y);
  };

  const isLost = ({ off, side, turn }: Foot, mode: Footing) => {
    const far = off.length();

    if (mode !== "stand") {
      return far > 0.22 || Math.abs(turn) > 0.9;
    }

    const other = feet[side === "Left" ? "Right" : "Left"];
    const busy = !other.held && other.clock < stepTime * 0.7;

    return (far > 0.07 || Math.abs(turn) > 0.5) && (!busy || far > 0.3);
  };

  const scrape = (foot: Foot, at: Ground, yaw: number, dt: number) => {
    if (!foot.held) {
      foot.held = true;
      foot.spot.copy(ball).add(foot.off).setY(0);
      foot.yaw = yaw + foot.turn;
    }

    const ahead = at.slideX * Math.sin(at.yaw) + at.slideZ * Math.cos(at.yaw);
    const left = at.slideX * Math.cos(at.yaw) - at.slideZ * Math.sin(at.yaw);
    const own = foot.side === "Left" ? 1 : -1;
    const fore = own * (Math.abs(left) > 0.5 ? Math.sign(left) : Math.sign(ahead)) * 0.3;
    const out = own * 0.12 * Math.abs(ahead);
    const x = at.x + (at.slideX * fore + Math.cos(at.yaw) * out) * frame.leg;
    const z = at.z + (at.slideZ * fore - Math.sin(at.yaw) * out) * frame.leg;
    brace.set(x, 0, z);
    foot.off.subVectors(foot.spot, brace);
    const far = foot.off.length();
    const allowed = last === "skid" ? foot.stray * Math.exp(-14 * dt) : far;
    foot.stray = Math.min(far * Math.exp(-12 * dt), Math.max(leash, allowed));
    foot.off.setLength(foot.stray);
    foot.spot.copy(brace).add(foot.off);
    foot.off.subVectors(foot.spot, ball);
    foot.yaw = yaw + wrap(foot.yaw - yaw) * Math.exp(-12 * dt);
    foot.turn = wrap(foot.yaw - yaw);
  };

  const pin = (foot: Foot, mode: Footing, bears: boolean, yaw: number, dt: number) => {
    let arc = 0;

    if (foot.held) {
      foot.off.subVectors(foot.spot, ball);
      foot.turn = wrap(foot.yaw - yaw);

      if (foot.off.length() > leash + 0.06) {
        foot.off.setLength(leash + 0.06);
      }

      if (!bears || isLost(foot, mode)) {
        release(foot);
      }
    }

    if (!foot.held && mode === "stand" && last !== "stand") {
      release(foot);
    }

    if (!foot.held) {
      arc = step(foot, mode, dt);

      if (bears && (mode === "run" || foot.clock >= stepTime)) {
        foot.held = true;
        foot.spot.copy(ball).add(foot.off).setY(0);
        foot.yaw = yaw + foot.turn;
      }
    }

    return arc;
  };

  const settle = (foot: Foot, arc: number, height: number, dt: number) => {
    const goal = ankle[foot.side];
    const low = goal.y + under(foot.side, turned[foot.side], toes[foot.side]) + height;
    goal.y += foot.held ? -low : arc + Math.max(0, -low - arc);
    const wanted = goal.y + height;

    if (foot.held !== foot.stood) {
      foot.stood = foot.held;
      foot.late = foot.height - wanted;
    }

    const room = foot.held ? 0 : Math.max(low + arc, 0);
    foot.late = foot.fresh ? 0 : Math.max(foot.late * Math.exp(-24 * dt), -room);
    foot.height = wanted + foot.late;
    goal.y += foot.late;
  };

  const pointKnee = (foot: Foot, dt: number) => {
    const { side } = foot;
    const hip = body.placed[`${side}UpLeg`];
    const goal = knee[side].copy(body.placed[`${side}Leg`]).sub(hip);
    point.copy(body.placed[`${side}Foot`]).sub(hip).normalize();
    goal.projectOnPlane(point).applyQuaternion(swing);
    goal.add(point.set(0, 0, 0.12 * frame.leg).applyQuaternion(turned[side]));
    point.copy(ankle[side]).sub(hip).normalize();
    goal.projectOnPlane(point).normalize();
    foot.bend.projectOnPlane(point).normalize();

    if (foot.fresh) {
      foot.fresh = false;
      foot.bend.copy(goal);
    }

    const share = Math.min(1, (25 * dt) / Math.max(foot.bend.angleTo(goal), 1e-6));
    swing.setFromUnitVectors(foot.bend, goal);
    goal.copy(foot.bend).applyQuaternion(none.identity().slerp(swing, share));
    foot.bend.copy(goal).normalize();
  };

  return {
    reset() {
      sunk = 0;

      for (const side of sides) {
        Object.assign(feet[side], { held: false, stood: false, fresh: true, turn: 0, clock: 1 });
        feet[side].off.set(0, 0, 0);
      }
    },
    solve(pose: Pose, mode: Footing, planted: Record<Side, boolean>, at: Ground, dt: number) {
      body.place(pose);
      const sin = Math.sin(at.yaw);
      const cos = Math.cos(at.yaw);
      let sink = 0;

      for (const side of sides) {
        const foot = feet[side];
        const joint = body.placed[`${side}ToeBase`];
        turned[side].copy(body.turned[`${side}Foot`]);
        toes[side].copy(body.turned[`${side}ToeBase`]);
        ball.set(at.x + joint.x * cos + joint.z * sin, 0, at.z - joint.x * sin + joint.z * cos);
        const yaw = at.yaw + heading(turned[side]);
        let arc = 0;

        if (mode === "skid") {
          scrape(foot, at, yaw, dt);
        } else {
          arc = pin(foot, mode, planted[side] && mode !== "free", yaw, dt);
        }

        swing.setFromAxisAngle(vertical, foot.turn);
        turned[side].premultiply(swing);
        toes[side].premultiply(swing);
        const { x, z } = foot.off;
        ankle[side].set(x * cos - z * sin, at.sunk, x * sin + z * cos).add(joint);
        settle(foot, arc, at.height, dt);
        ankle[side].sub(ball.copy(frame.link[`${side}ToeBase`]).applyQuaternion(turned[side]));
        pointKnee(foot, dt);

        if (foot.held || mode === "stand") {
          sink = Math.max(sink, limb.short(side, ankle[side]));
        }
      }

      last = mode;
      sunk = damp(
        sunk,
        mode === "run" ? Math.min(sink, 0.06) : sink,
        mode === "skid" ? 17 : 26,
        dt,
      );

      if (sunk > 1e-4) {
        pose.hips.y -= sunk / frame.leg;
        body.place(pose);
      }

      for (const side of sides) {
        limb.leg(pose, side, ankle[side], knee[side], turned[side]);
        limb.set(pose, `${side}ToeBase`, toes[side]);
      }
    },
  };
};
