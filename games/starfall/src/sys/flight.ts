import {
  NITRO_ACCEL_MULT,
  NITRO_MAX_SPEED_MULT,
  SHIP_ACCEL,
  SHIP_BRAKE_DRAG,
  SHIP_DRAG,
  SHIP_MAX_SPEED,
  SHIP_RADIUS,
} from "../shared/constants.ts";
import type { Vec } from "../shared/constants.ts";
import type { Terrain } from "../shared/terrain.ts";
import { speedMult } from "../shared/upgrades.ts";
import type { Pilot } from "../state/pilot.ts";

const HULL_STEP = 6;
const DOCK_DRAG = 5;
const RAM_RIM = [-1.2, -0.6, 0, 0.6, 1.2] as const;
const RAM_REACH = SHIP_RADIUS + 2;
const RAM_CUT = { keep: 0.98, power: 62, radius: 44 };

const DOCK_SPEED = 130;

/** What the controls ask of a ship this frame. */
export interface Steer {
  /** Turn the nose to `angle`. */
  aim: boolean;
  angle: number;
  /** 0 to 1, along `angle`. */
  thrust: number;
  /** Let go of the controls: the ship brakes. */
  brake: boolean;
}

/** Where a ship flies, and what it may do there. */
export interface Airspace {
  terrain: Terrain;
  playW: number;
  playH: number;
  /** Inside a shop, which slows it down. */
  docked: boolean;
  /** It goes through rock rather than along it. */
  rams: (thrusting: boolean) => boolean;
  /** Cut the rock for it; how much came off. */
  cut: (x: number, y: number, radius: number, power: number) => number;
}

/** Throw a ship back off something it flew into, keeping `scale` of its speed. */
export const bounceOff = (pilot: Pilot, from: Vec, scale: number) => {
  const dx = pilot.shipX - from.x;
  const dy = pilot.shipY - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;
  const into = Math.min(0, pilot.shipVX * nx + pilot.shipVY * ny);
  pilot.shipVX = (pilot.shipVX - 2 * into * nx) * scale;
  pilot.shipVY = (pilot.shipVY - 2 * into * ny) * scale;
  pilot.shipX += nx * 2;
  pilot.shipY += ny * 2;
};

/** Fly a ship one frame: a player's, or one the host flies. */
export const flyShip = (pilot: Pilot, steer: Steer | null, dt: number, air: Airspace) => {
  const nitro = pilot.boosts.has("nitro");
  const quick = speedMult(pilot.skills);
  const accel = SHIP_ACCEL * quick * (nitro ? NITRO_ACCEL_MULT : 1);
  const maxSpeed = SHIP_MAX_SPEED * quick * (nitro ? NITRO_MAX_SPEED_MULT : 1);
  pilot.thrust = steer?.thrust ?? 0;

  if (steer) {
    if (steer.aim) {
      pilot.shipAngle = steer.angle;
    }

    pilot.shipVX += Math.cos(steer.angle) * accel * pilot.thrust * dt;
    pilot.shipVY += Math.sin(steer.angle) * accel * pilot.thrust * dt;
  }

  const drag = steer && !steer.brake ? SHIP_DRAG : SHIP_BRAKE_DRAG;
  const speed = Math.hypot(pilot.shipVX, pilot.shipVY) * Math.exp(-drag * dt);
  let keep = Math.exp(-drag * dt);

  if (air.docked && speed > DOCK_SPEED) {
    keep *= Math.max(DOCK_SPEED / speed, Math.exp(-DOCK_DRAG * dt));
  } else if (speed > maxSpeed) {
    keep *= maxSpeed / speed;
  }

  pilot.shipVX *= keep;
  pilot.shipVY *= keep;
  moveHull(pilot, dt, air);
  holdInside(pilot, air);
};

const holdInside = (pilot: Pilot, air: Airspace) => {
  if (pilot.shipX < 0 || pilot.shipX > air.playW) {
    pilot.shipX = Math.min(air.playW, Math.max(0, pilot.shipX));
    pilot.shipVX = 0;
  }

  if (pilot.shipY < 0 || pilot.shipY > air.playH) {
    pilot.shipY = Math.min(air.playH, Math.max(0, pilot.shipY));
    pilot.shipVY = 0;
  }
};

const moveHull = (pilot: Pilot, dt: number, air: Airspace) => {
  const dist = Math.hypot(pilot.shipVX, pilot.shipVY) * dt;
  const steps = Math.max(1, Math.ceil(dist / HULL_STEP));
  const body: Vec = { x: pilot.shipX, y: pilot.shipY };

  for (let i = 0; i < steps; i += 1) {
    body.x += (pilot.shipVX * dt) / steps;
    body.y += (pilot.shipVY * dt) / steps;
    ramRock(pilot, body, air);
    const n = air.terrain.pushOut(body, SHIP_RADIUS);
    const into = n ? pilot.shipVX * n.x + pilot.shipVY * n.y : 0;

    if (n && into < 0) {
      pilot.shipVX -= n.x * into;
      pilot.shipVY -= n.y * into;
    }
  }

  pilot.shipX = body.x;
  pilot.shipY = body.y;
};

const ramRock = (pilot: Pilot, body: Vec, air: Airspace) => {
  if (!air.rams(pilot.thrust > 0)) {
    return;
  }

  const heading = pilot.thrust > 0 ? pilot.shipAngle : Math.atan2(pilot.shipVY, pilot.shipVX);

  const blocked = RAM_RIM.some((side) => {
    const at = heading + side;
    const x = body.x + Math.cos(at) * RAM_REACH;

    return air.terrain.solidAt(x, body.y + Math.sin(at) * RAM_REACH);
  });

  if (!blocked) {
    return;
  }

  const x = body.x + Math.cos(heading) * SHIP_RADIUS;
  const y = body.y + Math.sin(heading) * SHIP_RADIUS;

  if (air.cut(x, y, RAM_CUT.radius, RAM_CUT.power) > 0) {
    pilot.shipVX *= RAM_CUT.keep;
    pilot.shipVY *= RAM_CUT.keep;
  }
};
