import type * as THREE from "three";

/** Someone who must stay in sight. */
export interface Body {
  x: number;
  z: number;
  wide: number;
}

/** Whether something `r` wide standing on the ground is in the picture. */
export type Sees = (x: number, z: number, r: number) => boolean;

/** Whether something `wide` and `tall` at a spot stands between the eye and a body. */
export const hides = (
  at: { x: number; z: number; wide: number; tall: number },
  eye: THREE.Vector3,
  bodies: Body[],
) => {
  const away = Math.hypot(at.x - eye.x, at.z - eye.z);
  const ux = (at.x - eye.x) / away;
  const uz = (at.z - eye.z) / away;

  return bodies.some((b) => {
    const dx = b.x - at.x;
    const dz = b.z - at.z;
    const past = dx * ux + dz * uz;

    return (
      past > -at.wide &&
      past < at.wide + at.tall * 0.8 &&
      Math.abs(dx * uz - dz * ux) < b.wide + at.wide
    );
  });
};
