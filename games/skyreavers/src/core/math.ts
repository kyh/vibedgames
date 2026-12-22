/* oxlint-disable no-bitwise -- seeded is an LCG over uint32 */
import * as THREE from "three";

export const { PI } = Math;
export const TAU = Math.PI * 2;

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));

  return t * t * (3 - 2 * t);
};

export const mod = (n: number, m: number) => ((n % m) + m) % m;
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
export const nearest = (n: number, m: number) => mod(n + m / 2, m) - m / 2;

export const seeded = (seed: number) => {
  let s = seed >>> 0;

  return () => {
    s = (Math.imul(1_664_525, s) + 1_013_904_223) >>> 0;

    return s / 4_294_967_296;
  };
};

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const UP = new THREE.Vector3(0, 1, 0);

export const forward = (yaw: number, pitch: number, out = new THREE.Vector3()) =>
  out.set(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), -Math.cos(pitch) * Math.cos(yaw));

export const bearing = (d: THREE.Vector3) => Math.atan2(d.x, -d.z);
export const incline = (d: THREE.Vector3) => Math.atan2(d.y, Math.hypot(d.x, d.z));

export const basis = (right: THREE.Vector3, up: THREE.Vector3, fwd: THREE.Vector3) =>
  new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(right, up, fwd.clone().negate()),
  );

export const segmentDistanceSq = (a: THREE.Vector3, b: THREE.Vector3, p: THREE.Vector3) => {
  const x = b.x - a.x;
  const y = b.y - a.y;
  const z = b.z - a.z;
  const len = x * x + y * y + z * z;
  const u = clamp(len > 0 ? ((p.x - a.x) * x + (p.y - a.y) * y + (p.z - a.z) * z) / len : 0);
  const dx = a.x + u * x - p.x;
  const dy = a.y + u * y - p.y;
  const dz = a.z + u * z - p.z;

  return dx * dx + dy * dy + dz * dz;
};

export const leadPoint = (
  from: THREE.Vector3,
  at: THREE.Vector3,
  vel: THREE.Vector3,
  speed: number,
  delay = 0,
) => {
  const to = at.clone().sub(from).addScaledVector(vel, delay);
  const a = speed * speed - vel.lengthSq();
  const b = to.dot(vel);
  const t = (b + Math.sqrt(Math.max(0, b * b + a * to.lengthSq()))) / Math.max(1, a);

  return at.clone().addScaledVector(vel, delay + clamp(t, 0.01, 2.1) * 0.92);
};

export const round1 = (n: number) => Math.round(n * 10) / 10;
export const round2 = (n: number) => Math.round(n * 100) / 100;
export const round3 = (n: number) => Math.round(n * 1000) / 1000;
