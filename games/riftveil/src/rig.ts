import { armChain, pelvisTurn, stabilize } from "./posture.ts";
import { jumpHeight, jumpTime } from "./arena.ts";
import { choreography } from "./choreography.ts";
import * as T from "three";
import { legSolver } from "./footwork.ts";
import { movement } from "./motion.ts";
import type { Fighter } from "./sim.ts";

const { sin, cos } = Math;

const joint = (parent: T.Object3D, name: string, x = 0, y = 0, z = 0) => {
  const bone = new T.Bone();
  bone.name = name;
  bone.position.set(x, y, z);
  parent.add(bone);

  return bone;
};

export const rig = (
  scene: T.Object3D,
  color: number,
  glow: (c: number, size: number, parent: T.Object3D) => T.Sprite,
  hero: number,
  keys: Float32Array,
) => {
  const root = joint(scene, "fighter");
  const knight = hero === 1;
  const oracle = hero === 2;
  const hip = joint(root, "hips", 0, 0.97, 0);
  const body = joint(hip, "coat", 0, 0.06, 0);
  const head = joint(body, "head", 0, 0.74, 0.022);
  const bones = [hip, body, head];

  const limbs = [-1, 1].map((d) => {
    const arm = joint(body, "shoulder", 0.17 * d, 0.432, -0.011);
    const fore = joint(arm, "elbow", 0.067 * d, -0.269, 0.018);
    const thigh = joint(hip, "thigh", d * 0.094, -0.014, 0);
    const shin = joint(thigh, "knee", d * 0.042, -0.448, 0);
    const boot = joint(shin, "ankle", d * 0.042, -0.448, -0.015);
    bones.push(arm, fore, thigh, shin, boot);
    const plant = legSolver(thigh, shin, boot, d);
    const wrist = joint(fore, "wrist", d * 0.034, -0.242, 0.015);
    const follow = armChain(arm, fore, wrist, d);
    const orb = glow(color, 0.5, wrist);
    orb.position.set(0.006 * d, -0.078, 0.025);

    return { d, thigh, plant, arm, fore, orb, wrist, follow };
  });

  bones.push(...limbs.map((l) => l.wrist));
  let action = "";
  let life = 0;
  let duration = 0;
  const motion = movement(hero);
  const cancelRoll = new T.Quaternion();
  const forwardAxis = new T.Vector3(0, 0, 1);
  const armLift = knight ? 0.096 : 0.052;
  const incline = oracle ? 0.76 : 1;

  const animate = choreography(
    hero,
    [body, ...limbs.flatMap(({ arm, fore }) => [arm, fore])],
    keys,
  );

  return {
    root,
    bones,
    head,
    play: (k: string, time: number) => {
      action = k;
      life = time;
      duration = time;
    },
    draw(a: Fighter, dt: number, t: number) {
      const lift = jumpHeight(a.air);
      root.position.set(a.x, lift, a.z);
      root.rotation.y = Math.atan2(a.fx, a.fz);
      life = Math.max(0, life - dt);

      const progress = duration > 0 ? 1 - life / duration : 1;

      const strength =
        life > 0
          ? T.MathUtils.smoothstep(progress, 0, 0.19) *
            T.MathUtils.smoothstep(life, 0, duration * 0.28)
          : 0;

      const cast = ["flare", "storm", "nova"].includes(action) ? strength : 0;

      const {
        speed,
        recovery,
        lean,
        stride,
        tilt,
        period,
        phase,
        cycle,
        height,
        breath,
        weight,
        dash,
        duty,
        distance,
      } = motion(a, dt, t, cast);

      const recoil = action === "hit" ? strength : 0;
      const twist = cast * (action === "flare" ? 0.72 : 0.29);
      const flight = lift / 1.68;

      const landed = a.air === 0 ? 1.25 - jumpTime - a.jumpCd : 0;

      const settle =
        T.MathUtils.smoothstep(landed, 0, 0.065) *
        (1 - T.MathUtils.smoothstep(landed, 0.065, 0.15));

      const load = cast * (1 - T.MathUtils.smoothstep(progress, 0.16, 0.39));
      const thrust = cast * T.MathUtils.smoothstep(progress, 0.17, 0.38);
      const drive = T.MathUtils.smoothstep(stride, 0.55, 1) * (1 - flight) * (1 - cast);
      const roll = 0.043 * cos(phase) * drive;
      cancelRoll.setFromAxisAngle(forwardAxis, -roll);
      hip.position.y = height - 0.072 * load + 0.044 * thrust - 0.057 * recoil - 0.185 * settle;
      hip.rotation.set(
        0,
        pelvisTurn(phase, speed) * (1 - flight) +
          (hero === 2 || hero === 3 ? -1 : 1) * (0.16 * load - 0.12 * thrust),
        roll,
      );
      body.rotation.set(
        0.063 +
          0.23 * flight +
          0.37 * settle +
          incline * tilt +
          0.37 * dash -
          0.39 * recoil +
          0.019 * breath,
        -0.22 * cos(phase) * speed + twist - 0.28 * weight,
        -0.2 * lean + 0.09 * cast,
      );

      for (const { d, thigh, plant, arm, fore, orb } of limbs) {
        plant(
          hip.position.y + d * 0.094 * sin(roll) + 0.014 * (1 - cos(roll)),
          cycle,
          duty,
          distance,
          stride,
          lean,
          speed,
          cast,
          dash,
          recovery,
          flight,
          settle,
          hip.rotation.y,
          root,
        );
        thigh.quaternion.premultiply(cancelRoll);
        const swingLeg = -d * sin(phase);
        const leading = hero === 2 || hero === 3 ? d > 0 : d < 0;
        const reach = leading || action !== "flare" ? cast : 0;
        arm.rotation.set(
          -0.06 +
            0.82 * swingLeg * stride +
            0.58 * dash +
            0.09 * d * weight +
            flight * (d > 0 ? 0.73 : -0.46),
          d * 0.13,
          d *
            (armLift + lift * 0.26 + 0.035 * breath + 0.19 * recoil + 0.36 * settle + 0.17 * speed),
        );
        fore.rotation.set(
          -0.48 -
            flight * 0.67 -
            (0.86 + 0.43 * d * sin(phase - (0.04 * 2 * Math.PI) / period)) * speed +
            d * 0.23 * weight +
            0.09 * breath,
          0,
          0,
        );
        orb.scale.setScalar(0.3 + 0.13 * sin(t * 4) + reach * 0.94);
      }

      animate(action, progress, cast, cycle, Math.max(0, stride) * (1 - lift * 0.5), dt);

      for (const limb of limbs) {
        limb.follow(dt);
      }

      body.rotation.y = T.MathUtils.lerp(body.rotation.y, -0.092 * sin(phase - 0.35), drive);
      body.rotation.z = T.MathUtils.lerp(body.rotation.z, -0.088 * cos(phase), drive);
      stabilize(hip, body, head, breath);
    },
  };
};
