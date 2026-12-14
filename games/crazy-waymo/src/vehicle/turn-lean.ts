import { MathUtils } from "three";
import type { Object3D } from "three";

const LIFT_AT_FULL_ROLL = 0.073;
const DECAY = 9;
const FREQUENCY = 13;
const MAX_ROLL = 0.17;

export class TurnLean {
  angle = 0;
  private velocity = 0;

  pose(body: Object3D, pivot: number) {
    body.rotation.z = this.angle;
    body.position.x = pivot * Math.sin(this.angle);
    body.position.y =
      pivot * (1 - Math.cos(this.angle)) + LIFT_AT_FULL_ROLL * (this.angle / MAX_ROLL) ** 2;
  }

  reset() {
    this.angle = 0;
    this.velocity = 0;
  }

  update(dt: number, steer: number, speed: number, drift: boolean, grounded: boolean) {
    const weight = grounded ? MathUtils.smoothstep(Math.abs(speed), 0.6, 11) : 0;
    const target = -steer * weight * (drift ? 0.143 : 0.112);
    const offset = this.angle - target;
    const phase = FREQUENCY * dt;
    const decay = Math.exp(-DECAY * dt);
    const c = Math.cos(phase);
    const s = Math.sin(phase) / FREQUENCY;
    const sineWeight = this.velocity + DECAY * offset;
    const next = decay * (offset * c + sineWeight * s);
    this.velocity = decay * (sineWeight * c - offset * FREQUENCY ** 2 * s) - DECAY * next;
    this.angle = MathUtils.clamp(target + next, -MAX_ROLL, MAX_ROLL);
  }
}
