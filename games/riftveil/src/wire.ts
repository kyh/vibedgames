import { cover } from "./arena.ts";
import { heroes, isSpellSlot } from "./heroes.ts";
import { z } from "zod";
import { inputSlots, upgradeSlots } from "./sim.ts";
import type { Game, Input } from "./state.ts";

const pick = z
  .int()
  .min(-1)
  .max(upgradeSlots.length - 1);

const seat = z.int().min(0).max(7);
const time = z.number();
const point = { x: z.number(), z: z.number() };
const velocity = { vx: z.number(), vz: z.number() };
const word = z.string().max(24);
const placed = { ...point, id: z.int(), i: seat, kind: word, life: time, bonus: z.number() };

const fighter = z.object({
  ...point,
  ...velocity,
  kit: z
    .int()
    .min(0)
    .max(heroes.length - 1),
  target: z.int().min(-1).max(7),
  foe: z.int().min(-1).max(7),
  bot: z.boolean(),
  h: z.number().min(0).max(100),
  dx: z.number(),
  dz: z.number(),
  fx: z.number(),
  fz: z.number(),
  cd: z.array(time).length(inputSlots.length),
  dash: time,
  ward: time,
  burn: z.number().min(0).max(2.5),
  burnOwner: z.int().min(-1).max(7),
  burnTick: z.number().min(0).max(0.5),
  chill: z.number().min(0).max(2),
  shock: z.number().min(0).max(2),
  air: time,
  airStart: z.number(),
  hop: time,
  hopTime: time,
  hopApex: z.number(),
  doubleJumped: z.boolean(),
  jumpHeld: z.boolean(),
  jumpCd: time,
  jumpWish: time,
  dashWish: time,
  fireWish: time,
  fireHeld: z.boolean(),
  escapeCd: time,
  recovery: time,
  dashHeld: z.boolean(),
  castSlot: z
    .int()
    .min(-1)
    .max(inputSlots.length - 1),
  cast: time,
  castX: z.number(),
  castZ: z.number(),
  hold: time,
  root: time,
  reel: time,
  leap: time,
  aura: z.enum(["", "jade", "mirror", "shell", "shroud"]),
  auraT: time,
  up: z.array(pick.min(0)).max(16),
  pick,
});

const recent = 24;

const event = z.object({
  ...point,
  id: z.int(),
  k: word,
  i: seat,
  t: time,
  spell: word.optional(),
  owner: z.int().min(-1).max(7).optional(),
  damage: z.number().optional(),
  radius: z.number().positive().optional(),
  boltId: z.int().optional(),
  tx: z.number().optional(),
  tz: z.number().optional(),
  pushX: z.number().optional(),
  pushZ: z.number().optional(),
  heavy: z.boolean().optional(),
});

export const worldPacket = z.object({
  ack: z.array(z.number().nullable()).max(8),
  serial: z.int(),
  seats: z.array(z.string().max(128)).max(8),
  t: time,
  s: z.object({
    phase: z.enum(["ready", "draw", "pick", "fight", "end"]),
    time,
    r: z.number(),
    coverHp: z.array(z.int().min(0).max(3)).length(cover.length),
    shots: z.array(z.object({ ...placed, ...velocity })).max(96),
    zones: z
      .array(
        z.object({
          ...placed,
          fx: z.number(),
          fz: z.number(),
          duration: z.number().positive(),
          radius: z.number().positive(),
          length: z.number().min(0),
          hits: z.array(seat).max(8),
        }),
      )
      .max(64),
    p: z.array(fighter).length(8),
    t: time,
    round: z.int(),
    score: z.array(z.int().min(0).max(3)).length(8),
    id: z.int(),
    events: z.array(event).max(recent),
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

const trim = <T extends object>(value: T) => {
  const copy = { ...value };

  for (const [key, field] of Object.entries(value)) {
    if (Number.isFinite(field)) {
      Object.assign(copy, { [key]: round(Number(field)) });
    }
  }

  return copy;
};

/** What the host sends, with its numbers cut to the millimetre and millisecond. */
export const snapshot = (s: Game) => ({
  ...trim(s),
  coverHp: [...s.coverHp],
  p: s.p.map((a) => ({ ...trim(a), cd: a.cd.map(round) })),
  events: s.events.slice(-recent).map((e) => ({ ...trim(e) })),
  shots: s.shots.map((q) => ({ ...trim(q) })),
  zones: s.zones.map((q) => ({ ...trim(q), hits: [...q.hits] })),
});

const casts = ({ keys }: Input) => keys?.some((down, slot) => down && isSpellSlot(slot)) === true;

/**
 * Joins what was pressed since the last tick, so that no tap is lost. A spell lands where it was aimed
 * on the click, not where the mouse went since.
 */
export const latchInput = (previous: Input | undefined, current: Input) => {
  if (!previous) {
    return current;
  }

  const held = (slot: number) => previous.keys?.[slot] === true;
  const dash = held(1) && current.dashTap !== true;
  const earlier = !casts(current) && (dash || casts(previous));

  return {
    ...current,
    x: dash ? previous.x : current.x,
    z: dash ? previous.z : current.z,
    aim: earlier ? previous.aim : current.aim,
    dashTap:
      previous.dashTap === true ||
      current.dashTap === true ||
      (!dash && current.keys?.[1] === true),
    jump: previous.jump === true || current.jump === true,
    keys: inputSlots.map((i) => held(i) || current.keys?.[i] === true),
  };
};
