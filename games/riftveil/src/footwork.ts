import * as T from "three";

const { sin, cos, PI, acos, max, min } = Math;
const down = new T.Vector3(0, -1, 0);

export const legSolver = (thigh: T.Object3D, shin: T.Object3D, boot: T.Object3D, d: number) => {
  const segment = new T.Vector3();
  const bend = new T.Vector3();
  const knee = new T.Vector3();
  const foot = new T.Quaternion();
  const rotation = new T.Quaternion();
  const axis = new T.Vector3(1, 0, 0);
  const up = new T.Vector3(0, 1, 0);
  let previousX = 0;
  let previousZ = 0;
  let previousLift = 0;
  let previousPitch = 0;
  const length = 0.448;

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
  ) => {
    shin.position.set(0, -length, 0);
    boot.position.set(0, -length, 0);
    const u = (cycle + (d === 1 ? 0 : 0.5) + duty * 0.5) % 1;
    const swing = max(0, (u - duty) / (1 - duty));
    const swingHeight = sin(PI * swing);
    const sweep = distance * (duty * 0.5 - u + swing * swing * (3 - 2 * swing));

    let lift =
      swingHeight * swingHeight * (0.076 + 0.162 * speed) * (1 + 0.49 * cos(PI * swing)) * speed;

    let pitch = swingHeight * swingHeight * (0.14 + 0.35 * cos(PI * swing)) * speed;
    const stance = d * (0.083 + 0.082 * cast);
    let x = stance + sweep * lateral;
    let z = sweep * forward - d * (0.129 * (1 - speed) + 0.27 * dash);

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
            Math.min(1, 0.328 / Math.max(0.001, reach)),
            T.MathUtils.smoothstep(recovery.rest, 0, 0.04),
          )
        : 1;

      x = T.MathUtils.lerp(previousX * scale, stance, blend);
      z = T.MathUtils.lerp(previousZ * scale, -d * 0.129, blend);
      const step = Math.min(0.088, Math.hypot(previousX - stance, previousZ + d * 0.129) * 0.85);
      lift = previousLift * (1 - land) + step * Math.sin(PI * t);
      pitch = previousPitch * (1 - land);
    } else {
      previousX = x;
      previousZ = z;
      previousLift = lift;
      previousPitch = pitch;
    }

    const tuck = flight ** 1.35;
    lift = T.MathUtils.lerp(lift, d > 0 ? 0.53 : 0.22, tuck);
    x = T.MathUtils.lerp(x, d * (d > 0 ? 0.325 : 0.215), flight) + d * 0.11 * settle;
    z = T.MathUtils.lerp(z, d > 0 ? 0.07 : -0.42, flight);
    pitch += flight * 0.72;
    const outward = d * (0.16 + 0.49 * tuck + 0.25 * settle) + 0.38 * lateral;
    segment.set(x, 0.109 + lift - height, z);
    const reach = min(length * 2 - 0.0001, segment.length());
    segment.normalize();
    bend.set(sin(outward), 0, cos(outward));
    bend.addScaledVector(segment, -bend.dot(segment)).normalize();
    const angle = acos(reach / (2 * length));
    segment.multiplyScalar(cos(angle)).addScaledVector(bend, sin(angle));
    thigh.quaternion.setFromUnitVectors(down, segment);
    rotation.setFromAxisAngle(up, outward);
    thigh.quaternion.multiply(rotation);
    knee.copy(segment).multiplyScalar(length);
    segment
      .set(x, 0.109 + lift - height, z)
      .sub(knee)
      .normalize();
    shin.quaternion.setFromUnitVectors(down, segment).multiply(rotation);
    foot.copy(shin.quaternion).invert();
    shin.quaternion.premultiply(rotation.copy(thigh.quaternion).invert());
    boot.quaternion
      .copy(foot)
      .multiply(rotation.setFromAxisAngle(up, outward))
      .multiply(rotation.setFromAxisAngle(axis, pitch));
  };
};
