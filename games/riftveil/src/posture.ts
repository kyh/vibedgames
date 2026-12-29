import * as T from "three";

const { clamp, degToRad } = T.MathUtils;
const neutral = new T.Quaternion();
const axis = new T.Vector3(0, 1, 0);
const radians = degToRad;

export const limits = {
  shoulder: radians(158),
  elbow: radians(143),
  wrist: radians(15),
  flex: radians(32),
  neck: radians(54),
  spine: radians(62),
};

const bound = (q: T.Quaternion, max: number) => {
  const angle = neutral.angleTo(q);

  if (angle > max) {
    q.slerp(neutral, 1 - max / angle);
  }
};

export const pelvisTurn = (phase: number, speed: number) => 0.118 * Math.sin(phase) * speed;

export const stabilize = (hip: T.Object3D, body: T.Object3D, head: T.Object3D, breath: number) => {
  body.rotation.y -= hip.rotation.y * 1.85;
  bound(body.quaternion, limits.spine);
  head.quaternion.setFromAxisAngle(axis, hip.rotation.y);
  head.quaternion.multiply(body.quaternion).invert().slerp(neutral, 0.15);
  head.rotateX(0.018 * breath);
  bound(head.quaternion, limits.neck);
};

export const armChain = (arm: T.Object3D, fore: T.Object3D, wrist: T.Object3D, side: number) => {
  const upper = new T.Quaternion();
  const lower = new T.Quaternion();
  const goal = new T.Quaternion();
  const dir = new T.Vector3();
  const rot = new T.Euler();
  let first = true;

  return (dt: number) => {
    const q = arm.quaternion;
    bound(q, limits.shoulder);
    dir.set(0, -1, 0).applyQuaternion(fore.quaternion);
    const bend = clamp(Math.acos(clamp(-dir.y, -1, 1)), 0.055, limits.elbow);
    const twist = clamp(fore.rotation.y, -1.18, 1.18);
    fore.rotation.set(-bend, twist, 0);

    if (first) {
      upper.copy(q);
      lower.copy(fore.quaternion);
      first = false;
    }

    const lag = upper.angleTo(q);
    upper.rotateTowards(q, Math.min(dt * 15, lag * (1 - Math.exp(-dt * 52))));
    const angle = lower.angleTo(fore.quaternion);
    lower.rotateTowards(fore.quaternion, Math.min(dt * 17, angle * (1 - Math.exp(-dt * 30))));
    bound(upper, limits.shoulder);
    q.copy(upper);
    fore.quaternion.copy(lower);
    const flex = clamp((bend - 0.95) * 0.33 - lag * 0.32, -limits.flex, limits.flex);

    const deviation = clamp(
      side * (twist * 0.24 + angle * 0.24 - 0.06),
      -limits.wrist,
      limits.wrist,
    );

    goal.setFromEuler(rot.set(flex, 0, deviation));
    wrist.quaternion.slerp(goal, 1 - Math.exp(-dt * 17));
  };
};
