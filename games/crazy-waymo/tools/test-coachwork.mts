import { isMesh } from "../src/shared/three-guards.ts";

import { coachwork, setBrakeLamps, VISUAL_WHEEL_RADIUS } from "../src/vehicle/coachwork.ts";

export const checkCoachwork = (check: (name: string, passed: boolean) => void) => {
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
          bounds.max.y < 0.24;
        wheels.add(node.position.toArray().join(","));
      }
    });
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
