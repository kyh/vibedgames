import { MathUtils } from "three";
import type { Object3D } from "three";

import { AngularSpring } from "./angular-spring.ts";

const LIFT_AT_FULL_ROLL = 0.073;
const DECAY = 9;
const FREQUENCY = 13;
const MAX_ROLL = 0.17;

export class TurnLean extends AngularSpring {
  constructor() {
    super(DECAY, FREQUENCY);
  }

  pose(body: Object3D, pivot: number) {
    body.rotation.z = this.angle;
    body.position.x = pivot * Math.sin(this.angle);
    body.position.y =
      pivot * (1 - Math.cos(this.angle)) + LIFT_AT_FULL_ROLL * (this.angle / MAX_ROLL) ** 2;
  }

  update(dt: number, steer: number, speed: number, drift: boolean, grounded: boolean) {
    const weight = grounded ? MathUtils.smoothstep(Math.abs(speed), 0.6, 11) : 0;
    const target = -steer * weight * (drift ? 0.143 : 0.112);
    this.approach(dt, target);
    this.angle = MathUtils.clamp(this.angle, -MAX_ROLL, MAX_ROLL);
  }
}
