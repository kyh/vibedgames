import { jumpHeight, jumpTime } from "./arena.ts";
import { choreography } from "./choreography.ts";
import * as T from "three";
import { legSolver } from "./footwork.ts";
import { movement } from "./motion.ts";
import { joint, skin } from "./atelier.ts";
import { painted } from "./features.ts";
import { helm } from "./helmet.ts";
import type { Fighter } from "./sim.ts";

const { sin, cos } = Math;

export const palette = [
  0x38_ea_ff, 0xff_68_38, 0xbb_84_ff, 0xff_c7_40, 0x56_f4_9f, 0xff_5e_a6, 0x60_8f_ff, 0xeb_ff_76,
];

export const fighter = (
  scene: T.Scene,
  color: number,
  glow: (c: number, size: number, parent: T.Object3D) => T.Sprite,
  hero = 0,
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
    const orb = glow(color, 0.5, fore);
    orb.position.set(0.04 * d, -0.32, 0.04);

    return { d, plant, arm, fore, orb };
  });

  const mesh = skin(hero, bones);
  root.add(mesh);
  const mask = knight ? painted(head, "helmet", helm) : null;

  if (mask) {
    mask.visible = false;
    mask.scale.setScalar(0.82);
  }

  const helmet = (visible: boolean) => {
    if (mask && mesh.morphTargetInfluences) {
      mask.visible = visible;
      mesh.morphTargetInfluences[0] = Number(visible);
    }
  };

  let action = "";
  let life = 0;
  let duration = 0;
  const motion = movement(hero);
  const armLift = knight ? 0.096 : 0.052;
  const incline = oracle ? 0.135 : 0.266;
  const animate = choreography(hero, [body, ...limbs.flatMap(({ arm, fore }) => [arm, fore])]);

  return {
    root,
    helmet,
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

      const settle =
        a.air === 0 ? Math.max(0, 1 - Math.abs(a.jumpCd - (1.25 - jumpTime - 0.065)) / 0.085) : 0;

      hip.position.y = height - 0.057 * recoil - 0.185 * settle;
      hip.rotation.set(0, 0, 0);
      body.rotation.set(
        0.063 +
          0.23 * flight +
          0.37 * settle +
          incline * stride +
          0.37 * dash -
          0.39 * recoil +
          0.019 * breath,
        -0.22 * cos(phase) * speed + twist - 0.28 * weight,
        -0.2 * lean + 0.09 * cast,
      );

      for (const { d, plant, arm, fore, orb } of limbs) {
        plant(
          hip.position.y,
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
        );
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
            (0.86 + 0.43 * d * sin(phase - 0.4)) * speed +
            d * 0.23 * weight +
            0.09 * breath,
          0,
          0,
        );
        orb.scale.setScalar(0.3 + 0.13 * sin(t * 4) + reach * 0.94);
      }

      animate(action, progress, cast, cycle, Math.max(0, stride) * (1 - lift * 0.5), dt);
      head.rotation.set(
        -0.09 * stride + 0.035 * breath,
        -body.rotation.y * 0.82 - hip.rotation.y * 0.74,
        -0.12 * lean + 0.027 * sin(t * 1.7),
      );
    },
  };
};
