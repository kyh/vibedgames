import type { JsonRecord, JsonValue } from "@vibedgames/multiplayer";

import { PICKUPS } from "../shared/constants.ts";
import type { PickupKind } from "../shared/constants.ts";

/**
 * The room's shared state, as the host writes it. Times are server-clock
 * milliseconds. Every map is keyed by id so the SDK sends only the entries
 * that changed: a new bomb is one key, an opened crate one cell.
 */
export interface RoundInfo {
  id: string;
  seed: number;
  /** Server ms of the go. */
  go: number;
  size: number;
  /** Winner's id once decided, "" for none yet, "-" for nobody (all out at once). */
  win: string;
  /** Server ms the round ended (the last but one went out). 0 while running. */
  end: number;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

// oxlint-disable-next-line no-bitwise -- 12-bit values split into two base64 digits
const put = (v: number) => (B64[(v >> 6) & 63] ?? "A") + (B64[v & 63] ?? "A");

// oxlint-disable-next-line no-bitwise -- two base64 digits joined back into 12 bits
const get = (s: string, i: number) => (B64.indexOf(s[i] ?? "A") << 6) | B64.indexOf(s[i + 1] ?? "A");

/** Bot positions: five characters each (x, y to 1/32 cell, and facing). */
export const packBots = (bots: { x: number; y: number; face: number }[]) =>
  bots
    .map((b) => {
      const quarter = ((Math.round(b.face / (Math.PI / 2)) % 4) + 4) % 4;

      return put(Math.round(b.x * 32)) + put(Math.round(b.y * 32)) + (B64[quarter] ?? "A");
    })
    .join("");

export const unpackBots = (s: string) => {
  const out: { x: number; y: number; face: number }[] = [];

  for (let i = 0; i + 5 <= s.length; i += 5) {
    out.push({ face: B64.indexOf(s[i + 4] ?? "A") * (Math.PI / 2), x: get(s, i) / 32, y: get(s, i + 2) / 32 });
  }

  return out;
};

type WireField = JsonValue | undefined;

const isNumber = (v: WireField): v is number => Number.isFinite(v);
const isString = (v: WireField): v is string => Object.prototype.toString.call(v) === "[object String]";
const isRecord = (v: WireField): v is JsonRecord => Object.prototype.toString.call(v) === "[object Object]";

export const num = (v: WireField, fallback = 0) => (isNumber(v) ? v : fallback);
export const str = (v: WireField, fallback = "") => (isString(v) ? v : fallback);

export const rec = (v: WireField) => {
  if (isRecord(v)) {
    return v;
  }

  const none: JsonRecord = {};

  return none;
};

export const arr = (v: WireField) => {
  if (Array.isArray(v)) {
    return v;
  }

  const none: JsonValue[] = [];

  return none;
};

export const kindIndex = (kind: PickupKind) => PICKUPS.indexOf(kind);
export const kindOf = (i: number) => PICKUPS[i] ?? PICKUPS[0];

export const readRound = (state: JsonRecord) => {
  const r = rec(state.round);
  const id = str(r.id);

  if (!id) {
    return null;
  }

  return { end: num(r.end), go: num(r.go), id, seed: num(r.seed), size: num(r.size, 1), win: str(r.win) } satisfies RoundInfo;
};
