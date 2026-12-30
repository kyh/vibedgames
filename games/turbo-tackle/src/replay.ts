import { MathUtils } from "three";
import { GOAL_TIME, Match } from "./sim.ts";
import type { Ball, Car, MatchEvent } from "./sim.ts";

export const REPLAY_START = 1.8;
export const REPLAY_IMPACT = 4.22;
export const FINALE_SPEED = 0.75;
const step = 1 / 120;
const frameCount = 217;

const copy = (m: Match) => ({
  ball: { ...m.ball },
  blue: { ...m.cars[0] },
  red: { ...m.cars[1] },
  pads: m.pads.map((p) => p.cooldown),
  touch: m.lastTouch,
});

type Frame = ReturnType<typeof copy>;

const position = (out: Ball, a: Ball, b: Ball, t: number) => {
  Object.assign(out, a);
  out.x = MathUtils.lerp(a.x, b.x, t);
  out.y = MathUtils.lerp(a.y, b.y, t);
  out.z = MathUtils.lerp(a.z, b.z, t);
};

const driver = (out: Car, a: Car, b: Car, t: number) => {
  position(out, a, b, t);
  const turn = b.angle - a.angle;
  out.angle = a.angle + t * Math.atan2(Math.sin(turn), Math.cos(turn));
};

export class GoalReplay {
  private readonly frames: Frame[] = [];
  private readonly display = new Match();
  private index = 0;
  private count = 0;
  private locked = false;
  private carry = 0;

  reset() {
    this.count = 0;
    this.index = 0;
    this.locked = false;
    this.display.phase = "play";
  }

  record(m: Match) {
    if (m.phase === "kickoff") {
      this.reset();

      return;
    }

    if (this.locked || m.phase === "over") {
      return;
    }

    const frame = this.frames[this.index];

    if (frame) {
      Object.assign(frame.ball, m.ball);
      Object.assign(frame.blue, m.cars[0]);
      Object.assign(frame.red, m.cars[1]);

      for (const [i, pad] of m.pads.entries()) {
        frame.pads[i] = pad.cooldown;
      }

      frame.touch = m.lastTouch;
    } else {
      this.frames[this.index] = copy(m);
    }

    this.count = Math.min(frameCount, this.count + 1);
    this.index = (this.index + 1) % frameCount;
    this.locked = m.phase === "goal";
  }

  sample(m: Match, progress: number) {
    if (!this.locked || this.count < 2) {
      return m;
    }

    const u = MathUtils.clamp(progress, 0, 1);
    const cursor = (this.count - 1) * (1.36 * u - 0.36 * u * u);
    const i = Math.floor(cursor);
    const start = this.index + frameCount - this.count;
    const a = this.frames[(start + i) % frameCount];
    const b = this.frames[(start + Math.min(i + 1, this.count - 1)) % frameCount];

    if (!a || !b) {
      return m;
    }

    const out = this.display;

    if (out.sport !== m.sport) {
      out.sport = m.sport;
    }

    out.lastGoal = m.lastGoal;
    out.lastTouch = a.touch;
    out.phase = "play";
    const t = cursor - i;
    position(out.ball, a.ball, b.ball, t);
    driver(out.cars[0], a.blue, b.blue, t);
    driver(out.cars[1], a.red, b.red, t);

    for (const [j, pad] of out.pads.entries()) {
      pad.cooldown = a.pads[j] ?? 0;
    }

    return out;
  }

  finale(m: Match, dt: number, events: MatchEvent[]) {
    let out = this.display;

    if (out.phase !== "goal") {
      out = this.sample(m, 1);

      if (out === m) {
        return m;
      }

      out.phase = "goal";
      out.phaseTime = GOAL_TIME;
      this.carry = 0;
    }

    this.carry += dt;

    while (this.carry >= step) {
      this.carry -= step;
      out.step(step, null, null);
      events.push(...out.events);
    }

    return out;
  }
}
