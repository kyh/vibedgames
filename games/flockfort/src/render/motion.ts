import { BITE_WINDUP, CHARGE_WIND, FLIGHT } from "../shared/constants.ts";

const SNAP = 0.08;
const REAR = BITE_WINDUP - SNAP;
const LUNGE = 0.5;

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

  return Math.max(0.16, 1 - ((since - REAR) / (SNAP + 0.06)) ** 3);
};

const CHEEK = 2.8;

/** Turn a heading so the face stays in view: true near the camera, three-quarter at most. */
export const cheat = (heading: number, side: number, most: number) => {
  const rel = Math.atan2(Math.sin(heading), Math.cos(heading));
  const away = Math.abs(rel) > 2.6;

  return Math.tanh(Math.abs(rel) / most) * most * (away && side !== 0 ? side : Math.sign(rel));
};

/** Where a runner faces: the way it goes, with a cheek kept in view when that is straight away. */
export const facing = (heading: number, side: number) => {
  const rel = Math.atan2(Math.sin(heading), Math.cos(heading));
  const off = Math.abs(rel);

  return off > CHEEK ? CHEEK * (side || 1) : (off - Math.sin(off) * 0.28) * Math.sign(rel);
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

/** When a pounding body's fists meet the ground. */
export const POUND = 0.26;

/** A pound over its time: -1 reared up with fists high, 1 driven into the ground, back to 0. */
export const pound = (since: number) => {
  if (since < 0 || since > 0.85) {
    return 0;
  }

  if (since < POUND - 0.07) {
    return -Math.sin((since / (POUND - 0.07)) * Math.PI * 0.5);
  }

  if (since < POUND) {
    return -1 + ((since - POUND + 0.07) / 0.07) * 2;
  }

  return since < 0.45 ? 1 : ((0.85 - since) / 0.4) ** 1.5;
};

/** A headlong run over its time: -1 leaning back for it, 1 head down and arms back. */
export const ram = (since: number, long: number) => {
  if (since < -CHARGE_WIND || since > long + 0.22) {
    return 0;
  }

  if (since < 0) {
    return -Math.sin(Math.min(1, (since + CHARGE_WIND) / 0.1) * Math.PI * 0.5);
  }

  return Math.min(1, since / 0.06, (long + 0.22 - since) / 0.22);
};

const BREATH = 0.22;
const HOWL = 0.88;

/** A howl over its time: -1 a deep breath in, 1 head thrown back, then down. */
export const wail = (since: number) => {
  if (since < 0 || since > HOWL) {
    return 0;
  }

  if (since < BREATH) {
    return -Math.sin((since / BREATH) * Math.PI * 0.5);
  }

  const long = (since - BREATH) / (HOWL - BREATH);

  return Math.min(
    -1 + ((since - BREATH) / 0.12) * 2,
    0.72 + Math.sin(long * Math.PI) * 0.4,
    (HOWL - since) / 0.24,
  );
};

/** How long one jump for joy takes. */
export const BOUNCE = 0.62;

/** A jump for joy, over and over: how low it crouches and how high it flies. */
export const joy = (since: number) => {
  const k = (since % BOUNCE) / BOUNCE;

  if (since < 0) {
    return { crouch: 0, up: 0 };
  }

  if (k < 0.3) {
    return { crouch: Math.sin((k / 0.3) * Math.PI), up: 0 };
  }

  return { crouch: 0, up: Math.sin(((k - 0.3) / 0.7) * Math.PI) };
};

/** Move towards an aim no faster than `most`. */
export const creep = (from: number, aim: number, most: number) =>
  from + Math.max(-most, Math.min(most, aim - from));

/** How much of being caught is spent in the wolf's grip, before the flight to the pen. */
export const GRIP = 0.34;

const SWING = 0.2;

/** How firmly a wolf holds what it caught, 0 to 1, until it lets go. */
export const hug = (since: number) => {
  const go = GRIP * FLIGHT;

  return since < 0 || since > go + 0.07
    ? 0
    : Math.min(1, since / 0.07, Math.max(0, (go + 0.07 - since) / 0.07));
};

const ease = (from: number, to: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - from) / (to - from)));

  return k * k * (3 - 2 * k);
};

/** A catch swung from the jaws up overhead: how much of each is left and won. */
export const carry = (held: number) => {
  const a = ease(0.26, 0.7, held) * Math.PI * 0.5;

  return { high: Math.sin(a), out: Math.cos(a) };
};

/** How far overhead a wolf has its catch, by the time since it caught it. */
export const hoist = (since: number) => (since < 0 ? 0 : carry(since / (GRIP * FLIGHT)).high);

/** When in a heave the ground is struck. */
export const SLAM = 0.2;

const SPENT = 0.8;

/** Hurling a catch: -1 it is swung up overhead, 1 let go, then down. */
export const hurl = (since: number) => {
  const go = GRIP * FLIGHT;

  if (since < go - SWING || since > SPENT) {
    return 0;
  }

  if (since < go - 0.02) {
    return -Math.sin(((since - go + SWING) / (SWING - 0.02)) * Math.PI * 0.5);
  }

  return since < go + 0.08
    ? -1 + ((since - go + 0.02) / 0.1) * 2
    : Math.max(0, 1 - (since - go - 0.08) / (SPENT - 0.08 - go)) ** 2;
};

/** Where in its flight a caught sheep is: 0 still in the grip, 1 landed. */
export const flownAt = (toss: number) => {
  const k = Math.max(0, (toss - GRIP) / (1 - GRIP));

  return 1 - (1 - k) ** 1.2;
};

/** The beats of a howl: a ring leaves on each, and the body throbs with it. */
export const CALLS = [0.25, 0.42, 0.59] as const;

/** How hard a howling body throbs now, 0 to 1. */
export const throb = (since: number) =>
  Math.max(...CALLS.map((d) => (since < d ? 0 : Math.exp((d - since) * 11))));

const TRY = 2.1;

const struggle = (since: number) => {
  const t = since % TRY;

  if (t < 0.28) {
    return { crouch: Math.sin((t / 0.28) * Math.PI * 0.5), slump: 0, sway: 0, up: 0 };
  }

  if (t < 0.72) {
    return { crouch: 0, slump: 0, sway: 0, up: Math.sin(((t - 0.28) / 0.44) * Math.PI) };
  }

  const rest = (t - 0.72) / (TRY - 0.72);

  return {
    crouch: 0,
    slump: Math.sin(rest * Math.PI) ** 0.6,
    sway: Math.sin(rest * Math.PI * 4) * (1 - rest),
    up: 0,
  };
};

/** Being caught: squeezed, a tumble through the air, a wobbling landing, then hop after hop. */
export const caught = (toss: number, fell: number, shorn: boolean) => {
  const flown = flownAt(toss);
  const held = toss > 0 && toss < GRIP ? toss / GRIP : 0;

  return {
    flop: fell < 0.9 ? Math.cos(fell * 11) * Math.exp(-fell * 5) : 0,
    flown,
    recoil: held > 0 ? Math.sin(held * Math.PI) : 0,
    roll: Math.min(1, Math.max(0, (flown - 0.08) / 0.88)) * (toss > 0 ? 1 : 0),
    swing: toss > 0 && flown === 0 ? Math.sin(toss * 24) * 0.12 : 0,
    trying: shorn && toss === 0 && fell > 0.9 ? struggle(fell - 0.9) : null,
  };
};

/** What a body does while nothing happens: a look about, a shake, a stretch. */
export const fidget = (now: number) => {
  const beat = Math.floor(now / 2.6);
  const t = now - beat * 2.6;
  const k = t < 1.1 ? Math.sin((t / 1.1) * Math.PI) : 0;
  const turn = ((beat % 4) + 4) % 4;

  return {
    look: turn === 0 || turn === 2 ? k ** 0.5 * (turn === 0 ? 0.6 : -0.6) : 0,
    shake: turn === 1 ? Math.sin(t * 12) * k : 0,
    stretch: turn === 3 ? Math.sin((Math.min(t, 1.1) / 1.1) * Math.PI * 2) : 0,
  };
};

/** A bite that met only air: stumble on, then shake it off. */
export const tripped = (since: number) => {
  if (since < 0 || since > 1) {
    return { pitch: 0, shake: 0 };
  }

  return {
    pitch: since < 0.45 ? Math.sin((since / 0.45) * Math.PI) : 0,
    shake: since > 0.45 ? Math.sin((since - 0.45) * 30) * (1 - since) * 1.8 : 0,
  };
};
