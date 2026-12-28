import type { Player } from "@vibedgames/multiplayer";
import { SHIELD_MAX, SHIELD_MOD_KINDS } from "../shared/constants.ts";
import { unpackHold } from "../shared/ore.ts";
import { unpackSkills } from "../shared/upgrades.ts";

/** One entry of a peer's wire-state record — the multiplayer owner contract
 *  leaves entries undecoded; the wire* helpers below parse them into domain
 *  values. Wire traffic is JSON, so plain records, arrays and primitives are
 *  the whole vocabulary. */
export type WireValue = NonNullable<Player["state"]>[string];

/** A JSON record off the wire, entries not yet decoded. */
export type WireRecord = Record<string, WireValue>;

export const isWireRecord = (v: WireValue | undefined): v is WireRecord => v instanceof Object;

export const asWireRecord = (v: WireValue | undefined) => (isWireRecord(v) ? v : null);

/** Decode a wire number. NaN never appears in legal traffic, and `n === v`
 *  rejects it along with every non-number, so the copy-compare is exact. */
export const wireNum = (v: WireValue | undefined) => {
  const n = Number(v);

  return n === v ? n : null;
};

const isWireStr = (v: WireValue | undefined): v is string =>
  Object.prototype.toString.call(v) === "[object String]";

export const wireStr = (v: WireValue | undefined) => (isWireStr(v) ? v : null);

const readShieldMod = (s: WireRecord) => {
  const kind = SHIELD_MOD_KINDS.find((k) => k === s.mod);

  if (!kind) {
    return null;
  }

  return { active: s.modOn === true, kind, phased: s.phased === true };
};

/** A peer's flat wire state (shared/wire.ts playerToWire), decoded. */
export const readNetState = (player: Player | undefined) => {
  const s = player?.state;

  if (!s) {
    return null;
  }

  const x = wireNum(s.x);
  const y = wireNum(s.y);
  const angle = wireNum(s.angle);

  if (x === null || y === null || angle === null) {
    return null;
  }

  return {
    alive: s.alive !== false,
    angle,
    invuln: s.invuln === true,
    hold: unpackHold(wireNum(s.hold) ?? 0),
    magnet: s.magnet === true,
    nitro: s.nitro === true,
    noise: wireNum(s.noise) ?? 0,
    overHp: wireNum(s.overHp) ?? 0,
    present: s.present !== false,
    round: wireNum(s.round) ?? 0,
    roundScore: wireNum(s.roundScore) ?? 0,
    shieldHp: wireNum(s.shieldHp) ?? SHIELD_MAX,
    shieldMod: readShieldMod(s),
    streak: wireNum(s.streak) ?? 0,
    t: wireNum(s.t) ?? 0,
    tesla: s.tesla === true,
    skills: unpackSkills(wireNum(s.up) ?? 0),
    twin: s.twin === true,
    veiled: s.veiled === true,
    vx: wireNum(s.vx) ?? 0,
    vy: wireNum(s.vy) ?? 0,
    weaponName: wireStr(s.weaponName) ?? "",
    windup: wireNum(s.windup) ?? 0,
    x,
    y,
  };
};

/** Position of a raw string in a kind table (-1 when it names no kind). */
export const kindIndex = (kinds: readonly string[], name: string) => kinds.indexOf(name);
