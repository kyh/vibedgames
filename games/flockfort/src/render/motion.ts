import { BITE_WINDUP } from "../shared/constants.ts";

const SNAP = 0.08;
const REAR = BITE_WINDUP - SNAP;
const LUNGE = 0.62;

/** A value that chases its aim like something on a spring. */
export class Spring {
  at = 0;
  private speed = 0;
  private readonly stiff: number;
  private readonly drag: number;

  constructor(stiff: number, drag: number) {
    this.stiff = stiff;
    this.drag = drag;
  }

  kick(speed: number) {
    this.speed += speed;
  }

  step(aim: number, dt: number) {
    let left = Math.min(dt, 0.12);

    while (left > 0) {
      const h = Math.min(left, 0.012);
      this.speed += ((aim - this.at) * this.stiff - this.speed * this.drag) * h;
      this.at += this.speed * h;
      left -= h;
    }

    return this.at;
  }
}

/** The bite over time: 0 at rest, -1 reared back, 1 at full stretch. */
export const biteOf = (since: number) => {
  if (since < 0 || since > LUNGE) {
    return 0;
  }

  if (since < REAR) {
    return -Math.sin((since / REAR) * Math.PI * 0.5);
  }

  if (since < BITE_WINDUP) {
    return -1 + ((since - REAR) / SNAP) * 2;
  }

  return (1 - (since - BITE_WINDUP) / (LUNGE - BITE_WINDUP)) ** 2;
};

/** How far the jaws are open, 0 to 1. */
export const gapeOf = (since: number) => {
  if (since < 0 || since > BITE_WINDUP + 0.09) {
    return 0;
  }

  if (since < REAR) {
    return Math.min(1, since / (REAR * 0.7));
  }

  return Math.max(0.16, 1 - ((since - REAR) / SNAP) ** 3);
};
