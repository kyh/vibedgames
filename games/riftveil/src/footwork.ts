import * as T from "three";

const { sin, cos, PI, acos, max } = Math;

const canPlant = (dash: number, flight: number, speed: number) =>
  dash < 0.01 && flight === 0 && speed > 0.03;

const neutral = new T.Quaternion();
const kneeLimit = T.MathUtils.degToRad(145);
const down = new T.Vector3(0, -1, 0);

const length = 0.448;
const SOFT = 0.04;

const softReach = (distance: number) => {
  const eased = length * 2 - SOFT;

  return distance < eased ? distance : length * 2 - SOFT * Math.exp((eased - distance) / SOFT);
};

export const legSolver = (thigh: T.Object3D, shin: T.Object3D, boot: T.Object3D, d: number) => {
  const segment = new T.Vector3();
  const bend = new T.Vector3();
  const knee = new T.Vector3();
  const ankle = new T.Vector3();
  const foot = new T.Quaternion();
  const rotation = new T.Quaternion();
  const axis = new T.Vector3(1, 0, 0);
  const up = new T.Vector3(0, 1, 0);
  let previousX = 0;
  let previousZ = 0;
  let previousLift = 0;
  let previousPitch = 0;
  const side = new T.Vector3(0, 0, 1);
  const fk = new T.Quaternion();
  const swivel = new T.Quaternion();
  const contact = new T.Vector3();
  let planted = false;
  const slip = new T.Vector2();

  const lock = (
    root: T.Object3D,
    x: number,
    z: number,
    pelvis: number,
    outward: number,
    height: number,
  ) => {
    const yaw = root.rotation.y + pelvis;
    const c = cos(yaw);
    const s = sin(yaw);

    if (!planted) {
      contact.set(
        root.position.x + (x + thigh.position.x) * c + z * s,
        0,
        root.position.z + z * c - (x + thigh.position.x) * s,
      );
      heading = outward + yaw;
      planted = true;
    }

    const dx = contact.x - root.position.x;
    const dz = contact.z - root.position.z;
    const horizontal = Math.sqrt(Math.max(0, (2 * length - 0.001) ** 2 - (height - 0.109) ** 2));
    const px = c * dx - s * dz - thigh.position.x;
    const pz = s * dx + c * dz;
    const ratio = Math.min(1, horizontal / Math.max(0.001, Math.hypot(px, pz)));
    slip.set(px * ratio - x, pz * ratio - z).clampLength(0, 0.28);

    return (
      outward +
      T.MathUtils.clamp(
        Math.atan2(sin(heading - yaw - outward), cos(heading - yaw - outward)),
        -0.25,
        0.25,
      )
    );
  };

  let heading = 0;

  return (
    height: number,
    cycle: number,
    duty: number,
    distance: number,
    forward: number,
    lateral: number,
    speed: number,
    cast: number,
    dash: number,
    recovery?: { rest: number; support: number },
    flight = 0,
    settle = 0,
    pelvis = 0,
    root?: T.Object3D,
  ) => {
    shin.position.set(0, -length, 0);
    boot.position.set(0, -length, 0);
    const u = (cycle + (d === 1 ? 0 : 0.5) + duty * 0.5) % 1;
    const swing = max(0, (u - duty) / (1 - duty));
    const swingHeight = sin(PI * swing);
    const sweep = distance * (duty * 0.5 - u + swing * swing * (3 - 2 * swing));

    let lift = swingHeight ** 1.47 * (0.076 + 0.162 * speed) * (1 + 0.29 * cos(PI * swing)) * speed;

    let pitch = swingHeight * swingHeight * (0.14 + 0.35 * cos(PI * swing)) * speed;

    const stance =
      d *
      (0.083 +
        0.113 * Math.abs(lateral) +
        0.061 * Math.abs(lateral * forward) +
        0.082 * cast * (1 - speed));

    let x = d * Math.max(-0.052, d * (stance + sweep * lateral));

    let z =
      sweep * forward -
      d * (0.129 * max(0, 1 - speed * 6) + 0.27 * dash + 0.107 * Math.abs(lateral));

    if (recovery) {
      const anchor = d === recovery.support;

      const t = T.MathUtils.clamp(
        anchor ? (recovery.rest - 0.14) / 0.22 : recovery.rest / 0.14,
        0,
        1,
      );

      const blend = T.MathUtils.smoothstep(t, 0, 1);
      const land = anchor ? T.MathUtils.smoothstep(recovery.rest, 0, 0.082) : blend;
      const reach = Math.hypot(previousX, previousZ);

      const scale = anchor
        ? T.MathUtils.lerp(
            1,
            Math.min(1, 0.36 / Math.max(0.001, reach)),
            T.MathUtils.smoothstep(recovery.rest, 0, 0.04),
          )
        : 1;

      x = T.MathUtils.lerp(previousX * scale, stance, blend);
      z = T.MathUtils.lerp(previousZ * scale, -d * 0.129, blend);
      const step = Math.min(0.088, Math.hypot(previousX - stance, previousZ + d * 0.129) * 0.85);
      lift = previousLift * (1 - land) + step * Math.sin(PI * t);
      pitch = previousPitch * (1 - land);
    }

    const tuck = flight ** 1.35;
    lift = T.MathUtils.lerp(lift, d > 0 ? 0.53 : 0.22, tuck);
    x = T.MathUtils.lerp(x, d * (d > 0 ? 0.325 : 0.215), flight) + d * 0.11 * settle;
    z = T.MathUtils.lerp(z, d > 0 ? 0.07 : -0.42, flight);
    pitch += flight * 0.72;

    let outward =
      d * (0.16 + 0.58 * Math.abs(lateral) + 0.49 * tuck + 0.25 * settle) + 0.14 * lateral - pelvis;

    const reachX = thigh.position.x + x;
    x = reachX * cos(pelvis) - z * sin(pelvis) - thigh.position.x;
    z = reachX * sin(pelvis) + z * cos(pelvis);

    const ground = canPlant(dash, flight, speed);

    if (root && ground && !recovery && u < duty) {
      outward = lock(root, x, z, pelvis, outward, height);
    } else {
      planted = false;
      slip.multiplyScalar(0.58);
    }

    x = d * Math.max(-0.038, d * (x + slip.x));
    z += slip.y;

    const roll =
      Number(!recovery) * T.MathUtils.smoothstep(forward, 0.45, 0.95) * (1 - flight) * (1 - dash);

    const push =
      T.MathUtils.smoothstep(u / duty, 0.71, 1) * (1 - T.MathUtils.smoothstep(swing, 0.06, 0.38));

    const rollAngle = roll * push * 0.46;
    const offset = 0.2 * (1 - cos(rollAngle)) + 0.095 * sin(rollAngle);
    x += offset * sin(outward);
    z += offset * cos(outward);
    lift += 0.2 * sin(rollAngle) - 0.095 * (1 - cos(rollAngle));
    pitch += rollAngle;
    segment.set(x, 0.109 + lift - height, z);
    const reach = softReach(segment.length());
    segment.normalize();
    ankle.copy(segment).multiplyScalar(reach);
    bend.set(sin(outward), 0, cos(outward));
    bend.addScaledVector(segment, -bend.dot(segment)).normalize();
    const angle = acos(reach / (2 * length));
    segment.multiplyScalar(cos(angle)).addScaledVector(bend, sin(angle));
    thigh.quaternion.setFromUnitVectors(down, segment);
    rotation.setFromAxisAngle(up, outward);
    thigh.quaternion.multiply(rotation);
    knee.copy(segment).multiplyScalar(length);
    segment.copy(ankle).sub(knee).normalize();
    shin.quaternion.setFromUnitVectors(down, segment).multiply(rotation);

    shin.quaternion.premultiply(rotation.copy(thigh.quaternion).invert());
    const weight = recovery ? 0 : 0.68 * swingHeight ** 2 * speed * (1 - flight) * (1 - dash);

    if (weight > 0) {
      const drive = sin(PI * (swing - 0.17));
      const fold = sin(PI * Math.min(1, 1.22 * swing));
      fk.setFromAxisAngle(axis, -0.48 - 0.62 * drive * forward + 0.34 * roll * drive);
      fk.premultiply(swivel.setFromAxisAngle(up, outward));
      fk.premultiply(
        swivel.setFromAxisAngle(
          side,
          d * (0.13 + 0.24 * Math.abs(lateral)) + 0.28 * lateral * drive,
        ),
      );
      thigh.quaternion.slerp(fk, weight);
      shin.quaternion.slerp(fk.setFromAxisAngle(axis, 0.61 + (1.47 - 0.29 * roll) * fold), weight);
      pitch += (0.53 * roll - 0.56 * (1 - roll)) * weight;
    }

    const kneeAngle = shin.quaternion.angleTo(neutral);

    if (kneeAngle > kneeLimit) {
      shin.quaternion.slerp(neutral, 1 - kneeLimit / kneeAngle);
    }

    foot.multiplyQuaternions(thigh.quaternion, shin.quaternion);

    if (!recovery) {
      knee.copy(down).applyQuaternion(thigh.quaternion);
      segment.copy(down).applyQuaternion(foot).add(knee).multiplyScalar(length);
      const reachXWorld = segment.x + thigh.position.x;
      previousX = reachXWorld * cos(pelvis) + segment.z * sin(pelvis) - thigh.position.x;
      previousZ = segment.z * cos(pelvis) - reachXWorld * sin(pelvis);
      previousLift = max(0, segment.y + height - 0.109);
      previousPitch = pitch;
    }

    foot.invert();
    boot.quaternion
      .copy(foot)
      .multiply(rotation.setFromAxisAngle(up, outward))
      .multiply(rotation.setFromAxisAngle(axis, pitch));
  };
};
