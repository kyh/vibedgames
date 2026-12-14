import { Body, Box, Cylinder, Plane, SAPBroadphase, Vec3, World } from "cannon-es";
import type { Object3D, Vector3 } from "three";

import { batchProps } from "./prop-batches.ts";

interface Prop {
  mesh: Object3D;
  kind: "traffic_cone" | "jerry_can";
}

interface Solid {
  min: Vector3;
  max: Vector3;
  playerOnly?: boolean;
  bulletOnly?: boolean;
}

interface Actor {
  x: number;
  y: number;
  z: number;
}

const makeProp = ({ mesh, kind }: Prop) => {
  const cone = kind === "traffic_cone";
  const pivot = cone ? 0.16 : 0.21;
  const { x, y, z } = mesh.position;

  const body = new Body({
    mass: cone ? 1.7 : 4.8,
    position: new Vec3(x, y + pivot + 0.004, z),
    linearDamping: 0.12,
    angularDamping: 0.32,
    sleepSpeedLimit: 0.18,
    sleepTimeLimit: 0.65,
  });

  body.quaternion.setFromEuler(0, mesh.rotation.y, 0);

  if (cone) {
    body.addShape(new Box(new Vec3(0.18, 0.02, 0.18)), new Vec3(0, 0.02 - pivot, 0));
    body.addShape(new Cylinder(0.032, 0.13, 0.65, 10), new Vec3(0, 0.365 - pivot, 0));
  } else {
    body.addShape(new Box(new Vec3(0.17, 0.21, 0.08)));
  }

  mesh.traverse((node) => {
    node.castShadow = true;
    node.receiveShadow = true;
  });

  return {
    body,
    mesh,
    pivot,
    touching: false,
    origin: body.position.clone(),
    orientation: body.quaternion.clone(),
  };
};

const addScenery = (world: World, boxes: readonly Solid[]) => {
  const floor = new Body();
  floor.addShape(new Plane());
  floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(floor);

  for (const { min, max, playerOnly, bulletOnly } of boxes) {
    if (playerOnly === true || bulletOnly === true || max.y <= 0.005 || min.y > 4) {
      continue;
    }

    const half = new Vec3((max.x - min.x) / 2, (max.y - min.y) / 2, (max.z - min.z) / 2);

    if (Math.min(half.x, half.y, half.z) < 0.001) {
      continue;
    }

    const position = new Vec3(min.x + half.x, min.y + half.y, min.z + half.z);
    const wall = new Body({ position });
    wall.addShape(new Box(half));
    world.addBody(wall);
  }
};

const nudge = (prop: ReturnType<typeof makeProp>, actor: Actor) => {
  const { body } = prop;
  const dx = body.position.x - actor.x;
  const dz = body.position.z - actor.z;
  const dy = body.position.y - actor.y;
  const distance = Math.hypot(dx, dz);

  if (distance > (prop.touching ? 0.61 : 0.48) || dy < -0.05 || dy > 1.8) {
    return false;
  }

  if (prop.touching) {
    return true;
  }

  const nx = distance > 0.001 ? dx / distance : 1;
  const nz = distance > 0.001 ? dz / distance : 0;
  const outgoing = nx * body.velocity.x + nz * body.velocity.z;

  if (outgoing > 0.5) {
    return true;
  }

  const strength = Math.min(6, 3.5 / Math.sqrt(body.mass) + Math.max(0, -outgoing)) * body.mass;
  body.applyImpulse(new Vec3(nx * strength, 0.12 * strength, nz * strength), new Vec3(0, 0.09, 0));

  return true;
};

export const looseProps = (items: Prop[], boxes: readonly Solid[]) => {
  const world = new World({ gravity: new Vec3(0, -9.81, 0), allowSleep: true });
  world.broadphase = new SAPBroadphase(world);
  world.defaultContactMaterial.friction = 0.55;
  world.defaultContactMaterial.restitution = 0.15;
  addScenery(world, boxes);
  const props = items.map(makeProp);
  const syncBatches = batchProps(items);

  for (const { body } of props) {
    world.addBody(body);
  }

  let remainder = 0;
  const offset = new Vec3();

  const sync = () => {
    for (const { mesh, body, pivot } of props) {
      const { position, quaternion } = body;
      offset.set(0, pivot, 0);
      quaternion.vmult(offset, offset);
      mesh.position.set(position.x - offset.x, position.y - offset.y, position.z - offset.z);
      mesh.quaternion.copy(quaternion);
    }

    syncBatches();
  };

  const reset = () => {
    remainder = 0;

    for (const prop of props) {
      const { body, origin, orientation } = prop;
      prop.touching = false;
      body.position.copy(origin);
      body.quaternion.copy(orientation);
      body.velocity.setZero();
      body.angularVelocity.setZero();
      body.aabbNeedsUpdate = true;
      body.wakeUp();
    }

    sync();
  };

  const disturb = (at: Actor, radius: number, power: number) => {
    for (const { body } of props) {
      const v = new Vec3(body.position.x - at.x, body.position.y - at.y, body.position.z - at.z);
      const distance = v.length();

      if (distance >= radius) {
        continue;
      }

      v.y = Math.max(0.25, v.y);
      v.normalize();
      v.scale(power * (1 - distance / radius) ** 2, v);
      body.applyImpulse(v, new Vec3(0.05, 0.12, 0.05));
    }
  };

  const step = 1 / 90;

  const update = (dt: number, actors: readonly Actor[]) => {
    remainder += Math.min(dt, 0.1);

    while (remainder >= step) {
      for (const prop of props) {
        prop.touching = actors.some((actor) => nudge(prop, actor));
      }

      world.step(step);
      remainder -= step;
    }

    sync();
  };

  return { update, reset, disturb };
};
