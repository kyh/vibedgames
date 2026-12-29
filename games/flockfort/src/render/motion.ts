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

const EDGE = 1.02;

/** Turn a heading so the face stays in view: true near the camera, three-quarter at most. */
export const cheat = (heading: number, side: number) => {
  const rel = Math.atan2(Math.sin(heading), Math.cos(heading));
  const away = Math.abs(rel) > 2.6;

  return Math.tanh(Math.abs(rel) / EDGE) * EDGE * (away && side !== 0 ? side : Math.sign(rel));
};

/** A jump over its time, 0 to 1: gather on the ground, then fly. */
export const flight = (a: number) => {
  if (a <= 0) {
    return { gather: 0, up: 0 };
  }

  return a < 0.18
    ? { gather: 1, up: 0 }
    : { gather: 0, up: Math.sin(((Math.min(1, a) - 0.18) / 0.82) * Math.PI) };
};

/** A build over its time: -1 arms high, 1 slammed down, back to 0. */
export const heave = (since: number) => {
  if (since < 0 || since > 0.5) {
    return 0;
  }

  if (since < 0.13) {
    return -Math.sin((since / 0.13) * Math.PI * 0.5);
  }

  return since < 0.2 ? -1 + ((since - 0.13) / 0.07) * 2 : ((0.5 - since) / 0.3) ** 1.5;
};

/** A howl over its time: up, held, down. */
export const wail = (since: number) => {
  if (since < 0 || since > 1.15) {
    return 0;
  }

  return Math.min(1, since / 0.16, (1.15 - since) / 0.25);
};
