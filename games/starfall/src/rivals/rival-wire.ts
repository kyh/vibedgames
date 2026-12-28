import { asWireRecord, wireNum, wireStr } from "../net/wire-read.ts";
import type { WireRecord, WireValue } from "../net/wire-read.ts";
import { SHIELD_MOD_KINDS } from "../shared/constants.ts";
import type { PlayerNetState } from "../shared/constants.ts";
import { packHold, unpackHold } from "../shared/ore.ts";
import { packSkills, unpackSkills } from "../shared/upgrades.ts";
import { packNoise, q1, q2 } from "../shared/wire.ts";

/** Shared key: what each rival carries and wears, a row by id that changes a
 *  field at a time. */
export const RIVALS_KEY = "rv";

/** Shared key: where every rival is, `[t, rows]`, whole each share. */
export const RIVALS_HOT_KEY = "rh";

const FLAGS = ["alive", "invuln", "nitro", "twin", "veiled"] as const;

const packFlags = (s: PlayerNetState) =>
  [...FLAGS.map((k) => s[k]), s.shieldMod?.active === true, s.shieldMod?.phased === true].reduce(
    (sum, on, i) => sum + (on ? 2 ** i : 0),
    0,
  );

/** Every rival, for the room. `t` is server time. */
export const encodeRivals = (ships: ReadonlyMap<string, PlayerNetState>, t: number) => {
  const rows: WireRecord = {};
  const hot: WireValue[] = [];

  for (const [id, s] of ships) {
    rows[id] = [
      packFlags(s),
      s.shieldHp,
      packHold(s.hold),
      packSkills(s.skills),
      s.roundScore,
      s.round,
      s.weaponName,
      s.shieldMod?.kind ?? "",
      q2(s.windup),
      packNoise(s.noise),
    ];
    hot.push([id, q1(s.x), q1(s.y), Math.round(s.vx), Math.round(s.vy), q2(s.angle)]);
  }

  return { [RIVALS_HOT_KEY]: [Math.round(t), hot], [RIVALS_KEY]: rows } satisfies WireRecord;
};

/** Where one rival is. */
export interface RivalPose {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
}

/** The hot rows by id and when they left, or null. */
export const readRivalPoses = (raw: WireValue | undefined) => {
  const [stamp, rows] = Array.isArray(raw) ? raw : [];
  const t = wireNum(stamp);

  if (t === null || !Array.isArray(rows)) {
    return null;
  }

  const poses = new Map<string, RivalPose>();

  for (const row of rows) {
    const [who, ...rest] = Array.isArray(row) ? row : [];
    const id = wireStr(who);
    const [x, y, vx, vy, angle] = rest.map((v) => wireNum(v) ?? 0);

    if (
      id !== null &&
      x !== undefined &&
      y !== undefined &&
      vx !== undefined &&
      vy !== undefined &&
      angle !== undefined
    ) {
      poses.set(id, { angle, vx, vy, x, y });
    }
  }

  return { poses, t };
};

const readRow = (row: WireValue, pose: RivalPose, t: number) => {
  const cells = Array.isArray(row) ? row : [];
  const [packed, shieldHp, hold, skills, roundScore, round] = cells.map((v) => wireNum(v) ?? 0);
  const on = (i: number) => Math.floor((packed ?? 0) / 2 ** i) % 2 === 1;
  const mod = SHIELD_MOD_KINDS.find((k) => k === cells[7]);

  return {
    ...pose,
    alive: on(0),
    hold: unpackHold(hold ?? 0),
    invuln: on(1),
    magnet: false,
    nitro: on(2),
    noise: wireNum(cells[9]) ?? 0,
    overHp: 0,
    present: true,
    round: round ?? 0,
    roundScore: roundScore ?? 0,
    shieldHp: shieldHp ?? 0,
    shieldMod: mod ? { active: on(5), kind: mod, phased: on(6) } : null,
    skills: unpackSkills(skills ?? 0),
    streak: 0,
    t,
    tesla: false,
    twin: on(3),
    veiled: on(4),
    weaponName: wireStr(cells[6]) ?? "",
    windup: wireNum(cells[8]) ?? 0,
  } satisfies PlayerNetState;
};

/** Every rival the room holds, each where `poses` has it. */
export const readRivals = (
  raw: WireValue | undefined,
  poses: ReadonlyMap<string, RivalPose>,
  t: number,
) => {
  const out = new Map<string, PlayerNetState>();

  for (const [id, row] of Object.entries(asWireRecord(raw) ?? {})) {
    const pose = poses.get(id);

    if (pose) {
      out.set(id, readRow(row, pose, t));
    }
  }

  return out;
};
