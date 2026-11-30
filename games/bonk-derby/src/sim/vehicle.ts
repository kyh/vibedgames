import { ColliderDesc, RigidBodyDesc } from "#rapier";
import type { Collider, DynamicRayCastVehicleController, RigidBody, World } from "#rapier";

export const GRAVITY = 30;

/** Half the chassis box: across, up, along. The chassis drives down its own +z. */
export const CHASSIS = { x: 0.8, y: 0.3, z: 1.25 } as const;

/** How far the chassis centre rides above the floor at rest. */
export const RIDE = 0.68;

const WHEEL_RADIUS = 0.36;
const WALL_NORMAL = 0.5;
const SPRING_MOST = 480;
const WHEEL_AT = { x: 0.72, y: 0.12, z: 1.02 } as const;
const REST = 0.55;
const TRAVEL = 0.42;
const STIFFNESS = 62;
const COMPRESSION = 4.4;
const RELAXATION = 3.5;
const FRICTION_SLIP = 7.8;
const SLIDE_SLIP = 0.4;
const MAX_STEER = 0.52;
const HIGH_SPEED_STEER = 0.38;
const BOOST_STEER = 0.24;
const STEER_RATE = 1.7;
const EASE_IN = 3.5;
const BOUNCE = 0.45;
const SHOVE = 1.6;
const SHOVE_GRIP = 0.14;
const SHOVE_TIME = 0.5;
const BRAKE_DECEL = 30;
const BRAKE_RAMP = 0.25;
const COAST_BRAKE = 14;
const REVERSE = 0.6;
const BOOST_FORCE = 1.9;
const GRIP_LOAD_CAP = 2;
const LANDING_GRIP_TIME = 0.35;
const LANDING_GRIP = 0.4;
const INERTIA = 3;
const SLIDE_ANGLE = 0.42;
const ARC_MIN = 1.3;
const ARC_MAX = 3;
const SLIDE_DECAY = 9;
const SLIDE_MIN_SPEED = 0.42;
const PEDAL_LEAST = 0.15;
const HUNG_FOR = 0.6;
const HOP_SECONDS = 0.25;
const HOP_PUSH = 28;
const HOP_FORGET = 1.5;
const TILT_AIR = 5;
const TILT_THROWN = 14;
const LOOSE_GRIP = 0.06;
const OVER_BLEED = 5;
const LIFT_DECEL = 12;
const RIGHT_WAIT = 0.05;
const RIGHT_SECONDS = 0.28;
const RIGHT_REST = 0.1;
const TILT_LANDS = 0.45;
const TILT_SETTLED = 0.12;
const LANDS_EARLY = 0.06;
const SETTLE_SECONDS = 0.5;
const SETTLE_RATE = 10;
const RIDES_ABOVE = 0.5;
const SLIDE_OFF = 45;
const SLIDE_SPEED = 6;

/** What a car is built to do: the numbers a kind, a turbo or a giant change. */
export interface Tune {
  mass: number;
  /** Force at the driven wheels. */
  engine: number;
  /** Top speed on the pedal, and with the boost held. */
  cruise: number;
  top: number;
  /** Scales the lock and how fast the wheel comes over. */
  steer: number;
  /** Size against an ordinary car. */
  scale: number;
}

/** What the driver, or whatever has hold of the car, asks of it this step. */
export interface Controls {
  /** 0 … 1 on the pedal, and 0 … 1 on the brake (which backs the car up once it has stopped). */
  throttle: number;
  brake: number;
  /** -1 full left … 1 full right. */
  steer: number;
  boost: boolean;
  /** 1 = tyres bite as usual; less and the car slides (oil, just thrown). */
  grip: number;
  /** Thrown: no pedal, no wheel, and it may tumble as fast as the blow sent it. */
  loose: boolean;
  /** Radians a second it is made to turn on the spot (a whirl), or 0. */
  whirl: number;
}

export const IDLE: Controls = {
  boost: false,
  brake: 0,
  grip: 1,
  loose: false,
  steer: 0,
  throttle: 0,
  whirl: 0,
};

export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Rotation of the chassis: x, y, z, w. */
  q: readonly [number, number, number, number];
}

/** A blow as the body feels it: a change of velocity, and of spin about the world's axes. */
export interface Jolt {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
}

/** Gravity on a car with no wheel down, and what a thrown one loses a second sliding. */
export const AIR_GRAVITY = GRAVITY * 1.05;
export const LOOSE_DRAG = 16;

interface Vec {
  x: number;
  y: number;
  z: number;
}

const STILL: Vec = { x: 0, y: 0, z: 0 };

interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const rotate = (q: Quat, v: Vec) => {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);

  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
};

const unrotate = (q: Quat, v: Vec) => rotate({ w: q.w, x: -q.x, y: -q.y, z: -q.z }, v);

/** The chassis rotation that points a car along heading `a` (0 is +x, a quarter turn +z). */
export const headingQuat = (a: number) => {
  const half = (Math.PI / 2 - a) / 2;

  return [0, Math.sin(half), 0, Math.cos(half)] as const;
};

const pressOf = (controls: Controls) => (controls.boost ? 1 : clamp(controls.throttle, 0, 1));

type Pedal = "brake" | "coast" | "drive" | "reverse" | "slide";

const pedalOf: (
  sliding: boolean,
  braking: boolean,
  gas: boolean,
  forward: number,
  cruise: number,
) => Pedal = (sliding, braking, gas, forward, cruise) => {
  if (sliding) {
    return "slide";
  }

  if (braking && forward > 0.5) {
    return "brake";
  }

  if (braking && forward > -cruise * 0.4) {
    return "reverse";
  }

  return gas ? "drive" : "coast";
};

interface Sense {
  along: number;
  bite: number;
  brake: number;
  cap: number;
  forward: Vec;
  grounded: number;
  live: boolean;
  pedal: Pedal;
  planar: number;
  q: Quat;
  throttle: number;
  up: Vec;
  wheel: number;
}

/**
 * A car as a rigid body on four sprung wheels. The chassis is a real body: what
 * hits it moves it, and it rolls, pitches and lands as its mass says. The
 * wheels are rays with a tyre model, so the car turns on a radius that grows
 * with speed and cannot turn where it stands.
 */
export class Vehicle {
  readonly body: RigidBody;
  tune: Tune;
  /** Its speed across the board as the step began, blows of that step included. */
  sent: [number, number] = [0, 0];
  private readonly world: World;
  private readonly controller: DynamicRayCastVehicleController;
  private readonly collider: Collider;
  private steer = 0;
  private airT = 0;
  private gripT = 1;
  private shoveT = 1;
  private brakeT = 0;
  private slide: 0 | 1 | -1 = 0;
  private stuckT = 0;
  private freeT = 0;
  private hops = 0;
  private hopT = 0;
  private hopWay = 1;
  private overT = 0;
  private tossed = false;
  private settleT = 0;
  private floorY = 0;
  private rightT = 0;
  private whirled = false;

  constructor(world: World, tune: Tune, pose: Pose) {
    this.world = world;
    this.tune = tune;
    const s = tune.scale;
    const [qx, qy, qz, qw] = pose.q;
    this.body = world.createRigidBody(
      RigidBodyDesc.dynamic()
        .setTranslation(pose.x, pose.y, pose.z)
        .setRotation({ w: qw, x: qx, y: qy, z: qz })
        .setAngularDamping(0.4)
        .setCanSleep(false)
        .setCcdEnabled(true),
    );
    this.collider = world.createCollider(
      ColliderDesc.roundCuboid(
        CHASSIS.x * s - 0.12,
        CHASSIS.y * s - 0.1,
        CHASSIS.z * s - 0.12,
        0.12,
      )
        .setFriction(0.25)
        .setRestitution(BOUNCE)
        .setMass(0.001),
      this.body,
    );
    const m = tune.mass;
    const hx = CHASSIS.x * s;
    const hy = CHASSIS.y * s;
    const hz = CHASSIS.z * s;
    this.body.setAdditionalMassProperties(
      m,
      { x: 0, y: -0.25 * s, z: 0 },
      {
        x: (m / 12) * (4 * hy * hy + 4 * hz * hz) * INERTIA,
        y: (m / 12) * (4 * hx * hx + 4 * hz * hz),
        z: (m / 12) * (4 * hx * hx + 4 * hy * hy) * INERTIA,
      },
      { w: 1, x: 0, y: 0, z: 0 },
      true,
    );
    this.controller = world.createVehicleController(this.body);
    this.controller.indexUpAxis = 1;
    this.controller.setIndexForwardAxis = 2;

    for (const [sx, sz] of [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1],
    ] as const) {
      this.controller.addWheel(
        { x: sx * WHEEL_AT.x * s, y: WHEEL_AT.y * s, z: sz * WHEEL_AT.z * s },
        { x: 0, y: -1, z: 0 },
        { x: -1, y: 0, z: 0 },
        REST * s,
        WHEEL_RADIUS * s,
      );
    }

    for (let i = 0; i < 4; i += 1) {
      this.controller.setWheelSuspensionStiffness(i, STIFFNESS);
      this.controller.setWheelMaxSuspensionTravel(i, TRAVEL * s);
      this.controller.setWheelSuspensionCompression(i, COMPRESSION);
      this.controller.setWheelSuspensionRelaxation(i, RELAXATION);
      this.controller.setWheelFrictionSlip(i, FRICTION_SLIP);
      this.controller.setWheelMaxSuspensionForce(i, SPRING_MOST * m);
    }
  }

  /** Wheels on something that stands still, 0 … 4: the floor or a ramp, not another car. */
  get floored() {
    let n = 0;

    for (let i = 0; i < 4; i += 1) {
      const moving = this.controller.wheelGroundObject(i)?.parent()?.isDynamic() === true;

      if (this.controller.wheelIsInContact(i) && !this.onWall(i) && !moving) {
        n += 1;
      }
    }

    return n;
  }

  /** Wheels on the floor, 0 … 4. */
  get grounded() {
    let n = 0;

    for (let i = 0; i < 4; i += 1) {
      if (this.controller.wheelIsInContact(i) && !this.onWall(i)) {
        n += 1;
      }
    }

    return n;
  }

  /** Seconds since a wheel last touched. */
  get airTime() {
    return this.airT;
  }

  /** 1, -1 while it is in a handbrake slide that way, else 0. */
  get sliding() {
    return this.slide;
  }

  teleport(pose: Pose, velocity: Vec = STILL) {
    const [qx, qy, qz, qw] = pose.q;
    this.body.setTranslation({ x: pose.x, y: pose.y, z: pose.z }, true);
    this.body.setRotation({ w: qw, x: qx, y: qy, z: qz }, true);
    this.body.setLinvel(velocity, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.body.resetForces(true);
    this.steer = 0;
    this.slide = 0;
    this.airT = 0;
    this.gripT = 1;
    this.shoveT = 1;
    this.overT = 0;
    this.rightT = 0;
    this.tossed = false;
    this.settleT = 0;
    this.stuckT = 0;
    this.hopT = 0;
    this.hops = 0;
  }

  /** Something solid just knocked the car `dv` off its course: its tyres let go for a moment. */
  shoved(dv: number) {
    if (dv > SHOVE) {
      this.shoveT = 0;
    }
  }

  /** Change the car's velocity, and how fast it turns over, at a stroke. */
  jolt(jolt: Jolt) {
    const m = this.body.mass();
    this.body.applyImpulse({ x: jolt.x * m, y: jolt.y * m, z: jolt.z * m }, true);

    if (jolt.sx !== 0 || jolt.sy !== 0 || jolt.sz !== 0) {
      const w = this.body.angvel();
      this.body.setAngvel({ x: w.x + jolt.sx, y: w.y + jolt.sy, z: w.z + jolt.sz }, true);
    }
  }

  /** One fixed step of driving. Call it before the world steps. */
  step(dt: number, controls: Controls) {
    const now = this.sense(dt, controls);
    this.turnWheels(dt, now);
    this.power(now, controls);
    this.steady(dt, now, controls);
    this.slideOff(dt, now.forward);
    this.shedWalls();
    this.controller.updateVehicle(dt);
    this.trim(dt, now, controls);
  }

  dispose() {
    this.world.removeVehicleController(this.controller);
    this.world.removeRigidBody(this.body);
  }

  private sense(dt: number, controls: Controls) {
    const { body, tune } = this;
    const q = body.rotation();
    const forward = rotate(q, { x: 0, y: 0, z: 1 });
    const v = body.linvel();
    const along = v.x * forward.x + v.y * forward.y + v.z * forward.z;
    const live = !controls.loose;
    const throttle = live ? pressOf(controls) : 0;
    const brake = live ? clamp(controls.brake, 0, 1) : 0;
    const wheel = live ? clamp(controls.steer, -1, 1) : 0;
    const braking = brake > 0.05;
    const { grounded } = this;
    this.trackSlide(wheel, braking, along, grounded);
    const pedal = pedalOf(this.slide !== 0, braking, throttle > 0.05, along, tune.cruise);
    this.brakeT = braking ? this.brakeT + dt : 0;

    return {
      along,
      bite: pedal === "brake" ? Math.min(1, this.brakeT / BRAKE_RAMP) : 0,
      brake,
      cap:
        controls.boost && live
          ? tune.top
          : tune.cruise * (throttle > 0.05 ? Math.max(0.3, throttle) : 1),
      forward,
      grounded,
      live,
      pedal,
      planar: Math.hypot(v.x, v.z),
      q,
      throttle,
      up: rotate(q, { x: 0, y: 1, z: 0 }),
      wheel,
    };
  }

  private turnWheels(dt: number, now: Sense) {
    const { controller, tune } = this;
    const share = Math.abs(now.along) / tune.cruise;
    const over = clamp((share - 1) / (tune.top / tune.cruise - 1), 0, 1);

    const lock = MAX_STEER * lerp(lerp(1, HIGH_SPEED_STEER, Math.min(1, share)), BOOST_STEER, over);

    const target = -now.wheel * lock * Math.min(1.25, tune.steer);
    const most = STEER_RATE * tune.steer * dt;
    this.steer = clamp(target, this.steer - most, this.steer + most);
    controller.setWheelSteering(0, this.steer);
    controller.setWheelSteering(1, this.steer);
  }

  private power(now: Sense, controls: Controls) {
    const { controller, tune } = this;
    const { pedal } = now;
    const pulling = (pedal === "drive" || pedal === "brake") && now.throttle > 0.05;
    let force = 0;

    if (pulling && now.along < now.cap) {
      const ease = clamp((now.cap - now.along) / EASE_IN, 0.12, 1);
      force = tune.engine * (controls.boost ? BOOST_FORCE : 1) * ease * (1 - now.bite);
    } else if (pedal === "reverse") {
      force = -tune.engine * REVERSE * now.brake;
    }

    if (force > 0) {
      const front =
        (controller.wheelSuspensionForce(0) ?? 0) + (controller.wheelSuspensionForce(1) ?? 0);

      force *= clamp(front / (((tune.mass * GRAVITY) / 2) * 0.4), 0.35, 1);
    }

    controller.setWheelEngineForce(2, force);
    controller.setWheelEngineForce(3, force);
    const drag = pedal === "coast" && now.live ? COAST_BRAKE : 0;

    for (let i = 0; i < 4; i += 1) {
      controller.setWheelBrake(i, drag);
    }
  }

  private steady(dt: number, now: Sense, controls: Controls) {
    const { body } = this;
    const { grounded, live } = now;

    if (grounded === 0) {
      this.airT += dt;
    } else {
      this.gripT = this.airT > 0.15 ? 0 : this.gripT + dt;
      this.airT = 0;
    }

    this.shoveT += dt;
    this.setGrip(controls.loose ? Math.min(controls.grip, LOOSE_GRIP) : controls.grip);
    body.resetForces(true);

    this.tumble(dt, now, controls.loose);
    this.right(dt, now.up, live);
    this.unstick(dt, now.forward, now.throttle, now.brake, grounded);
  }

  private tumble(dt: number, now: Sense, loose: boolean) {
    const { body } = this;
    const { grounded, live } = now;
    const tossed = grounded === 0 ? this.tossed || loose : loose;
    this.settleT = this.tossed && !tossed ? SETTLE_SECONDS : Math.max(0, this.settleT - dt);
    this.tossed = tossed;

    if (grounded >= 3) {
      this.floorY = body.translation().y;
    }

    if (grounded === 0) {
      body.addForce({ x: 0, y: -(AIR_GRAVITY - GRAVITY) * body.mass(), z: 0 }, true);
      this.clampTilt(now.q, tossed || this.rightT > 0 ? TILT_THROWN : TILT_AIR);
    } else if (grounded < 4 && live && this.rightT <= 0 && this.settleT > 0) {
      this.level(now.up);
    } else if (grounded < 4 && live && this.rightT <= 0) {
      this.scaleTilt(now.q, 0.7);
    }

    if (grounded === 0 && tossed && !this.touching()) {
      this.comeDown(dt, now.up);
    }
  }

  private trim(dt: number, now: Sense, controls: Controls) {
    const { body } = this;
    const { cap, grounded, pedal, planar } = now;

    if (controls.whirl !== 0 || this.whirled) {
      const w = body.angvel();
      body.setAngvel({ x: w.x, y: -controls.whirl, z: w.z }, true);
      this.whirled = controls.whirl !== 0;
    } else if (controls.loose) {
      this.drag(dt, grounded > 0 ? LOOSE_DRAG : 0);
    } else if (this.slide !== 0) {
      this.arc(dt, now.wheel, now.forward, planar);
    } else if (pedal === "coast" && grounded >= 2 && planar < 0.8) {
      const v = body.linvel();
      body.setLinvel({ x: 0, y: v.y, z: 0 }, true);
    } else if (pedal === "brake" && grounded > 0) {
      this.drag(dt, BRAKE_DECEL * now.brake * now.bite);
    } else if (grounded > 0 && planar > cap + 0.5 && now.throttle < 0.95 && !controls.boost) {
      this.drag(dt, LIFT_DECEL);
    } else if (grounded > 0 && planar > cap + 0.5) {
      const k = (cap + (planar - cap) * Math.exp(-OVER_BLEED * dt)) / planar;
      const v = body.linvel();
      body.setLinvel({ x: v.x * k, y: v.y, z: v.z * k }, true);
    }
  }

  private drag(dt: number, decel: number) {
    const now = this.body.linvel();
    const speed = Math.hypot(now.x, now.z);

    if (decel > 0 && speed > 0.01) {
      const k = Math.max(0, speed - decel * dt) / speed;
      this.body.setLinvel({ x: now.x * k, y: now.y, z: now.z * k }, true);
    }
  }

  private trackSlide(wheel: number, braking: boolean, along: number, grounded: number) {
    const least = this.tune.cruise * SLIDE_MIN_SPEED;

    if (this.slide === 0) {
      if (braking && Math.abs(wheel) > 0.25 && along > least && grounded >= 2) {
        this.slide = wheel > 0 ? 1 : -1;
        this.brakeT = 0;
      }
    } else if (!braking || along < least * 0.6 || this.airT > 0.4) {
      this.slide = 0;
      this.brakeT = 0;
    }
  }

  private setGrip(grip: number) {
    const { controller, tune } = this;
    const still = (tune.mass * GRAVITY) / 4;
    const landed = LANDING_GRIP + (1 - LANDING_GRIP) * clamp(this.gripT / LANDING_GRIP_TIME, 0, 1);

    const landing =
      landed * (SHOVE_GRIP + (1 - SHOVE_GRIP) * clamp(this.shoveT / SHOVE_TIME, 0, 1));

    for (let i = 0; i < 4; i += 1) {
      const load = Math.max(controller.wheelSuspensionForce(i) ?? still, still);
      const scale = Math.min(1, (GRIP_LOAD_CAP * still) / load);
      const slip = this.slide === 0 ? FRICTION_SLIP * scale * landing : SLIDE_SLIP;
      controller.setWheelFrictionSlip(i, Math.max(0.05, slip * grip));
    }
  }

  private arc(dt: number, wheel: number, forward: Vec, planar: number) {
    const { body } = this;
    const dir = this.slide;
    const into = (wheel * dir + 1) / 2;
    const rate = lerp(ARC_MIN, ARC_MAX, into) * Math.min(1.2, this.tune.steer);
    const w = body.angvel();
    body.setAngvel({ x: w.x, y: -dir * rate, z: w.z }, true);
    const nose = Math.atan2(forward.x, forward.z);
    const v = body.linvel();
    const now = Math.atan2(v.x, v.z);
    const want = nose + dir * SLIDE_ANGLE;
    const delta = ((want - now + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const heading = now + delta * Math.min(1, dt * 9);
    const speed = Math.max(0, planar - SLIDE_DECAY * dt);
    body.setLinvel({ x: Math.sin(heading) * speed, y: v.y, z: Math.cos(heading) * speed }, true);
  }

  private right(dt: number, up: Vec, live: boolean) {
    const { body } = this;
    this.rightT = live ? Math.max(0, this.rightT - dt) : 0;

    if (this.rightT > RIGHT_REST) {
      this.roll(dt, up, this.rightT - RIGHT_REST);

      return;
    }

    const down = up.y < 0.6 && live && (this.grounded > 0 || this.bellied());
    this.overT = down ? this.overT + dt : 0;

    if (this.overT <= RIGHT_WAIT) {
      return;
    }

    const v = body.linvel();
    const hop = (AIR_GRAVITY * RIGHT_SECONDS) / 2;
    body.setLinvel({ x: v.x * 0.5, y: Math.max(v.y, hop), z: v.z * 0.5 }, true);
    this.overT = 0;
    this.rightT = RIGHT_SECONDS + RIGHT_REST;
    this.roll(dt, up, RIGHT_SECONDS);
  }

  private comeDown(dt: number, up: Vec) {
    const { body } = this;
    const lean = Math.hypot(up.x, up.z);

    if (lean < 0.05) {
      return;
    }

    const v = body.linvel();
    const w = body.angvel();
    const drop = Math.max(0, body.translation().y - this.floorY);
    const left = (v.y + Math.sqrt(v.y * v.y + 2 * AIR_GRAVITY * drop)) / AIR_GRAVITY;
    const ax = -up.z / lean;
    const az = up.x / lean;
    const away = Math.max(0, -(w.x * ax + w.z * az));
    const angle = Math.acos(clamp(up.y, -1, 1));
    const turns = Math.round((angle + away * left) / (Math.PI * 2));

    if (turns === 0 && (angle < TILT_LANDS || v.y > 0)) {
      return;
    }

    const rest = turns === 0 ? angle : angle - turns * Math.PI * 2;
    const spin = rest / Math.max(dt, left - LANDS_EARLY);
    const rate = Math.abs(rest) < TILT_SETTLED ? 0 : clamp(spin, -TILT_THROWN, TILT_THROWN);
    body.setAngvel({ x: ax * rate, y: w.y, z: az * rate }, true);
  }

  private level(up: Vec) {
    const { body } = this;
    const lean = Math.hypot(up.x, up.z);

    if (lean > 0.02) {
      const rate = (Math.acos(clamp(up.y, -1, 1)) * SETTLE_RATE) / lean;
      body.setAngvel({ x: -up.z * rate, y: body.angvel().y, z: up.x * rate }, true);
    }
  }

  private roll(dt: number, up: Vec, left: number) {
    const { body } = this;
    const lean = Math.hypot(up.x, up.z);
    const forward = rotate(body.rotation(), { x: 0, y: 0, z: 1 });
    const flat = Math.hypot(forward.x, forward.z) || 1;
    const ax = lean > 0.15 ? -up.z / lean : forward.x / flat;
    const az = lean > 0.15 ? up.x / lean : forward.z / flat;
    const rate = left > dt * 1.5 ? Math.acos(clamp(up.y, -1, 1)) / left : 0;
    body.setAngvel({ x: ax * rate, y: 0, z: az * rate }, true);
  }

  private unstick(dt: number, forward: Vec, throttle: number, brake: number, grounded: number) {
    const { body, tune } = this;
    const v = body.linvel();
    const pedal = throttle > PEDAL_LEAST || brake > PEDAL_LEAST;
    const sign = brake > PEDAL_LEAST ? -1 : 1;
    const still = Math.hypot(v.x, v.y, v.z) < 1.2;
    const beached = grounded === 0 && still;
    const perched = still && grounded > 0 && grounded < 3;
    const hung = perched || (pedal && still && grounded > 0 && (grounded < 4 || this.bellied()));

    if (this.hopT > 0) {
      this.hopT -= dt;
      const push = tune.mass * HOP_PUSH * dt * this.hopWay;
      body.applyImpulse({ x: forward.x * push, y: 0, z: forward.z * push }, true);
    }

    if (!beached && !hung) {
      this.stuckT = 0;
      this.freeT += dt;
      this.hops = this.freeT > HOP_FORGET ? 0 : this.hops;

      return;
    }

    this.stuckT += dt;
    this.freeT = 0;

    if (this.stuckT > (beached ? 0.6 : HUNG_FOR)) {
      const lift = (beached ? 7 : 5) + Math.min(3, this.hops);
      body.applyImpulse({ x: 0, y: tune.mass * lift, z: 0 }, true);
      this.hopT = HOP_SECONDS;
      this.hopWay = sign;
      this.hops += 1;
      this.stuckT = 0;
    }
  }

  private onWall(i: number) {
    const normal = this.controller.wheelContactNormal(i);

    return this.controller.wheelIsInContact(i) && normal !== null && normal.y < WALL_NORMAL;
  }

  // WARNING: a wheel ray that lands on a slab's side is sprung tenfold off it, so it carries nothing.
  private shedWalls() {
    const most = SPRING_MOST * this.tune.mass;

    for (let i = 0; i < 4; i += 1) {
      this.controller.setWheelMaxSuspensionForce(i, this.onWall(i) ? 0 : most);
    }
  }

  /** Is the chassis against the side of something that stands still: a rail, a ramp, a toy, the board's own edge? */
  propped(dx: number, dz: number) {
    const { collider, world } = this;
    let against = false;

    world.contactPairsWith(collider, (other) => {
      if (other.parent()?.isDynamic() !== true) {
        world.contactPair(collider, other, (manifold) => {
          const n = manifold.normal();
          const square = Math.abs(n.x * dx + n.z * dz) > 0.5;
          against ||= manifold.numContacts() > 0 && Math.abs(n.y) < 0.8 && square;
        });
      }
    });

    return against;
  }

  private carUnder() {
    const { body, collider, controller, world } = this;
    const { y } = body.translation();
    let under: RigidBody | null = null;

    for (let i = 0; i < 4; i += 1) {
      const ground = controller.wheelIsInContact(i) ? controller.wheelGroundObject(i) : null;
      const parent = ground?.parent();

      if (parent?.isDynamic() === true) {
        under = parent;
      }
    }

    world.contactPairsWith(collider, (other) => {
      const parent = other.parent();

      if (parent?.isDynamic() === true && parent.translation().y < y - RIDES_ABOVE) {
        world.contactPair(collider, other, (manifold) => {
          under = manifold.numContacts() > 0 ? parent : under;
        });
      }
    });

    return under;
  }

  // WARNING: a car that comes down on another must slide off it, or the car below carries it about with no wheel on the floor.
  private slideOff(dt: number, forward: Vec) {
    const under = this.carUnder();

    if (!under) {
      return;
    }

    const { body } = this;
    const at = body.translation();
    const below = under.translation();
    const dx = at.x - below.x;
    const dz = at.z - below.z;
    const gap = Math.hypot(dx, dz);
    const flat = Math.hypot(forward.x, forward.z) || 1;
    const x = gap > 0.1 ? dx / gap : forward.x / flat;
    const z = gap > 0.1 ? dz / gap : forward.z / flat;
    const v = body.linvel();
    const carried = under.linvel();
    const leaving = (v.x - carried.x) * x + (v.z - carried.z) * z;

    if (leaving < SLIDE_SPEED) {
      const push = body.mass() * SLIDE_OFF * dt;
      body.applyImpulse({ x: x * push, y: 0, z: z * push }, true);
    }
  }

  private touching() {
    const { collider, world } = this;
    let any = false;

    world.contactPairsWith(collider, (other) => {
      world.contactPair(collider, other, (manifold) => {
        any ||= manifold.numContacts() > 0;
      });
    });

    return any;
  }

  private bellied() {
    const { collider, world } = this;
    let resting = false;

    world.contactPairsWith(collider, (other) => {
      world.contactPair(collider, other, (manifold) => {
        resting ||= manifold.numContacts() > 0 && Math.abs(manifold.normal().y) > 0.5;
      });
    });

    return resting;
  }

  private clampTilt(q: Quat, most: number) {
    const w = unrotate(q, this.body.angvel());
    w.x = clamp(w.x, -most, most);
    w.z = clamp(w.z, -most, most);
    this.body.setAngvel(rotate(q, w), true);
  }

  private scaleTilt(q: Quat, by: number) {
    const w = unrotate(q, this.body.angvel());
    w.x *= by;
    w.z *= by;
    this.body.setAngvel(rotate(q, w), true);
  }
}
