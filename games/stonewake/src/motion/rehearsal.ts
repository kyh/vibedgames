import { altitude, jumpHeight, jumpTime } from "../arena.ts";
import type { Spell } from "../heroes.ts";
import type { Avatar, Push } from "../roster.ts";
import { fullSpeed } from "./gait.ts";

const dashSpeed = 27;
const dashTime = 0.17;
const dodges = new Set(["dash", "charge", "gust", "glide"]);
const teleports = new Set(["mist", "shade"]);

const auras = new Map([
  ["mirror", 1.2],
  ["shell", 1.6],
  ["jade", 3],
  ["shroud", 2.5],
]);

const timers = ["air", "dash", "hop", "leap", "reel", "root", "burn", "chill", "shock"] as const;

interface Cue {
  at: number;
  act: () => void;
}

/** One fighter on an empty stage: as much of a match as its motion needs, for the lab and tests. */
export const rehearsal = (avatar: Avatar) => {
  const body = {
    x: 0,
    z: 0,
    fx: 0,
    fz: 1,
    dx: 0,
    dz: 0,
    vx: 0,
    vz: 0,
    dash: 0,
    air: 0,
    airStart: 0,
    doubleJumped: false,
    root: 0,
    reel: 0,
    hop: 0,
    hopTime: 0,
    hopApex: 0,
    leap: 0,
    aura: "",
    burn: 0,
    chill: 0,
    shock: 0,
  };

  const wish = { x: 0, z: 0 };
  const cues: Cue[] = [];
  let time = 0;
  let auraLeft = 0;
  let dead = false;

  const later = (seconds: number, act: () => void) => {
    cues.push({ at: time + seconds - 1e-6, act });
  };

  const throwUp = (seconds: number, apex: number) => {
    Object.assign(body, { hop: seconds, hopTime: seconds, hopApex: apex });
  };

  const push = ({ pushX, pushZ }: Push, speed: number) => {
    const length = Math.hypot(pushX, pushZ) || 1;
    body.vx += (pushX / length) * speed;
    body.vz += (pushZ / length) * speed;
  };

  const leap = (seconds: number, speed: number) => {
    body.leap = seconds;
    body.dx = body.fx * speed;
    body.dz = body.fz * speed;
    later(seconds, () => {
      body.dx = 0;
      body.dz = 0;
    });
  };

  const settle = (key: (typeof timers)[number], dt: number) => {
    body[key] = Math.max(0, body[key] - dt);
  };

  return {
    avatar,
    body,
    get time() {
      return time;
    },
    run(x: number, z: number) {
      wish.x = x;
      wish.z = z;
    },
    aim(x: number, z: number) {
      const length = Math.hypot(x, z) || 1;
      body.fx = x / length;
      body.fz = z / length;
    },
    jump() {
      body.doubleJumped = body.air > 0;
      body.airStart = jumpHeight(body.air);
      body.air = jumpTime;
    },
    dodge(x: number, z: number) {
      Object.assign(body, { dash: dashTime, dx: x, dz: z });
    },
    cast({ kind, windup }: Pick<Spell, "kind" | "windup">) {
      avatar.cast(kind, windup);

      if (dodges.has(kind)) {
        this.dodge(body.fx, body.fz);
      } else if (teleports.has(kind)) {
        body.x += body.fx * 4;
        body.z += body.fz * 4;
      } else if (kind === "quake") {
        later(windup, () => {
          leap(0.55, 8);
          throwUp(0.55, 2.1);
        });
      } else if (kind === "dragon") {
        later(windup, () => {
          leap(0.28, 32);
        });
      } else if (auras.has(kind)) {
        later(windup, () => {
          body.aura = kind;
          auraLeft = auras.get(kind) ?? 0;
        });
      }
    },
    strike(blow: Push, heavy = false) {
      avatar.hurt({ ...blow, heavy });
      push(blow, heavy ? 30 : Math.max(0, 44 * blow.force - 2.6));

      if (heavy) {
        body.dx = 0;
        body.dz = 0;
        body.reel = 0.9;
        throwUp(0.5, 1.1);
      }
    },
    kill(blow: Push, spell = "flare") {
      avatar.die({ ...blow, spell });
      dead = true;
      body.vx = 0;
      body.vz = 0;
      push(blow, Math.min(15, 1.5 + 14 * blow.force));
      wish.x = 0;
      wish.z = 0;
      body.dx = 0;
      body.dz = 0;

      if (blow.force > 0.62) {
        throwUp(0.62, 0.8 + 1.1 * blow.force);
      }
    },
    revive() {
      avatar.revive();
      dead = false;
      body.vx = 0;
      body.vz = 0;
    },
    step(dt: number) {
      time += dt;

      while (cues.some(({ at }) => at <= time)) {
        cues.sort((a, b) => a.at - b.at);
        cues.shift()?.act();
      }

      const quick = 1 - 0.76 ** (dt * 60);
      const speed = body.dash > 0 ? dashSpeed : 1;
      body.x += (body.dx * speed + body.vx) * dt;
      body.z += (body.dz * speed + body.vz) * dt;

      if (body.dash > 0 && body.dash <= dt) {
        body.dx = 0;
        body.dz = 0;
      }

      if (body.dash <= dt && body.leap <= 0) {
        const able = body.reel > 0 ? 0 : 1;
        body.dx += (wish.x * able - body.dx) * quick;
        body.dz += (wish.z * able - body.dz) * quick;
      }

      const grip = body.hop > 0 ? 1.6 : 6;
      const drag = dead ? Math.exp(-grip * dt) : 0.923 ** (dt * 60);
      body.vx *= drag;
      body.vz *= drag;

      for (const key of timers) {
        settle(key, dt);
      }

      auraLeft = Math.max(0, auraLeft - dt);
      body.aura = auraLeft > 0 ? body.aura : "";
      body.doubleJumped &&= body.air > 0;
      avatar.draw(body, dt, time, altitude(body));
    },
  };
};

export type Rehearsal = ReturnType<typeof rehearsal>;

/** Runs at full speed: how far to the left, and ahead. */
export const ways = {
  ahead: [0, fullSpeed],
  back: [0, -fullSpeed],
  left: [fullSpeed, 0],
  right: [-fullSpeed, 0],
} as const;
