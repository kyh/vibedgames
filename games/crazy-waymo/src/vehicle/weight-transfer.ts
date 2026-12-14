import { MathUtils } from "three";
import { AngularSpring } from "./angular-spring.ts";

export class WeightTransfer extends AngularSpring {
  constructor() {
    super(10, 15);
  }

  update(dt: number, speedLoss: number, grounded: boolean) {
    const deceleration = speedLoss / Math.max(dt, 0.001);
    const target = grounded ? MathUtils.clamp(deceleration * 0.0018, -0.041, 0.056) : 0;
    this.approach(dt, target);
  }
}
