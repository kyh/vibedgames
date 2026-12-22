import * as THREE from "three";

import { UP, V, forward } from "../core/math.ts";

/** The Dreadnought's flight plan: everything else follows from it and the shared clock. */
export interface ShipPlan {
  ox: number;
  oy: number;
  oz: number;
  yaw: number;
  arrival: number;
}

export const FINALE_TIME = 3.6;

export const ENGINE_MOUNTS = [
  [-39, -43, -39],
  [39, -43, -39],
  [-39, -43, 39],
  [39, -43, 39],
] as const;

export const CORE_MOUNT = [0, -52, 0] as const;

export const shipPosition = (plan: ShipPlan, clock: number, out = new THREE.Vector3()) => {
  out.set(plan.ox, plan.oy, plan.oz);
  out.addScaledVector(
    V(-Math.cos(plan.yaw), 0, Math.sin(plan.yaw)),
    Math.sin((clock - plan.arrival) * 0.112) * 54,
  );
  out.y += Math.sin(clock * 0.379) * 6;

  return out;
};

export const mountPoint = (
  plan: ShipPlan,
  clock: number,
  local: readonly [number, number, number],
) => V(local[0], local[1], local[2]).applyAxisAngle(UP, plan.yaw).add(shipPosition(plan, clock));

/** Where the airship enters: across the given pilot's nose, leaving room for an attack run. */
export const shipEntry = (from: THREE.Vector3, yaw: number, arrival: number) => {
  const center = from.clone().setY(0);
  const near = center.clone().addScaledVector(forward(yaw, 0), 361);

  if (near.length() > 546) {
    near.copy(center).addScaledVector(center.clone().normalize(), -361);
  }

  return {
    arrival,
    ox: Math.round(near.x),
    oy: 176,
    oz: Math.round(near.z),
    yaw: Math.atan2(from.x - near.x, from.z - near.z) + 0.351,
  } satisfies ShipPlan;
};
