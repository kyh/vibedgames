import { Box3 } from "three";
import { WeightTransfer } from "../src/vehicle/weight-transfer.ts";
import { TurnLean } from "../src/vehicle/turn-lean.ts";
import { isMesh } from "../src/shared/three-guards.ts";

import { coachwork, setBrakeLamps, VISUAL_WHEEL_RADIUS } from "../src/vehicle/coachwork.ts";

export const checkCoachwork = (check: (name: string, passed: boolean) => void) => {
  const transfer = new WeightTransfer();
  transfer.update(0.2, -4, true);
  check("Acceleration lifts the nose", transfer.angle < -0.03);
  transfer.update(0.25, 7, true);
  check(
    "Braking pitches forward within the wheel clearance",
    transfer.angle > 0.04 && transfer.angle < 0.07,
  );
  transfer.update(1, 12, false);
  check("Losing contact releases brake dive", Math.abs(transfer.angle) < 0.001);
  const lean = new TurnLean();
  lean.update(0.25, 1, 0, false, true);
  check("Steering while stopped leaves the body level", lean.angle === 0);
  lean.update(0.25, 1, 15, false, true);
  const right = lean.angle;
  check("A moving turn banks the body outward", right < -0.1 && right > -0.15);
  lean.reset();

  for (let frame = 0; frame < 15; frame += 1) {
    lean.update(1 / 60, -1, 15, false, true);
  }

  check(
    "Opposite steering mirrors the lean across frame rates",
    Math.abs(lean.angle + right) < 0.00001,
  );
  lean.update(1, 1, 20, true, false);
  check("Airborne steering releases the spring", Math.abs(lean.angle) < 0.001);
  lean.reset();
  lean.update(0.25, 1, 20, true, true);
  check("Drifts bank farther without tipping over", lean.angle < right && lean.angle >= -0.17);

  for (const id of ["waymo", "cruise", "zoox", "lyft", "uber", "cybercab"]) {
    const local = coachwork(id);
    const remote = coachwork(id);
    let faces = 0;
    let meshes = 0;
    let compact = true;
    const wheels = new Set<string>();
    local.traverse((node) => {
      if (!isMesh(node)) {
        return;
      }

      meshes += 1;
      faces += (node.geometry.index?.count ?? node.geometry.getAttribute("position").count) / 3;

      if (node.name.startsWith("wheel-")) {
        node.geometry.computeBoundingBox();
        const bounds = node.geometry.boundingBox;
        compact &&=
          bounds !== null &&
          Math.abs(bounds.min.y + node.position.y) < 0.001 &&
          Math.abs(bounds.max.y - VISUAL_WHEEL_RADIUS) < 0.001 &&
          bounds.max.y < 0.18;
        wheels.add(node.position.toArray().join(","));
      }
    });
    const before = new Box3().setFromObject(local);
    const panel = local.getObjectByName("sprung-body");

    if (!panel) {
      throw new TypeError("Missing sprung body");
    }

    lean.pose(panel, VISUAL_WHEEL_RADIUS);
    const clearance = new Box3().setFromObject(panel, true).min.y;
    const banked = new Box3().setFromObject(local);
    check(
      `${id} has a short body with tires planted through turns`,
      before.max.z - before.min.z < 2.15 &&
        clearance > 0.07 &&
        Math.abs(banked.min.y) < 0.001 &&
        local.children.filter((node) => node.name.startsWith("wheel-")).length === 4,
    );
    check(`${id} has compact wheels seated on the road`, compact);
    check(`${id} has four separate wheel locations`, wheels.size === 4);
    check(
      `${id} stays within the body mesh and triangle budget`,
      meshes <= 10 && faces > 0 && faces < 8000,
    );
    const first = local.getObjectByName("stop-lamps");
    const second = remote.getObjectByName("stop-lamps");

    if (!first || !second || !isMesh(first) || !isMesh(second)) {
      throw new TypeError("Missing stop lamp mesh");
    }

    setBrakeLamps(first, true);
    check(
      `${id} shares lamp geometry and brakes independently`,
      first.geometry === second.geometry && first.material !== second.material,
    );
    setBrakeLamps(first, false);
    check(`${id} restores running lights`, first.material === second.material);
  }
};
