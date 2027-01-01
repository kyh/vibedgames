import { cover } from "./arena.ts";
import { kitCount } from "./heroes.ts";
import { z } from "zod";
import type { Game, Input } from "./sim.ts";
import { inputSlots, upgradeSlots } from "./sim.ts";

const pick = z
  .int()
  .min(-1)
  .max(upgradeSlots.length - 1);

const seat = z.int().min(0).max(7);
const point = { x: z.number(), z: z.number() };
const velocity = { vx: z.number(), vz: z.number() };
const mark = { ...point, id: z.int(), i: seat, life: z.number(), bonus: z.number().optional() };

const fighter = z.object({
  ...point,
  ...velocity,
  kit: z
    .int()
    .min(0)
    .max(kitCount - 1),
  target: z.int().min(-1).max(7),
  h: z.number().min(0).max(100),
  dx: z.number(),
  dz: z.number(),
  fx: z.number(),
  fz: z.number(),
  cd: z.array(z.number()).length(inputSlots.length),
  dash: z.number(),
  ward: z.number(),
  burn: z.number().min(0).max(2.5),
  burnOwner: z.int().min(-1).max(7),
  burnTick: z.number().min(0).max(0.5),
  chill: z.number().min(0).max(2),
  shock: z.number().min(0).max(2),
  air: z.number(),
  airStart: z.number(),
  doubleJumped: z.boolean(),
  jumpHeld: z.boolean(),
  jumpCd: z.number(),
  escapeCd: z.number(),
  recovery: z.number(),
  dashHeld: z.boolean(),
  up: z.array(pick.min(0)).max(16),
  pick,
});

export const worldPacket = z.object({
  ack: z.array(z.number().nullable()).max(8),
  serial: z.int(),
  seats: z.array(z.string()).max(8),
  t: z.number(),
  s: z.object({
    phase: z.enum(["ready", "draw", "pick", "fight", "end"]),
    time: z.number(),
    r: z.number(),
    coverHp: z.array(z.int().min(0).max(3)).length(cover.length),
    shots: z.array(z.object({ ...mark, ...velocity, kind: z.string().optional() })),
    marks: z.array(
      z.object({
        ...mark,
        radius: z.number().positive(),
        duration: z.number().positive(),
        pull: z.boolean(),
      }),
    ),
    p: z.array(fighter).length(8),
    t: z.number(),
    round: z.int(),
    score: z.array(z.int().min(0).max(3)).length(8),
    id: z.int(),
    events: z.array(
      z.object({
        ...point,
        id: z.int(),
        k: z.string(),
        spell: z.string().optional(),
        damage: z.number().optional(),
        pull: z.boolean().optional(),
        boltId: z.int().optional(),
        pushX: z.number().optional(),
        pushZ: z.number().optional(),
        owner: seat.optional(),
        radius: z.number().positive().optional(),
        i: seat,
        t: z.number(),
      }),
    ),
    win: z.int().min(-1).max(7).optional(),
  }),
});

const aimAxis = z.number().min(-1000).max(1000);

export const inputPacket = z.object({
  t: z.number(),
  serial: z.int(),
  x: z.number().optional(),
  z: z.number().optional(),
  jump: z.boolean().optional(),
  dashTap: z.boolean().optional(),
  keys: z.array(z.boolean()).length(inputSlots.length).optional(),
  aim: z.object({ x: aimAxis, z: aimAxis }).optional(),
  pick: pick.optional(),
});

const round = (value: number) => Math.round(value * 1000) / 1000;
const position = (value: { x: number; z: number }) => ({ x: round(value.x), z: round(value.z) });

const velocityOf = (value: { vx: number; vz: number }) => ({
  vx: round(value.vx),
  vz: round(value.vz),
});

export const snapshot = (s: Game) => ({
  ...s,
  coverHp: [...s.coverHp],
  time: round(s.time),
  r: round(s.r),
  t: round(s.t),
  p: s.p.map((a) => ({
    ...a,
    ...position(a),
    ...velocityOf(a),
    h: round(a.h),
    cd: a.cd.map(round),
    air: round(a.air),
    airStart: round(a.airStart),
    jumpCd: round(a.jumpCd),
    recovery: round(a.recovery),
    escapeCd: round(a.escapeCd),
    dash: round(a.dash),
    ward: round(a.ward),
    burn: round(a.burn),
    burnTick: round(a.burnTick),
    chill: round(a.chill),
    shock: round(a.shock),
    dx: round(a.dx),
    dz: round(a.dz),
    fx: round(a.fx),
    fz: round(a.fz),
  })),
  events: s.events.slice(-12).map((e) => ({ ...e, ...position(e), t: round(e.t) })),
  shots: s.shots.map((q) => ({ ...q, ...position(q), ...velocityOf(q), life: round(q.life) })),
  marks: s.marks.map((q) => ({ ...q, ...position(q), life: round(q.life) })),
});

export const latchInput = (previous: Input | undefined, current: Input) => {
  if (!previous) {
    return current;
  }

  const dash = previous.keys?.[1] === true && current.dashTap !== true;

  return {
    ...current,
    x: dash ? previous.x : current.x,
    z: dash ? previous.z : current.z,
    aim: dash ? previous.aim : current.aim,
    dashTap:
      previous.dashTap === true ||
      current.dashTap === true ||
      (!dash && current.keys?.[1] === true),
    jump: previous.jump === true || current.jump === true,
    keys: inputSlots.map((i) => previous.keys?.[i] === true || current.keys?.[i] === true),
  };
};
