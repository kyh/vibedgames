import { ColliderDesc, RigidBodyDesc, World } from "#rapier";
import type { RigidBody } from "#rapier";

import { BASE_MASS, BOOST_SPEED, ENGINE, MAX_SPEED, REBOUND_SPEED } from "../shared/constants.ts";
import { DESK_Y, edgeDistance } from "./arena.ts";
import type { Arena, Block, HazardDef } from "./arena.ts";
import { bulkOf } from "./car.ts";
import type { Car } from "./car.ts";
import type { Field, Ghost } from "./field.ts";
import { ARM_HALF, hazardGone, shrinkAt, sweeperAngle } from "./hazards.ts";
import { KINDS } from "./kinds.ts";
import { GIANT_SLOW, TURBO_SPEED } from "./specials.ts";
import { CHASSIS, GRAVITY, IDLE, RIDE, Vehicle } from "./vehicle.ts";
import type { Controls, Pose, Tune } from "./vehicle.ts";

const CELL = 0.4;
const ARM_HEIGHT = 0.55;
const BUMPER_HEIGHT = 0.9;
const TELEPORT = 4;

const PROXY_SPRING = 220;
const PROXY_DAMP = 30;

const LOOSE: Controls = { ...IDLE, loose: true };

interface Proxy {
  body: RigidBody;
  mass: number;
  scale: number;
}

type Sweeper = Extract<HazardDef, { kind: "sweeper" }>;

interface Rect {
  x: number;
  z: number;
  hx: number;
  hz: number;
}

const rectsOf = (arena: Arena, pick: (x: number, z: number) => boolean) => {
  const cols = Math.ceil((arena.halfX * 2) / CELL);
  const rows = Math.ceil((arena.halfZ * 2) / CELL);
  const done: Rect[] = [];
  let open = new Map<string, { c0: number; c1: number; r0: number }>();

  const close = (run: { c0: number; c1: number; r0: number }, r1: number) => {
    done.push({
      hx: ((run.c1 - run.c0) * CELL) / 2,
      hz: ((r1 - run.r0) * CELL) / 2,
      x: -arena.halfX + ((run.c0 + run.c1) / 2) * CELL,
      z: -arena.halfZ + ((run.r0 + r1) / 2) * CELL,
    });
  };

  for (let r = 0; r <= rows; r += 1) {
    const next = new Map<string, { c0: number; c1: number; r0: number }>();
    let start = -1;

    for (let c = 0; c <= cols; c += 1) {
      const x = -arena.halfX + (c + 0.5) * CELL;
      const z = -arena.halfZ + (r + 0.5) * CELL;
      const solid = r < rows && c < cols && pick(x, z);

      if (solid && start < 0) {
        start = c;
      } else if (!solid && start >= 0) {
        const key = `${start}:${c}`;
        next.set(key, open.get(key) ?? { c0: start, c1: c, r0: r });
        open.delete(key);
        start = -1;
      }
    }

    for (const run of open.values()) {
      close(run, r);
    }

    open = next;
  }

  return done;
};

const yaw = (a: number) => ({ w: Math.cos(-a / 2), x: 0, y: Math.sin(-a / 2), z: 0 });

/** What a car is built to do right now: its kind, and whatever special has hold of it. */
export const tuneOf: (car: Car) => Tune = (car) => {
  const def = KINDS[car.kind];
  const giant = car.mod === "giant";
  const pace = def.speed * (car.mod === "turbo" ? TURBO_SPEED : 1) * (giant ? GIANT_SLOW : 1);
  const { mass, scale } = bulkOf(car.kind, car.mod);

  return {
    cruise: MAX_SPEED * pace,
    engine: ENGINE * def.accel * (mass / BASE_MASS),
    mass,
    scale,
    steer: def.turn,
    top: BOOST_SPEED * pace,
  };
};

const poseOf = (car: Car | Ghost, scale: number) => ({
  q: car.q,
  x: car.x,
  y: car.y + RIDE * scale,
  z: car.z,
});

/**
 * The board as a rigid-body world: the card and the desk under it, the toys
 * that stand on it, and every car. Cars simulated here are dynamic bodies on
 * sprung wheels; everybody else's are moved to where they were last heard of
 * and shove like anything else that is solid.
 */
export class Physics {
  readonly world: World;
  private readonly arena: Arena;
  private rim: RigidBody | null = null;
  private readonly vehicles = new Map<string, Vehicle>();
  private readonly ghosts = new Map<string, Proxy>();
  private readonly arms: { def: Sweeper; body: RigidBody }[] = [];
  private readonly toys: { def: HazardDef; body: RigidBody }[] = [];

  constructor(arena: Arena) {
    this.arena = arena;
    this.world = new World({ x: 0, y: -GRAVITY, z: 0 });
    const { world } = this;
    const desk = world.createRigidBody(RigidBodyDesc.fixed().setTranslation(0, DESK_Y - 1, 0));
    world.createCollider(
      ColliderDesc.cuboid(arena.halfX + 60, 1, arena.halfZ + 60).setFriction(0.9),
      desk,
    );
    const core = world.createRigidBody(RigidBodyDesc.fixed());

    for (const rect of rectsOf(arena, (x, z) => edgeDistance(arena, x, z, true) > 0)) {
      this.slab(rect, core);
    }

    for (const block of arena.def.blocks) {
      if (edgeDistance(arena, block.x, block.z, true) > 0) {
        this.block(block, core);
      }
    }

    for (const hazard of arena.def.hazards) {
      this.toy(hazard);
    }

    this.rim = this.raiseRim();
  }

  /** One step of the world: `field.time` is where the step starts. */
  step(field: Field, dt: number) {
    const { world } = this;
    world.timestep = dt;
    const { late } = shrinkAt(field.time * 1000);

    if (late) {
      this.dropRim();
    } else {
      this.rim ??= this.raiseRim();
    }

    for (const arm of this.arms) {
      arm.body.setNextKinematicRotation(yaw(sweeperAngle(arm.def, field.time + dt)));
    }

    this.moveGhosts(field);

    for (const [key, vehicle] of this.vehicles) {
      if (!field.cars.has(key)) {
        vehicle.dispose();
        this.vehicles.delete(key);
      }
    }

    for (const car of field.cars.values()) {
      this.drive(car, dt);
    }

    world.step();

    for (const car of field.cars.values()) {
      this.read(car);
    }
  }

  dispose() {
    this.world.free();
  }

  private slab(rect: Rect, body: RigidBody) {
    this.world.createCollider(
      ColliderDesc.cuboid(rect.hx, -DESK_Y / 2, rect.hz)
        .setTranslation(rect.x, DESK_Y / 2, rect.z)
        .setFriction(0.9),
      body,
    );
  }

  private raiseRim() {
    const { arena } = this;
    const rim = this.world.createRigidBody(RigidBodyDesc.fixed());

    const early = (x: number, z: number) =>
      edgeDistance(arena, x, z, false) > 0 && edgeDistance(arena, x, z, true) <= 0;

    for (const rect of rectsOf(arena, early)) {
      this.slab(rect, rim);
    }

    for (const block of arena.def.blocks) {
      if (edgeDistance(arena, block.x, block.z, true) <= 0) {
        this.block(block, rim);
      }
    }

    for (const toy of this.toys) {
      toy.body.setEnabled(true);
    }

    return rim;
  }

  private block(block: Block, body: RigidBody) {
    if (block.kind === "wall") {
      this.world.createCollider(
        ColliderDesc.cuboid(block.hx, block.h / 2, block.hz)
          .setTranslation(block.x, block.h / 2, block.z)
          .setRotation(yaw(block.a))
          .setFriction(0.3)
          .setRestitution(0.35),
        body,
      );

      return;
    }

    const { h, hx, hz } = block;

    const hull = ColliderDesc.convexHull(
      new Float32Array([-hx, 0, -hz, -hx, 0, hz, hx, 0, -hz, hx, 0, hz, hx, h, -hz, hx, h, hz]),
    );

    if (hull) {
      this.world.createCollider(
        hull.setTranslation(block.x, 0, block.z).setRotation(yaw(block.a)).setFriction(0.9),
        body,
      );
    }
  }

  private toy(hazard: HazardDef) {
    const { world } = this;

    if (hazard.kind === "bumper") {
      const body = world.createRigidBody(
        RigidBodyDesc.fixed().setTranslation(hazard.x, BUMPER_HEIGHT / 2, hazard.z),
      );

      world.createCollider(
        ColliderDesc.cylinder(BUMPER_HEIGHT / 2, hazard.r - 0.15).setRestitution(0.6),
        body,
      );
      this.toys.push({ body, def: hazard });
    } else if (hazard.kind === "sweeper") {
      const body = world.createRigidBody(
        RigidBodyDesc.kinematicPositionBased()
          .setTranslation(hazard.x, ARM_HEIGHT, hazard.z)
          .setRotation(yaw(sweeperAngle(hazard, 0))),
      );

      world.createCollider(
        ColliderDesc.cuboid(hazard.length, ARM_HEIGHT * 0.6, ARM_HALF * 0.8).setFriction(0.2),
        body,
      );
      this.arms.push({ body, def: hazard });
      this.toys.push({ body, def: hazard });
    }
  }

  private dropRim() {
    if (!this.rim) {
      return;
    }

    this.world.removeRigidBody(this.rim);
    this.rim = null;

    for (const toy of this.toys) {
      if (hazardGone(this.arena, toy.def, true)) {
        toy.body.setEnabled(false);
      }
    }
  }

  private moveGhosts(field: Field) {
    const { world } = this;

    for (const [key, proxy] of this.ghosts) {
      if (!field.ghosts.has(key) || field.cars.has(key)) {
        world.removeRigidBody(proxy.body);
        this.ghosts.delete(key);
      }
    }

    for (const ghost of field.ghosts.values()) {
      if (!field.cars.has(ghost.key)) {
        this.pull(ghost);
      }
    }
  }

  private proxyFor(ghost: Ghost, pose: Pose) {
    let proxy = this.ghosts.get(ghost.key);

    if (proxy && (proxy.scale !== ghost.scale || proxy.mass !== ghost.mass)) {
      this.world.removeRigidBody(proxy.body);
      proxy = undefined;
    }

    if (!proxy) {
      const s = ghost.scale;

      const body = this.world.createRigidBody(
        RigidBodyDesc.dynamic()
          .setTranslation(pose.x, pose.y, pose.z)
          .setGravityScale(0)
          .lockRotations()
          .setCcdEnabled(true),
      );

      this.world.createCollider(
        ColliderDesc.roundCuboid(
          CHASSIS.x * s - 0.12,
          CHASSIS.y * s - 0.1,
          CHASSIS.z * s - 0.12,
          0.12,
        )
          .setFriction(0.25)
          .setRestitution(0.2)
          .setMass(ghost.mass),
        body,
      );
      proxy = { body, mass: ghost.mass, scale: ghost.scale };
      this.ghosts.set(ghost.key, proxy);
    }

    return proxy;
  }

  private pull(ghost: Ghost) {
    const pose = poseOf(ghost, ghost.scale);
    const { body, mass } = this.proxyFor(ghost, pose);
    const solid = ghost.alive && ghost.solid;
    const at = body.translation();
    const off = { x: pose.x - at.x, y: pose.y - at.y, z: pose.z - at.z };
    const lost = Math.hypot(off.x, off.y, off.z) > TELEPORT;
    const woke = solid && !body.isEnabled();

    if (body.isEnabled() !== solid) {
      body.setEnabled(solid);
    }

    body.setRotation({ w: pose.q[3], x: pose.q[0], y: pose.q[1], z: pose.q[2] }, true);
    body.resetForces(true);

    if (lost || woke) {
      body.setTranslation(pose, true);
      body.setLinvel({ x: ghost.vx, y: ghost.vy, z: ghost.vz }, true);

      return;
    }

    const v = body.linvel();
    const force = (gap: number, slip: number) => mass * (PROXY_SPRING * gap + PROXY_DAMP * slip);

    body.addForce(
      {
        x: force(off.x, ghost.vx - v.x),
        y: force(off.y, ghost.vy - v.y),
        z: force(off.z, ghost.vz - v.z),
      },
      true,
    );
  }

  private vehicleFor(car: Car) {
    const tune = tuneOf(car);
    let vehicle = this.vehicles.get(car.key);

    if (vehicle && (vehicle.tune.scale !== tune.scale || vehicle.tune.mass !== tune.mass)) {
      const lift = (tune.scale - vehicle.tune.scale) * RIDE;
      car.y += Math.max(0, lift);
      car.warp = true;
      vehicle.dispose();
      vehicle = undefined;
    }

    if (!vehicle) {
      vehicle = new Vehicle(this.world, tune, poseOf(car, tune.scale));
      this.vehicles.set(car.key, vehicle);
      car.warp = true;
    }

    vehicle.tune = tune;

    return vehicle;
  }

  private drive(car: Car, dt: number) {
    const vehicle = this.vehicleFor(car);
    const { body } = vehicle;
    const gone = car.mode === "out";

    if (body.isEnabled() === gone) {
      body.setEnabled(!gone);
    }

    if (gone) {
      car.jolts.length = 0;

      return;
    }

    if (car.warp) {
      vehicle.teleport(poseOf(car, vehicle.tune.scale), { x: car.vx, y: car.vy, z: car.vz });
      car.warp = false;
    }

    for (const jolt of car.jolts) {
      vehicle.jolt(jolt);
    }

    car.jolts.length = 0;
    car.pvx = car.vx;
    car.pvz = car.vz;
    const sent = body.linvel();
    vehicle.sent = [sent.x, sent.z];
    vehicle.step(dt, car.mode === "drive" ? car.drive : LOOSE);
  }

  private read(car: Car) {
    const vehicle = this.vehicles.get(car.key);

    if (!vehicle || car.mode === "out") {
      return;
    }

    const { body } = vehicle;
    const p = body.translation();
    const q = body.rotation();
    const v = body.linvel();
    const w = body.angvel();
    const fx = 2 * (q.x * q.z + q.w * q.y);
    const fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    const turned = Math.hypot(v.x - car.pvx, v.z - car.pvz);
    vehicle.shoved(car.mode === "drive" ? turned : 0);
    const dx = v.x - vehicle.sent[0];
    const dz = v.z - vehicle.sent[1];
    const lost = Math.hypot(dx, dz);
    car.x = p.x;
    car.y = p.y - RIDE * vehicle.tune.scale;
    const stopped = lost > REBOUND_SPEED && car.y > -0.3 && vehicle.propped(dx / lost, dz / lost);
    car.knock = stopped ? lost : 0;
    car.z = p.z;
    car.q = [q.x, q.y, q.z, q.w];
    car.vx = v.x;
    car.vy = v.y;
    car.vz = v.z;
    car.wx = w.x;
    car.wy = w.y;
    car.wz = w.z;
    car.up = 1 - 2 * (q.x * q.x + q.z * q.z);
    car.wheels = vehicle.grounded;
    car.floor = vehicle.floored;
    car.air = vehicle.airTime;
    car.sliding = vehicle.sliding;

    if (Math.hypot(fx, fz) > 0.2) {
      car.a = Math.atan2(fz, fx);
    }
  }
}
