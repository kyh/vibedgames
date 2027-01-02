import { lerp, lerpAngle } from "@vibedgames/multiplayer";
import { jumpTime } from "./arena.ts";
import type { GuestMotion } from "./prediction.ts";
import type { Fighter, Game } from "./state.ts";

/** The simulation mutates these objects in place. Only retain fields used during playback. */
export const capture = (s: Game) => ({
  round: s.round,
  phase: s.phase,
  id: s.id,
  t: s.t,
  r: s.r,
  p: s.p.map(({ x, z, fx, fz, kit, h, air, airStart, hop, doubleJumped }) => ({
    x,
    z,
    fx,
    fz,
    kit,
    h,
    air,
    airStart,
    hop,
    doubleJumped,
  })),
  shots: s.shots.map((q) => ({ ...q })),
  zones: s.zones.map((q) => ({ ...q })),
});

type Frame = ReturnType<typeof capture>;

type Pose = Frame["p"][number];

const flight = (a: Pose, b: Pose, k: number, seconds: number) => {
  // WARNING: Blending across a countdown reset would play an entire jump backwards.
  if (b.air > a.air || (b.doubleJumped && !a.doubleJumped)) {
    const remaining = b.air + (1 - k) * seconds;

    if (remaining <= jumpTime) {
      return { air: remaining, airStart: b.airStart, doubleJumped: b.doubleJumped };
    }

    return {
      air: Math.max(0, a.air - k * seconds),
      airStart: a.airStart,
      doubleJumped: a.doubleJumped,
    };
  }

  const air = Math.max(0, lerp(a.air, b.air, k));

  return { air, airStart: air ? a.airStart : 0, doubleJumped: air > 0 && a.doubleJumped };
};

const pose = (a: Pose, b: Pose, current: Fighter, k: number, seconds: number, yaw?: number) => {
  if (a.kit !== b.kit || !a.h || !b.h || Math.hypot(a.x - b.x, a.z - b.z) > 2.2) {
    return current;
  }

  // While a spell is under way the body faces its mark, not the camera.
  const free = current.castSlot < 0 && current.hold === 0 && current.reel === 0 && !current.root;
  const own = free ? yaw : undefined;
  const angle = own ?? lerpAngle(Math.atan2(a.fx, -a.fz), Math.atan2(b.fx, -b.fz), Math.min(1, k));

  return {
    ...current,
    ...flight(a, b, k, seconds),
    hop: b.hop > a.hop ? b.hop : Math.max(0, lerp(a.hop, b.hop, k)),
    x: lerp(a.x, b.x, k),
    z: lerp(a.z, b.z, k),
    fx: Math.sin(angle),
    fz: -Math.cos(angle),
  };
};

const scene = (a: Frame, b: Game, current: Game, k: number, me?: number, yaw?: number) => {
  if (a.round !== b.round || a.phase !== b.phase || b.t < a.t) {
    return b;
  }

  const other = current === b ? a : b;
  const u = current === b ? 1 - k : k;
  const seconds = b.t - a.t;

  return {
    ...current,
    r: lerp(a.r, b.r, Math.min(k, 1)),
    p: current.p.map((p, i) => {
      const from = a.p[i];
      const to = b.p[i];

      if (
        !from ||
        !to ||
        b.events.some((e) => e.id > a.id && e.i === i && (e.k === "blink" || e.k === "blinkIn"))
      ) {
        return p;
      }

      return pose(from, to, p, k, seconds, i === me ? yaw : undefined);
    }),
    shots: current.shots.map((p) => {
      const q = other.shots.find((s) => s.id === p.id && s.i === p.i);

      if (!q && me !== undefined) {
        const elapsed = seconds * (1 - k);

        return { ...p, x: p.x - p.vx * elapsed, z: p.z - p.vz * elapsed, life: p.life + elapsed };
      }

      return q
        ? {
            ...p,
            x: lerp(p.x, q.x, u),
            z: lerp(p.z, q.z, u),
            life: Math.max(0, lerp(p.life, q.life, u)),
          }
        : p;
    }),
    zones: current.zones.map((p) => {
      const q = other.zones.find((m) => m.id === p.id);

      return q ? { ...p, life: Math.max(0, lerp(p.life, q.life, u)) } : p;
    }),
  };
};

/** The guest buffer owns event timing. Once it runs out use the newest discrete state. */
export const blend = (a: Game, b: Game, k: number) => scene(a, b, k < 1 ? a : b, k);

/** Draw between the last two fixed steps, keeping live aim, hits, casts and new shots. */
export const present = (a: Frame | undefined, b: Game, k: number, me: number, yaw: number) =>
  a ? scene(a, b, b, k, me, yaw) : b;

/** Remote poses already follow the network clock. Only the predicted seat needs a second clock. */
export const presentGuest = (
  s: Game,
  playback: GuestMotion["playback"],
  me: number,
  yaw: number,
) => {
  const player = s.p[me];

  if (!playback || s.phase !== "fight" || !player) {
    return s;
  }

  const p = [...s.p];
  p[me] = pose(playback.previous, player, player, playback.fraction, 1 / 60, yaw);

  return { ...s, p };
};
