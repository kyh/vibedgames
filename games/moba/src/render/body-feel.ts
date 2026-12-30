/** Every number a body's reactions use. Lengths are world units, angles degrees. */
export const BODY_FEEL = {
  flashMs: 90,
  hitHoldMs: 45,
  killHoldMs: 85,
  shoveSpeed: 1450,
  lungeSpeed: 1350,
  windSpeed: 420,
  thrustLeadMs: 55,
  reach: 28,
  recoilSpeed: 560,
  leanDegrees: 9,
  dashLeanDegrees: 17,
  strideUnits: 46,
  hopUnits: 4,
  fallThrow: 58,
  fallHop: 26,
} as const;

const DASH_PACE = 800;
const STEP = 1 / 120;
const TOP_SPEED = 1900;

const within = (value: number, most: number) => Math.max(-most, Math.min(most, value));

interface Spring {
  at: number;
  speed: number;
}

const settle = (spring: Spring, goal: number, stiffness: number, damping: number, dt: number) => {
  spring.speed += ((goal - spring.at) * stiffness - spring.speed * damping) * dt;
  spring.at += spring.speed * dt;
};

const spring: () => Spring = () => ({ at: 0, speed: 0 });

interface Push {
  x: number;
  y: number;
  give: number;
}

/** The way a body answers what happens to it: hits, its own blows, steps and dashes.
 * It only moves the picture; the simulation never reads it. */
export const createBodyFeel = () => {
  const x = spring();
  const y = spring();
  const tilt = spring();
  const stretch = spring();
  let flash = 0;
  let hold = 0;
  let stride = 0;
  let dashing = false;
  let moving = false;

  const shove = (push: Push, speed: number) => {
    x.speed = within(x.speed + push.x * push.give * speed, TOP_SPEED);
    y.speed = within(y.speed + push.y * push.give * speed, TOP_SPEED);
    tilt.speed += push.x * push.give * speed * 0.55;
  };

  const travel = (vx: number, vy: number, dt: number) => {
    const pace = Math.hypot(vx, vy);
    const walks = pace > 40;
    const darts = pace > DASH_PACE;
    const landed = dashing && !darts;
    const before = Math.floor(stride);

    if (walks !== moving) {
      stretch.speed += walks ? 3.4 : -3.8;
    }

    if (landed) {
      stretch.speed -= 8;
    }

    stride = walks ? stride + (pace * dt) / BODY_FEEL.strideUnits : 0;
    const started = darts && !dashing;
    dashing = darts;
    moving = walks;

    return { landed, started, step: walks && !darts && Math.floor(stride) !== before };
  };

  return {
    hit(push: Push, bright: number, stop: number) {
      flash = Math.max(flash, bright);
      hold = Math.max(hold, stop / 1000);
      shove(push, BODY_FEEL.shoveSpeed);
      stretch.speed -= 6.5 * Math.min(1, push.give);
    },
    strike(push: Push, melee: boolean) {
      shove(push, melee ? BODY_FEEL.lungeSpeed : -BODY_FEEL.recoilSpeed);
      stretch.speed += melee ? 4 : -3.4;
    },
    wind(push: Push) {
      shove(push, -BODY_FEEL.windSpeed);
      stretch.speed -= 2;
    },
    rest() {
      for (const part of [x, y, tilt, stretch]) {
        part.at = 0;
        part.speed = 0;
      }

      flash = 0;
      hold = 0;
      stride = 0;
      dashing = false;
      moving = false;
    },
    stop(milliseconds: number) {
      hold = Math.max(hold, milliseconds / 1000);
    },
    update(dt: number, vx: number, vy: number) {
      const events = travel(vx, vy, dt);
      const held = Math.min(hold, dt);
      hold -= held;
      const live = dt - held;
      flash = Math.max(0, flash - (live * 1000) / BODY_FEEL.flashMs);
      const lean = dashing ? BODY_FEEL.dashLeanDegrees : BODY_FEEL.leanDegrees;
      const goal = moving ? lean * Math.max(-1, Math.min(1, vx / (dashing ? DASH_PACE : 290))) : 0;

      for (let left = live; left > 1e-6; left -= STEP) {
        const slice = Math.min(STEP, left);
        settle(x, 0, 620, 34, slice);
        settle(y, 0, 620, 34, slice);
        settle(tilt, goal, 420, 27, slice);
        settle(stretch, 0, 700, 26, slice);
      }

      const beat = Math.abs(Math.sin(stride * Math.PI));

      return {
        ...events,
        live,
        dashing,
        flash,
        lift: moving && !dashing ? BODY_FEEL.hopUnits * beat : 0,
        stretch: Math.max(0.72, Math.min(1.24, 1 + stretch.at)),
        tilt: Math.max(-26, Math.min(26, tilt.at)),
        x: within(x.at, BODY_FEEL.reach),
        y: within(y.at, BODY_FEEL.reach),
      };
    },
  };
};

/** Where a felled body is on its way down: thrown along the last blow, then flat. */
export const tumble = (fall: number, away: { x: number; y: number }) => {
  const thrown = BODY_FEEL.fallThrow * (1 - (1 - fall) ** 2);
  const air = Math.min(1, fall / 0.65);

  return {
    lift: BODY_FEEL.fallHop * 4 * air * (1 - air),
    x: away.x * thrown,
    y: away.y * thrown,
  };
};
