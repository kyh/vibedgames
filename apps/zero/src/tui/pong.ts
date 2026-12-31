/** A box the ball bounces off, in screen cells. */
export interface Solid {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface PaddleAi {
  y: number;
  v: number;
  stiffness: number;
  damping: number;
  anticipation: number;
  idleFreq: number;
  idlePhase: number;
}

interface PongSim {
  left: PaddleAi;
  px: number;
  py: number;
  right: PaddleAi;
  t: number;
  vx: number;
  vy: number;
  x: number;
  y: number;
}

/** Rows a paddle takes. */
export const PADDLE_H = 5;

const BALL_W = 1;
const MAX_STEP_S = 0.05;

const clampNum = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const spinOff = (s: PongSim, p: PaddleAi) => {
  s.vy = clampNum(s.vy + (s.y - (p.y + PADDLE_H / 2)) * 3 + p.v * 0.4, -14, 14);

  if (Math.abs(s.vy) < 2.5) {
    s.vy = s.vy < 0 ? -2.5 : 2.5;
  }
};

const bounceOffPaddles = (s: PongSim, leftX: number, rightX: number) => {
  if (
    s.vx < 0 &&
    s.x <= leftX + 1 &&
    s.px > leftX + 1 &&
    s.y >= s.left.y - 1 &&
    s.y <= s.left.y + PADDLE_H
  ) {
    s.x = leftX + 1;
    s.vx = Math.abs(s.vx);
    spinOff(s, s.left);
  } else if (
    s.vx > 0 &&
    s.x + BALL_W - 1 >= rightX - 1 &&
    s.px + BALL_W - 1 < rightX - 1 &&
    s.y >= s.right.y - 1 &&
    s.y <= s.right.y + PADDLE_H
  ) {
    s.x = rightX - BALL_W;
    s.vx = -Math.abs(s.vx);
    spinOff(s, s.right);
  }
};

const bounceOffSolids = (s: PongSim, solids: readonly Solid[], top: number) => {
  for (const r of solids) {
    if (r.width <= 0) {
      continue;
    }

    const L = r.left - BALL_W;
    const R = r.left + r.width;
    const T = r.top - 1;
    const B = r.top + r.height;

    if (s.x <= L || s.x >= R || s.y <= T || s.y >= B) {
      continue;
    }

    if (s.px <= L) {
      s.x = L;
      s.vx = -Math.abs(s.vx);
    } else if (s.px >= R) {
      s.x = R;
      s.vx = Math.abs(s.vx);
    }

    if (s.py <= T) {
      s.y = T;
      s.vy = -Math.abs(s.vy);
    } else if (s.py >= B) {
      s.y = B;
      s.vy = Math.abs(s.vy);
    }

    if (s.px > L && s.px < R && s.py > T && s.py < B) {
      s.y = Math.max(top, T);
      s.vy = -Math.abs(s.vy);
    }
  }
};

/** Whether a screen is big enough for the background game. */
export const pongPlayable = (width: number, height: number) => width >= 50 && height >= 16;

/**
 * The setup screen's background game: two paddles that track the ball on springs, and a ball
 * that bounces off them, the screen's edges and the boxes drawn over it.
 */
export const createPong = () => {
  const s: PongSim = {
    left: {
      anticipation: 0.35,
      damping: 7.5,
      idleFreq: 0.55,
      idlePhase: 0.8,
      stiffness: 26,
      v: 0,
      y: 4,
    },
    px: 8,
    py: 4,
    right: {
      anticipation: 0.12,
      damping: 9,
      idleFreq: 0.4,
      idlePhase: 3.7,
      stiffness: 38,
      v: 0,
      y: 9,
    },
    t: 0,
    vx: 21,
    vy: 8,
    x: 8,
    y: 4,
  };

  const step = (elapsedMs: number, width: number, height: number, solids: readonly Solid[]) => {
    const dt = Math.min(MAX_STEP_S, Math.max(0, elapsedMs) / 1000);
    s.t += dt;

    const top = 1;
    const bottom = height - 3;
    const leftX = 2;
    const rightX = width - 3;
    const fieldMid = top + (bottom - top) / 2;

    const drive = (p: PaddleAi, incoming: boolean) => {
      const target = incoming
        ? clampNum(s.y + s.vy * p.anticipation, top, bottom) - PADDLE_H / 2
        : fieldMid -
          PADDLE_H / 2 +
          Math.sin(s.t * p.idleFreq * Math.PI * 2 + p.idlePhase) * ((bottom - top) / 5);

      p.v += (p.stiffness * (target - p.y) - p.damping * p.v) * dt;
      p.y += p.v * dt;

      if (p.y < top) {
        p.y = top;
        p.v = 0;
      } else if (p.y > bottom - PADDLE_H) {
        p.y = bottom - PADDLE_H;
        p.v = 0;
      }
    };

    drive(s.left, s.vx < 0);
    drive(s.right, s.vx > 0);

    s.px = s.x;
    s.py = s.y;
    s.x += s.vx * dt;
    s.y += s.vy * dt;

    if (s.y <= top) {
      s.y = top;
      s.vy = Math.abs(s.vy);
    } else if (s.y >= bottom) {
      s.y = bottom;
      s.vy = -Math.abs(s.vy);
    }

    bounceOffPaddles(s, leftX, rightX);

    if (s.x <= 0) {
      s.x = 0;
      s.vx = Math.abs(s.vx);
    } else if (s.x >= width - BALL_W) {
      s.x = width - BALL_W;
      s.vx = -Math.abs(s.vx);
    }

    bounceOffSolids(s, solids, top);

    return {
      ball: { x: Math.round(s.x), y: Math.round(s.y) },
      leftY: Math.round(s.left.y),
      rightY: Math.round(s.right.y),
    };
  };

  return { step };
};
